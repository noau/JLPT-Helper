import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Shuffle } from 'lucide-react'
import { loadAllVocab, loadReading } from '../data/loader'
import type { Level, ReadingItem, Token, Vocab } from '../types'
import { ACTIVE_LEVELS } from '../types'
import { useProgress } from '../store/progress'
import { posLabels } from '../lib/pos'
import { cx, isTypingTarget } from '../lib/ui'
import { Segmented } from '../components/ui/Chip'
import { PageHeader } from '../components/ui/Section'
import { LevelBadge } from '../components/ui/LevelBadge'
import { EmptyState, ErrorState, Loading } from '../components/ui/States'

const JAPANESE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u
const KANJI = /[\p{Script=Han}]/u

type KindFilter = 'all' | 'vocab' | 'grammar'

const KIND_OPTIONS: { value: KindFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'vocab', label: '词汇例句' },
  { value: 'grammar', label: '语法例句' },
]

const NAV_BUTTON =
  'flex h-9 w-9 items-center justify-center rounded-md border border-border text-fg-muted transition-colors hover:border-border-strong hover:text-fg'

function TokenSpan({
  token,
  showFurigana,
  active,
  onClick,
}: {
  token: Token
  showFurigana: boolean
  active: boolean
  onClick: () => void
}) {
  const content =
    showFurigana && token.r && KANJI.test(token.s) ? (
      <ruby>
        {token.s}
        <rt>{token.r}</rt>
      </ruby>
    ) : (
      token.s
    )
  if (!JAPANESE.test(token.s)) {
    return <span className="text-fg-secondary">{content}</span>
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        'jp rounded-sm px-0.5 transition-colors',
        active ? 'bg-accent-soft text-accent' : 'hover:bg-surface-sunken',
      )}
    >
      {content}
    </button>
  )
}

