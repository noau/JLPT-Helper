import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircle2, RotateCcw } from 'lucide-react'
import { Rating } from 'ts-fsrs'
import { loadAllQuizzes } from '../data/loader'
import type { Level, QuizItem } from '../types'
import { ACTIVE_LEVELS } from '../types'
import { useProgress } from '../store/progress'
import { cx, isTypingTarget, READING_COLUMN } from '../lib/ui'
import { Button, buttonClass } from '../components/ui/Button'
import { Segmented } from '../components/ui/Chip'
import { ProgressBar } from '../components/ui/ProgressBar'
import { BackLink } from '../components/ui/Section'
import { LevelBadge } from '../components/ui/LevelBadge'
import { EmptyState, ErrorState, Loading } from '../components/ui/States'

type LevelFilter = Level | 'ALL'

const LEVEL_OPTIONS: { value: LevelFilter; label: string }[] = [
  { value: 'ALL', label: '全部' },
  ...ACTIVE_LEVELS.map((level) => ({ value: level as LevelFilter, label: level })),
]

const TYPE_LABEL: Record<QuizItem['type'], string> = {
  meaning: '看释义选语法',
  blank: '句型填空',
  variant: '变体填空',
}

const TYPE_HINT: Record<QuizItem['type'], string> = {
  meaning: '中文释义',
  blank: '选出正确的语法',
  variant: '选出正确的形式',
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items]
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const target = Math.floor(Math.random() * (index + 1))
    ;[copy[index], copy[target]] = [copy[target], copy[index]]
  }
  return copy
}

