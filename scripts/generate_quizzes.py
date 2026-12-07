#!/usr/bin/env python3
"""用 LLM 为语法点生成“句型填空”题或“变体填空”题。

用法:
    python scripts/generate_quizzes.py --level n5 --limit 2 --batch 2 --effort low
    python scripts/generate_quizzes.py --level n5 --limit 81 --batch 3 --effort low
    python scripts/generate_quizzes.py --level n4 --limit 200 --batch 3 --workers 4
    python scripts/generate_quizzes.py --level n4 --variant --workers 4
"""

from __future__ import annotations

import argparse
import json
import random
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

from llm import BatchHandle, LLMError, Progress, call_json, load_env, log
from variants import ambiguity_reason, find_variant, load_tokenizer, variants_of

ROOT = Path(__file__).resolve().parents[1]
APP_DATA = ROOT / "public" / "app-data"
ZH = ROOT / "data" / "zh"
MIN_VARIANT_LENGTH = 2

SYSTEM_PROMPT = """你是资深 JLPT 日语教师，为简体中文母语学习者出“句型填空”题。
只输出合法 JSON，不要 Markdown 代码块，不要解释。"""

PROMPT = """请为下面 {level} 语法点各生成 1 道“句型填空”题。输出 JSON 数组，每项格式：
{"grammar_id": "原 id", "prompt": "日语例句，用 ____ 表示空格", "full_sentence": "填空后的完整句子", "sentence_zh": "中文翻译", "answer": "正确句型", "options": ["选项1", "选项2", "选项3", "选项4"]}

要求：
- prompt 必须是自然的日语 {level} 句子，只挖一个空，用 4 个下划线 ____ 表示。
- 填入 answer 后句子必须正确，且答案唯一。
- answer 必须与对应语法点的 pattern 完全一致（包括 〜 和括号）。
- options 恰好 4 个，包含 answer；另外 3 个必须来自该语法点的 distractor_candidates，填入后语法错误或明显不自然。
- 句子尽量使用 N5 常见词汇，不要考目标语法点以外的知识点。
- 必须为输入中的每个 grammar_id 生成 1 道题，不要遗漏。
- 只输出 JSON 数组。

语法点：
{payload}"""

VARIANT_PROMPT = """请为下面 {level} 并列语法点各生成 1 道“变体填空”题。输出 JSON 数组，每项格式：
{"grammar_id": "原 id", "prompt": "日语例句，用 ____ 表示空格", "full_sentence": "填空后的完整句子", "sentence_zh": "中文翻译", "answer": "正确变体"}

要求：
- 句子必须让 variants 中只有一个变体成立：靠接续、词性、语境或语体明确区分，其余变体填进去必须语法错误或明显不自然。
- ____ 只挖掉该变体本身，可以连同活用形一起挖（例如 あげた）。
- answer 必须是 variants 中的某一项，原样填写。
- 句子尽量使用常见词汇，不要考目标语法点以外的知识点。
- 无法构造唯一答案时，返回 {"grammar_id": "原 id", "skip": "原因"}。
- 必须为输入中的每个 grammar_id 给出结果，不要遗漏。
- 只输出 JSON 数组。

语法点：
{payload}"""


def load_json(path: Path):
    with path.open(encoding="utf-8") as f:
        return json.load(f)


def save_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")


def pattern_core(pattern: str) -> str:
    core = pattern.replace("〜", "").replace("~", "")
    core = re.sub(r"（[^）]*）", "", core)
    core = re.sub(r"\([^)]*\)", "", core)
    return core.strip()


def is_single_blank_pattern(pattern: str) -> bool:
    if "/" in pattern or "／" in pattern:
        return False
    if pattern.count("〜") != 1:
        return False
    before, _, _ = pattern.partition("〜")
    before = re.sub(r"（[^）]*）", "", before).strip()
    return not before


def canonical_pattern(value: str, all_patterns: list[str]) -> str | None:
    value = value.strip()
    if value in all_patterns:
        return value
    core = pattern_core(value)
    if not core:
        return None
    for pattern in all_patterns:
        if pattern_core(pattern) == core:
            return pattern
    return None


