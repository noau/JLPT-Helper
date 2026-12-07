#!/usr/bin/env python3
"""用 OpenAI 兼容接口为 OpenJLPT 数据生成中文 overlay。

示例:
    python scripts/localize.py grammar --level n5 --limit 12
    python scripts/localize.py vocab --level n5 --limit 40
    python scripts/localize.py kanji --level n5 --limit 40
    python scripts/localize.py grammar --level n4 --detail --effort high
    python scripts/localize.py grammar --level n4 --detail --workers 4
    python scripts/localize.py grammar --level n5 --dry-run

需要在 .env 或环境变量中配置:
    LLM_API_KEY=...
    LLM_BASE_URL=https://api.deepseek.com/v1
    LLM_MODEL=deepseek-chat
"""

from __future__ import annotations

import argparse
import json
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

from llm import BatchHandle, LLMError, Progress, call_json, load_env, log

ROOT = Path(__file__).resolve().parents[1]
UPSTREAM = ROOT / "data" / "upstream" / "json"
ZH = ROOT / "data" / "zh"

DETAIL_FIELDS = ("usage", "nuance", "contrast", "pitfall")

SYSTEM_PROMPT = """你是资深日语教师，为简体中文母语的 JLPT 学习者编写释义和讲解。
规则：
1. 只输出合法 JSON，不要 Markdown 代码块，不要解释。
2. 翻译准确、简洁、自然，使用简体中文。
3. 术语统一：辞书形、ます形、て形、た形、ない形、ば形、意志形、い形容词、な形容词、自动词、他动词、助词、接续。
4. 语法 notes 要讲清用法、语气和易混淆点，不要逐字硬译。
5. 汉字义项要说明这是日语汉字在日语中的含义，不要直接等同中文常用义。
6. 例句译文自然通顺，不逐字硬译；专有名词保留。
7. 保持输入中的 id、word、character、ja 原样。
8. 结构化说明字段只写有把握的内容，没有内容就填空字符串，不要编造输入里没有的规则。"""

PROMPTS = {
    "grammar": """请为下面的 JLPT 语法点补充中文。输出 JSON 数组，每项格式：
{"id": "原 id", "meaning_zh": "中文释义", "notes_zh": "中文讲解", "examples": [{"ja": "原句", "zh": "中文翻译"}]}
要求：
- 必须覆盖输入中的每个 id。
- examples 必须覆盖该语法点的每个输入例句，ja 原样保留。
- notes 尽量保留原文的教学信息，但用自然中文重写。
输入：
{payload}""",
    "grammar_detail": """请为下面的 JLPT 语法点补充中文。输出 JSON 数组，每项格式：
{"id": "原 id", "meaning_zh": "中文释义", "notes_zh": "中文讲解", "formation_zh": "接续的中文写法", "detail_zh": {"usage": "", "nuance": "", "contrast": "", "pitfall": ""}, "examples": [{"ja": "原句", "zh": "中文翻译"}]}
要求：
- 必须覆盖输入中的每个 id。
- examples 必须覆盖该语法点的每个输入例句，ja 原样保留。
- notes_zh 保留原文教学信息，用自然中文重写，2-3 句。
- formation_zh 把接续完整译成中文：保留 ＋ ／ 等符号，括号里的说明也要译出，不要留英文。
- detail_zh 是进阶说明，四个字段各 1-3 句：
  - usage：接续前提、在句中的位置、典型使用场景。
  - nuance：语气、正式度、书面或口语、是否带主观色彩。
  - contrast：与同级别易混语法的区别；没有可比对象时填空字符串。
  - pitfall：常见误用或记忆提示；没有时填空字符串。
- detail_zh 不要重复 notes_zh 的内容。
输入：
{payload}""",
    "vocab": """请为下面的 JLPT 词汇补充中文。输出 JSON 数组，每项格式：
{"id": "原 id", "meanings_zh": ["中文释义1", "中文释义2"], "examples": [{"ja": "原句", "zh": "中文翻译"}]}
要求：
- meanings_zh 与输入 meanings 的顺序和数量一一对应，简洁。
- examples 必须覆盖该词的每个输入例句，ja 原样保留。
输入：
{payload}""",
    "kanji": """请为下面的日语汉字补充中文义项。输出 JSON 数组，每项格式：
{"character": "原字", "meanings_zh": ["义项1", "义项2"], "note_zh": "可选的简短说明"}
要求：
- meanings_zh 与输入 meanings 的顺序和数量一一对应。
- 用“日语中的含义”来理解，不要直接套现代中文常用义。
- note_zh 只在容易误解时填写。
输入：
{payload}""",
}