export function GrammarPractice() {
  const [searchParams, setSearchParams] = useSearchParams()
  const levelParam = searchParams.get('level')
  const selectedLevel = levelParam && ACTIVE_LEVELS.includes(levelParam as Level) ? (levelParam as Level) : null
  const levels = useMemo(() => (selectedLevel ? [selectedLevel] : ACTIVE_LEVELS), [selectedLevel])

  const [pool, setPool] = useState<QuizItem[]>([])
  const [items, setItems] = useState<QuizItem[]>([])
  const [index, setIndex] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const [score, setScore] = useState(0)
  const [finished, setFinished] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reviewedIds, setReviewedIds] = useState<Set<string>>(new Set())
  const [progressNote, setProgressNote] = useState('')
  const reviewGrammar = useProgress((state) => state.reviewGrammar)

  const start = (source: QuizItem[]) => {
    const session = shuffle(source).slice(0, 10)
    setItems(session)
    setIndex(0)
    setSelected(null)
    setScore(0)
    setFinished(session.length === 0)
    setReviewedIds(new Set())
    setProgressNote('')
  }

  const retry = () => {
    setLoading(true)
    setError('')
    loadAllQuizzes(levels)
      .then((data) => {
        setPool(data)
        start(data)
      })
      .catch((reason: unknown) => setError(String(reason)))
      .finally(() => setLoading(false))
  }

  useEffect(retry, [levels])

  const current = items[index]

  const choose = useCallback(
    (option: string) => {
      if (selected || !current) return
      const correct = option === current.answer
      setSelected(option)
      if (correct) setScore((value) => value + 1)
      if (!reviewedIds.has(current.grammar_id)) {
        reviewGrammar(current.grammar_id, correct ? Rating.Good : Rating.Again)
        setReviewedIds((value) => new Set(value).add(current.grammar_id))
        setProgressNote(
          correct ? '已更新这个语法点的复习卡。' : '答错了，已标记为学习中，稍后会再出现。',
        )
      } else {
        setProgressNote('这个语法点本次已经记录过，不重复更新。')
      }
    },
    [current, reviewedIds, reviewGrammar, selected],
  )

  const next = useCallback(() => {
    if (!selected) return
    if (index + 1 >= items.length) {
      setFinished(true)
      return
    }
    setIndex((value) => value + 1)
    setSelected(null)
  }, [index, items.length, selected])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (isTypingTarget(event.target)) return
      if (finished || !current) return
      if (!selected) {
        const optionIndex = Number(event.key) - 1
        if (optionIndex >= 0 && optionIndex < current.options.length) {
          event.preventDefault()
          choose(current.options[optionIndex])
        }
        return
      }
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        next()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [choose, current, finished, next, selected])

  if (loading) return <Loading label="正在准备练习题…" />
  if (error) return <ErrorState message={error} onRetry={retry} />

  return (
    <div className={READING_COLUMN}>
      <div className="flex flex-wrap items-center justify-between gap-3 py-4">
        <BackLink to="/practice" label="练习" />
        <Segmented
          label="测验级别"
          value={selectedLevel ?? 'ALL'}
          onChange={(value) => setSearchParams(value === 'ALL' ? {} : { level: value })}
          options={LEVEL_OPTIONS}
        />
      </div>

      {finished ? (
        <div className="border-t border-border py-12 text-center">
          <p className="text-xs text-fg-muted">本组完成</p>
          <p className="mt-2 text-3xl font-semibold text-fg">
            {score}
            <span className="text-base font-normal text-fg-muted"> / {items.length}</span>
          </p>
          <p className="mt-2 text-sm text-fg-muted">
            {score === items.length ? '全对，继续保持。' : '错题可以回到语法详情再复习一次。'}
          </p>
          {reviewedIds.size > 0 && (
            <p className="mt-1 text-xs text-fg-muted">
              本次已更新 {reviewedIds.size} 个语法点的复习进度。
            </p>
          )}
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button icon={<RotateCcw size={16} />} onClick={() => start(pool)}>
              再来一组
            </Button>
            <Link to="/grammar" className={buttonClass('secondary')}>
              返回语法
            </Link>
          </div>
        </div>
      ) : !current ? (
        <EmptyState title="暂时没有练习题" hint="运行 python scripts/build_quizzes.py 生成练习题。" />
      ) : (
        <>
          <div className="border-t border-border py-6">
            <div className="flex items-center justify-between text-xs text-fg-muted">
              <span>
                {index + 1} / {items.length}
              </span>
              <span>{TYPE_LABEL[current.type]}</span>
            </div>
            <ProgressBar
              className="mt-2"
              value={index + (selected ? 1 : 0)}
              max={items.length}
            />
          </div>

          <div className="border-t border-border py-6">
            <div className="flex items-center gap-2">
              <LevelBadge level={current.level} />
              <span className="text-xs text-fg-muted">{TYPE_HINT[current.type]}</span>
            </div>

            <div className="mt-4">
              {current.type === 'meaning' ? (
                <p className="text-lg font-medium leading-body text-fg">{current.prompt}</p>
              ) : (
                <p className="jp text-lg leading-reading text-fg">
                  {current.prompt.split('____').map((part, partIndex, array) => (
                    <span key={`${part}-${partIndex}`}>
                      {part}
                      {partIndex < array.length - 1 && (
                        <span className="mx-1 inline-block min-w-16 border-b-2 border-accent align-middle" />
                      )}
                    </span>
                  ))}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-2 border-t border-border py-6">
            {current.options.map((option, optionIndex) => {
              const isAnswer = option === current.answer
              const isPicked = option === selected
              let style = 'border-border bg-surface hover:border-border-strong'
              if (selected) {
                if (isAnswer) style = 'border-success bg-success-soft text-success'
                else if (isPicked) style = 'border-accent bg-accent-soft text-accent'
                else style = 'border-border bg-surface text-fg-muted'
              }
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => choose(option)}
                  disabled={Boolean(selected)}
                  className={cx(
                    'jp flex w-full items-start gap-3 rounded-md border px-4 py-3 text-left text-base transition-colors',
                    style,
                  )}
                >
                  <span className="mt-1 shrink-0 text-xs text-fg-muted">{optionIndex + 1}</span>
                  <span className="min-w-0">{option}</span>
                </button>
              )
            })}
            {!selected && (
              <p className="pt-1 text-xs text-fg-faint">按 1–{current.options.length} 选择选项</p>
            )}
          </div>

          {selected && (
            <div className="border-t border-border py-6">
              <div className="flex items-center gap-2">
                <span
                  className={cx(
                    'rounded-pill px-2 py-0.5 text-xs',
                    selected === current.answer
                      ? 'bg-success-soft text-success'
                      : 'bg-accent-soft text-accent',
                  )}
                >
                  {selected === current.answer ? '回答正确' : '回答错误'}
                </span>
                <span className="jp text-sm font-medium text-fg">{current.explanation.pattern}</span>
              </div>
              <p className="mt-2 text-sm text-fg">
                {current.explanation.meaning_zh ?? current.explanation.meaning}
              </p>
              {current.explanation.meaning_zh && (
                <p className="mt-0.5 text-xs text-fg-muted">{current.explanation.meaning}</p>
              )}
              {current.explanation.formation_zh && (
                <p className="jp mt-2 text-xs text-fg-muted">
                  接续：{current.explanation.formation_zh}
                </p>
              )}
              {current.example && (
                <div className="mt-3 border-t border-border pt-3">
                  <p className="jp text-sm leading-body text-fg">{current.example}</p>
                  {current.example_zh && (
                    <p className="mt-1 text-xs text-fg-muted">{current.example_zh}</p>
                  )}
                </div>
              )}
              {(current.explanation.notes_zh ?? current.explanation.notes) && (
                <p className="mt-3 text-xs leading-body text-fg-muted">
                  {current.explanation.notes_zh ?? current.explanation.notes}
                </p>
              )}
              {progressNote && (
                <p className="mt-3 flex items-center gap-1.5 text-xs text-success">
                  <CheckCircle2 size={14} />
                  {progressNote}
                </p>
              )}
              <Link
                to={`/grammar/${current.grammar_id}`}
                className="mt-2 inline-block text-xs text-accent hover:underline"
              >
                查看语法详情 →
              </Link>
              <Button fullWidth className="mt-4" onClick={next}>
                {index + 1 >= items.length ? '查看结果' : '下一题'}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
