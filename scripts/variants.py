#!/usr/bin/env python3
"""并列句型（pattern 含 /）的变体拆分与例句匹配。

变体填空题需要知道例句里出现的是哪个变体、位于哪一段。
活用形（あげた → あげる）靠 SudachiPy 的辞书形匹配，固定表达（によって）靠表层匹配。
build_quizzes.py 与 generate_quizzes.py 共用。
"""

from __future__ import annotations

import re

VARIANT_SPLIT = re.compile(r"\s*/\s*|\s*／\s*")
ANNOTATION = re.compile(r"（[^）]*）|\([^)]*\)")
MAX_SPAN_TOKENS = 4

# 这些并列句型的变体在句子里都能成立（语体差异、近义或可互换），或者完全依赖远近语境，
# 挖掉一个再让学习者从并列形式里选，会产生没有唯一答案的错题，因此不出变体题。
AMBIGUOUS_VARIANTS = {
    "〜ではありません / 〜じゃない": "语体差异，两者都成立",
    "〜なければならない / 〜なくてはいけない": "近义",
    "〜くらい / 〜ぐらい（approximately）": "可互换",
    "これ / それ / あれ / どれ": "依赖远近语境",
    "この / その / あの / どの": "依赖远近语境",
    "ここ / そこ / あそこ / どこ": "依赖远近语境",
    "〜てしまう / 〜ちゃう": "语体差异",
    "〜けど / 〜けれども": "近义",
    "〜んです / 〜のです": "语体差异",
    "〜ないといけない / 〜なくちゃ": "语体差异",
    "〜かな / 〜かしら": "语体差异",
    "〜てくれませんか / 〜ていただけませんか": "敬语程度，可替换",
    "〜もの / 〜もん": "语体差异",
    "〜ものだから / 〜もので": "近义",
    "〜そうにない / 〜そうもない": "近义",
    "〜によると / 〜によれば": "近义",
    "〜くらい / 〜ぐらい（extent）": "可互换",
    "〜たとたん / 〜たとたんに": "近义",
    "〜てしょうがない / 〜てしかたがない": "近义",
    "〜とすれば / 〜としたら": "近义",
    "〜わりに / 〜わりには": "近义",
    "〜向き / 〜向け": "近义",
    "〜なんか / 〜なんて": "近义",
    "〜ように言う / 〜ように頼む": "近义",
}


def ambiguity_reason(pattern: str) -> str | None:
    return AMBIGUOUS_VARIANTS.get(pattern)


def variants_of(pattern: str) -> list[str]:
    """返回并列句型各个变体的可填形式：去掉 〜 和括号注释，按出现顺序去重。"""
    result = []
    for part in VARIANT_SPLIT.split(ANNOTATION.sub("", pattern)):
        base = part.replace("〜", "").replace("~", "").strip()
        if base and base not in result:
            result.append(base)
    return result


def has_variants(pattern: str) -> bool:
    return len(variants_of(pattern)) > 1


def load_tokenizer():
    try:
        from sudachipy import SplitMode, dictionary
    except ImportError:  # pragma: no cover - 依赖缺失时退化为不可用
        return None, None
    return dictionary.Dictionary(dict="core").tokenizer(), SplitMode.A


def tokenize(sentence: str, tokenizer, split_mode) -> list[dict]:
    tokens = []
    offset = 0
    for morpheme in tokenizer.tokenize(sentence, split_mode):
        surface = morpheme.surface()
        tokens.append(
            {
                "surface": surface,
                "dict": morpheme.dictionary_form(),
                "pos": morpheme.part_of_speech()[0],
                "start": offset,
                "end": offset + len(surface),
            }
        )
        offset += len(surface)
    return tokens


def _best_match(tokens: list[dict], base: str) -> tuple[int, int, str] | None:
    """优先表层匹配，其次辞书形匹配；返回 (start, end, kind)。

    两种匹配都取最短区间，避免把无关的词一起挖掉。
    """
    surface_hits: list[tuple[int, int]] = []
    dict_hits: list[tuple[int, int, int]] = []
    for index in range(len(tokens)):
        for end_index in range(index, min(index + MAX_SPAN_TOKENS, len(tokens))):
            span = tokens[index : end_index + 1]
            text = "".join(token["surface"] for token in span)
            if base in text:
                start = span[0]["start"] + text.find(base)
                surface_hits.append((start, start + len(base)))
            dict_text = "".join(token["dict"] for token in span)
            if base in dict_text:
                dict_hits.append((span[0]["start"], span[-1]["end"], len(span)))
    if surface_hits:
        start, end = min(surface_hits, key=lambda hit: (hit[1] - hit[0], hit[0]))
        return start, end, "surface"
    if dict_hits:
        start, end, _ = min(dict_hits, key=lambda hit: (hit[2], hit[0]))
        return start, end, "dict"
    return None


def find_variant(sentence: str, bases: list[str], tokenizer, split_mode) -> tuple[str, int, int] | None:
    """例句中恰好出现一个变体时返回 (变体, 起, 止)，否则返回 None。

    被更长变体覆盖的匹配会被丢弃（例如「間に」出现时不再算「間」）。
    挖空区间会向右吞并紧跟的助动词（あげ + た → あげた），避免留下悬空的活用词尾。
    """
    if tokenizer is None or not sentence:
        return None
    tokens = tokenize(sentence, tokenizer, split_mode)
    matches: dict[str, tuple[int, int, str]] = {}
    for base in bases:
        hit = _best_match(tokens, base)
        if hit:
            matches[base] = hit
    for base, hit in list(matches.items()):
        for other, other_hit in matches.items():
            if other == base:
                continue
            covered = hit[0] >= other_hit[0] and hit[1] <= other_hit[1]
            # 同一区间只保留表层匹配；被更长变体覆盖的匹配直接丢弃
            if covered and (other_hit[2] == "surface" or other_hit[1] - other_hit[0] > hit[1] - hit[0]):
                del matches[base]
                break
    if len(matches) != 1:
        return None
    base, (start, end, _) = next(iter(matches.items()))
    for token in tokens:
        if token["start"] >= end and token["pos"] == "助動詞":
            end = token["end"]
        elif token["start"] >= end:
            break
    return base, start, end