def load_json(path: Path):
    with path.open(encoding="utf-8") as f:
        return json.load(f)


def save_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")


def read_overlay(kind: str, level: str) -> list[dict]:
    path = ZH / f"{kind}.{level}.json"
    if not path.exists():
        return []
    return load_json(path)


def overlay_key(kind: str, item: dict) -> str:
    return item["character"] if kind == "kanji" else item["id"]


def is_done(kind: str, item: dict, require_detail: bool = False) -> bool:
    if kind == "grammar":
        if not item.get("meaning_zh"):
            return False
        return not require_detail or bool(item.get("detail_zh"))
    return bool(item.get("meanings_zh"))


def select_items(
    kind: str, upstream: list[dict], overlay: list[dict], limit: int, force: bool, require_detail: bool = False
) -> tuple[list[dict], dict[str, dict]]:
    done = {overlay_key(kind, item): item for item in overlay}
    selected = []
    for item in upstream:
        existing = done.get(overlay_key(kind, item))
        if existing and is_done(kind, existing, require_detail) and not force:
            continue
        selected.append(item)
        if len(selected) >= limit:
            break
    return selected, done


def save_overlay(kind: str, level: str, done: dict[str, dict], order: list[str]) -> None:
    """按上游顺序写出 overlay，保证并发下文件内容稳定。"""
    items = [done[key] for key in order if key in done]
    known = set(order)
    items.extend(item for key, item in done.items() if key not in known)
    save_json(ZH / f"{kind}.{level}.json", items)


def compact_input(kind: str, items: list[dict]) -> list[dict]:
    if kind == "grammar":
        return [
            {
                "id": item["id"],
                "pattern": item["pattern"],
                "reading": item.get("reading"),
                "meaning": item.get("meaning", ""),
                "formation": item.get("formation", ""),
                "notes": item.get("notes", ""),
                "examples": [{"ja": ex.get("ja", ""), "en": ex.get("en", "")} for ex in item.get("examples", [])],
            }
            for item in items
        ]
    if kind == "vocab":
        return [
            {
                "id": item["id"],
                "word": item["word"],
                "reading": item.get("reading", ""),
                "meanings": item.get("meanings", []),
                "pos": item.get("pos", []),
                "examples": [{"ja": ex.get("ja", ""), "en": ex.get("en", "")} for ex in item.get("examples", [])],
            }
            for item in items
        ]
    return [
        {
            "character": item["character"],
            "onyomi": item.get("onyomi", []),
            "kunyomi": item.get("kunyomi", []),
            "meanings": item.get("meanings", []),
        }
        for item in items
    ]


def parse_detail(raw) -> dict | None:
    if not isinstance(raw, dict):
        return None
    detail = {}
    for field in DETAIL_FIELDS:
        value = str(raw.get(field, "") or "").strip()
        if value:
            detail[field] = value
    return detail or None


def merge_result(
    kind: str, result: dict, source_by_key: dict[str, dict], done: dict[str, dict], force: bool
) -> bool:
    """把模型返回的一条结果写入 overlay，返回是否写入了新内容。

    已有中文默认不覆盖，除非 force。
    """
    if not isinstance(result, dict):
        return False
    key = result.get("character") if kind == "kanji" else result.get("id")
    source = source_by_key.get(key)
    if not source:
        return False
    existing = done.get(key) or {}
    updates: dict = {}

    def put(field: str, value) -> None:
        if value and (force or not existing.get(field)):
            updates[field] = value

    if kind == "grammar":
        put("meaning_zh", str(result.get("meaning_zh", "")).strip())
        put("notes_zh", str(result.get("notes_zh", "")).strip())
        put("formation_zh", str(result.get("formation_zh", "")).strip())
        detail = parse_detail(result.get("detail_zh"))
        if detail and (force or not existing.get("detail_zh")):
            updates["detail_zh"] = detail
    else:
        put("meanings_zh", [str(x).strip() for x in result.get("meanings_zh", []) if str(x).strip()])
        if kind == "kanji":
            put("note_zh", str(result.get("note_zh", "")).strip())

    if kind != "kanji":
        source_examples = {ex.get("ja") for ex in source.get("examples", [])}
        known = {ex.get("ja"): ex.get("zh") for ex in existing.get("examples", [])}
        examples = []
        for ex in result.get("examples", []) or []:
            if not isinstance(ex, dict):
                continue
            ja = ex.get("ja")
            zh = str(ex.get("zh", "")).strip()
            if ja not in source_examples or not zh:
                continue
            if not force and known.get(ja):
                zh = known[ja]
            examples.append({"ja": ja, "zh": zh})
        if examples and examples != existing.get("examples"):
            updates["examples"] = examples

    if not updates:
        return False
    entry = done.setdefault(key, {})
    entry["character" if kind == "kanji" else "id"] = key
    entry.update(updates)
    return True