def build_distractor_map(entries: list[dict], rng: random.Random, count: int = 12) -> dict[str, list[str]]:
    patterns = [entry["pattern"] for entry in entries if entry["pattern"].count("〜") <= 1]
    result = {}
    for entry in entries:
        others = [pattern for pattern in patterns if pattern != entry["pattern"]]
        result[entry["id"]] = rng.sample(others, min(count, len(others)))
    return result


def normalize_question(raw: dict, entry: dict, all_patterns: list[str], rng: random.Random) -> dict | None:
    if not isinstance(raw, dict):
        return None
    if not is_single_blank_pattern(entry["pattern"]):
        return None
    prompt = str(raw.get("prompt", "")).strip()
    prompt = prompt.replace("＿＿＿＿", "____").replace("______", "____")
    if prompt.count("____") != 1:
        return None
    core = pattern_core(entry["pattern"])
    if not core:
        return None
    before, after = prompt.split("____", 1)
    if before.rstrip().endswith(core) or after.lstrip().startswith(core):
        return None
    answer = canonical_pattern(str(raw.get("answer", "")), all_patterns)
    if answer != entry["pattern"]:
        return None
    options = []
    for option in raw.get("options") or []:
        pattern = canonical_pattern(str(option), all_patterns)
        if not pattern:
            continue
        if pattern != entry["pattern"] and not is_single_blank_pattern(pattern):
            continue
        if pattern not in options:
            options.append(pattern)
    if entry["pattern"] not in options:
        options.insert(0, entry["pattern"])
    options = options[:4]
    if len(options) < 4:
        pool = [
            pattern
            for pattern in all_patterns
            if pattern not in options and is_single_blank_pattern(pattern)
        ]
        rng.shuffle(pool)
        options.extend(pool[: 4 - len(options)])
    if len(options) != 4 or len(set(options)) != 4:
        return None
    rng.shuffle(options)
    full_sentence = str(raw.get("full_sentence", "")).strip()
    filled = prompt.replace("____", core, 1)
    if not full_sentence:
        full_sentence = filled
    else:
        before_text, after_text = prompt.split("____", 1)
        if not (
            full_sentence.startswith(before_text.strip())
            and full_sentence.endswith(after_text.strip())
        ):
            return None
    return {
        "grammar_id": entry["id"],
        "prompt": prompt,
        "full_sentence": full_sentence,
        "sentence_zh": str(raw.get("sentence_zh", "")).strip(),
        "answer": entry["pattern"],
        "options": options,
    }


def variant_bases(entry: dict) -> list[str]:
    """并列句型的可填变体；变体过短或答案不唯一时返回空。"""
    if ambiguity_reason(entry["pattern"]):
        return []
    bases = variants_of(entry["pattern"])
    if len(bases) < 2 or min(len(base) for base in bases) < MIN_VARIANT_LENGTH:
        return []
    return bases


def rule_can_cover(entry: dict, bases: list[str], tokenizer, split_mode) -> bool:
    """规则阶段能否从例句里直接挖出唯一变体。"""
    return any(
        find_variant(example.get("ja", ""), bases, tokenizer, split_mode)
        for example in entry.get("examples", [])
    )


