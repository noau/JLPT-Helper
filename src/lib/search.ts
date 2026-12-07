import MiniSearch from 'minisearch'
import type { Level } from '../types'

export type SearchKind = 'vocab' | 'kanji' | 'grammar'

export interface SearchDoc {
  id: string
  kind: SearchKind
  title: string
  reading: string
  level: Level
  text: string
}

const CJK_RUN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々]+/gu
const WORD_RUN = /[a-z0-9]+/gi

export function tokenizeMixed(text: string): string[] {
  const tokens: string[] = []
  for (const run of text.match(CJK_RUN) ?? []) {
    if (run.length <= 1) {
      tokens.push(run)
      continue
    }
    for (const char of run) tokens.push(char)
    for (let index = 0; index < run.length - 1; index += 1) {
      tokens.push(run.slice(index, index + 2))
    }
    if (run.length <= 4) tokens.push(run)
  }
  for (const word of text.toLowerCase().match(WORD_RUN) ?? []) {
    tokens.push(word)
  }
  return tokens
}

export function buildSearchIndex(docs: SearchDoc[]) {
  const index = new MiniSearch<SearchDoc>({
    fields: ['title', 'reading', 'text'],
    storeFields: ['kind', 'level', 'title', 'reading'],
    tokenize: tokenizeMixed,
    searchOptions: {
      boost: { title: 4, reading: 2 },
      prefix: true,
      fuzzy: 0.2,
    },
  })
  index.addAll(docs)
  return index
}

export function searchDocs(index: ReturnType<typeof buildSearchIndex>, query: string) {
  return index.search(query)
}
