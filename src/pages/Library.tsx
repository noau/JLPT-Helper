import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { loadAllGrammar, loadAllKanji, loadAllVocab } from '../data/loader'
import type { Grammar, Kanji, Level, Vocab } from '../types'
import { ACTIVE_LEVELS } from '../types'
import { posLabels } from '../lib/pos'
import { buildSearchIndex, searchDocs, type SearchDoc } from '../lib/search'
import { Chip, Segmented } from '../components/ui/Chip'
import { ListRow } from '../components/ui/ListRow'
import { SearchField } from '../components/ui/SearchField'
import { PageHeader } from '../components/ui/Section'
import { LevelBadge } from '../components/ui/LevelBadge'
import { EmptyState, ErrorState, Loading } from '../components/ui/States'

type KindFilter = 'all' | 'vocab' | 'kanji' | 'grammar'
type LevelFilter = Level | 'ALL'

const KIND_LABELS: Record<KindFilter, string> = {
  all: '全部',
  vocab: '词汇',
  kanji: '汉字',
  grammar: '语法',
}

interface BrowseRow extends SearchDoc {
  summary: string
  extra: string
  link: string
}

export function Library() {
  const [vocab, setVocab] = useState<Vocab[]>([])
  const [kanji, setKanji] = useState<Kanji[]>([])
  const [grammar, setGrammar] = useState<Grammar[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [kind, setKind] = useState<KindFilter>('all')
  const [level, setLevel] = useState<LevelFilter>('ALL')
  const [visible, setVisible] = useState(40)
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const inputRef = useRef<HTMLInputElement>(null)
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

  useEffect(() => {
    if ((location.state as { focus?: boolean } | null)?.focus) inputRef.current?.focus()
  }, [location.state])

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
      link: `/library/vocab/${entry.id}`,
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
      link: `/library/kanji/${entry.character}`,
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

  const counts: Record<KindFilter, number> = {
    all: rows.length,
    vocab: vocab.length,
    kanji: kanji.length,
    grammar: grammar.length,
  }

  return (
    <div>
      <PageHeader
        title="词库"
        description={`词汇 ${vocab.length} · 汉字 ${kanji.length} · 语法 ${grammar.length}（N5–N3）`}
      />

      <div className="sticky top-14 z-10 space-y-2 border-t border-border bg-canvas py-3">
        <SearchField
          inputRef={inputRef}
          value={query}
          onChange={updateQuery}
          placeholder="搜索中文、日文、英文或罗马字…"
          ariaLabel="搜索词库"
        />
        <Segmented
          label="类型"
          value={kind}
          onChange={setKind}
          options={(Object.keys(KIND_LABELS) as KindFilter[]).map((item) => ({
            value: item,
            label: KIND_LABELS[item],
            count: counts[item],
          }))}
        />
        <div className="flex flex-wrap gap-2">
          {(['ALL', ...ACTIVE_LEVELS] as LevelFilter[]).map((item) => (
            <Chip key={item} active={level === item} onClick={() => setLevel(item)}>
              {item === 'ALL' ? '全部级别' : item}
            </Chip>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between py-2 text-xs text-fg-muted">
        <span>找到 {results.length} 条</span>
        <span>详情页保留英文原文</span>
      </div>

      {results.length === 0 ? (
        <EmptyState title="没有找到匹配的数据" hint="试试中文释义、日文词形或英文关键词。" />
      ) : (
        <>
          <div className="border-t border-border lg:grid lg:grid-cols-2 lg:gap-x-8">
            {results.slice(0, visible).map((row) => (
              <ListRow
                key={row.id}
                to={row.link}
                className="border-b border-border"
                leading={
                  <span className="jp flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-surface-sunken text-xs text-fg-muted">
                    {row.kind === 'kanji' ? (
                      <span className="text-lg text-fg">{row.title}</span>
                    ) : row.kind === 'vocab' ? (
                      '词'
                    ) : (
                      '法'
                    )}
                  </span>
                }
                title={<span className="jp text-base">{row.title}</span>}
                trailing={<LevelBadge level={row.level} />}
                subtitle={<span className="truncate">{row.summary}</span>}
                meta={[row.reading, row.extra].filter(Boolean).join(' · ')}
              />
            ))}
          </div>

          {visible < results.length && (
            <button
              type="button"
              onClick={() => setVisible((value) => value + 40)}
              className="w-full py-4 text-sm text-fg-muted transition-colors hover:text-fg"
            >
              显示更多（还剩 {results.length - visible} 条）
            </button>
          )}
        </>
      )}
    </div>
  )
}
