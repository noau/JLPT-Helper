#!/usr/bin/env python3
"""用 OpenAI 兼容接口为 OpenJLPT 数据生成中文 overlay。

示例:
    python scripts/localize.py grammar --level n5 --limit 12
    python scripts/localize.py vocab --level n5 --limit 40
    python scripts/localize.py kanji --level n5 --limit 40
    python scripts/localize.py grammar --level n5 --dry-run

需要在 .env 或环境变量中配置:
    LLM_API_KEY=...
    LLM_BASE_URL=https://api.deepseek.com/v1
    LLM_MODEL=deepseek-chat
"""

from __future__ import annotations

import argparse
import http.client
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
UPSTREAM = ROOT / "data" / "upstream" / "json"
ZH = ROOT / "data" / "zh"

SYSTEM_PROMPT = """你是资深日语教师，为简体中文母语的 JLPT 学习者编写释义和讲解。
规则：
1. 只输出合法 JSON，不要 Markdown 代码块，不要解释。
2. 翻译准确、简洁、自然，使用简体中文。
3. 术语统一：辞书形、ます形、て形、た形、ない形、ば形、意志形、い形容词、な形容词、自动词、他动词、助词、接续。
4. 语法 notes 要讲清用法、语气和易混淆点，不要逐字硬译。
5. 汉字义项要说明这是日语汉字在日语中的含义，不要直接等同中文常用义。
6. 例句译文自然通顺，不逐字硬译；专有名词保留。
7. 保持输入中的 id、word、character、ja 原样。"""

PROMPTS = {
    "grammar": """请为下面的 JLPT 语法点补充中文。输出 JSON 数组，每项格式：
{"id": "原 id", "meaning_zh": "中文释义", "notes_zh": "中文讲解", "examples": [{"ja": "原句", "zh": "中文翻译"}]}
要求：
- 必须覆盖输入中的每个 id。
- examples 必须覆盖该语法点的每个输入例句，ja 原样保留。
- notes 尽量保留原文的教学信息，但用自然中文重写。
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


def read_overlay(kind: str, level: str) -> list[dict]:
    path = ZH / f"{kind}.{level}.json"
    if not path.exists():
        return []
    return load_json(path)


def overlay_key(kind: str, item: dict) -> str:
    return item["character"] if kind == "kanji" else item["id"]


def is_done(kind: str, item: dict) -> bool:
    if kind == "grammar":
        return bool(item.get("meaning_zh"))
    if kind == "vocab":
        return bool(item.get("meanings_zh"))
    return bool(item.get("meanings_zh"))


def select_items(kind: str, level: str, limit: int, force: bool) -> tuple[list[dict], dict[str, dict]]:
    upstream = load_json(UPSTREAM / kind / f"{level}.json")
    overlay = read_overlay(kind, level)
    done = {overlay_key(kind, item): item for item in overlay}
    selected = []
    for item in upstream:
        existing = done.get(overlay_key(kind, item))
        if existing and is_done(kind, existing) and not force:
            continue
        selected.append(item)
        if len(selected) >= limit:
            break
    return selected, done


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


def call_llm(prompt: str, effort: str) -> tuple[str, dict]:
    api_key = os.environ.get("LLM_API_KEY")
    if not api_key:
        raise SystemExit("缺少 LLM_API_KEY。请复制 .env.example 为 .env 并填写，或直接设置环境变量。")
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


def merge_result(kind: str, result: dict, source_by_key: dict[str, dict], done: dict[str, dict]) -> bool:
    key = result.get("character") if kind == "kanji" else result.get("id")
    source = source_by_key.get(key)
    if not source:
        return False
    existing = done.setdefault(key, {})
    if kind == "grammar":
        meaning = str(result.get("meaning_zh", "")).strip()
        if not meaning:
            return False
        existing["id"] = key
        existing["meaning_zh"] = meaning
        if result.get("notes_zh"):
            existing["notes_zh"] = str(result["notes_zh"]).strip()
        source_examples = {ex.get("ja") for ex in source.get("examples", [])}
        examples = []
        for ex in result.get("examples", []):
            ja = ex.get("ja")
            zh = str(ex.get("zh", "")).strip()
            if ja in source_examples and zh:
                examples.append({"ja": ja, "zh": zh})
        if examples:
            existing["examples"] = examples
        return True
    if kind == "vocab":
        meanings = [str(x).strip() for x in result.get("meanings_zh", []) if str(x).strip()]
        if not meanings:
            return False
        existing["id"] = key
        existing["meanings_zh"] = meanings
        source_examples = {ex.get("ja") for ex in source.get("examples", [])}
        examples = []
        for ex in result.get("examples", []):
            ja = ex.get("ja")
            zh = str(ex.get("zh", "")).strip()
            if ja in source_examples and zh:
                examples.append({"ja": ja, "zh": zh})
        if examples:
            existing["examples"] = examples
        return True
    meanings = [str(x).strip() for x in result.get("meanings_zh", []) if str(x).strip()]
    if not meanings:
        return False
    existing["character"] = key
    existing["meanings_zh"] = meanings
    if result.get("note_zh"):
        existing["note_zh"] = str(result["note_zh"]).strip()
    return True


def main() -> None:
    parser = argparse.ArgumentParser(description="为 OpenJLPT 生成中文 overlay")
    parser.add_argument("kind", choices=["grammar", "vocab", "kanji"])
    parser.add_argument("--level", default="n5", choices=["n5", "n4", "n3", "n2", "n1"])
    parser.add_argument("--limit", type=int, default=20, help="本次最多处理多少条")
    parser.add_argument("--batch", type=int, default=0, help="每批条数，默认按类型决定")
    parser.add_argument("--force", action="store_true", help="覆盖已有中文")
    parser.add_argument("--dry-run", action="store_true", help="只打印提示词，不调用接口")
    parser.add_argument("--effort", choices=["none", "low", "high", "max"], default="low", help="思考强度；none 关闭思考")
    parser.add_argument("--sleep", type=float, default=1.0, help="批次间隔秒数")
    args = parser.parse_args()

    load_env()
    batch_size = args.batch or {"grammar": 6, "vocab": 20, "kanji": 20}[args.kind]
    items, done = select_items(args.kind, args.level, args.limit, args.force)
    if not items:
        print("没有需要处理的数据。")
        return

    processed = 0
    for start in range(0, len(items), batch_size):
        batch = items[start : start + batch_size]
        payload = json.dumps(compact_input(args.kind, batch), ensure_ascii=False, indent=2)
        prompt = PROMPTS[args.kind].replace("{payload}", payload)
        if args.dry_run:
            print(prompt)
            return
        print(f"处理 {args.kind} {args.level.upper()} 第 {start + 1}-{start + len(batch)} 条…")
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

        source_by_key = {overlay_key(args.kind, item): item for item in batch}
        accepted = 0
        for result in results:
            if merge_result(args.kind, result, source_by_key, done):
                accepted += 1
        processed += accepted
        save_json(ZH / f"{args.kind}.{args.level}.json", list(done.values()))
        print(f"  接受 {accepted}/{len(batch)} 条")
        if start + batch_size < len(items):
            time.sleep(args.sleep)

    print(f"完成：本次写入 {processed} 条 -> {ZH / f'{args.kind}.{args.level}.json'}")


if __name__ == "__main__":
    main()
