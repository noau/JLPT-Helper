#!/usr/bin/env python3
"""合并 OpenJLPT 原始数据与中文 overlay，生成 App 使用的 JSON。

用法:
    python scripts/build_data.py
    python scripts/build_data.py --levels n5,n4 --skip-tokens
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
UPSTREAM = ROOT / "data" / "upstream" / "json"
ZH = ROOT / "data" / "zh"
OUT = ROOT / "public" / "app-data"

ALL_LEVELS = ["n5", "n4", "n3", "n2", "n1"]
DEFAULT_LEVELS = ["n5", "n4", "n3"]

FORMATION_TOKENS = [
    ("Verb-nai stem", "动词ない形词干"),
    ("Verb-volitional", "动词意志形"),
    ("Verb-plain", "动词普通形"),
    ("Verb-dict", "动词辞书形"),
    ("Verb-stem", "动词ます形词干"),
    ("Verb-te", "动词て形"),
    ("Verb-ta", "动词た形"),
    ("Verb-nai", "动词ない形"),
    ("Verb-ba", "动词ば形"),
    ("i-Adj stem", "い形容词词干"),
    ("i-Adj-ku", "い形容词く形"),
    ("i-Adj", "い形容词"),
    ("na-Adj", "な形容词"),
    ("Noun", "名词"),
    ("Sentence", "句子"),
]

SUDACHI_POS_ZH = {
    "名詞": "名词",
    "代名詞": "代词",
    "動詞": "动词",
    "形容詞": "形容词",
    "形容動詞": "形容动词",
    "副詞": "副词",
    "助詞": "助词",
    "助動詞": "助动词",
    "接続詞": "连词",
    "連体詞": "连体词",
    "感動詞": "感叹词",
    "接頭辞": "前缀",
    "接尾辞": "后缀",
    "数詞": "数词",
    "記号": "符号",
    "補助記号": "符号",
    "空白": "空白",
}


def load_json(path: Path) -> Any:
    with path.open(encoding="utf-8") as f:
        return json.load(f)


def save_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))


def load_overlay(kind: str, level: str) -> list[dict]:
    path = ZH / f"{kind}.{level}.json"
    if not path.exists():
        return []
    return load_json(path)


def localize_formation(formation: str) -> str:
    result = formation
    for token, zh in sorted(FORMATION_TOKENS, key=lambda item: -len(item[0])):
        result = result.replace(token, zh)
    return result.replace(" + ", " ＋ ").replace(" / ", " ／ ")


def merge_grammar(entries: list[dict], overlay: list[dict]) -> list[dict]:
    by_id = {item["id"]: item for item in overlay}
    merged = []
    for entry in entries:
        item = dict(entry)
        zh = by_id.get(entry["id"], {})
        if zh.get("meaning_zh"):
            item["meaning_zh"] = zh["meaning_zh"]
        if zh.get("notes_zh"):
            item["notes_zh"] = zh["notes_zh"]
        if zh.get("detail_zh"):
            item["detail_zh"] = zh["detail_zh"]
        item["formation_zh"] = zh.get("formation_zh") or localize_formation(entry.get("formation", ""))
        examples_zh = {ex.get("ja"): ex.get("zh") for ex in zh.get("examples", []) if ex.get("zh")}
        examples = []
        for ex in entry.get("examples", []):
            ex2 = dict(ex)
            if examples_zh.get(ex.get("ja")):
                ex2["zh"] = examples_zh[ex["ja"]]
            examples.append(ex2)
        item["examples"] = examples
        merged.append(item)
    return merged


def merge_vocab(entries: list[dict], overlay: list[dict]) -> list[dict]:
    by_id = {item["id"]: item for item in overlay}
    merged = []
    for entry in entries:
        item = dict(entry)
        zh = by_id.get(entry["id"], {})
        if zh.get("meanings_zh"):
            item["meanings_zh"] = zh["meanings_zh"]
        examples_zh = {ex.get("ja"): ex.get("zh") for ex in zh.get("examples", []) if ex.get("zh")}
        examples = []
        for ex in entry.get("examples", []):
            ex2 = dict(ex)
            if examples_zh.get(ex.get("ja")):
                ex2["zh"] = examples_zh[ex["ja"]]
            examples.append(ex2)
        item["examples"] = examples
        merged.append(item)
    return merged


def merge_kanji(entries: list[dict], overlay: list[dict]) -> list[dict]:
    by_char = {item["character"]: item for item in overlay}
    merged = []
    for entry in entries:
        item = dict(entry)
        zh = by_char.get(entry["character"], {})
        if zh.get("meanings_zh"):
            item["meanings_zh"] = zh["meanings_zh"]
        if zh.get("note_zh"):
            item["note_zh"] = zh["note_zh"]
        merged.append(item)
    return merged


def to_hiragana(text: str) -> str:
    table = {}
    for code in range(0x30A1, 0x30F7):
        table[code] = code - 0x60
    return text.translate(table)


def build_tokenizer():
    try:
        from sudachipy import SplitMode, dictionary
    except ImportError:
        print("! 未安装 SudachiPy，跳过分词。安装: pip install sudachipy sudachidict_core", file=sys.stderr)
        return None, None
    tokenizer = dictionary.Dictionary(dict="core").tokenizer()
    return tokenizer, SplitMode.A


def tokenize(text: str, tokenizer, split_mode) -> list[dict]:
    if tokenizer is None:
        return []
    tokens = []
    for m in tokenizer.tokenize(text, split_mode):
        surface = m.surface()
        reading = to_hiragana(m.reading_form())
        dictionary_form = m.dictionary_form()
        pos = m.part_of_speech()[0]
        token = {"s": surface, "p": SUDACHI_POS_ZH.get(pos, pos)}
        if reading and reading != surface:
            token["r"] = reading
        if dictionary_form and dictionary_form != surface:
            token["d"] = dictionary_form
        tokens.append(token)
    return tokens


def build_vocab_lookup(vocab_by_level: dict[str, list[dict]]) -> tuple[dict, dict]:
    by_word: dict[str, dict] = {}
    by_reading: dict[str, dict] = {}
    for entries in vocab_by_level.values():
        for entry in entries:
            by_word.setdefault(entry["word"], entry)
            if entry.get("reading"):
                by_reading.setdefault(entry["reading"], entry)
            for form in entry.get("other_forms", []) or []:
                by_word.setdefault(form, entry)
            for reading in entry.get("other_readings", []) or []:
                by_reading.setdefault(reading, entry)
    return by_word, by_reading


KANJI_RE = re.compile(r"[\u4e00-\u9fff]")
EXCLUDED_POS = {"助词", "助动词", "符号", "空白", "前缀", "后缀"}


def attach_vocab(tokens: list[dict], by_word: dict, by_reading: dict) -> None:
    for token in tokens:
        if token.get("p") in EXCLUDED_POS:
            continue
        surface = token["s"]
        dictionary_form = token.get("d")
        reading = token.get("r")
        match = None
        for candidate in (dictionary_form, surface):
            if candidate:
                match = by_word.get(candidate)
                if match:
                    break
        if not match and reading and (KANJI_RE.search(surface) or (dictionary_form and KANJI_RE.search(dictionary_form))):
            match = by_reading.get(reading)
        if match:
            token["v"] = match["id"]
            token["lv"] = match["level"]


def build_reading_items(
    level: str,
    vocab: list[dict],
    grammar: list[dict],
    tokenizer,
    split_mode,
    by_word: dict,
    by_reading: dict,
) -> list[dict]:
    items = []
    for entry in vocab:
        for index, ex in enumerate(entry.get("examples", [])):
            tokens = tokenize(ex.get("ja", ""), tokenizer, split_mode)
            attach_vocab(tokens, by_word, by_reading)
            item = {
                "id": f"v:{entry['id']}:{index}",
                "kind": "vocab",
                "level": level.upper(),
                "ja": ex.get("ja", ""),
                "en": ex.get("en", ""),
                "source": entry["word"],
                "source_id": entry["id"],
                "tokens": tokens,
            }
            if ex.get("furigana"):
                item["furigana"] = ex["furigana"]
            if ex.get("zh"):
                item["zh"] = ex["zh"]
            items.append(item)
    for entry in grammar:
        for index, ex in enumerate(entry.get("examples", [])):
            tokens = tokenize(ex.get("ja", ""), tokenizer, split_mode)
            attach_vocab(tokens, by_word, by_reading)
            item = {
                "id": f"g:{entry['id']}:{index}",
                "kind": "grammar",
                "level": level.upper(),
                "ja": ex.get("ja", ""),
                "en": ex.get("en", ""),
                "source": entry["pattern"],
                "source_id": entry["id"],
                "tokens": tokens,
            }
            if ex.get("furigana"):
                item["furigana"] = ex["furigana"]
            if ex.get("zh"):
                item["zh"] = ex["zh"]
            items.append(item)
    unique: dict[str, dict] = {}
    for item in items:
        key = item["ja"]
        old = unique.get(key)
        if old is None or (not old.get("zh") and item.get("zh")):
            unique[key] = item
    return list(unique.values())


def count_zh(kind: str, entries: list[dict]) -> dict:
    if kind == "grammar":
        with_meaning = sum(1 for e in entries if e.get("meaning_zh"))
        with_notes = sum(1 for e in entries if e.get("notes_zh"))
        with_detail = sum(1 for e in entries if e.get("detail_zh"))
        examples = [ex for e in entries for ex in e.get("examples", [])]
        with_examples = sum(1 for e in entries for ex in e.get("examples", []) if ex.get("zh"))
        return {
            "entries": len(entries),
            "meaning_zh": with_meaning,
            "notes_zh": with_notes,
            "detail_zh": with_detail,
            "examples": len(examples),
            "examples_zh": with_examples,
        }
    if kind == "vocab":
        with_meanings = sum(1 for e in entries if e.get("meanings_zh"))
        examples = [ex for e in entries for ex in e.get("examples", [])]
        with_examples = sum(1 for e in entries for ex in e.get("examples", []) if ex.get("zh"))
        return {
            "entries": len(entries),
            "meanings_zh": with_meanings,
            "examples": len(examples),
            "examples_zh": with_examples,
        }
    with_meanings = sum(1 for e in entries if e.get("meanings_zh"))
    return {"entries": len(entries), "meanings_zh": with_meanings}


def main() -> None:
    parser = argparse.ArgumentParser(description="合并 OpenJLPT 与中文 overlay")
    parser.add_argument("--levels", default=",".join(DEFAULT_LEVELS), help="逗号分隔，例如 n5,n4,n3")
    parser.add_argument("--skip-tokens", action="store_true", help="跳过分词（调试用）")
    args = parser.parse_args()
    levels = [level.strip().lower() for level in args.levels.split(",") if level.strip()]
    for level in levels:
        if level not in ALL_LEVELS:
            raise SystemExit(f"未知级别: {level}")

    OUT.mkdir(parents=True, exist_ok=True)
    tokenizer, split_mode = (None, None) if args.skip_tokens else build_tokenizer()

    vocab_by_level = {level: merge_vocab(load_json(UPSTREAM / "vocab" / f"{level}.json"), load_overlay("vocab", level)) for level in levels}
    kanji_by_level = {level: merge_kanji(load_json(UPSTREAM / "kanji" / f"{level}.json"), load_overlay("kanji", level)) for level in levels}
    grammar_by_level = {level: merge_grammar(load_json(UPSTREAM / "grammar" / f"{level}.json"), load_overlay("grammar", level)) for level in levels}

    by_word, by_reading = build_vocab_lookup(vocab_by_level)

    manifest = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "levels": [level.upper() for level in levels],
        "counts": {},
        "zh": {},
    }

    for level in levels:
        save_json(OUT / f"vocab.{level}.json", vocab_by_level[level])
        save_json(OUT / f"kanji.{level}.json", kanji_by_level[level])
        save_json(OUT / f"grammar.{level}.json", grammar_by_level[level])
        reading = build_reading_items(level, vocab_by_level[level], grammar_by_level[level], tokenizer, split_mode, by_word, by_reading)
        save_json(OUT / f"reading.{level}.json", reading)
        manifest["counts"][level] = {
            "vocab": len(vocab_by_level[level]),
            "kanji": len(kanji_by_level[level]),
            "grammar": len(grammar_by_level[level]),
            "reading": len(reading),
        }
        manifest["zh"][level] = {
            "vocab": count_zh("vocab", vocab_by_level[level]),
            "kanji": count_zh("kanji", kanji_by_level[level]),
            "grammar": count_zh("grammar", grammar_by_level[level]),
        }

    save_json(OUT / "manifest.json", manifest)
    print(json.dumps(manifest["counts"], ensure_ascii=False, indent=2))
    print("已写入", OUT)


if __name__ == "__main__":
    main()
