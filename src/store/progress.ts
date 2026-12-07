import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { createEmptyCard, fsrs, Rating, type Card, type Grade } from 'ts-fsrs'
import type { WritingDraft, WritingSession } from '../types'

export type GrammarStatus = 'new' | 'learning' | 'known'

export interface GrammarProgress {
  status: GrammarStatus
  card?: Card
  lastReviewed?: string
}

interface Settings {
  showFurigana: boolean
  showZh: boolean
}

interface ProgressState {
  grammar: Record<string, GrammarProgress>
  favorites: string[]
  settings: Settings
  writingDraft: WritingDraft | null
  writingHistory: WritingSession[]
  reviewGrammar: (id: string, rating: Grade) => void
  setGrammarStatus: (id: string, status: GrammarStatus) => void
  toggleFavorite: (id: string) => void
  setSetting: <K extends keyof Settings>(key: K, value: Settings[K]) => void
  saveWritingDraft: (draft: WritingDraft) => void
  clearWritingDraft: () => void
  saveWritingSession: (session: WritingSession) => void
  exportState: () => string
  importState: (raw: string) => boolean
  reset: () => void
}

const scheduler = fsrs()

const initialGrammar: Record<string, GrammarProgress> = {}

// Zustand persist 会把 Date 序列化成字符串，复习前恢复成 Date。
function reviveCard(card: Card): Card {
  return {
    ...card,
    due: new Date(card.due),
    last_review: card.last_review ? new Date(card.last_review) : undefined,
  }
}

export const useProgress = create<ProgressState>()(
  persist(
    (set, get) => ({
      grammar: initialGrammar,
      favorites: [],
      settings: { showFurigana: true, showZh: true },
      writingDraft: null,
      writingHistory: [],
      reviewGrammar: (id, rating) =>
        set((state) => {
          const stored = state.grammar[id]?.card
          const previous: Card = stored ? reviveCard(stored) : createEmptyCard<Card>()
          const next = scheduler.next(previous, new Date(), rating)
          const card = next.card
          const status: GrammarStatus =
            rating === Rating.Again ? 'learning' : card.reps >= 2 ? 'known' : 'learning'
          return {
            grammar: {
              ...state.grammar,
              [id]: { status, card, lastReviewed: new Date().toISOString() },
            },
          }
        }),
      setGrammarStatus: (id, status) =>
        set((state) => ({
          grammar: {
            ...state.grammar,
            [id]: { ...(state.grammar[id] ?? { status }), status },
          },
        })),
      toggleFavorite: (id) =>
        set((state) => ({
          favorites: state.favorites.includes(id)
            ? state.favorites.filter((item) => item !== id)
            : [...state.favorites, id],
        })),
      setSetting: (key, value) =>
        set((state) => ({ settings: { ...state.settings, [key]: value } })),
      saveWritingDraft: (draft) => set({ writingDraft: draft }),
      clearWritingDraft: () => set({ writingDraft: null }),
      saveWritingSession: (session) =>
        set((state) => ({
          writingHistory: [session, ...state.writingHistory].slice(0, 100),
          writingDraft: null,
        })),
      exportState: () => {
        const { grammar, favorites, settings, writingDraft, writingHistory } = get()
        return JSON.stringify(
          { grammar, favorites, settings, writingDraft, writingHistory },
          null,
          2,
        )
      },
      importState: (raw) => {
        try {
          const data = JSON.parse(raw) as Partial<ProgressState>
          if (!data || typeof data !== 'object') return false
          set({
            grammar: data.grammar && typeof data.grammar === 'object' ? data.grammar : {},
            favorites: Array.isArray(data.favorites) ? data.favorites : [],
            settings: {
              showFurigana: data.settings?.showFurigana ?? true,
              showZh: data.settings?.showZh ?? true,
            },
            writingDraft:
              data.writingDraft && typeof data.writingDraft === 'object'
                ? data.writingDraft
                : null,
            writingHistory: Array.isArray(data.writingHistory)
              ? data.writingHistory.slice(0, 100)
              : [],
          })
          return true
        } catch {
          return false
        }
      },
      reset: () =>
        set({
          grammar: {},
          favorites: [],
          settings: { showFurigana: true, showZh: true },
          writingDraft: null,
          writingHistory: [],
        }),
    }),
    { name: 'jlpt-helper-progress', version: 1 },
  ),
)

export function isDue(progress: GrammarProgress | undefined, now = new Date()): boolean {
  if (!progress) return false
  if (!progress.card) return progress.status !== 'new'
  return new Date(progress.card.due).getTime() <= now.getTime()
}
