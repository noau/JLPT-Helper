import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, PenLine, RefreshCw, RotateCcw } from 'lucide-react'
import { Rating } from 'ts-fsrs'
import { loadAllGrammar, loadAllVocab } from '../data/loader'
import type {
  Grammar,
  Level,
  Vocab,
  WritingAssessment,
  WritingDraft,
  WritingGrammarPrompt,
  WritingSession,
  WritingWordPrompt,
} from '../types'
import { ACTIVE_LEVELS } from '../types'
import { useProgress } from '../store/progress'
import { LevelBadge } from '../components/LevelBadge'
import { EmptyState, ErrorState, Loading } from '../components/States'
import { posLabels } from '../lib/pos'
import {
  ASSESSMENT_OPTIONS,
  assessmentLabel,
  countChars,
  grammarAppears,
  pickGrammars,
  pickOneGrammar,
  pickWord,
  toGrammarPrompt,
  toWordPrompt,
} from '../lib/writing'

type View = 'write' | 'assess' | 'done'

const TARGET_MIN = 80
const TARGET_MAX = 200
const LEVEL_ORDER: Record<Level, number> = { N5: 0, N4: 1, N3: 2, N2: 3, N1: 4 }

function WordPromptCard({
  word,
  view,
  onReroll,
}: {
  word: WritingWordPrompt
  view: View
  onReroll: () => void
}) {
  return (
    <section className="rounded-2xl border border-line bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] uppercase tracking-wide text-muted">本次单词</div>
          <div className="jp mt-1 text-2xl font-semibold">{word.word}</div>
          <div className="jp text-sm text-muted">{word.reading}</div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <LevelBadge level={word.level} />
          {view === 'write' && (
            <button
              type="button"
              onClick={onReroll}
              className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-xs text-muted hover:border-accent/40 hover:text-accent"
            >
              <RefreshCw size={13} />
              换一个
            </button>
          )}
        </div>
      </div>
      <div className="mt-3 text-sm">{(word.meanings_zh ?? word.meanings).join('；')}</div>
      {word.meanings_zh && (
        <div className="mt-0.5 text-xs text-muted">{word.meanings.join('；')}</div>
      )}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {posLabels(word.pos).map((label) => (
          <span key={label} className="rounded-full bg-paper px-2 py-0.5 text-[11px] text-muted">
            {label}
          </span>
        ))}
      </div>
    </section>
  )
}

