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

ROOT = Path(__file__).resolve().parents[1]
APP_DATA = ROOT / "public" / "app-data"
ZH = ROOT / "data" / "zh"
DEFAULT_LEVELS = ["n5", "n4", "n3"]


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

    for level in levels:
        grammar = load_json(APP_DATA / f"grammar.{level}.json")
        all_patterns = [entry["pattern"] for entry in grammar]
        llm_by_grammar: dict[str, list[dict]] = {}
        for raw in load_llm_quizzes(level):
            llm_by_grammar.setdefault(raw.get("grammar_id", ""), []).append(raw)
        rng = random.Random(20261207)
        items = []

        for entry in grammar:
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
        llm_count = sum(1 for item in items if item.get("source") == "llm")
        rule_blank_count = sum(1 for item in items if item["type"] == "blank" and item.get("source") == "rule")
        blank_covered = len({item["grammar_id"] for item in items if item["type"] == "blank"})
        print(
            f"{level.upper()}: {len(items)} 道练习题"
            f"（释义 {meaning_count}，填空 {blank_count}：LLM {llm_count} / 规则 {rule_blank_count}；"
            f"填空覆盖 {blank_covered}/{len(grammar)} 个语法点）"
        )


if __name__ == "__main__":
    main()
