import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { loadAllKanji } from '../data/loader'
import type { Kanji } from '../types'
import { BackLink, Section } from '../components/ui/Section'
import { LevelBadge } from '../components/ui/LevelBadge'
import { EmptyState, ErrorState, Loading, Notice } from '../components/ui/States'

function ReadingList({ label, items }: { label: string; items: string[] }) {
  if (!items.length) return null
  return (
    <div className="flex gap-3">
      <dt className="w-20 shrink-0 text-fg-muted">{label}</dt>
      <dd className="jp text-fg">{items.join('、')}</dd>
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
    <div>
      <BackLink to="/library" label="返回词库" className="mt-4" />

      <header className="py-6">
        <div className="flex items-start justify-between gap-4">
          <div className="jp flex h-20 w-20 shrink-0 items-center justify-center rounded-md bg-surface-sunken text-5xl leading-none text-fg">
            {entry.character}
          </div>
          <LevelBadge level={entry.level} />
        </div>

        <div className="mt-4 space-y-1">
          {(entry.meanings_zh ?? entry.meanings).map((meaning) => (
            <p key={meaning} className="text-sm text-fg">
              {meaning}
            </p>
          ))}
          {entry.meanings_zh && (
            <p className="pt-1 text-xs text-fg-muted">{entry.meanings.join('；')}</p>
          )}
          {entry.note_zh && <p className="mt-2 text-xs text-fg-muted">{entry.note_zh}</p>}
        </div>
      </header>

      <div className="divide-y divide-border border-t border-border">
        <Section title="字形">
          <dl className="grid grid-cols-2 divide-x divide-border sm:grid-cols-4">
            <div className="px-3 first:pl-0">
              <dt className="text-xs text-fg-muted">笔画</dt>
              <dd className="mt-1 text-sm text-fg">{entry.strokes} 画</dd>
            </div>
            <div className="px-3">
              <dt className="text-xs text-fg-muted">部首</dt>
              <dd className="jp mt-1 text-sm text-fg">
                {entry.radical}（{entry.radical_number}）
              </dd>
            </div>
            <div className="px-3">
              <dt className="text-xs text-fg-muted">学年</dt>
              <dd className="mt-1 text-sm text-fg">{entry.grade > 0 ? `${entry.grade} 年级` : '—'}</dd>
            </div>
            <div className="px-3 last:pr-0">
              <dt className="text-xs text-fg-muted">词频</dt>
              <dd className="mt-1 text-sm text-fg">{entry.freq ?? '—'}</dd>
            </div>
          </dl>
        </Section>

        <Section title="读音">
          <dl className="space-y-2 text-sm">
            <ReadingList label="音读" items={entry.onyomi} />
            <ReadingList label="训读" items={entry.kunyomi} />
            <ReadingList label="名乘" items={entry.nanori ?? []} />
          </dl>
          {entry.supplementary && (
            <Notice tone="warning" className="mt-3">
              这个字不在 Waller 的 2010 年前列表中，OpenJLPT 将其标为补充汉字。
            </Notice>
          )}
        </Section>

        <Section title="包含这个字的词">
          {entry.words?.length ? (
            <div className="flex flex-wrap gap-2">
              {entry.words.map((word) => (
                <Link
                  key={word}
                  to={`/library?q=${encodeURIComponent(word)}`}
                  className="jp rounded-md border border-border px-2.5 py-1.5 text-sm text-fg transition-colors hover:border-border-strong hover:text-accent"
                >
                  {word}
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-sm text-fg-muted">OpenJLPT 没有为这个字关联词汇。</p>
          )}
        </Section>
      </div>

      <p className="pb-6 text-xs leading-body text-fg-muted">
        当前版本展示读音、部首和词例，暂未接入笔顺动画。后续可用 KanjiVG（CC BY-SA 3.0）补充逐笔 SVG。
      </p>
    </div>
  )
}
