#!/usr/bin/env python3
"""基于语法数据和例句生成练习题。

用法:
    python scripts/build_quizzes.py
    python scripts/build_quizzes.py --levels n5,n4
"""

from __future__ import annotations

import argparse
import json
import random
import re
from pathlib import Path

from variants import ambiguity_reason, find_variant, load_tokenizer, variants_of

ROOT = Path(__file__).resolve().parents[1]
APP_DATA = ROOT / "public" / "app-data"
ZH = ROOT / "data" / "zh"
DEFAULT_LEVELS = ["n5", "n4", "n3"]
MIN_VARIANT_LENGTH = 2


def load_json(path: Path):
    with path.open(encoding="utf-8") as f:
        return json.load(f)


def save_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))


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


def explain(item: dict) -> dict:
    return {
        "pattern": item["pattern"],
        "meaning": item.get("meaning", ""),
        "meaning_zh": item.get("meaning_zh", ""),
        "notes": item.get("notes", ""),
        "notes_zh": item.get("notes_zh", ""),
        "formation_zh": item.get("formation_zh", ""),
    }


def load_llm_quizzes(level: str) -> list[dict]:
    path = ZH / f"quizzes.{level}.json"
    if not path.exists():
        return []
    return load_json(path)


def variant_bases(entry: dict) -> list[str]:
    """并列句型的可填变体；变体过短（单字）或答案不唯一时不出变体题。"""
    if ambiguity_reason(entry["pattern"]):
        return []
    bases = variants_of(entry["pattern"])
    if len(bases) < 2 or min(len(base) for base in bases) < MIN_VARIANT_LENGTH:
        return []
    return bases


def build_variant_item(
    entry: dict,
    raw: dict,
    bases: list[str],
    level: str,
    tokenizer,
    split_mode,
    rng: random.Random,
    tag: str,
) -> dict | None:
    """校验 LLM 变体题：空位必须正好对应唯一出现的变体。"""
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
    options = list(bases)
    rng.shuffle(options)
    return {
        "id": f"g:{entry['id']}:variant:llm:{tag}",
        "grammar_id": entry["id"],
        "level": level.upper(),
        "type": "variant",
        "source": "llm",
        "prompt": prompt,
        "options": options,
        "answer": base,
        "explanation": explain(entry),
        "example": sentence,
        "example_zh": str(raw.get("sentence_zh", "")).strip(),
    }


def build_rule_variant_items(
    entry: dict, bases: list[str], level: str, tokenizer, split_mode, rng: random.Random
) -> list[dict]:
    """规则阶段：例句里恰好出现一个变体时直接挖空，最多每个变体 1 题。"""
    items = []
    seen: set[str] = set()
    for index, example in enumerate(entry.get("examples", [])):
        sentence = example.get("ja", "")
        found = find_variant(sentence, bases, tokenizer, split_mode)
        if not found:
            continue
        base, start, end = found
        if base in seen:
            continue
        seen.add(base)
        options = list(bases)
        rng.shuffle(options)
        items.append(
            {
                "id": f"g:{entry['id']}:variant:rule:{index}",
                "grammar_id": entry["id"],
                "level": level.upper(),
                "type": "variant",
                "source": "rule",
                "prompt": sentence[:start] + "____" + sentence[end:],
                "options": options,
                "answer": base,
                "explanation": explain(entry),
                "example": sentence,
                "example_zh": example.get("zh", ""),
            }
        )
    return items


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


def normalize_llm_options(
    raw_options: list, target: str, all_patterns: list[str], rng: random.Random
) -> list[str] | None:
    options = []
    for option in raw_options or []:
        pattern = canonical_pattern(str(option), all_patterns)
        if not pattern:
            continue
        if pattern != target and not is_single_blank_pattern(pattern):
            continue
        if pattern not in options:
            options.append(pattern)
    if target not in options:
        options.insert(0, target)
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
    return options


