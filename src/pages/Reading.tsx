import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Shuffle } from 'lucide-react'
import { loadAllVocab, loadReading } from '../data/loader'
import type { Level, ReadingItem, Token, Vocab } from '../types'
import { ACTIVE_LEVELS } from '../types'
import { useProgress } from '../store/progress'
import { posLabels } from '../lib/pos'
import { LevelBadge } from '../components/LevelBadge'
import { EmptyState, ErrorState, Loading } from '../components/States'

const JAPANESE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u
const KANJI = /[\p{Script=Han}]/u

function chipClass(active: boolean) {
  return [
    'rounded-full border px-3 py-1.5 text-xs transition-colors',
    active ? 'border-accent bg-accent text-card' : 'border-line bg-card text-muted hover:border-accent/40 hover:text-ink',
  ].join(' ')
}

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
    return <span className="text-ink/80">{content}</span>
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className={`jp rounded px-0.5 transition-colors ${
        active ? 'bg-accent-soft text-accent' : 'hover:bg-paper'
      }`}
    >
      {content}
    </button>
  )
}

export function Reading() {
  const [level, setLevel] = useState<Level>('N5')
  const [kind, setKind] = useState<'all' | 'vocab' | 'grammar'>('all')
  const [items, setItems] = useState<ReadingItem[]>([])
  const [vocab, setVocab] = useState<Vocab[]>([])
  const [index, setIndex] = useState(0)
  const [selected, setSelected] = useState<Token | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const showFurigana = useProgress((state) => state.settings.showFurigana)
  const showZh = useProgress((state) => state.settings.showZh)
  const setSetting = useProgress((state) => state.setSetting)

  const retry = () => {
    setLoading(true)
    setError('')
    Promise.all([loadReading(level), loadAllVocab()])
      .then(([reading, words]) => {
        setItems(reading)
        setVocab(words)
        setIndex(0)
        setSelected(null)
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
    setSelected(null)
  }, [kind, level])

  const current = filtered[index]
  const vocabById = useMemo(() => new Map(vocab.map((word) => [word.id, word])), [vocab])
  const selectedVocab = selected?.v ? vocabById.get(selected.v) : undefined

  const move = (delta: number) => {
    if (filtered.length === 0) return
    setIndex((value) => (value + delta + filtered.length) % filtered.length)
    setSelected(null)
  }

  const random = () => {
    if (filtered.length === 0) return
    setIndex(Math.floor(Math.random() * filtered.length))
    setSelected(null)
  }

  if (loading) return <Loading label="正在加载例句…" />
  if (error) return <ErrorState message={error} onRetry={retry} />

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-xl font-semibold">阅读</h1>
        <p className="mt-1 text-sm text-muted">6,000+ 条例句 · 振假名、中文对照、点击查词</p>
      </header>

      <div className="rounded-2xl border border-line bg-card p-3">
        <div className="flex flex-wrap gap-2">
          {ACTIVE_LEVELS.map((item) => (
            <button key={item} onClick={() => setLevel(item)} className={chipClass(level === item)}>
              {item}
            </button>
          ))}
          <span className="mx-1 w-px self-stretch bg-line" />
          {(['all', 'vocab', 'grammar'] as const).map((item) => (
            <button key={item} onClick={() => setKind(item)} className={chipClass(kind === item)}>
              {item === 'all' ? '全部' : item === 'vocab' ? '词汇例句' : '语法例句'}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-muted">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={showFurigana}
              onChange={(event) => setSetting('showFurigana', event.target.checked)}
              className="h-4 w-4 accent-[#B23A2E]"
            />
            显示振假名
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={showZh}
              onChange={(event) => setSetting('showZh', event.target.checked)}
              className="h-4 w-4 accent-[#B23A2E]"
            />
            显示中文
          </label>
        </div>
      </div>

      {filtered.length === 0 || !current ? (
        <EmptyState title="这个筛选条件下没有例句" hint="换一个级别或来源试试。" />
      ) : (
        <>
          <div className="flex items-center justify-between text-xs text-muted">
            <span>
              {index + 1} / {filtered.length}
            </span>
            <div className="flex gap-2">
              <button onClick={() => move(-1)} className="rounded-lg border border-line p-2 hover:bg-card" aria-label="上一句">
                <ArrowLeft size={16} />
              </button>
              <button onClick={random} className="rounded-lg border border-line p-2 hover:bg-card" aria-label="随机一句">
                <Shuffle size={16} />
              </button>
              <button onClick={() => move(1)} className="rounded-lg border border-line p-2 hover:bg-card" aria-label="下一句">
                <ArrowRight size={16} />
              </button>
            </div>
          </div>

          <article className="rounded-2xl border border-line bg-card p-5">
            <div className="flex flex-wrap items-center gap-2">
              <LevelBadge level={current.level} />
              <span className="rounded-full bg-paper px-2 py-0.5 text-[11px] text-muted">
                {current.kind === 'grammar' ? '语法例句' : '词汇例句'}
              </span>
              <span className="jp text-xs text-muted">{current.source}</span>
            </div>

            <div className="jp mt-5 text-xl leading-[2.3]">
              {current.tokens.length > 0 ? (
                current.tokens.map((token, tokenIndex) => (
                  <TokenSpan
                    key={`${token.s}-${tokenIndex}`}
                    token={token}
                    showFurigana={showFurigana}
                    active={selected === token}
                    onClick={() => setSelected(selected === token ? null : token)}
                  />
                ))
              ) : (
                <span className="jp">{current.ja}</span>
              )}
            </div>

            <div className="mt-4 border-t border-line pt-4">
              {showZh ? (
                current.zh ? (
                  <p className="text-sm leading-7 text-ink/85">{current.zh}</p>
                ) : (
                  <p className="text-sm leading-7 text-muted">
                    暂无中文翻译。
                    <span className="mt-1 block text-xs">{current.en}</span>
                  </p>
                )
              ) : (
                <p className="text-sm leading-7 text-muted">{current.en}</p>
              )}
            </div>
          </article>

          {selected && (
            <div className="rounded-2xl border border-accent/30 bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="jp text-lg font-medium">{selected.s}</div>
                  {selected.r && <div className="jp text-xs text-muted">{selected.r}</div>}
                </div>
                <div className="flex items-center gap-2">
                  {selected.lv && <LevelBadge level={selected.lv} />}
                  <span className="rounded-full bg-paper px-2 py-0.5 text-[11px] text-muted">{selected.p}</span>
                </div>
              </div>

              {selectedVocab ? (
                <div className="mt-3">
                  <div className="text-sm">
                    {(selectedVocab.meanings_zh ?? selectedVocab.meanings).join('；')}
                  </div>
                  {selectedVocab.meanings_zh && (
                    <div className="mt-0.5 text-xs text-muted">{selectedVocab.meanings.join('；')}</div>
                  )}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {posLabels(selectedVocab.pos).map((label) => (
                      <span key={label} className="rounded-full bg-paper px-2 py-0.5 text-[11px] text-muted">
                        {label}
                      </span>
                    ))}
                  </div>
                  <Link
                    to={`/browse/vocab/${selectedVocab.id}`}
                    className="mt-3 inline-flex rounded-lg border border-line px-3 py-1.5 text-xs text-muted hover:text-accent"
                  >
                    查看词汇详情
                  </Link>
                </div>
              ) : (
                <div className="mt-3 text-sm text-muted">
                  JLPT 词表未收录这个词。
                  {selected.d && (
                    <span className="ml-1">
                      辞书形：<span className="jp">{selected.d}</span>
                    </span>
                  )}
                  <div className="mt-2">
                    <Link
                      to={`/browse?q=${encodeURIComponent(selected.d ?? selected.s)}`}
                      className="rounded-lg border border-line px-3 py-1.5 text-xs text-muted hover:text-accent"
                    >
                      在数据集中搜索
                    </Link>
                  </div>
                </div>
              )}
              <div className="mt-3 text-[11px] text-muted">词性：{selected.p}</div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
