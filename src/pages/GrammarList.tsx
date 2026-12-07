import { useEffect, useMemo, useState } from 'react'
import { Link, useMatch } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { loadAllGrammar } from '../data/loader'
import type { Grammar, Level } from '../types'
import { ACTIVE_LEVELS } from '../types'
import { useProgress } from '../store/progress'
import { buttonClass } from '../components/ui/Button'
import { Segmented } from '../components/ui/Chip'
import { ListRow } from '../components/ui/ListRow'
import { SearchField } from '../components/ui/SearchField'
import { PageHeader } from '../components/ui/Section'
import { LevelBadge } from '../components/ui/LevelBadge'
import { EmptyState, ErrorState, Loading } from '../components/ui/States'

type LevelFilter = Level | 'ALL'
type StatusFilter = 'all' | 'new' | 'learning' | 'known'

const STATUS_LABELS: Record<StatusFilter, string> = {
  all: '全部',
  new: '未学',
  learning: '学习中',
  known: '已掌握',
}

export function GrammarList() {
  const [entries, setEntries] = useState<Grammar[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [level, setLevel] = useState<LevelFilter>('ALL')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [query, setQuery] = useState('')
  const progress = useProgress((state) => state.grammar)
  const selected = useMatch('/grammar/:id')?.params.id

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
    <div>
      <PageHeader
        title="语法"
        description={`N5–N3 共 ${entries.length} 个语法点 · 按句型、接续和例句练习`}
        actions={
          <Link
            to={level === 'ALL' ? '/practice/quiz' : `/practice/quiz?level=${level}`}
            className={buttonClass('primary', 'sm')}
          >
            开始练习
            <ArrowRight size={14} />
          </Link>
        }
      />

      <div className="sticky top-14 z-10 space-y-2 bg-canvas py-3 lg:top-0">
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="搜索句型、读音、中文释义或标签…"
          ariaLabel="搜索语法"
        />
        <Segmented
          label="级别"
          value={level}
          onChange={setLevel}
          options={(['ALL', ...ACTIVE_LEVELS] as LevelFilter[]).map((item) => ({
            value: item,
            label: item === 'ALL' ? '全部' : item,
            count: counts[item] ?? 0,
          }))}
        />
        <Segmented
          label="学习状态"
          value={status}
          onChange={setStatus}
          options={(Object.keys(STATUS_LABELS) as StatusFilter[]).map((item) => ({
            value: item,
            label: STATUS_LABELS[item],
          }))}
        />
      </div>

      <div className="flex items-center justify-between py-2 text-xs text-fg-muted">
        <span>共 {filtered.length} 条</span>
        <span>中文缺失时显示英文原文</span>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="没有找到匹配的语法点" hint="试试减少筛选条件，或换一个关键词。" />
      ) : (
        <div className="divide-y divide-border border-t border-border">
          {filtered.map((entry) => {
            const entryStatus = progress[entry.id]?.status ?? 'new'
            const meaning = entry.meaning_zh ?? entry.meaning
            const meta = [entry.reading ?? entry.romaji, ...entry.tags.slice(0, 3)]
              .filter(Boolean)
              .join(' · ')
            return (
              <ListRow
                key={entry.id}
                to={`/grammar/${entry.id}`}
                active={selected === entry.id}
                title={<span className="jp text-base">{entry.pattern}</span>}
                trailing={
                  <>
                    {entryStatus !== 'new' && (
                      <span
                        className={`h-2 w-2 shrink-0 rounded-pill ${
                          entryStatus === 'known' ? 'bg-success' : 'bg-accent-solid'
                        }`}
                      >
                        <span className="sr-only">
                          {entryStatus === 'known' ? '已掌握' : '学习中'}
                        </span>
                      </span>
                    )}
                    <LevelBadge level={entry.level} />
                  </>
                }
                subtitle={
                  <>
                    <span className="truncate">{meaning}</span>
                    {!entry.meaning_zh && (
                      <span className="shrink-0 rounded-pill bg-warning-soft px-1.5 py-0.5 text-xs leading-4 text-warning">
                        EN
                      </span>
                    )}
                  </>
                }
                meta={meta}
              />
            )
          })}
        </div>
      )}
    </div>
  )
}
