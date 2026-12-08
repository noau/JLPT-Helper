import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Lock, LockOpen, RefreshCw, RotateCcw } from 'lucide-react'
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
import { cx } from '../lib/ui'
import { Button, buttonClass } from '../components/ui/Button'
import { Chip } from '../components/ui/Chip'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { ProgressBar } from '../components/ui/ProgressBar'
import { PageHeader, Section } from '../components/ui/Section'
import { LevelBadge } from '../components/ui/LevelBadge'
import { EmptyState, ErrorState, Loading, Notice } from '../components/ui/States'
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
const STEPS: { key: View; label: string }[] = [
  { key: 'write', label: '写' },
  { key: 'assess', label: '自评' },
  { key: 'done', label: '完成' },
]

interface PendingConfirm {
  title: string
  description: string
  action: () => void
}

function StepIndicator({ view }: { view: View }) {
  return (
    <ol className="flex items-center gap-2 text-xs">
      {STEPS.map((step, stepIndex) => (
        <li key={step.key} className="flex items-center gap-2">
          <span
            className={cx(
              'flex h-6 w-6 items-center justify-center rounded-pill border',
              view === step.key
                ? 'border-accent-solid bg-accent-solid text-accent-contrast'
                : 'border-border text-fg-muted',
            )}
          >
            {stepIndex + 1}
          </span>
          <span className={view === step.key ? 'font-medium text-fg' : 'text-fg-muted'}>
            {step.label}
          </span>
          {stepIndex < STEPS.length - 1 && <span className="h-px w-4 bg-border" />}
        </li>
      ))}
    </ol>
  )
}

function WordPrompt({
  word,
  canReroll,
  locked,
  onReroll,
}: {
  word: WritingWordPrompt
  canReroll: boolean
  locked: boolean
  onReroll: () => void
}) {
  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="jp text-2xl font-semibold text-fg">{word.word}</div>
          <div className="jp text-sm text-fg-muted">{word.reading}</div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <LevelBadge level={word.level} />
          {canReroll && (
            <Button
              variant="secondary"
              size="sm"
              icon={<RefreshCw size={13} />}
              disabled={locked}
              onClick={onReroll}
            >
              换一个
            </Button>
          )}
        </div>
      </div>
      <div className="mt-3 text-sm text-fg">{(word.meanings_zh ?? word.meanings).join('；')}</div>
      {word.meanings_zh && (
        <div className="mt-0.5 text-xs text-fg-muted">{word.meanings.join('；')}</div>
      )}
      <div className="mt-2 text-xs text-fg-muted">{posLabels(word.pos).join(' · ')}</div>
    </div>
  )
}

