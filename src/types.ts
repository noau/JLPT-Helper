export type Level = 'N5' | 'N4' | 'N3' | 'N2' | 'N1'

export const ACTIVE_LEVELS: Level[] = ['N5', 'N4', 'N3']

export const LEVELS: Level[] = ['N5', 'N4', 'N3', 'N2', 'N1']

export interface Example {
  ja: string
  furigana?: string
  en: string
  zh?: string
  tatoeba_id?: number
}

export interface Vocab {
  id: string
  word: string
  reading: string
  romaji: string
  meanings: string[]
  meanings_zh?: string[]
  level: Level
  pos: string[]
  jmdict_id?: number
  other_forms?: string[]
  other_readings?: string[]
  examples?: Example[]
}

export interface Kanji {
  character: string
  level: Level
  strokes: number
  grade: number
  freq?: number
  radical: string
  radical_number: number
  onyomi: string[]
  kunyomi: string[]
  nanori?: string[]
  meanings: string[]
  meanings_zh?: string[]
  note_zh?: string
  words?: string[]
  supplementary?: boolean
}

export interface GrammarDetailZh {
  usage?: string
  nuance?: string
  contrast?: string
  pitfall?: string
}

export interface Grammar {
  id: string
  pattern: string
  reading?: string | null
  romaji: string
  level: Level
  meaning: string
  meaning_zh?: string
  formation: string
  formation_zh?: string
  examples: Example[]
  tags: string[]
  notes?: string
  notes_zh?: string
  detail_zh?: GrammarDetailZh
}

export interface Token {
  s: string
  r?: string
  d?: string
  p: string
  v?: string
  lv?: Level
}

export interface ReadingItem {
  id: string
  kind: 'vocab' | 'grammar'
  level: Level
  ja: string
  en: string
  zh?: string
  furigana?: string
  source: string
  source_id: string
  tokens: Token[]
}

export interface QuizExplanation {
  pattern: string
  meaning: string
  meaning_zh?: string
  notes?: string
  notes_zh?: string
  formation_zh?: string
}

export interface QuizItem {
  id: string
  grammar_id: string
  level: Level
  type: 'meaning' | 'blank' | 'variant'
  source?: 'llm' | 'rule'
  prompt: string
  options: string[]
  answer: string
  explanation: QuizExplanation
  example: string
  example_zh?: string
}

export type WritingAssessment = 'correct' | 'wrong' | 'unused' | 'unsure'

export interface WritingWordPrompt {
  id: string
  word: string
  reading: string
  meanings: string[]
  meanings_zh?: string[]
  level: Level
  pos: string[]
}

export interface WritingGrammarPrompt {
  id: string
  pattern: string
  reading?: string | null
  level: Level
  meaning: string
  meaning_zh?: string
  formation_zh?: string
}

export interface WritingDraft {
  levels: Level[]
  word: WritingWordPrompt
  grammars: WritingGrammarPrompt[]
  text: string
  locked?: boolean
  updatedAt: string
}

export interface WritingSession {
  id: string
  createdAt: string
  levels: Level[]
  word: WritingWordPrompt
  grammars: WritingGrammarPrompt[]
  text: string
  assessments: Record<string, WritingAssessment>
  completedAt: string
}

export interface ZhCoverageKind {
  entries: number
  [key: string]: number
}

export interface Manifest {
  generatedAt: string
  levels: Level[]
  counts: Record<string, { vocab: number; kanji: number; grammar: number; reading: number }>
  zh: Record<string, { vocab: ZhCoverageKind; kanji: ZhCoverageKind; grammar: ZhCoverageKind }>
}