def main() -> None:
    parser = argparse.ArgumentParser(description="为 OpenJLPT 生成中文 overlay")
    parser.add_argument("kind", choices=["grammar", "vocab", "kanji"])
    parser.add_argument("--level", default="n5", choices=["n5", "n4", "n3", "n2", "n1"])
    parser.add_argument("--limit", type=int, default=20, help="本次最多处理多少条")
    parser.add_argument("--batch", type=int, default=0, help="每批条数，默认按类型决定")
    parser.add_argument("--workers", type=int, default=1, help="并发批次数，默认 1（串行）")
    parser.add_argument("--force", action="store_true", help="覆盖已有中文")
    parser.add_argument("--dry-run", action="store_true", help="只打印提示词，不调用接口")
    parser.add_argument("--detail", action="store_true", help="语法额外生成 detail_zh 与 formation_zh")
    parser.add_argument("--effort", choices=["none", "low", "high", "max"], default="low", help="思考强度；none 关闭思考")
    parser.add_argument("--sleep", type=float, default=1.0, help="提交批次的间隔秒数")
    args = parser.parse_args()

    if args.detail and args.kind != "grammar":
        raise SystemExit("--detail 只用于 grammar。")
    if args.workers < 1:
        raise SystemExit("--workers 至少为 1。")

    load_env()
    require_detail = args.detail
    default_batch = {"grammar": 4 if require_detail else 6, "vocab": 20, "kanji": 20}
    batch_size = args.batch or default_batch[args.kind]
    upstream = load_json(UPSTREAM / args.kind / f"{args.level}.json")
    order = [overlay_key(args.kind, item) for item in upstream]
    items, done = select_items(
        args.kind, upstream, read_overlay(args.kind, args.level), args.limit, args.force, require_detail
    )
    if not items:
        log("没有需要处理的数据。")
        return

    batches = [items[start : start + batch_size] for start in range(0, len(items), batch_size)]
    progress = Progress(
        f"{args.kind} {args.level.upper()}",
        len(items),
        batch_size,
        skipped=len(upstream) - len(items),
        workers=args.workers,
    )
    progress.header(f"effort={args.effort}" + (" · 含 detail_zh" if require_detail else ""))

    prompt_template = PROMPTS["grammar_detail" if require_detail else args.kind]
    if args.dry_run:
        log(prompt_template.replace("{payload}", json.dumps(compact_input(args.kind, batches[0]), ensure_ascii=False, indent=2)))
        return

    lock = threading.Lock()

    def process(handle: BatchHandle, batch: list[dict]) -> None:
        progress.batch_begin(handle)
        payload = json.dumps(compact_input(args.kind, batch), ensure_ascii=False, indent=2)
        prompt = prompt_template.replace("{payload}", payload)
        label = f"第 {handle.first}-{handle.first + handle.count - 1} 条"
        try:
            results, usage, elapsed = call_json(SYSTEM_PROMPT, prompt, args.effort, label=label)
        except LLMError as error:
            progress.batch_failed(handle, error)
            return
        with lock:
            source_by_key = {overlay_key(args.kind, item): item for item in batch}
            accepted = sum(
                1 for result in results if merge_result(args.kind, result, source_by_key, done, args.force)
            )
            save_overlay(args.kind, args.level, done, order)
        progress.batch_done(handle, accepted, usage, elapsed)

    with ThreadPoolExecutor(max_workers=args.workers) as executor:
        futures = []
        for index, batch in enumerate(batches):
            handle = progress.batch_start(index * batch_size + 1, len(batch))
            futures.append(executor.submit(process, handle, batch))
            if args.sleep and index + 1 < len(batches):
                time.sleep(args.sleep)
        for future in as_completed(futures):
            future.result()

    progress.finish(ZH / f"{args.kind}.{args.level}.json")


if __name__ == "__main__":
    main()