def normalize_variant(raw: dict, entry: dict, bases: list[str], tokenizer, split_mode) -> dict | None:
    if not isinstance(raw, dict):
        return None
    prompt = str(raw.get("prompt", "")).strip()
    prompt = prompt.replace("＿＿＿＿", "____").replace("______", "____")
    if prompt.count("____") != 1:
        return None
    answer = str(raw.get("answer", "")).strip()
    if answer not in bases:
        return None
    sentence = str(raw.get("full_sentence", "")).strip()
    if not sentence:
        return None
    found = find_variant(sentence, bases, tokenizer, split_mode)
    if not found:
        return None
    base, start, end = found
    if base != answer or sentence[:start] + "____" + sentence[end:] != prompt:
        return None
    return {
        "kind": "variant",
        "grammar_id": entry["id"],
        "prompt": prompt,
        "full_sentence": sentence,
        "sentence_zh": str(raw.get("sentence_zh", "")).strip(),
        "answer": base,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="用 LLM 生成语法填空题")
    parser.add_argument("--level", default="n5", choices=["n5", "n4", "n3", "n2", "n1"])
    parser.add_argument("--limit", type=int, default=20, help="本次最多处理多少个语法点")
    parser.add_argument("--batch", type=int, default=3, help="每批请求多少个语法点")
    parser.add_argument("--per-point", type=int, default=1, help="每个语法点目标题数")
    parser.add_argument("--workers", type=int, default=1, help="并发批次数，默认 1（串行）")
    parser.add_argument("--variant", action="store_true", help="生成并列句型的变体填空题，只补规则覆盖不到的")
    parser.add_argument("--effort", choices=["none", "low", "high", "max"], default="low")
    parser.add_argument("--force", action="store_true", help="覆盖已有题目")
    parser.add_argument("--dry-run", action="store_true", help="只打印提示词")
    parser.add_argument("--sleep", type=float, default=0.5, help="提交批次的间隔秒数")
    args = parser.parse_args()

    if args.workers < 1:
        raise SystemExit("--workers 至少为 1。")

    load_env()
    grammar = load_json(APP_DATA / f"grammar.{args.level}.json")
    overlay_path = ZH / f"quizzes.{args.level}.json"
    overlay = [] if not overlay_path.exists() else load_json(overlay_path)
    tokenizer, split_mode = load_tokenizer()
    if args.variant and tokenizer is None:
        raise SystemExit("变体题需要 SudachiPy：pip install sudachipy sudachidict_core")

    by_grammar: dict[str, list[dict]] = {}
    for item in overlay:
        if (item.get("kind") == "variant") != args.variant:
            continue
        by_grammar.setdefault(item.get("grammar_id", ""), []).append(item)

    if args.variant:
        selected = []
        for entry in grammar:
            bases = variant_bases(entry)
            if not bases:
                continue
            if len(by_grammar.get(entry["id"], [])) >= args.per_point and not args.force:
                continue
            if rule_can_cover(entry, bases, tokenizer, split_mode) and not args.force:
                continue
            selected.append(entry)
    else:
        selected = [
            entry
            for entry in grammar
            if is_single_blank_pattern(entry["pattern"])
            and len(by_grammar.get(entry["id"], [])) < args.per_point
        ]
        if args.force:
            selected = [entry for entry in grammar if is_single_blank_pattern(entry["pattern"])]
    selected = selected[: args.limit]
    if not selected:
        log("所有语法点都已有题目。")
        return
    if args.force:
        selected_ids = {entry["id"] for entry in selected}
        overlay = [
            item
            for item in overlay
            if item.get("grammar_id") not in selected_ids
            or (item.get("kind") == "variant") != args.variant
        ]
        by_grammar = {}
        for item in overlay:
            if (item.get("kind") == "variant") != args.variant:
                continue
            by_grammar.setdefault(item.get("grammar_id", ""), []).append(item)

    rng = random.Random(20261207 + int(args.level[1:]))
    all_patterns = [entry["pattern"] for entry in grammar]
    distractor_map = build_distractor_map(grammar, rng)
    source_by_id = {entry["id"]: entry for entry in grammar}

    batches = [selected[start : start + args.batch] for start in range(0, len(selected), args.batch)]
    progress = Progress(
        f"{'变体题' if args.variant else '填空题'} {args.level.upper()}",
        len(selected),
        args.batch,
        skipped=len(grammar) - len(selected),
        skipped_label="未纳入",
        unit="个语法点",
        workers=args.workers,
    )
    progress.header(f"effort={args.effort} · 每点 {args.per_point} 题")

    def build_prompt(batch: list[dict]) -> str:
        if args.variant:
            payload = [
                {
                    "grammar_id": entry["id"],
                    "pattern": entry["pattern"],
                    "variants": variant_bases(entry),
                    "meaning_zh": entry.get("meaning_zh") or entry.get("meaning"),
                    "formation_zh": entry.get("formation_zh"),
                    "examples": [
                        {"ja": example.get("ja", ""), "zh": example.get("zh", "")}
                        for example in entry.get("examples", [])[:2]
                    ],
                }
                for entry in batch
            ]
            return VARIANT_PROMPT.replace("{level}", args.level.upper()).replace(
                "{payload}", json.dumps(payload, ensure_ascii=False, indent=2)
            )
        payload = [
            {
                "grammar_id": entry["id"],
                "pattern": entry["pattern"],
                "reading": entry.get("reading"),
                "meaning_zh": entry.get("meaning_zh") or entry.get("meaning"),
                "formation_zh": entry.get("formation_zh"),
                "examples": [
                    {"ja": example.get("ja", ""), "zh": example.get("zh", "")}
                    for example in entry.get("examples", [])[:2]
                ],
                "distractor_candidates": distractor_map[entry["id"]],
            }
            for entry in batch
        ]
        return PROMPT.replace("{level}", args.level.upper()).replace(
            "{payload}", json.dumps(payload, ensure_ascii=False, indent=2)
        )

    if args.dry_run:
        log(build_prompt(batches[0]))
        return

    lock = threading.Lock()

    def process(handle: BatchHandle, batch: list[dict]) -> None:
        progress.batch_begin(handle)
        label = f"第 {handle.first}-{handle.first + handle.count - 1} 个语法点"
        try:
            results, usage, elapsed = call_json(SYSTEM_PROMPT, build_prompt(batch), args.effort, label=label)
        except LLMError as error:
            progress.batch_failed(handle, error)
            return
        batch_ids = {entry["id"] for entry in batch}
        # 每个批次用独立随机源，结果不随并发数变化
        batch_rng = random.Random(20261207 + int(args.level[1:]) + handle.index)
        with lock:
            accepted = 0
            for raw in results:
                grammar_id = str(raw.get("grammar_id", "")) if isinstance(raw, dict) else ""
                entry = source_by_id.get(grammar_id)
                if not entry or grammar_id not in batch_ids:
                    continue
                if len(by_grammar.get(grammar_id, [])) >= args.per_point:
                    continue
                if args.variant:
                    normalized = normalize_variant(
                        raw, entry, variant_bases(entry), tokenizer, split_mode
                    )
                else:
                    normalized = normalize_question(raw, entry, all_patterns, batch_rng)
                if not normalized:
                    continue
                if any(
                    item.get("grammar_id") == grammar_id and item.get("prompt") == normalized["prompt"]
                    for item in overlay
                ):
                    continue
                overlay.append(normalized)
                by_grammar.setdefault(grammar_id, []).append(normalized)
                accepted += 1
            save_json(overlay_path, overlay)
        progress.batch_done(handle, accepted, usage, elapsed)

    with ThreadPoolExecutor(max_workers=args.workers) as executor:
        futures = []
        for index, batch in enumerate(batches):
            handle = progress.batch_start(index * args.batch + 1, len(batch))
            futures.append(executor.submit(process, handle, batch))
            if args.sleep and index + 1 < len(batches):
                time.sleep(args.sleep)
        for future in as_completed(futures):
            future.result()

    progress.finish(overlay_path)
    if args.variant:
        eligible = [entry for entry in grammar if variant_bases(entry)]
        covered = sum(1 for entry in eligible if len(by_grammar.get(entry["id"], [])) >= args.per_point)
        log(f"变体覆盖：{covered}/{len(eligible)} 个并列句型（仅统计 LLM 题）")
    else:
        covered = sum(1 for entry in grammar if len(by_grammar.get(entry["id"], [])) >= args.per_point)
        log(f"覆盖：{covered}/{len(grammar)} 个语法点")


if __name__ == "__main__":
    main()
