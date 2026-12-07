import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Search, X } from 'lucide-react'
import { loadAllGrammar, loadAllKanji, loadAllVocab } from '../data/loader'
import type { Grammar, Kanji, Level, Vocab } from '../types'
import { ACTIVE_LEVELS } from '../types'
import { posLabels } from '../lib/pos'
import { buildSearchIndex, searchDocs, type SearchDoc } from '../lib/search'
import { LevelBadge } from '../components/LevelBadge'
import { EmptyState, ErrorState, Loading } from '../components/States'

type KindFilter = 'all' | 'vocab' | 'kanji' | 'grammar'
type LevelFilter = Level | 'ALL'

interface BrowseRow extends SearchDoc {
  summary: string
  extra: string
  link: string
}

function chipClass(active: boolean) {
  return [
    'rounded-full border px-3 py-1.5 text-xs transition-colors',
    active ? 'border-accent bg-accent text-card' : 'border-line bg-card text-muted hover:border-accent/40 hover:text-ink',
  ].join(' ')
}

export function Browse() {
  const [vocab, setVocab] = useState<Vocab[]>([])
  const [kanji, setKanji] = useState<Kanji[]>([])
  const [grammar, setGrammar] = useState<Grammar[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [kind, setKind] = useState<KindFilter>('all')
  const [level, setLevel] = useState<LevelFilter>('ALL')
  const [visible, setVisible] = useState(40)
  const [params, setParams] = useSearchParams()
  const urlQuery = params.get('q') ?? ''
  const [query, setQuery] = useState(urlQuery)

  const retry = () => {
    setLoading(true)
    setError('')
    Promise.all([loadAllVocab(), loadAllKanji(), loadAllGrammar()])
      .then(([words, characters, points]) => {
        setVocab(words)
        setKanji(characters)
        setGrammar(points)
      })
      .catch((reason: unknown) => setError(String(reason)))
      .finally(() => setLoading(false))
  }

  useEffect(retry, [])

  useEffect(() => {
    setQuery(urlQuery)
  }, [urlQuery])

  const rows = useMemo<BrowseRow[]>(() => {
    const vocabRows = vocab.map((entry) => ({
      id: `vocab:${entry.id}`,
      kind: 'vocab' as const,
      title: entry.word,
      reading: entry.reading,
      level: entry.level,
      text: [
        entry.word,
        entry.reading,
        entry.romaji,
        ...entry.meanings,
        ...(entry.meanings_zh ?? []),
        ...posLabels(entry.pos),
        ...(entry.examples ?? []).flatMap((example) => [example.ja, example.en, example.zh ?? '']),
      ].join(' '),
      summary: (entry.meanings_zh ?? entry.meanings).join('；'),
      extra: posLabels(entry.pos).join(' · '),
      link: `/browse/vocab/${entry.id}`,
    }))
    const kanjiRows = kanji.map((entry) => ({
      id: `kanji:${entry.character}`,
      kind: 'kanji' as const,
      title: entry.character,
      reading: [...entry.onyomi, ...entry.kunyomi].join(' · '),
      level: entry.level,
      text: [
        entry.character,
        ...entry.meanings,
        ...(entry.meanings_zh ?? []),
        ...entry.onyomi,
        ...entry.kunyomi,
        ...(entry.nanori ?? []),
        ...(entry.words ?? []),
        entry.radical,
      ].join(' '),
      summary: (entry.meanings_zh ?? entry.meanings).join('；'),
      extra: `${entry.strokes} 画 · 部首 ${entry.radical}`,
      link: `/browse/kanji/${entry.character}`,
    }))
    const grammarRows = grammar.map((entry) => ({
      id: `grammar:${entry.id}`,
      kind: 'grammar' as const,
      title: entry.pattern,
      reading: entry.reading ?? entry.romaji,
      level: entry.level,
      text: [
        entry.pattern,
        entry.reading ?? '',
        entry.romaji,
        entry.meaning,
        entry.meaning_zh ?? '',
        entry.notes ?? '',
        entry.notes_zh ?? '',
        ...entry.tags,
      ].join(' '),
      summary: entry.meaning_zh ?? entry.meaning,
      extra: entry.tags.join(' · '),
      link: `/grammar/${entry.id}`,
    }))
    return [...vocabRows, ...kanjiRows, ...grammarRows]
  }, [vocab, kanji, grammar])

  const index = useMemo(() => buildSearchIndex(rows), [rows])
  const rowById = useMemo(() => new Map(rows.map((row) => [row.id, row])), [rows])

  const results = useMemo(() => {
    const base: BrowseRow[] = query.trim()
      ? searchDocs(index, query)
          .map((result) => rowById.get(String(result.id)))
          .filter((row): row is BrowseRow => Boolean(row))
      : rows
    return base.filter((row) => {
      if (kind !== 'all' && row.kind !== kind) return false
      if (level !== 'ALL' && row.level !== level) return false
      return true
    })
  }, [query, index, rows, rowById, kind, level])

  useEffect(() => {
    setVisible(40)
  }, [query, kind, level])

  const updateQuery = (value: string) => {
    setQuery(value)
    const next = new URLSearchParams(params)
    if (value.trim()) next.set('q', value)
    else next.delete('q')
    setParams(next, { replace: true })
  }

  if (loading) return <Loading label="正在加载数据集…" />
  if (error) return <ErrorState message={error} onRetry={retry} />

  const counts = {
    all: rows.length,
    vocab: vocab.length,
    kanji: kanji.length,
    grammar: grammar.length,
  }

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-xl font-semibold">浏览与检索</h1>
        <p className="mt-1 text-sm text-muted">
          词汇 {vocab.length} · 汉字 {kanji.length} · 语法 {grammar.length}（N5–N3）
        </p>
      </header>

      <div className="rounded-2xl border border-line bg-card p-3">
        <div className="flex items-center gap-2 rounded-xl bg-paper px-3 py-2">
          <Search size={16} className="text-muted" />
          <input
            value={query}
            onChange={(event) => updateQuery(event.target.value)}
            placeholder="搜索中文、日文、英文或罗马字…"
            className="hide-search-cancel w-full bg-transparent text-sm outline-none placeholder:text-muted/70"
          />
          {query && (
            <button onClick={() => updateQuery('')} aria-label="清空搜索" className="text-muted hover:text-ink">
              <X size={16} />
            </button>
          )}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {(['all', 'vocab', 'kanji', 'grammar'] as KindFilter[]).map((item) => (
            <button key={item} onClick={() => setKind(item)} className={chipClass(kind === item)}>
              {item === 'all' ? '全部' : item === 'vocab' ? '词汇' : item === 'kanji' ? '汉字' : '语法'}
              <span className="ml-1 opacity-60">{counts[item]}</span>
            </button>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {(['ALL', ...ACTIVE_LEVELS] as LevelFilter[]).map((item) => (
            <button key={item} onClick={() => setLevel(item)} className={chipClass(level === item)}>
              {item === 'ALL' ? '全部级别' : item}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-muted">
        <span>找到 {results.length} 条</span>
        <span>详情页保留英文原文</span>
      </div>

      {results.length === 0 ? (
        <EmptyState title="没有找到匹配的数据" hint="试试中文释义、日文词形或英文关键词。" />
      ) : (
        <>
          <div className="space-y-2">
            {results.slice(0, visible).map((row) => (
              <Link
                key={row.id}
                to={row.link}
                className="flex gap-3 rounded-xl border border-line bg-card p-3.5 transition-colors hover:border-accent/40"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-paper">
                  {row.kind === 'kanji' ? (
                    <span className="jp text-2xl leading-none">{row.title}</span>
                  ) : (
                    <span className={`text-xs ${row.kind === 'vocab' ? 'text-moss' : 'text-accent'}`}>
                      {row.kind === 'vocab' ? '词' : '法'}
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="jp truncate text-[15px] font-medium">{row.title}</span>
                    <LevelBadge level={row.level} />
                  </div>
                  {row.reading && <div className="mt-0.5 truncate text-xs text-muted">{row.reading}</div>}
                  <p className="mt-1 line-clamp-2 text-sm text-ink/80">{row.summary}</p>
                  {row.extra && <div className="mt-1 truncate text-[11px] text-muted">{row.extra}</div>}
                </div>
              </Link>
            ))}
          </div>

          {visible < results.length && (
            <button
              onClick={() => setVisible((value) => value + 40)}
              className="w-full rounded-xl border border-line bg-card py-3 text-sm text-muted hover:text-ink"
            >
              显示更多（还剩 {results.length - visible} 条）
            </button>
          )}
        </>
      )}
    </div>
  )
}
