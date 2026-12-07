import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Bookmark, BookmarkCheck } from 'lucide-react'
import { loadAllGrammar } from '../data/loader'
import type { Grammar } from '../types'
import { useProgress } from '../store/progress'
import { Rating, type Grade } from 'ts-fsrs'
import { Furigana } from '../lib/furigana'
import { LevelBadge } from '../components/LevelBadge'
import { EmptyState, ErrorState, Loading } from '../components/States'

const RATING_BUTTONS: { rating: Grade; label: string; className: string }[] = [
  { rating: Rating.Again, label: '忘记', className: 'border-accent/40 text-accent hover:bg-accent-soft' },
  { rating: Rating.Hard, label: '模糊', className: 'border-sand-ink/30 text-sand-ink hover:bg-sand' },
  { rating: Rating.Good, label: '记住', className: 'border-moss/40 text-moss hover:bg-moss-soft' },
  { rating: Rating.Easy, label: '简单', className: 'border-line text-ink hover:bg-paper' },
]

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
    return (
      <EmptyState
        title="没有找到这个语法点"
        hint="它可能不在 N5–N3 范围内。"
      />
    )
  }

  const state = progress[entry.id]
  const isFavorite = favorites.includes(entry.id)
  const due = state?.card ? new Date(state.card.due) : null

  return (
    <div className="space-y-5">
      <Link to="/grammar" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft size={16} />
        返回语法列表
      </Link>

      <header className="rounded-2xl border border-line bg-card p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="jp text-2xl font-semibold leading-snug">{entry.pattern}</div>
            {entry.reading && <div className="jp mt-1 text-sm text-muted">{entry.reading}</div>}
            <div className="mt-1 text-xs text-muted">{entry.romaji}</div>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2">
            <LevelBadge level={entry.level} />
            <button
              onClick={() => toggleFavorite(entry.id)}
              className="rounded-lg border border-line p-2 text-muted hover:text-accent"
              aria-label={isFavorite ? '取消收藏' : '收藏'}
            >
              {isFavorite ? <BookmarkCheck size={18} className="text-accent" /> : <Bookmark size={18} />}
            </button>
          </div>
        </div>

        <div className="mt-4 space-y-1">
          <div className="text-sm font-medium text-ink">{entry.meaning_zh ?? entry.meaning}</div>
          {entry.meaning_zh && <div className="text-xs text-muted">{entry.meaning}</div>}
        </div>

        <div className="mt-4 rounded-xl bg-paper p-3">
          <div className="text-[11px] font-medium uppercase tracking-wide text-muted">接续</div>
          <div className="jp mt-1 text-sm">{entry.formation_zh ?? entry.formation}</div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {entry.tags.map((tag) => (
            <span key={tag} className="rounded-full bg-paper px-2.5 py-1 text-[11px] text-muted">
              {tag}
            </span>
          ))}
        </div>
      </header>

      <section className="rounded-2xl border border-line bg-card p-5">
        <h2 className="text-sm font-semibold">例句</h2>
        <div className="mt-3 space-y-4">
          {entry.examples.map((example, index) => (
            <div key={`${example.ja}-${index}`} className={index > 0 ? 'border-t border-line pt-4' : ''}>
              <Furigana text={example.furigana ?? example.ja} className="jp text-lg leading-loose" />
              {example.zh && <p className="mt-2 text-sm text-ink/85">{example.zh}</p>}
              <p className="mt-1 text-xs text-muted">{example.en}</p>
            </div>
          ))}
        </div>
      </section>

      {entry.notes && (
        <section className="rounded-2xl border border-line bg-card p-5">
          <h2 className="text-sm font-semibold">讲解</h2>
          <p className="mt-2 text-sm leading-7 text-ink/85">{entry.notes_zh ?? entry.notes}</p>
          {entry.notes_zh && <p className="mt-2 text-xs leading-6 text-muted">{entry.notes}</p>}
        </section>
      )}

      <section className="rounded-2xl border border-line bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">学习状态</h2>
          <div className="flex gap-2">
            <button
              onClick={() => setGrammarStatus(entry.id, 'learning')}
              className={`rounded-lg border px-3 py-1.5 text-xs ${
                state?.status === 'learning' ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted'
              }`}
            >
              学习中
            </button>
            <button
              onClick={() => setGrammarStatus(entry.id, 'known')}
              className={`rounded-lg border px-3 py-1.5 text-xs ${
                state?.status === 'known' ? 'border-moss bg-moss-soft text-moss' : 'border-line text-muted'
              }`}
            >
              已掌握
            </button>
          </div>
        </div>

        <div className="mt-4">
          <div className="text-xs text-muted">复习一次</div>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {RATING_BUTTONS.map((item) => (
              <button
                key={item.rating}
                onClick={() => reviewGrammar(entry.id, item.rating)}
                className={`rounded-lg border px-2 py-2 text-xs ${item.className}`}
              >
                {item.label}
              </button>
            ))}
          </div>
          {due && (
            <div className="mt-3 text-xs text-muted">
              下次复习：{due.toLocaleDateString('zh-CN')} · 已复习 {state.card?.reps ?? 0} 次
            </div>
          )}
        </div>
      </section>

      {related.length > 0 && (
        <section>
          <h2 className="text-sm font-semibold">相近语法</h2>
          <div className="mt-2 space-y-2">
            {related.map((item) => (
              <Link
                key={item.id}
                to={`/grammar/${item.id}`}
                className="flex items-center justify-between rounded-xl border border-line bg-card px-4 py-3 text-sm hover:border-accent/40"
              >
                <div className="min-w-0">
                  <div className="jp truncate">{item.pattern}</div>
                  <div className="mt-0.5 truncate text-xs text-muted">{item.meaning_zh ?? item.meaning}</div>
                </div>
                <LevelBadge level={item.level} />
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
