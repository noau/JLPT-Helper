import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { loadAllGrammar } from '../data/loader'
import type { Grammar } from '../types'
import { isDue, useProgress } from '../store/progress'
import { countChars } from '../lib/writing'
import { LevelBadge } from '../components/ui/LevelBadge'
import { RatingButtons } from '../components/ui/RatingButtons'
import { ProgressBar } from '../components/ui/ProgressBar'
import { PageHeader, Section } from '../components/ui/Section'
import { ErrorState, Loading } from '../components/ui/States'

const DUE_PAGE = 12

const PRACTICE_LINKS = [
  { to: '/practice/quiz', label: '语法测验', hint: '10 题 · 答对答错自动更新复习卡' },
  { to: '/practice/writing', label: '写作', hint: '随机单词 + 5 个语法，写一段短文' },
  { to: '/practice/reading', label: '阅读', hint: '例句 · 振假名 · 点击查词' },
]

function relativeTime(iso: string): string {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return `${minutes} 分钟前`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} 小时前`
  return `${Math.floor(hours / 24)} 天前`
}

export function Today() {
  const [entries, setEntries] = useState<Grammar[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [visible, setVisible] = useState(DUE_PAGE)

  const progress = useProgress((state) => state.grammar)
  const draft = useProgress((state) => state.writingDraft)
  const history = useProgress((state) => state.writingHistory)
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

  const due = useMemo(
    () => entries.filter((entry) => isDue(progress[entry.id])),
    [entries, progress],
  )

  const stats = useMemo(() => {
    let learning = 0
    let known = 0
    for (const entry of entries) {
      const status = progress[entry.id]?.status
      if (status === 'learning') learning += 1
      if (status === 'known') known += 1
    }
    return { total: entries.length, learning, known, due: due.length }
  }, [entries, progress, due])

  const lastSession = history[0]
  const lastCorrect = lastSession
    ? lastSession.grammars.filter((item) => lastSession.assessments[item.id] === 'correct').length
    : 0

  if (loading) return <Loading label="正在加载学习数据…" />
  if (error) return <ErrorState message={error} onRetry={retry} />

  const today = new Date().toLocaleDateString('zh-CN', {
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  })
  const learned = stats.learning + stats.known
  const learnedPercent = stats.total > 0 ? Math.round((learned / stats.total) * 100) : 0

  return (
    <div>
      <PageHeader title="今日" description={today} />

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-8">
        <div className="divide-y divide-border">
          <Section
            title="待复习"
            action={<span className="text-xs text-fg-muted">{due.length} 条到期</span>}
          >
            {due.length === 0 ? (
              <div className="py-4">
                <p className="text-sm text-fg-muted">今天没有到期的复习。</p>
                <div className="mt-3 flex flex-wrap gap-4 text-sm">
                  <Link to="/practice/quiz" className="text-accent hover:underline">
                    去练习
                  </Link>
                  <Link to="/grammar" className="text-accent hover:underline">
                    去语法
                  </Link>
                </div>
              </div>
            ) : (
              <>
                <div className="divide-y divide-border">
                  {due.slice(0, visible).map((entry) => (
                    <div key={entry.id} className="py-3 first:pt-0">
                      <div className="flex items-start justify-between gap-3">
                        <Link to={`/grammar/${entry.id}`} className="min-w-0">
                          <div className="jp truncate text-sm font-medium text-fg">
                            {entry.pattern}
                          </div>
                          <div className="mt-0.5 truncate text-xs text-fg-muted">
                            {entry.meaning_zh ?? entry.meaning}
                          </div>
                        </Link>
                        <LevelBadge level={entry.level} />
                      </div>
                      <RatingButtons
                        size="sm"
                        onRate={(rating) => reviewGrammar(entry.id, rating)}
                        className="mt-2"
                      />
                    </div>
                  ))}
                </div>
                {visible < due.length && (
                  <button
                    type="button"
                    onClick={() => setVisible((value) => value + DUE_PAGE)}
                    className="mt-3 text-sm text-accent hover:underline"
                  >
                    显示更多（还剩 {due.length - visible} 条）
                  </button>
                )}
              </>
            )}
          </Section>

          <Section title="继续写作">
            {draft ? (
              <Link
                to="/practice/writing"
                className="flex items-center justify-between gap-3 rounded-md px-3 py-3 transition-colors hover:bg-surface-sunken"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-fg">继续上次草稿</span>
                  <span className="mt-0.5 block truncate text-xs text-fg-muted">
                    <span className="jp">{draft.word.word}</span> · {countChars(draft.text)} 字 ·{' '}
                    {relativeTime(draft.updatedAt)}
                  </span>
                </span>
                <ArrowRight size={16} className="shrink-0 text-fg-muted" />
              </Link>
            ) : lastSession ? (
              <Link
                to="/practice/writing"
                className="flex items-center justify-between gap-3 rounded-md px-3 py-3 transition-colors hover:bg-surface-sunken"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-fg">上次写作</span>
                  <span className="mt-0.5 block truncate text-xs text-fg-muted">
                    <span className="jp">{lastSession.word.word}</span> · 正确 {lastCorrect}/
                    {lastSession.grammars.length} · {relativeTime(lastSession.createdAt)}
                  </span>
                </span>
                <ArrowRight size={16} className="shrink-0 text-fg-muted" />
              </Link>
            ) : (
              <p className="text-sm text-fg-muted">
                还没有写作记录。
                <Link to="/practice/writing" className="ml-1 text-accent hover:underline">
                  写第一篇
                </Link>
              </p>
            )}
          </Section>
        </div>

        <div className="divide-y divide-border border-t border-border lg:border-t-0">
          <Section title="进度">
            <dl className="grid grid-cols-4 divide-x divide-border">
              {[
                { label: '总数', value: stats.total },
                { label: '学习中', value: stats.learning },
                { label: '已掌握', value: stats.known },
                { label: '待复习', value: stats.due },
              ].map((item) => (
                <div key={item.label} className="px-3 first:pl-0 last:pr-0">
                  <dt className="text-xs text-fg-muted">{item.label}</dt>
                  <dd className="mt-1 text-xl font-semibold text-fg">{item.value}</dd>
                </div>
              ))}
            </dl>
            <ProgressBar
              className="mt-4"
              value={learned}
              max={stats.total}
              label={
                <>
                  <span>已学</span>
                  <span>
                    {learned} / {stats.total} · {learnedPercent}%
                  </span>
                </>
              }
            />
          </Section>

          <Section title="去练习">
            <div className="divide-y divide-border">
              {PRACTICE_LINKS.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="flex items-center justify-between gap-3 py-3 transition-colors hover:text-accent"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-fg">{item.label}</span>
                    <span className="mt-0.5 block text-xs text-fg-muted">{item.hint}</span>
                  </span>
                  <ArrowRight size={16} className="shrink-0 text-fg-muted" />
                </Link>
              ))}
            </div>
          </Section>
        </div>
      </div>
    </div>
  )
}
