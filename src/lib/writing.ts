import type {
  Grammar,
  Level,
  Vocab,
  WritingAssessment,
  WritingGrammarPrompt,
  WritingWordPrompt,
} from '../types'

const FUNCTION_POS = new Set([
  'prt',
  'aux',
  'aux-v',
  'aux-adj',
  'ctr',
  'pref',
  'suf',
  'n-pref',
  'n-suf',
  'conj',
  'adj-pn',
  'int',
])

function shuffle<T>(items: T[]): T[] {
  const copy = [...items]
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const target = Math.floor(Math.random() * (index + 1))
    ;[copy[index], copy[target]] = [copy[target], copy[index]]
  }
  return copy
}

export function isContentWord(word: Vocab): boolean {
  if (!word.pos.length) return false
  return word.pos.some((pos) => !FUNCTION_POS.has(pos))
}

export function toWordPrompt(word: Vocab): WritingWordPrompt {
  return {
    id: word.id,
    word: word.word,
    reading: word.reading,
    meanings: word.meanings,
    meanings_zh: word.meanings_zh,
    level: word.level,
    pos: word.pos,
  }
}

export function toGrammarPrompt(grammar: Grammar): WritingGrammarPrompt {
  return {
    id: grammar.id,
    pattern: grammar.pattern,
    reading: grammar.reading,
    level: grammar.level,
    meaning: grammar.meaning,
    meaning_zh: grammar.meaning_zh,
    formation_zh: grammar.formation_zh,
  }
}

export function pickWord(vocab: Vocab[], levels: Level[], excludeId?: string): Vocab | null {
  const inRange = vocab.filter((word) => levels.includes(word.level))
  const content = inRange.filter(isContentWord)
  const pool = content.length > 0 ? content : inRange
  const filtered = excludeId ? pool.filter((word) => word.id !== excludeId) : pool
  const finalPool = filtered.length > 0 ? filtered : pool
  if (finalPool.length === 0) return null
  return finalPool[Math.floor(Math.random() * finalPool.length)]
}

export function pickGrammars(
  grammar: Grammar[],
  levels: Level[],
  count = 5,
  excludeIds: string[] = [],
): Grammar[] {
  const inRange = grammar.filter((item) => levels.includes(item.level))
  const excluded = new Set(excludeIds)
  const ordered = [
    ...shuffle(inRange.filter((item) => !excluded.has(item.id))),
    ...shuffle(inRange.filter((item) => excluded.has(item.id))),
  ]
  const result: Grammar[] = []
  const seen = new Set<string>()
  for (const item of ordered) {
    if (seen.has(item.id)) continue
    seen.add(item.id)
    result.push(item)
    if (result.length >= count) break
  }
  return result
}

export function pickOneGrammar(
  grammar: Grammar[],
  levels: Level[],
  excludeIds: string[],
): Grammar | null {
  const pool = grammar.filter(
    (item) => levels.includes(item.level) && !excludeIds.includes(item.id),
  )
  if (pool.length === 0) return null
  return pool[Math.floor(Math.random() * pool.length)]
}

export function grammarAppears(pattern: string, text: string): boolean {
  const core = pattern
    .replace(/〜/g, '')
    .replace(/（[^）]*）/g, '')
    .replace(/\([^)]*\)/g, '')
    .trim()
  if (!core) return false
  return core
    .split('/')
    .map((part) => part.trim())
    .filter(Boolean)
    .some((part) => text.includes(part))
}

export function countChars(text: string): number {
  return text.replace(/\s/g, '').length
}

export const ASSESSMENT_OPTIONS = [
  {
    value: 'correct',
    label: '正确使用',
    activeClass: 'border-success bg-success-soft text-success',
  },
  {
    value: 'wrong',
    label: '使用有误',
    activeClass: 'border-accent bg-accent-soft text-accent',
  },
  {
    value: 'unused',
    label: '未使用',
    activeClass: 'border-border-strong bg-surface-sunken text-fg',
  },
  {
    value: 'unsure',
    label: '不确定',
    activeClass: 'border-warning bg-warning-soft text-warning',
  },
] as const

export function assessmentLabel(value: WritingAssessment): string {
  return ASSESSMENT_OPTIONS.find((option) => option.value === value)?.label ?? value
}
