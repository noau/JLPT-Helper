import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, RotateCcw } from 'lucide-react'
import { Rating } from 'ts-fsrs'
import { loadAllQuizzes } from '../data/loader'
import type { Level, QuizItem } from '../types'
import { ACTIVE_LEVELS } from '../types'
import { useProgress } from '../store/progress'
import { LevelBadge } from '../components/LevelBadge'
import { EmptyState, ErrorState, Loading } from '../components/States'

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

  const choose = (option: string) => {
    if (selected || !current) return
    const correct = option === current.answer
    setSelected(option)
    if (correct) setScore((value) => value + 1)
    if (!reviewedIds.has(current.grammar_id)) {
      reviewGrammar(current.grammar_id, correct ? Rating.Good : Rating.Again)
      setReviewedIds((value) => new Set(value).add(current.grammar_id))
      setProgressNote(
        correct
          ? '已更新这个语法点的复习卡。'
          : '答错了，已标记为学习中，稍后会再出现。',
      )
    } else {
      setProgressNote('这个语法点本次已经记录过，不重复更新。')
    }
  }

  const next = () => {
    if (!selected) return
    if (index + 1 >= items.length) {
      setFinished(true)
      return
    }
    setIndex((value) => value + 1)
    setSelected(null)
  }

  if (loading) return <Loading label="正在准备练习题…" />
  if (error) return <ErrorState message={error} onRetry={retry} />

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <Link to="/grammar" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
          <ArrowLeft size={16} />
          返回语法
        </Link>
        <div className="flex gap-1.5">
          {ACTIVE_LEVELS.map((level) => (
            <button
              key={level}
              onClick={() => setSearchParams(level === selectedLevel ? {} : { level })}
              className={`rounded-full border px-2.5 py-1 text-xs ${
                selectedLevel === level ? 'border-accent bg-accent text-card' : 'border-line text-muted'
              }`}
            >
              {level}
            </button>
          ))}
        </div>
      </div>

      {finished ? (
        <div className="rounded-2xl border border-line bg-card p-8 text-center">
          <div className="text-xs text-muted">本组完成</div>
          <div className="mt-2 text-3xl font-semibold">
            {score}
            <span className="text-base font-normal text-muted"> / {items.length}</span>
          </div>
          <p className="mt-2 text-sm text-muted">
            {score === items.length ? '全对，继续保持。' : '错题可以回到语法详情再复习一次。'}
          </p>
          {reviewedIds.size > 0 && (
            <p className="mt-1 text-xs text-muted">本次已更新 {reviewedIds.size} 个语法点的复习进度。</p>
          )}
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              onClick={() => start(pool)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-sm text-card"
            >
              <RotateCcw size={16} />
              再来一组
            </button>
            <Link to="/grammar" className="rounded-xl border border-line px-4 py-2 text-sm text-muted">
              返回语法
            </Link>
          </div>
        </div>
      ) : !current ? (
        <EmptyState title="暂时没有练习题" hint="运行 python scripts/build_quizzes.py 生成练习题。" />
      ) : (
        <>
          <div>
            <div className="flex items-center justify-between text-xs text-muted">
              <span>
                {index + 1} / {items.length}
              </span>
              <span>{current.type === 'meaning' ? '看释义选语法' : '句型填空'}</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
              <div
                className="h-full rounded-full bg-accent transition-all"
                style={{ width: `${((index + (selected ? 1 : 0)) / items.length) * 100}%` }}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-card p-5">
            <div className="flex items-center justify-between">
              <LevelBadge level={current.level} />
              <span className="text-xs text-muted">{current.type === 'meaning' ? '中文释义' : '选出正确的语法'}</span>
            </div>

            <div className="mt-4">
              {current.type === 'blank' ? (
                <div className="jp text-lg leading-loose">
                  {current.prompt.split('____').map((part, partIndex, array) => (
                    <span key={`${part}-${partIndex}`}>
                      {part}
                      {partIndex < array.length - 1 && (
                        <span className="mx-1 inline-block min-w-16 border-b-2 border-accent/60 align-middle" />
                      )}
                    </span>
                  ))}
                </div>
              ) : (
                <div className="text-lg font-medium leading-8">{current.prompt}</div>
              )}
            </div>
          </div>

          <div className="space-y-2">
            {current.options.map((option) => {
              const isAnswer = option === current.answer
              const isPicked = option === selected
              let style = 'border-line bg-card hover:border-accent/40'
              if (selected) {
                if (isAnswer) style = 'border-moss bg-moss-soft text-moss'
                else if (isPicked) style = 'border-accent bg-accent-soft text-accent'
                else style = 'border-line bg-card text-muted'
              }
              return (
                <button
                  key={option}
                  onClick={() => choose(option)}
                  disabled={Boolean(selected)}
                  className={`jp block w-full rounded-xl border px-4 py-3 text-left text-base transition-colors ${style}`}
                >
                  {option}
                </button>
              )
            })}
          </div>

          {selected && (
            <div className="rounded-2xl border border-line bg-card p-5">
              <div className="flex items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-xs ${selected === current.answer ? 'bg-moss-soft text-moss' : 'bg-accent-soft text-accent'}`}>
                  {selected === current.answer ? '回答正确' : '回答错误'}
                </span>
                <span className="jp text-sm font-medium">{current.explanation.pattern}</span>
              </div>
              <p className="mt-2 text-sm">{current.explanation.meaning_zh ?? current.explanation.meaning}</p>
              {current.explanation.meaning_zh && (
                <p className="mt-0.5 text-xs text-muted">{current.explanation.meaning}</p>
              )}
              {current.explanation.formation_zh && (
                <p className="jp mt-2 text-xs text-muted">接续：{current.explanation.formation_zh}</p>
              )}
              {current.example && (
                <div className="mt-3 border-t border-line pt-3">
                  <div className="jp text-sm leading-7">{current.example}</div>
                  {current.example_zh && <div className="mt-1 text-xs text-muted">{current.example_zh}</div>}
                </div>
              )}
              {(current.explanation.notes_zh ?? current.explanation.notes) && (
                <p className="mt-3 text-xs leading-6 text-muted">
                  {current.explanation.notes_zh ?? current.explanation.notes}
                </p>
              )}
              {progressNote && (
                <div className="mt-3 flex items-center gap-1.5 text-xs text-moss">
                  <CheckCircle2 size={14} />
                  {progressNote}
                </div>
              )}
              <Link
                to={`/grammar/${current.grammar_id}`}
                className="mt-2 inline-block text-xs text-accent hover:underline"
              >
                查看语法详情 →
              </Link>
              <button
                onClick={next}
                className="mt-4 w-full rounded-xl bg-accent px-4 py-2.5 text-sm text-card"
              >
                {index + 1 >= items.length ? '查看结果' : '下一题'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