function GrammarPromptRow({
  grammar,
  view,
  assessment,
  text,
  locked,
  onAssess,
  onReroll,
}: {
  grammar: WritingGrammarPrompt
  view: Exclude<View, 'done'>
  assessment?: WritingAssessment
  text: string
  locked: boolean
  onAssess: (value: WritingAssessment) => void
  onReroll: () => void
}) {
  const detected = view === 'assess' && grammarAppears(grammar.pattern, text)
  return (
    <div className="py-3 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="jp text-base font-medium text-fg">{grammar.pattern}</div>
          {grammar.reading && <div className="jp text-xs text-fg-muted">{grammar.reading}</div>}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {detected && (
            <span className="rounded-pill bg-success-soft px-2 py-0.5 text-xs leading-4 text-success">
              文中检测到
            </span>
          )}
          <LevelBadge level={grammar.level} />
        </div>
      </div>
      <div className="mt-1 text-sm text-fg-secondary">{grammar.meaning_zh ?? grammar.meaning}</div>
      {grammar.formation_zh && (
        <div className="jp mt-1 text-xs text-fg-muted">接续：{grammar.formation_zh}</div>
      )}

      {view === 'write' && (
        <Button
          variant="ghost"
          size="sm"
          icon={<RefreshCw size={12} />}
          disabled={locked}
          onClick={onReroll}
          className="-ml-3 mt-1"
        >
          换一个
        </Button>
      )}

      {view === 'assess' && (
        <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {ASSESSMENT_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => onAssess(option.value)}
              aria-pressed={assessment === option.value}
              className={cx(
                'rounded-md border px-2 py-1.5 text-xs transition-colors',
                assessment === option.value
                  ? option.activeClass
                  : 'border-border bg-surface text-fg-muted hover:border-border-strong hover:text-fg',
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function HistoryItem({ session }: { session: WritingSession }) {
  const correct = session.grammars.filter(
    (grammar) => session.assessments[grammar.id] === 'correct',
  ).length
  return (
    <details className="py-3">
      <summary className="cursor-pointer list-none">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-fg-muted">
          <span>{new Date(session.createdAt).toLocaleString('zh-CN')}</span>
          <span>
            {session.levels.join(' / ')} · 正确 {correct}/{session.grammars.length}
          </span>
        </div>
        <div className="mt-1 flex items-center gap-2">
          <span className="jp text-sm font-medium text-fg">{session.word.word}</span>
          <LevelBadge level={session.word.level} />
        </div>
        <div className="jp mt-1.5 text-xs text-fg-muted">
          {session.grammars.map((grammar) => grammar.pattern).join(' · ')}
        </div>
      </summary>
      <div className="mt-3 space-y-3">
        <p className="jp whitespace-pre-wrap text-sm leading-body text-fg">{session.text}</p>
        <div className="space-y-1.5">
          {session.grammars.map((grammar) => {
            const value = session.assessments[grammar.id]
            return (
              <div key={grammar.id} className="flex items-center justify-between gap-2 text-xs">
                <span className="jp text-fg">{grammar.pattern}</span>
                <span className="text-fg-muted">{value ? assessmentLabel(value) : '未评估'}</span>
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
  const [locked, setLocked] = useState(false)
  const [view, setView] = useState<View>('write')
  const [assessments, setAssessments] = useState<Record<string, WritingAssessment>>({})
  const [warning, setWarning] = useState('')
  const [restoredDraft, setRestoredDraft] = useState(false)
  const [savedSummary, setSavedSummary] = useState<{
    correct: number
    total: number
    updated: number
  } | null>(null)
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null)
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
    setLocked(false)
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
      setLocked(Boolean(draft.locked))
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
        locked,
        updatedAt: new Date().toISOString(),
      }
      saveWritingDraft(next)
    }, 600)
    return () => window.clearTimeout(timer)
  }, [levels, word, grammars, text, locked, view, saveWritingDraft])

  const charCount = useMemo(() => countChars(text), [text])
  const canSubmit = charCount >= 10
  const allAssessed = grammars.every((item) => Boolean(assessments[item.id]))
  const assessedCount = grammars.filter((item) => assessments[item.id]).length
  const inRange = charCount >= TARGET_MIN && charCount <= TARGET_MAX
  const lengthHint =
    charCount < TARGET_MIN
      ? `还差 ${TARGET_MIN - charCount} 字到建议长度`
      : charCount > TARGET_MAX
        ? `超出建议长度 ${charCount - TARGET_MAX} 字`
        : '已达到建议长度'

  // 有内容时先确认，避免误触清空短文。
  const confirmThen = (title: string, description: string, action: () => void) => {
    if (text.trim()) {
      setPendingConfirm({ title, description, action })
      return
    }
    action()
  }

  const toggleLevel = (level: Level) => {
    if (view !== 'write' || locked) return
    const has = levels.includes(level)
    if (has && levels.length === 1) {
      setWarning('至少保留一个级别。')
      return
    }
    const nextLevels = has
      ? levels.filter((item) => item !== level)
      : [...levels, level].sort((a, b) => LEVEL_ORDER[a] - LEVEL_ORDER[b])
    confirmThen('切换训练范围', '切换级别会清空当前短文。', () => startSession(nextLevels))
  }

  const rerollWord = () => {
    if (view !== 'write' || locked || !word) return
    confirmThen('更换单词', '更换单词会清空当前短文。', () => {
      const next = pickWord(vocab, levels, word.id)
      if (!next) return
      setWord(toWordPrompt(next))
      setText('')
      setAssessments({})
      setView('write')
      setWarning('')
      setRestoredDraft(false)
      setSavedSummary(null)
    })
  }

  const rerollAllGrammars = () => {
    if (view !== 'write' || locked) return
    confirmThen('更换全部语法', '更换语法会清空当前短文。', () => {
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
    })
  }

  const rerollOneGrammar = (id: string) => {
    if (view !== 'write' || locked) return
    confirmThen('更换这条语法', '更换这条语法会清空当前短文。', () => {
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
    })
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
      locked,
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

    const correct = grammars.filter((item) => assessments[item.id] === 'correct').length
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
    <div>
      <PageHeader
        title="写作"
        description={`随机单词 + 5 个语法，写一段 ${TARGET_MIN}–${TARGET_MAX} 字的小短文。`}
        actions={<StepIndicator view={view} />}
      />

      {restoredDraft && view === 'write' && (
        <Notice tone="warning" className="mb-3">
          已恢复上次草稿。
        </Notice>
      )}
      {warning && (
        <Notice tone="accent" className="mb-3">
          {warning}
        </Notice>
      )}

      <div className="lg:grid lg:grid-cols-[26rem_minmax(0,1fr)] lg:gap-6">
        {/* 宽屏下左侧提示区独立滚动，右侧输入框保持可见。 */}
        <div className="divide-y divide-border border-t border-border lg:sticky lg:top-14 lg:max-h-[calc(100dvh-3.5rem)] lg:self-start lg:overflow-y-auto lg:overscroll-contain lg:border-t-0 lg:border-r lg:border-border lg:pr-6">
          <Section
            title="训练范围"
            action={
              <Button
                variant="secondary"
                size="sm"
                icon={locked ? <Lock size={13} /> : <LockOpen size={13} />}
                aria-pressed={locked}
                disabled={view !== 'write'}
                onClick={() => setLocked((current) => !current)}
              >
                {locked ? '已锁定' : '锁定题目'}
              </Button>
            }
          >
            <div className="flex flex-wrap gap-2">
              {ACTIVE_LEVELS.map((level) => (
                <Chip
                  key={level}
                  active={levels.includes(level)}
                  disabled={view !== 'write' || locked}
                  onClick={() => toggleLevel(level)}
                >
                  {level}
                </Chip>
              ))}
            </div>
            <p className="mt-2 text-xs leading-body text-fg-muted">
              {locked
                ? '题目已锁定，解锁后才能重新抽取或切换级别。'
                : '单词和 5 个语法都从所选范围中抽取，语法不要求和单词同级。'}
            </p>
          </Section>

          {view !== 'done' && (
            <Section title="本次单词">
              <WordPrompt
                word={word}
                canReroll={view === 'write'}
                locked={locked}
                onReroll={rerollWord}
              />
            </Section>
          )}

          {view !== 'done' && (
            <Section
              title="本次语法"
              action={
                view === 'write' ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<RefreshCw size={13} />}
                    disabled={locked}
                    onClick={rerollAllGrammars}
                  >
                    全部重抽
                  </Button>
                ) : (
                  <span className="text-xs text-fg-muted">必须全部用进短文</span>
                )
              }
            >
              <div className="divide-y divide-border">
                {grammars.map((item) => (
                  <GrammarPromptRow
                    key={item.id}
                    grammar={item}
                    view={view}
                    assessment={assessments[item.id]}
                    text={text}
                    locked={locked}
                    onAssess={(value) => setAssessment(item.id, value)}
                    onReroll={() => rerollOneGrammar(item.id)}
                  />
                ))}
              </div>
            </Section>
          )}
        </div>

        <div className="divide-y divide-border border-t border-border lg:border-t-0">
          {view === 'write' && (
            <Section title="小短文" action={<span className="text-xs text-fg-muted">{charCount} 字</span>}>
              <textarea
                value={text}
                onChange={(event) => {
                  setText(event.target.value)
                  if (warning) setWarning('')
                }}
                placeholder="用抽到的单词和 5 个语法写一段小短文…"
                className="jp min-h-64 w-full resize-y rounded-md border border-border bg-surface p-4 text-base leading-body text-fg placeholder:text-fg-faint"
              />
              <ProgressBar
                className="mt-3"
                value={charCount}
                max={TARGET_MAX}
                tone={inRange ? 'success' : 'accent'}
                label={
                  <>
                    <span className={inRange ? 'text-success' : undefined}>{lengthHint}</span>
                    <span>
                      建议 {TARGET_MIN}–{TARGET_MAX} 字
                    </span>
                  </>
                }
              />
              <Button fullWidth className="mt-4" disabled={!canSubmit} onClick={submit}>
                提交并自评
              </Button>
            </Section>
          )}

          {view === 'assess' && (
            <>
              <Section
                title="你的短文"
                action={<span className="text-xs text-fg-muted">{charCount} 字</span>}
              >
                <p className="jp whitespace-pre-wrap text-sm leading-body text-fg">{text}</p>
              </Section>

              <Section
                title="检查语法使用"
                action={
                  <span className="text-xs text-fg-muted">
                    {assessedCount} / {grammars.length} 已自评
                  </span>
                }
              >
                <p className="text-sm text-fg-muted">逐条标记每个语法在短文中的使用情况。</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={backToWrite}>
                    返回修改
                  </Button>
                  <Button disabled={!allAssessed} onClick={saveSession}>
                    保存并完成
                  </Button>
                </div>
              </Section>
            </>
          )}

          {view === 'done' && savedSummary && (
            <Section>
              <div className="py-8 text-center">
                <CheckCircle2 className="mx-auto text-success" size={34} />
                <p className="mt-3 text-xs text-fg-muted">本次完成</p>
                <p className="mt-1 text-3xl font-semibold text-fg">
                  {savedSummary.correct}
                  <span className="text-base font-normal text-fg-muted">
                    {' '}
                    / {savedSummary.total}
                  </span>
                </p>
                <p className="mt-2 text-sm text-fg-muted">
                  语法使用正确。
                  {savedSummary.updated > 0
                    ? `${savedSummary.updated} 个语法点已更新复习进度。`
                    : '自评已保存。'}
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <Button icon={<RotateCcw size={16} />} onClick={() => startSession(levels)}>
                    再写一篇
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() =>
                      document
                        .getElementById('writing-history')
                        ?.scrollIntoView({ behavior: 'smooth' })
                    }
                  >
                    查看历史
                  </Button>
                  <Link to="/grammar" className={buttonClass('secondary')}>
                    返回语法
                  </Link>
                </div>
              </div>
            </Section>
          )}
        </div>
      </div>

      <div className="divide-y divide-border border-t border-border">
        <Section
          title="历史记录"
          action={
            <span className="text-xs text-fg-muted">
              共 {history.length} 条{history.length > 10 ? ' · 仅显示最近 10 条' : ''}
            </span>
          }
        >
          <div id="writing-history">
            {history.length === 0 ? (
              <p className="py-6 text-center text-xs text-fg-muted">
                还没有写作记录。完成一次写作后会出现在这里。
              </p>
            ) : (
              <div className="divide-y divide-border">
                {history.slice(0, 10).map((session) => (
                  <HistoryItem key={session.id} session={session} />
                ))}
              </div>
            )}
          </div>
        </Section>
      </div>

      <p className="pb-6 text-xs leading-body text-fg-muted">
        写作草稿和历史只保存在本机浏览器。iOS 长期不用可能清理站点数据，建议在「我的」页定期导出。
      </p>

      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title ?? ''}
        description={pendingConfirm?.description}
        confirmLabel="确定"
        onConfirm={() => {
          pendingConfirm?.action()
          setPendingConfirm(null)
        }}
        onCancel={() => setPendingConfirm(null)}
      />
    </div>
  )
}