export function Reading() {
  const [params] = useSearchParams()
  const levelParam = params.get('level')
  const [level, setLevel] = useState<Level>(
    levelParam && ACTIVE_LEVELS.includes(levelParam as Level) ? (levelParam as Level) : 'N5',
  )
  const [kind, setKind] = useState<KindFilter>('all')
  const [items, setItems] = useState<ReadingItem[]>([])
  const [vocab, setVocab] = useState<Vocab[]>([])
  const [index, setIndex] = useState(0)
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const showFurigana = useProgress((state) => state.settings.showFurigana)
  const showZh = useProgress((state) => state.settings.showZh)

  const retry = () => {
    setLoading(true)
    setError('')
    Promise.all([loadReading(level), loadAllVocab()])
      .then(([reading, words]) => {
        setItems(reading)
        setVocab(words)
        setIndex(0)
        setSelectedIndex(null)
      })
      .catch((reason: unknown) => setError(String(reason)))
      .finally(() => setLoading(false))
  }

  useEffect(retry, [level])

  const filtered = useMemo(
    () => items.filter((item) => kind === 'all' || item.kind === kind),
    [items, kind],
  )

  useEffect(() => {
    setIndex(0)
    setSelectedIndex(null)
  }, [kind, level])

  const current = filtered[index]
  const vocabById = useMemo(() => new Map(vocab.map((word) => [word.id, word])), [vocab])
  const selected = selectedIndex === null ? undefined : current?.tokens[selectedIndex]
  const selectedVocab = selected?.v ? vocabById.get(selected.v) : undefined

  const move = useCallback(
    (delta: number) => {
      if (filtered.length === 0) return
      setIndex((value) => (value + delta + filtered.length) % filtered.length)
      setSelectedIndex(null)
    },
    [filtered.length],
  )

  const random = useCallback(() => {
    if (filtered.length === 0) return
    setIndex(Math.floor(Math.random() * filtered.length))
    setSelectedIndex(null)
  }, [filtered.length])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (isTypingTarget(event.target)) return
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        move(-1)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        move(1)
      } else if (event.key.toLowerCase() === 'r') {
        event.preventDefault()
        random()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [move, random])

  if (loading) return <Loading label="正在加载例句…" />
  if (error) return <ErrorState message={error} onRetry={retry} />

  return (
    <div>
      <PageHeader title="阅读" description="6,000+ 条例句 · 振假名、中文对照、点击查词" />

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border py-4">
        <div className="flex flex-wrap items-center gap-3">
          <Segmented
            label="级别"
            value={level}
            onChange={setLevel}
            options={ACTIVE_LEVELS.map((item) => ({ value: item, label: item }))}
          />
          <Segmented label="来源" value={kind} onChange={setKind} options={KIND_OPTIONS} />
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => move(-1)}
            className={NAV_BUTTON}
            aria-label="上一句"
          >
            <ArrowLeft size={16} />
          </button>
          <button type="button" onClick={random} className={NAV_BUTTON} aria-label="随机一句">
            <Shuffle size={16} />
          </button>
          <button
            type="button"
            onClick={() => move(1)}
            className={NAV_BUTTON}
            aria-label="下一句"
          >
            <ArrowRight size={16} />
          </button>
        </div>
      </div>

      {filtered.length === 0 || !current ? (
        <EmptyState title="这个筛选条件下没有例句" hint="换一个级别或来源试试。" />
      ) : (
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-8">
          <article className="border-t border-border py-6">
            <div className="flex flex-wrap items-center gap-2">
              <LevelBadge level={current.level} />
              <span className="text-xs text-fg-muted">
                {current.kind === 'grammar' ? '语法例句' : '词汇例句'}
              </span>
              <span className="jp text-xs text-fg-muted">{current.source}</span>
              <span className="ml-auto text-xs text-fg-muted">
                {index + 1} / {filtered.length}
              </span>
            </div>

            <p className="jp mt-5 text-xl leading-reading text-fg">
              {current.tokens.length > 0 ? (
                current.tokens.map((token, tokenIndex) => (
                  <TokenSpan
                    key={`${token.s}-${tokenIndex}`}
                    token={token}
                    showFurigana={showFurigana}
                    active={selectedIndex === tokenIndex}
                    onClick={() =>
                      setSelectedIndex(selectedIndex === tokenIndex ? null : tokenIndex)
                    }
                  />
                ))
              ) : (
                <span className="jp">{current.ja}</span>
              )}
            </p>

            <div className="mt-4 border-t border-border pt-4">
              {showZh ? (
                current.zh ? (
                  <p className="text-sm leading-body text-fg-secondary">{current.zh}</p>
                ) : (
                  <p className="text-sm leading-body text-fg-muted">
                    暂无中文翻译。
                    <span className="mt-1 block text-xs">{current.en}</span>
                  </p>
                )
              ) : (
                <p className="text-sm leading-body text-fg-muted">{current.en}</p>
              )}
            </div>
          </article>

          <div className="lg:sticky lg:top-14 lg:self-start">
            {selected ? (
              <div className="rounded-md border-l-2 border-accent bg-surface-sunken p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="jp text-lg font-medium text-fg">{selected.s}</div>
                    {selected.r && <div className="jp text-xs text-fg-muted">{selected.r}</div>}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {selected.lv && <LevelBadge level={selected.lv} />}
                    <span className="text-xs text-fg-muted">{selected.p}</span>
                  </div>
                </div>

                {selectedVocab ? (
                  <div className="mt-3">
                    <div className="text-sm text-fg">
                      {(selectedVocab.meanings_zh ?? selectedVocab.meanings).join('；')}
                    </div>
                    {selectedVocab.meanings_zh && (
                      <div className="mt-0.5 text-xs text-fg-muted">
                        {selectedVocab.meanings.join('；')}
                      </div>
                    )}
                    <div className="mt-2 text-xs text-fg-muted">
                      {posLabels(selectedVocab.pos).join(' · ')}
                    </div>
                    <Link
                      to={`/library/vocab/${selectedVocab.id}`}
                      className="mt-3 inline-block text-xs text-accent hover:underline"
                    >
                      查看词汇详情 →
                    </Link>
                  </div>
                ) : (
                  <div className="mt-3 text-sm text-fg-muted">
                    JLPT 词表未收录这个词。
                    {selected.d && (
                      <span className="ml-1">
                        辞书形：<span className="jp">{selected.d}</span>
                      </span>
                    )}
                    <div className="mt-2">
                      <Link
                        to={`/library?q=${encodeURIComponent(selected.d ?? selected.s)}`}
                        className="text-xs text-accent hover:underline"
                      >
                        在数据集中搜索 →
                      </Link>
                    </div>
                  </div>
                )}
                <div className="mt-3 text-xs text-fg-muted">词性：{selected.p}</div>
              </div>
            ) : (
              <p className="hidden py-6 text-xs text-fg-muted lg:block">
                点击例句中的词查看释义。
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