def main() -> None:
    parser = argparse.ArgumentParser(description="生成 JLPT 语法练习题")
    parser.add_argument("--levels", default=",".join(DEFAULT_LEVELS))
    args = parser.parse_args()
    levels = [level.strip().lower() for level in args.levels.split(",") if level.strip()]
    tokenizer, split_mode = load_tokenizer()
    if tokenizer is None:
        print("! 未安装 SudachiPy，跳过变体填空题。安装: pip install sudachipy sudachidict_core")

    for level in levels:
        grammar = load_json(APP_DATA / f"grammar.{level}.json")
        all_patterns = [entry["pattern"] for entry in grammar]
        llm_by_grammar: dict[str, list[dict]] = {}
        variant_by_grammar: dict[str, list[dict]] = {}
        for raw in load_llm_quizzes(level):
            target = variant_by_grammar if raw.get("kind") == "variant" else llm_by_grammar
            target.setdefault(raw.get("grammar_id", ""), []).append(raw)
        rng = random.Random(20261207)
        items = []

        for entry in grammar:
            bases = variant_bases(entry)
            if bases:
                variant_items = []
                for index, raw in enumerate(variant_by_grammar.get(entry["id"], [])):
                    item = build_variant_item(entry, raw, bases, level, tokenizer, split_mode, rng, str(index))
                    if item:
                        variant_items.append(item)
                if not variant_items:
                    variant_items = build_rule_variant_items(entry, bases, level, tokenizer, split_mode, rng)
                items.extend(variant_items)

            others = [g for g in grammar if g["id"] != entry["id"] and pattern_core(g["pattern"])]
            if len(others) < 3:
                continue
            distractors = rng.sample(others, 3)
            options = [entry["pattern"]] + [g["pattern"] for g in distractors]
            rng.shuffle(options)
            first_example = entry.get("examples", [{}])[0]
            items.append(
                {
                    "id": f"g:{entry['id']}:meaning",
                    "grammar_id": entry["id"],
                    "level": level.upper(),
                    "type": "meaning",
                    "source": "rule",
                    "prompt": entry.get("meaning_zh") or entry["meaning"],
                    "options": options,
                    "answer": entry["pattern"],
                    "explanation": explain(entry),
                    "example": first_example.get("ja", ""),
                    "example_zh": first_example.get("zh", ""),
                }
            )

            llm_added = 0
            for index, raw in enumerate(llm_by_grammar.get(entry["id"], [])):
                if not is_single_blank_pattern(entry["pattern"]):
                    continue
                prompt = str(raw.get("prompt", "")).strip()
                if prompt.count("____") != 1:
                    continue
                llm_core = pattern_core(entry["pattern"])
                if not llm_core:
                    continue
                before, after = prompt.split("____", 1)
                if before.rstrip().endswith(llm_core) or after.lstrip().startswith(llm_core):
                    continue
                blank_options = normalize_llm_options(raw.get("options") or [], entry["pattern"], all_patterns, rng)
                if not blank_options:
                    continue
                full_sentence = str(raw.get("full_sentence", "")).strip()
                filled = prompt.replace("____", llm_core, 1)
                if not full_sentence:
                    full_sentence = filled
                elif not (
                    full_sentence.startswith(before.strip())
                    and full_sentence.endswith(after.strip())
                ):
                    continue
                items.append(
                    {
                        "id": f"g:{entry['id']}:blank:llm:{index}",
                        "grammar_id": entry["id"],
                        "level": level.upper(),
                        "type": "blank",
                        "source": "llm",
                        "prompt": prompt,
                        "options": blank_options,
                        "answer": entry["pattern"],
                        "explanation": explain(entry),
                        "example": full_sentence,
                        "example_zh": raw.get("sentence_zh", ""),
                    }
                )
                llm_added += 1
            if llm_added:
                continue

            core = pattern_core(entry["pattern"])
            if len(core) < 2:
                continue
            blanks = 0
            for ex in entry.get("examples", []):
                if blanks >= 2 or core not in ex.get("ja", ""):
                    continue
                safe_distractors = [g for g in others if pattern_core(g["pattern"]) and pattern_core(g["pattern"]) not in ex.get("ja", "")]
                if len(safe_distractors) < 3:
                    continue
                selected = rng.sample(safe_distractors, 3)
                blank_options = [entry["pattern"]] + [g["pattern"] for g in selected]
                rng.shuffle(blank_options)
                items.append(
                    {
                        "id": f"g:{entry['id']}:blank:{blanks}",
                        "grammar_id": entry["id"],
                        "level": level.upper(),
                        "type": "blank",
                        "source": "rule",
                        "prompt": ex["ja"].replace(core, "____", 1),
                        "options": blank_options,
                        "answer": entry["pattern"],
                        "explanation": explain(entry),
                        "example": ex["ja"],
                        "example_zh": ex.get("zh", ""),
                    }
                )
                blanks += 1

        save_json(APP_DATA / f"quiz.{level}.json", items)
        meaning_count = sum(1 for item in items if item["type"] == "meaning")
        blank_count = sum(1 for item in items if item["type"] == "blank")
        variant_count = sum(1 for item in items if item["type"] == "variant")
        llm_count = sum(1 for item in items if item["type"] == "blank" and item.get("source") == "llm")
        rule_blank_count = sum(1 for item in items if item["type"] == "blank" and item.get("source") == "rule")
        llm_variant_count = sum(1 for item in items if item["type"] == "variant" and item.get("source") == "llm")
        blank_covered = len({item["grammar_id"] for item in items if item["type"] == "blank"})
        variant_covered = len({item["grammar_id"] for item in items if item["type"] == "variant"})
        practice_covered = len({item["grammar_id"] for item in items if item["type"] in {"blank", "variant"}})
        print(
            f"{level.upper()}: {len(items)} 道练习题"
            f"（释义 {meaning_count}，填空 {blank_count}：LLM {llm_count} / 规则 {rule_blank_count}，"
            f"变体 {variant_count}：LLM {llm_variant_count} / 规则 {variant_count - llm_variant_count}；"
            f"填空覆盖 {blank_covered}，变体覆盖 {variant_covered}，"
            f"练习覆盖 {practice_covered}/{len(grammar)} 个语法点）"
        )


if __name__ == "__main__":
    main()
