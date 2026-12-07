import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Bookmark, BookmarkCheck } from 'lucide-react'
import { loadAllGrammar } from '../data/loader'
import type { Grammar, GrammarDetailZh } from '../types'
import { useProgress } from '../store/progress'
import { Furigana } from '../lib/furigana'
import { Segmented } from '../components/ui/Chip'
import { ListRow } from '../components/ui/ListRow'
import { RatingButtons } from '../components/ui/RatingButtons'
import { BackLink, Section } from '../components/ui/Section'
import { LevelBadge } from '../components/ui/LevelBadge'
import { EmptyState, ErrorState, Loading } from '../components/ui/States'

type StatusChoice = 'learning' | 'known'

const STATUS_OPTIONS: { value: StatusChoice; label: string }[] = [
  { value: 'learning', label: '学习中' },
  { value: 'known', label: '已掌握' },
]

const ICON_BUTTON =
  'flex h-9 w-9 items-center justify-center rounded-md border border-border text-fg-muted transition-colors hover:border-border-strong hover:text-accent'

const DETAIL_FIELDS: { key: keyof GrammarDetailZh; label: string }[] = [
  { key: 'usage', label: '用法' },
  { key: 'nuance', label: '语气' },
  { key: 'contrast', label: '易混对比' },
  { key: 'pitfall', label: '常见错误' },
]

function dueLabel(due: Date): string {
  const days = Math.round((due.getTime() - Date.now()) / 86400000)
  if (days <= 0) return '今天'
  if (days === 1) return '明天'
  return `${days} 天后`
}

export function GrammarDetail() {
  const { id } = useParams()
  const [entries, setEntries] = useState<Grammar[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const progress = useProgress((state) => state.grammar)
  const favorites = useProgress((state) => state.favorites)
  const toggleFavorite = useProgress((state) => state.toggleFavorite)
  const setGrammarStatus = useProgress((state) => state.setGrammarStatus)
  const reviewGrammar = useProgress((state) => state.reviewGrammar)

  const retry = () => {
    setLoading(true)
    setError('')
    loadAllGrammar()
      .then(setEntries)
      .catch((reason: unknown) => setError(String(reason)))
      .finally(() => setLoading(false))
  }

  useEffect(retry, [])

  const entry = useMemo(() => entries.find((item) => item.id === id), [entries, id])
  const related = useMemo(() => {
    if (!entry) return []
    return entries
      .filter(
        (item) =>
          item.id !== entry.id &&
          item.level === entry.level &&
          item.tags.some((tag) => entry.tags.includes(tag)),
      )
      .slice(0, 4)
  }, [entries, entry])

  if (loading) return <Loading label="正在加载语法详情…" />
  if (error) return <ErrorState message={error} onRetry={retry} />
  if (!entry) {
    return <EmptyState title="没有找到这个语法点" hint="它可能不在 N5–N3 范围内。" />
  }

  const state = progress[entry.id]
  const isFavorite = favorites.includes(entry.id)
  const due = state?.card ? new Date(state.card.due) : null
  const currentStatus: StatusChoice | null =
    state?.status === 'known' ? 'known' : state?.status === 'learning' ? 'learning' : null

  return (
    <article className="pb-6">
      <BackLink to="/grammar" label="返回语法列表" className="mt-4 lg:hidden" />

      <header className="py-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="jp text-2xl font-semibold leading-snug text-fg">{entry.pattern}</h1>
            {entry.reading && <p className="jp mt-1 text-sm text-fg-muted">{entry.reading}</p>}
            <p className="mt-0.5 text-xs text-fg-muted">{entry.romaji}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <LevelBadge level={entry.level} />
            <button
              type="button"
              onClick={() => toggleFavorite(entry.id)}
              className={ICON_BUTTON}
              aria-label={isFavorite ? '取消收藏' : '收藏'}
            >
              {isFavorite ? (
                <BookmarkCheck size={18} className="text-accent" />
              ) : (
                <Bookmark size={18} />
              )}
            </button>
          </div>
        </div>

        <p className="mt-4 text-base text-fg">{entry.meaning_zh ?? entry.meaning}</p>
        {entry.meaning_zh && <p className="mt-1 text-xs text-fg-muted">{entry.meaning}</p>}
        {entry.tags.length > 0 && (
          <p className="mt-3 text-xs text-fg-muted">{entry.tags.join(' · ')}</p>
        )}
      </header>

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8">
        <div className="divide-y divide-border">
          <Section title="例句">
            <div className="divide-y divide-border">
              {entry.examples.map((example, index) => (
                <div
                  key={`${example.ja}-${index}`}
                  className="py-4 first:pt-0 last:pb-0"
                >
                  <Furigana
                    text={example.furigana ?? example.ja}
                    className="jp text-lg leading-reading"
                  />
                  {example.zh && (
                    <p className="mt-2 text-sm leading-body text-fg-secondary">{example.zh}</p>
                  )}
                  <p className="mt-1 text-xs text-fg-muted">{example.en}</p>
                </div>
              ))}
            </div>
          </Section>

          {entry.notes && (
            <Section title="讲解">
              <p className="text-sm leading-body text-fg-secondary">
                {entry.notes_zh ?? entry.notes}
              </p>
              {entry.notes_zh && (
                <p className="mt-2 text-xs leading-body text-fg-muted">{entry.notes}</p>
              )}
            </Section>
          )}

          {entry.detail_zh && (
            <Section title="详解">
              <div className="space-y-3">
                {DETAIL_FIELDS.map(({ key, label }) => {
                  const text = entry.detail_zh?.[key]
                  if (!text) return null
                  return (
                    <div key={key}>
                      <p className="text-xs font-medium text-fg-muted">{label}</p>
                      <p className="mt-1 text-sm leading-body text-fg-secondary">{text}</p>
                    </div>
                  )
                })}
              </div>
            </Section>
          )}
        </div>

        <div className="divide-y divide-border border-t border-border lg:sticky lg:top-14 lg:self-start lg:border-t-0">
          <Section title="接续">
            <p className="jp rounded-md bg-surface-sunken px-3 py-2 text-sm text-fg">
              {entry.formation_zh ?? entry.formation}
            </p>
          </Section>

          <Section title="学习状态">
            <Segmented
              label="学习状态"
              value={currentStatus}
              onChange={(value) => setGrammarStatus(entry.id, value)}
              options={STATUS_OPTIONS}
            />
            <div className="mt-4">
              <div className="mb-2 text-xs text-fg-muted">复习一次</div>
              <RatingButtons onRate={(rating) => reviewGrammar(entry.id, rating)} />
              {due && (
                <p className="mt-3 text-xs text-fg-muted">
                  下次复习：{dueLabel(due)}（{due.toLocaleDateString('zh-CN')}）· 已复习{' '}
                  {state?.card?.reps ?? 0} 次
                </p>
              )}
            </div>
          </Section>

          {related.length > 0 && (
            <Section title="相近语法">
              <div className="divide-y divide-border">
                {related.map((item) => (
                  <ListRow
                    key={item.id}
                    to={`/grammar/${item.id}`}
                    title={<span className="jp">{item.pattern}</span>}
                    subtitle={<span className="truncate">{item.meaning_zh ?? item.meaning}</span>}
                    trailing={<LevelBadge level={item.level} />}
                  />
                ))}
              </div>
            </Section>
          )}
        </div>
      </div>
    </article>
  )
}
