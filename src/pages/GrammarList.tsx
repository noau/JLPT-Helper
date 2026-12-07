import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Search } from 'lucide-react'
import { loadAllGrammar } from '../data/loader'
import type { Grammar, Level } from '../types'
import { ACTIVE_LEVELS } from '../types'
import { useProgress } from '../store/progress'
import { LevelBadge } from '../components/LevelBadge'
import { EmptyState, ErrorState, Loading } from '../components/States'

type LevelFilter = Level | 'ALL'
type StatusFilter = 'all' | 'new' | 'learning' | 'known'

const STATUS_LABELS: Record<StatusFilter, string> = {
  all: '全部',
  new: '未学',
  learning: '学习中',
  known: '已掌握',
}

function chipClass(active: boolean) {
  return [
    'rounded-full border px-3 py-1.5 text-xs transition-colors',
    active ? 'border-accent bg-accent text-card' : 'border-line bg-card text-muted hover:border-accent/40 hover:text-ink',
  ].join(' ')
}

export function GrammarList() {
  const [entries, setEntries] = useState<Grammar[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [level, setLevel] = useState<LevelFilter>('ALL')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [query, setQuery] = useState('')
  const progress = useProgress((state) => state.grammar)

  const retry = () => {
    setLoading(true)
    setError('')
    loadAllGrammar()
      .then(setEntries)
      .catch((reason: unknown) => setError(String(reason)))
      .finally(() => setLoading(false))
  }

  useEffect(retry, [])

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    return entries.filter((entry) => {
      if (level !== 'ALL' && entry.level !== level) return false
      const entryStatus = progress[entry.id]?.status ?? 'new'
      if (status !== 'all' && entryStatus !== status) return false
      if (!keyword) return true
      const haystack = [
        entry.pattern,
        entry.reading ?? '',
        entry.romaji,
        entry.meaning,
        entry.meaning_zh ?? '',
        entry.notes ?? '',
        entry.notes_zh ?? '',
        ...entry.tags,
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(keyword)
    })
  }, [entries, level, status, query, progress])

  const counts = useMemo(() => {
    const result: Record<string, number> = { ALL: entries.length }
    for (const item of entries) result[item.level] = (result[item.level] ?? 0) + 1
    return result
  }, [entries])

  if (loading) return <Loading label="正在加载语法数据…" />
  if (error) return <ErrorState message={error} onRetry={retry} />

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">语法</h1>
          <p className="mt-1 text-sm text-muted">
            N5–N3 共 {entries.length} 个语法点 · 按句型、接续和例句练习
          </p>
        </div>
        <Link
          to={level === 'ALL' ? '/practice' : `/practice?level=${level}`}
          className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-sm text-card"
        >
          开始练习
          <ArrowRight size={16} />
        </Link>
      </header>

      <div className="rounded-2xl border border-line bg-card p-3">
        <div className="flex items-center gap-2 rounded-xl bg-paper px-3 py-2">
          <Search size={16} className="text-muted" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索句型、读音、中文释义或标签…"
            className="hide-search-cancel w-full bg-transparent text-sm outline-none placeholder:text-muted/70"
          />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {(['ALL', ...ACTIVE_LEVELS] as LevelFilter[]).map((item) => (
            <button key={item} onClick={() => setLevel(item)} className={chipClass(level === item)}>
              {item === 'ALL' ? '全部' : item}
              <span className="ml-1 opacity-60">{counts[item] ?? 0}</span>
            </button>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {(Object.keys(STATUS_LABELS) as StatusFilter[]).map((item) => (
            <button key={item} onClick={() => setStatus(item)} className={chipClass(status === item)}>
              {STATUS_LABELS[item]}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-muted">
        <span>共 {filtered.length} 条</span>
        <span>中文缺失时显示英文原文</span>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="没有找到匹配的语法点" hint="试试减少筛选条件，或换一个关键词。" />
      ) : (
        <div className="space-y-3">
          {filtered.map((entry) => {
            const entryStatus = progress[entry.id]?.status ?? 'new'
            return (
              <Link
                key={entry.id}
                to={`/grammar/${entry.id}`}
                className="block rounded-2xl border border-line bg-card p-4 transition-colors hover:border-accent/40"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="jp truncate text-lg font-medium">{entry.pattern}</div>
                    <div className="mt-0.5 text-xs text-muted">{entry.reading ?? entry.romaji}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {entryStatus !== 'new' && (
                      <span className={`h-2 w-2 rounded-full ${entryStatus === 'known' ? 'bg-moss' : 'bg-accent'}`} />
                    )}
                    <LevelBadge level={entry.level} />
                  </div>
                </div>
                <p className="mt-2 text-sm text-ink/85">{entry.meaning_zh ?? entry.meaning}</p>
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {entry.tags.slice(0, 4).map((tag) => (
                    <span key={tag} className="rounded-full bg-paper px-2 py-0.5 text-[11px] text-muted">
                      {tag}
                    </span>
                  ))}
                  {!entry.meaning_zh && (
                    <span className="rounded-full bg-sand px-2 py-0.5 text-[11px] text-sand-ink">EN</span>
                  )}
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
