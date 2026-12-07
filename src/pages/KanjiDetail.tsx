import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { loadAllKanji } from '../data/loader'
import type { Kanji } from '../types'
import { LevelBadge } from '../components/LevelBadge'
import { EmptyState, ErrorState, Loading } from '../components/States'

function ReadingList({ label, items }: { label: string; items: string[] }) {
  if (!items.length) return null
  return (
    <div>
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</div>
      <div className="jp mt-1 text-sm">{items.join('、')}</div>
    </div>
  )
}

export function KanjiDetail() {
  const { char } = useParams()
  const [entries, setEntries] = useState<Kanji[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const retry = () => {
    setLoading(true)
    setError('')
    loadAllKanji()
      .then(setEntries)
      .catch((reason: unknown) => setError(String(reason)))
      .finally(() => setLoading(false))
  }

  useEffect(retry, [])

  const entry = useMemo(() => entries.find((item) => item.character === char), [entries, char])

  if (loading) return <Loading label="正在加载汉字…" />
  if (error) return <ErrorState message={error} onRetry={retry} />
  if (!entry) return <EmptyState title="没有找到这个汉字" hint="它可能不在 N5–N3 范围内。" />

  return (
    <div className="space-y-5">
      <Link to="/browse" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft size={16} />
        返回数据浏览
      </Link>

      <header className="rounded-2xl border border-line bg-card p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-paper">
            <span className="jp text-5xl leading-none">{entry.character}</span>
          </div>
          <LevelBadge level={entry.level} />
        </div>

        <div className="mt-4 space-y-1">
          {(entry.meanings_zh ?? entry.meanings).map((meaning) => (
            <div key={meaning} className="text-sm">
              {meaning}
            </div>
          ))}
          {entry.meanings_zh && (
            <div className="pt-1 text-xs text-muted">{entry.meanings.join('；')}</div>
          )}
          {entry.note_zh && <p className="mt-2 text-xs text-muted">{entry.note_zh}</p>}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-paper p-3 text-sm">
          <div>
            <div className="text-[11px] text-muted">笔画</div>
            <div>{entry.strokes} 画</div>
          </div>
          <div>
            <div className="text-[11px] text-muted">部首</div>
            <div className="jp">
              {entry.radical}（{entry.radical_number}）
            </div>
          </div>
          <div>
            <div className="text-[11px] text-muted">学年</div>
            <div>{entry.grade > 0 ? `${entry.grade} 年级` : '—'}</div>
          </div>
          <div>
            <div className="text-[11px] text-muted">词频</div>
            <div>{entry.freq ?? '—'}</div>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          <ReadingList label="音读" items={entry.onyomi} />
          <ReadingList label="训读" items={entry.kunyomi} />
          <ReadingList label="名乘" items={entry.nanori ?? []} />
        </div>

        {entry.supplementary && (
          <div className="mt-3 rounded-lg bg-sand px-3 py-2 text-xs text-sand-ink">
            这个字不在 Waller 的 2010 年前列表中，OpenJLPT 将其标为补充汉字。
          </div>
        )}
      </header>

      <section className="rounded-2xl border border-line bg-card p-5">
        <h2 className="text-sm font-semibold">包含这个字的词</h2>
        {entry.words?.length ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {entry.words.map((word) => (
              <Link
                key={word}
                to={`/browse?q=${encodeURIComponent(word)}`}
                className="jp rounded-lg border border-line bg-paper px-2.5 py-1.5 text-sm hover:border-accent/40 hover:text-accent"
              >
                {word}
              </Link>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted">OpenJLPT 没有为这个字关联词汇。</p>
        )}
      </section>

      <p className="text-xs leading-6 text-muted">
        当前版本展示读音、部首和词例，暂未接入笔顺动画。后续可用 KanjiVG（CC BY-SA 3.0）补充逐笔 SVG。
      </p>
    </div>
  )
}