function GrammarPromptCard({
  grammar,
  view,
  assessment,
  text,
  onAssess,
  onReroll,
}: {
  grammar: WritingGrammarPrompt
  view: View
  assessment?: WritingAssessment
  text: string
  onAssess: (value: WritingAssessment) => void
  onReroll: () => void
}) {
  const detected = view === 'assess' && grammarAppears(grammar.pattern, text)
  return (
    <div className="rounded-xl border border-line bg-card p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="jp text-base font-medium">{grammar.pattern}</div>
          {grammar.reading && <div className="jp text-xs text-muted">{grammar.reading}</div>}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {detected && (
            <span className="rounded-full bg-moss-soft px-2 py-0.5 text-[10px] text-moss">
              文中检测到
            </span>
          )}
          <LevelBadge level={grammar.level} />
        </div>
      </div>
      <div className="mt-1.5 text-sm text-ink/85">{grammar.meaning_zh ?? grammar.meaning}</div>
      {grammar.formation_zh && (
        <div className="jp mt-1 text-xs text-muted">接续：{grammar.formation_zh}</div>
      )}

      {view === 'write' && (
        <button
          type="button"
          onClick={onReroll}
          className="mt-2 inline-flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-[11px] text-muted hover:border-accent/40 hover:text-accent"
        >
          <RefreshCw size={12} />
          换一个
        </button>
      )}

      {view === 'assess' && (
        <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {ASSESSMENT_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => onAssess(option.value)}
              className={`rounded-lg border px-2 py-1.5 text-[11px] transition-colors ${
                assessment === option.value
                  ? option.activeClass
                  : 'border-line bg-paper text-muted hover:border-accent/30'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}

      {view === 'done' && assessment && (
        <div className="mt-2 text-xs text-muted">自评：{assessmentLabel(assessment)}</div>
      )}
    </div>
  )
}

function HistoryItem({ session }: { session: WritingSession }) {
  const correct = session.grammars.filter(
    (grammar) => session.assessments[grammar.id] === 'correct',
  ).length
  return (
    <details className="rounded-xl border border-line bg-card p-3.5">
      <summary className="cursor-pointer list-none">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span>{new Date(session.createdAt).toLocaleString('zh-CN')}</span>
          <span>
            {session.levels.join(' / ')} · 正确 {correct}/{session.grammars.length}
          </span>
        </div>
        <div className="mt-1 flex items-center gap-2">
          <span className="jp text-sm font-medium">{session.word.word}</span>
          <LevelBadge level={session.word.level} />
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {session.grammars.map((grammar) => (
            <span
              key={grammar.id}
              className="jp rounded-full bg-paper px-2 py-0.5 text-[11px] text-muted"
            >
              {grammar.pattern}
            </span>
          ))}
        </div>
      </summary>
      <div className="mt-3 border-t border-line pt-3">
        <p className="jp whitespace-pre-wrap text-sm leading-7">{session.text}</p>
        <div className="mt-3 space-y-1.5">
          {session.grammars.map((grammar) => {
            const value = session.assessments[grammar.id]
            return (
              <div key={grammar.id} className="flex items-center justify-between gap-2 text-xs">
                <span className="jp">{grammar.pattern}</span>
                <span className="text-muted">{value ? assessmentLabel(value) : '未评估'}</span>
              </div>
            )
          })}
        </div>
      </div>
    </details>
  )
}

export function Writing() {
  const [vocab, setVocab] = useState<Vocab[]>([])
  const [grammar, setGrammar] = useState<Grammar[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [levels, setLevels] = useState<Level[]>(['N5'])
  const [word, setWord] = useState<WritingWordPrompt | null>(null)
  const [grammars, setGrammars] = useState<WritingGrammarPrompt[]>([])
  const [text, setText] = useState('')
  const [view, setView] = useState<View>('write')
  const [assessments, setAssessments] = useState<Record<string, WritingAssessment>>({})
  const [warning, setWarning] = useState('')
  const [restoredDraft, setRestoredDraft] = useState(false)
  const [savedSummary, setSavedSummary] = useState<{
    correct: number
    total: number
    updated: number
  } | null>(null)
  const initialized = useRef(false)

  const draft = useProgress((state) => state.writingDraft)
  const history = useProgress((state) => state.writingHistory)
  const saveWritingDraft = useProgress((state) => state.saveWritingDraft)
  const saveWritingSession = useProgress((state) => state.saveWritingSession)
  const reviewGrammar = useProgress((state) => state.reviewGrammar)

  const retry = () => {
    setLoading(true)
    setError('')
    Promise.all([loadAllVocab(), loadAllGrammar()])
      .then(([words, points]) => {
        setVocab(words)
        setGrammar(points)
      })
      .catch((reason: unknown) => setError(String(reason)))
      .finally(() => setLoading(false))
  }

  useEffect(retry, [])

  const startSession = (nextLevels: Level[]) => {
    const nextWord = pickWord(vocab, nextLevels)
    const nextGrammars = pickGrammars(grammar, nextLevels, 5)
    if (!nextWord || nextGrammars.length < 5) {
      setWarning('当前级别范围没有足够的数据，请多选一个级别。')
      return
    }
    setLevels(nextLevels)
    setWord(toWordPrompt(nextWord))
    setGrammars(nextGrammars.map(toGrammarPrompt))
    setText('')
    setAssessments({})
    setView('write')
    setWarning('')
    setRestoredDraft(false)
    setSavedSummary(null)
  }

  useEffect(() => {
    if (loading || initialized.current) return
    if (!vocab.length || !grammar.length) return
    initialized.current = true
    const draftLevels: Level[] =
      draft?.levels?.filter((level) => ACTIVE_LEVELS.includes(level)) ?? []
    const nextLevels: Level[] = draftLevels.length > 0 ? draftLevels : ['N5']
    if (draft?.word && draft.grammars?.length) {
      setLevels(nextLevels)
      setWord(draft.word)
      setGrammars(draft.grammars)
      setText(draft.text ?? '')
      setRestoredDraft(true)
      return
    }
    startSession(nextLevels)
  }, [loading, vocab, grammar, draft])

  useEffect(() => {
    if (!word || grammars.length === 0 || view !== 'write') return
    const timer = window.setTimeout(() => {
      const next: WritingDraft = {
        levels,
        word,
        grammars,
        text,
        updatedAt: new Date().toISOString(),
      }
      saveWritingDraft(next)
    }, 600)
    return () => window.clearTimeout(timer)
  }, [levels, word, grammars, text, view, saveWritingDraft])

  const charCount = useMemo(() => countChars(text), [text])
  const canSubmit = charCount >= 10
  const allAssessed = grammars.every((item) => Boolean(assessments[item.id]))
  const assessedCount = grammars.filter((item) => assessments[item.id]).length
  const lengthHint =
    charCount < TARGET_MIN
      ? `还差 ${TARGET_MIN - charCount} 字到建议长度`
      : charCount > TARGET_MAX
        ? `超出建议长度 ${charCount - TARGET_MAX} 字`
        : '已达到建议长度'

  const toggleLevel = (level: Level) => {
    if (view !== 'write') return
    const has = levels.includes(level)
    if (has && levels.length === 1) {
      setWarning('至少保留一个级别。')
      return
    }
    if (text.trim() && !window.confirm('切换级别会清空当前短文，确定吗？')) return
    const nextLevels = has
      ? levels.filter((item) => item !== level)
      : [...levels, level].sort((a, b) => LEVEL_ORDER[a] - LEVEL_ORDER[b])
    startSession(nextLevels)
  }

  const rerollWord = () => {
    if (view !== 'write' || !word) return
    if (text.trim() && !window.confirm('更换单词会清空当前短文，确定吗？')) return
    const next = pickWord(vocab, levels, word.id)
    if (!next) return
    setWord(toWordPrompt(next))
    setText('')
    setAssessments({})
    setView('write')
    setWarning('')
    setRestoredDraft(false)
    setSavedSummary(null)
  }

  const rerollAllGrammars = () => {
    if (view !== 'write') return
    if (text.trim() && !window.confirm('更换语法会清空当前短文，确定吗？')) return
    const next = pickGrammars(
      grammar,
      levels,
      5,
      grammars.map((item) => item.id),
    )
    if (next.length < 5) return
    setGrammars(next.map(toGrammarPrompt))
    setText('')
    setAssessments({})
    setView('write')
    setWarning('')
    setRestoredDraft(false)
    setSavedSummary(null)
  }

  const rerollOneGrammar = (id: string) => {
    if (view !== 'write') return
    if (text.trim() && !window.confirm('更换这条语法会清空当前短文，确定吗？')) return
    const next = pickOneGrammar(
      grammar,
      levels,
      grammars.map((item) => item.id),
    )
    if (!next) return
    setGrammars((current) =>
      current.map((item) => (item.id === id ? toGrammarPrompt(next) : item)),
    )
    setText('')
    setAssessments({})
    setView('write')
    setWarning('')
    setRestoredDraft(false)
    setSavedSummary(null)
  }

  const submit = () => {
    if (view !== 'write' || !word) return
    if (!canSubmit) {
      setWarning('至少写一句完整的句子再提交。')
      return
    }
    setWarning('')
    setAssessments({})
    setView('assess')
    const next: WritingDraft = {
      levels,
      word,
      grammars,
      text,
      updatedAt: new Date().toISOString(),
    }
    saveWritingDraft(next)
  }

  const setAssessment = (grammarId: string, value: WritingAssessment) => {
    setAssessments((current) => ({ ...current, [grammarId]: value }))
  }

  const backToWrite = () => {
    setAssessments({})
    setView('write')
    setWarning('')
  }

  const saveSession = () => {
    if (!word || !allAssessed) return
    const now = new Date().toISOString()
    const id =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`
    const session: WritingSession = {
      id,
      createdAt: now,
      levels,
      word,
      grammars,
      text,
      assessments,
      completedAt: now,
    }
    saveWritingSession(session)

    let updated = 0
    for (const item of grammars) {
      const assessment = assessments[item.id]
      if (assessment === 'correct') {
        reviewGrammar(item.id, Rating.Good)
        updated += 1
      } else if (assessment === 'wrong' || assessment === 'unused') {
        reviewGrammar(item.id, Rating.Again)
        updated += 1
      }
    }

    const correct = grammars.filter(
      (item) => assessments[item.id] === 'correct',
    ).length
    setSavedSummary({ correct, total: grammars.length, updated })
    setView('done')
  }

  if (loading) return <Loading label="正在加载写作数据…" />
  if (error) return <ErrorState message={error} onRetry={retry} />
  if (!word || grammars.length < 5) {
    return (
      <EmptyState
        title="当前范围没有足够的数据"
        hint="请多选一个级别，或先运行 npm run data 生成数据。"
      />
    )
  }

  return (
    <div className="space-y-5">
      <header>
        <div className="flex items-center gap-2">
          <PenLine size={20} className="text-accent" />
          <h1 className="text-xl font-semibold">写作练习</h1>
        </div>
        <p className="mt-1 text-sm text-muted">
          随机单词 + 5 个语法，写一段 {TARGET_MIN}–{TARGET_MAX} 字的小短文。
        </p>

        <div className="mt-3 rounded-xl border border-line bg-card p-3">
          <div className="text-[11px] text-muted">训练范围（至少选一个）</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {ACTIVE_LEVELS.map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => toggleLevel(level)}
                disabled={view !== 'write'}
                className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${
                  levels.includes(level)
                    ? 'border-accent bg-accent text-card'
                    : 'border-line bg-card text-muted hover:border-accent/40'
                } ${view !== 'write' ? 'opacity-60' : ''}`}
              >
                {level}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[11px] leading-5 text-muted">
            单词和 5 个语法都从所选范围中抽取，语法不要求和单词同级。
          </p>
        </div>
      </header>

      {restoredDraft && view === 'write' && (
        <div className="rounded-lg bg-sand px-3 py-2 text-xs text-sand-ink">
          已恢复上次草稿。
        </div>
      )}

      {warning && (
        <div className="rounded-lg bg-accent-soft px-3 py-2 text-xs text-accent">{warning}</div>
      )}

      {view !== 'done' && <WordPromptCard word={word} view={view} onReroll={rerollWord} />}

      {view === 'assess' && (
        <section className="rounded-2xl border border-line bg-card p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">你的短文</h2>
            <span className="text-xs text-muted">{charCount} 字</span>
          </div>
          <p className="jp mt-3 whitespace-pre-wrap text-sm leading-8">{text}</p>
        </section>
      )}

      {view !== 'done' && (
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold">本次语法</h2>
            <p className="text-xs text-muted">必须全部用进短文。</p>
          </div>
          {view === 'write' && (
            <button
              type="button"
              onClick={rerollAllGrammars}
              className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-xs text-muted hover:border-accent/40 hover:text-accent"
            >
              <RefreshCw size={13} />
              全部重抽
            </button>
          )}
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {grammars.map((item) => (
            <GrammarPromptCard
              key={item.id}
              grammar={item}
              view={view}
              assessment={assessments[item.id]}
              text={text}
              onAssess={(value) => setAssessment(item.id, value)}
              onReroll={() => rerollOneGrammar(item.id)}
            />
          ))}
        </div>
      </section>
      )}

      {view === 'write' && (
        <section className="rounded-2xl border border-line bg-card p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">小短文</h2>
            <span className="text-xs text-muted">{charCount} 字</span>
          </div>
          <textarea
            value={text}
            onChange={(event) => {
              setText(event.target.value)
              if (warning) setWarning('')
            }}
            placeholder="用抽到的单词和 5 个语法写一段小短文…"
            className="jp mt-3 min-h-[260px] w-full resize-y rounded-xl border border-line bg-paper p-4 text-base leading-8 outline-none focus:border-accent/60"
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className={charCount >= TARGET_MIN && charCount <= TARGET_MAX ? 'text-moss' : 'text-muted'}>
              {lengthHint}
            </span>
            <span className="text-muted">
              建议 {TARGET_MIN}–{TARGET_MAX} 字
            </span>
          </div>
          <button
            type="button"
            onClick={submit}
            disabled={!canSubmit}
            className={`mt-4 w-full rounded-xl px-4 py-2.5 text-sm ${
              canSubmit ? 'bg-accent text-card' : 'cursor-not-allowed bg-line text-muted'
            }`}
          >
            提交并自评
          </button>
        </section>
      )}

      {view === 'assess' && (
        <>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">检查语法使用</h2>
            <span className="text-xs text-muted">
              {assessedCount} / {grammars.length} 已自评
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={backToWrite}
              className="rounded-xl border border-line px-4 py-2 text-sm text-muted"
            >
              返回修改
            </button>
            <button
              type="button"
              onClick={saveSession}
              disabled={!allAssessed}
              className={`rounded-xl px-4 py-2 text-sm ${
                allAssessed ? 'bg-accent text-card' : 'cursor-not-allowed bg-line text-muted'
              }`}
            >
              保存并完成
            </button>
          </div>
        </>
      )}

      {view === 'done' && savedSummary && (
        <section className="rounded-2xl border border-line bg-card p-8 text-center">
          <CheckCircle2 className="mx-auto text-moss" size={34} />
          <div className="mt-3 text-xs text-muted">本次完成</div>
          <div className="mt-1 text-3xl font-semibold">
            {savedSummary.correct}
            <span className="text-base font-normal text-muted"> / {savedSummary.total}</span>
          </div>
          <p className="mt-2 text-sm text-muted">
            语法使用正确。{savedSummary.updated > 0 ? `${savedSummary.updated} 个语法点已更新复习进度。` : '自评已保存。'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => startSession(levels)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-sm text-card"
            >
              <RotateCcw size={16} />
              再写一篇
            </button>
            <button
              type="button"
              onClick={() =>
                document.getElementById('writing-history')?.scrollIntoView({ behavior: 'smooth' })
              }
              className="rounded-xl border border-line px-4 py-2 text-sm text-muted"
            >
              查看历史
            </button>
            <Link to="/grammar" className="rounded-xl border border-line px-4 py-2 text-sm text-muted">
              返回语法
            </Link>
          </div>
        </section>
      )}

      <section id="writing-history" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">历史记录</h2>
          <span className="text-xs text-muted">
            共 {history.length} 条{history.length > 10 ? ' · 仅显示最近 10 条' : ''}
          </span>
        </div>
        {history.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line bg-card/60 px-4 py-6 text-center text-xs text-muted">
            还没有写作记录。完成一次写作后会出现在这里。
          </p>
        ) : (
          history.slice(0, 10).map((session) => <HistoryItem key={session.id} session={session} />)
        )}
      </section>

      <p className="text-xs leading-6 text-muted">
        写作草稿和历史只保存在本机浏览器。iOS 长期不用可能清理站点数据，建议在「我的」页定期导出。
      </p>
    </div>
  )
}
