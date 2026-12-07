import type { Grammar, Kanji, Level, Manifest, QuizItem, ReadingItem, Vocab } from '../types'
import { ACTIVE_LEVELS } from '../types'

const cache = new Map<string, Promise<unknown>>()
const dataBase = `${import.meta.env.BASE_URL}app-data`

async function fetchJson<T>(path: string): Promise<T> {
  let pending = cache.get(path)
  if (!pending) {
    pending = fetch(path).then(async (response) => {
      if (!response.ok) {
        throw new Error(`数据加载失败（${response.status}）：${path}`)
      }
      return response.json() as Promise<T>
    })
    cache.set(path, pending)
    pending.catch(() => cache.delete(path))
  }
  return pending as Promise<T>
}

export function loadGrammar(level: Level) {
  return fetchJson<Grammar[]>(`${dataBase}/grammar.${level.toLowerCase()}.json`)
}

export function loadVocab(level: Level) {
  return fetchJson<Vocab[]>(`${dataBase}/vocab.${level.toLowerCase()}.json`)
}

export function loadKanji(level: Level) {
  return fetchJson<Kanji[]>(`${dataBase}/kanji.${level.toLowerCase()}.json`)
}

export function loadReading(level: Level) {
  return fetchJson<ReadingItem[]>(`${dataBase}/reading.${level.toLowerCase()}.json`)
}

export function loadQuiz(level: Level) {
  return fetchJson<QuizItem[]>(`${dataBase}/quiz.${level.toLowerCase()}.json`)
}

export function loadManifest() {
  return fetchJson<Manifest>(`${dataBase}/manifest.json`)
}

export async function loadAllGrammar(levels: Level[] = ACTIVE_LEVELS) {
  const lists = await Promise.all(levels.map(loadGrammar))
  return lists.flat()
}

export async function loadAllVocab(levels: Level[] = ACTIVE_LEVELS) {
  const lists = await Promise.all(levels.map(loadVocab))
  return lists.flat()
}

export async function loadAllKanji(levels: Level[] = ACTIVE_LEVELS) {
  const lists = await Promise.all(levels.map(loadKanji))
  return lists.flat()
}

export async function loadAllQuizzes(levels: Level[] = ACTIVE_LEVELS) {
  const lists = await Promise.all(levels.map(loadQuiz))
  return lists.flat()
}
