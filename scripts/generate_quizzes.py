#!/usr/bin/env python3
"""用 LLM 为语法点生成“句型填空”题。

用法:
    python scripts/generate_quizzes.py --level n5 --limit 2 --batch 2 --effort low
    python scripts/generate_quizzes.py --level n5 --limit 81 --batch 3 --effort low
"""

from __future__ import annotations

import argparse
import http.client
import json
import os
import random
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APP_DATA = ROOT / "public" / "app-data"
ZH = ROOT / "data" / "zh"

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


def load_env() -> None:
    env_path = ROOT / ".env"
    if not env_path.exists():
        return
    for line in env_path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip())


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


def call_llm(prompt: str, effort: str) -> tuple[str, dict]:
    api_key = os.environ.get("LLM_API_KEY")
    if not api_key:
        raise SystemExit("缺少 LLM_API_KEY。请先配置 .env。")
    base_url = os.environ.get("LLM_BASE_URL", "https://api.deepseek.com/v1").rstrip("/")
    model = os.environ.get("LLM_MODEL", "deepseek-flash")
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": prompt},
        ],
    }
    if effort == "none":
        payload["thinking"] = {"type": "disabled"}
    else:
        payload["thinking"] = {"type": "enabled"}
        payload["reasoning_effort"] = effort
    request = urllib.request.Request(
        f"{base_url}/chat/completions",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {api_key}"},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=600) as response:
        data = json.loads(response.read().decode("utf-8"))
    message = data["choices"][0]["message"]
    return message.get("content") or "", data.get("usage", {})


def format_usage(usage: dict) -> str:
    prompt_tokens = usage.get("prompt_tokens", 0)
    completion_tokens = usage.get("completion_tokens", 0)
    total_tokens = usage.get("total_tokens", 0)
    details = usage.get("completion_tokens_details") or {}
    reasoning_tokens = details.get("reasoning_tokens")
    parts = [f"输入 {prompt_tokens}", f"输出 {completion_tokens}"]
    if reasoning_tokens is not None:
        parts.append(f"思考 {reasoning_tokens}")
    parts.append(f"总计 {total_tokens}")
    return " / ".join(parts)


def parse_json_array(text: str) -> list[dict]:
    text = text.strip()
    text = re.sub(r"^```(?:json)?\s*", "", text)
    text = re.sub(r"\s*```$", "", text)
    start = text.find("[")
    end = text.rfind("]")
    if start >= 0 and end > start:
        text = text[start : end + 1]
    data = json.loads(text)
    if not isinstance(data, list):
        raise ValueError("模型没有返回 JSON 数组")
    return data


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


def main() -> None:
    parser = argparse.ArgumentParser(description="用 LLM 生成语法填空题")
    parser.add_argument("--level", default="n5", choices=["n5", "n4", "n3", "n2", "n1"])
    parser.add_argument("--limit", type=int, default=20, help="本次最多处理多少个语法点")
    parser.add_argument("--batch", type=int, default=3, help="每批请求多少个语法点")
    parser.add_argument("--per-point", type=int, default=1, help="每个语法点目标题数")
    parser.add_argument("--effort", choices=["none", "low", "high", "max"], default="low")
    parser.add_argument("--force", action="store_true", help="覆盖已有题目")
    parser.add_argument("--dry-run", action="store_true", help="只打印提示词")
    parser.add_argument("--sleep", type=float, default=0.5)
    args = parser.parse_args()

    load_env()
    grammar = load_json(APP_DATA / f"grammar.{args.level}.json")
    overlay_path = ZH / f"quizzes.{args.level}.json"
    overlay = [] if not overlay_path.exists() else load_json(overlay_path)
    by_grammar: dict[str, list[dict]] = {}
    for item in overlay:
        by_grammar.setdefault(item.get("grammar_id", ""), []).append(item)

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
        print("所有语法点都已有题目。")
        return
    if args.force:
        selected_ids = {entry["id"] for entry in selected}
        overlay = [item for item in overlay if item.get("grammar_id") not in selected_ids]
        by_grammar = {}
        for item in overlay:
            by_grammar.setdefault(item.get("grammar_id", ""), []).append(item)

    rng = random.Random(20261207 + int(args.level[1:]))
    all_patterns = [entry["pattern"] for entry in grammar]
    distractor_map = build_distractor_map(grammar, rng)
    source_by_id = {entry["id"]: entry for entry in grammar}

    for start in range(0, len(selected), args.batch):
        batch = selected[start : start + args.batch]
        payload = []
        for entry in batch:
            payload.append(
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
            )
        prompt = PROMPT.replace("{level}", args.level.upper()).replace(
            "{payload}", json.dumps(payload, ensure_ascii=False, indent=2)
        )
        if args.dry_run:
            print(prompt)
            return
        print(f"生成 {args.level.upper()} 第 {start + 1}-{start + len(batch)} 个语法点…")
        last_error = None
        for attempt in range(3):
            try:
                started_at = time.perf_counter()
                content, usage = call_llm(prompt, args.effort)
                elapsed = time.perf_counter() - started_at
                results = parse_json_array(content)
                print(f"  完成 {elapsed:.1f}s · effort={args.effort} · {format_usage(usage)}")
                break
            except (urllib.error.URLError, TimeoutError, ConnectionError, http.client.HTTPException, OSError, ValueError) as error:
                last_error = error
                wait = 2 ** attempt
                print(f"  失败：{error}；{wait}s 后重试")
                time.sleep(wait)
        else:
            print(f"  跳过本批次：{last_error}", file=sys.stderr)
            continue

        accepted = 0
        for raw in results:
            grammar_id = str(raw.get("grammar_id", "")) if isinstance(raw, dict) else ""
            entry = source_by_id.get(grammar_id)
            if not entry or grammar_id not in {item["id"] for item in batch}:
                continue
            if len(by_grammar.get(grammar_id, [])) >= args.per_point:
                continue
            normalized = normalize_question(raw, entry, all_patterns, rng)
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
        print(f"  接受 {accepted}/{len(batch)} 个语法点")
        if start + args.batch < len(selected):
            time.sleep(args.sleep)

    covered = sum(1 for entry in grammar if len(by_grammar.get(entry["id"], [])) >= args.per_point)
    print(f"覆盖：{covered}/{len(grammar)} 个语法点 -> {overlay_path}")


if __name__ == "__main__":
    main()
