import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { loadAllVocab } from '../data/loader'
import type { Vocab } from '../types'
import { posLabels } from '../lib/pos'
import { Furigana } from '../lib/furigana'
import { BackLink, Section } from '../components/ui/Section'
import { LevelBadge } from '../components/ui/LevelBadge'
import { EmptyState, ErrorState, Loading } from '../components/ui/States'

export function VocabDetail() {
  const { id } = useParams()
  const [entries, setEntries] = useState<Vocab[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const retry = () => {
    setLoading(true)
    setError('')
    loadAllVocab()
      .then(setEntries)
      .catch((reason: unknown) => setError(String(reason)))
      .finally(() => setLoading(false))
  }

  useEffect(retry, [])

  const entry = useMemo(() => entries.find((item) => item.id === id), [entries, id])

  if (loading) return <Loading label="正在加载词汇…" />
  if (error) return <ErrorState message={error} onRetry={retry} />
  if (!entry) return <EmptyState title="没有找到这个词" hint="它可能不在 N5–N3 范围内。" />

  const hasVariants = Boolean(entry.other_forms?.length || entry.other_readings?.length)

  return (
    <div>
      <BackLink to="/library" label="返回词库" className="mt-4" />

      <header className="py-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="jp text-2xl font-semibold text-fg">{entry.word}</h1>
            <p className="jp mt-1 text-sm text-fg-muted">{entry.reading}</p>
            <p className="mt-0.5 text-xs text-fg-muted">{entry.romaji}</p>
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
        </div>

        <p className="mt-4 text-xs text-fg-muted">{posLabels(entry.pos).join(' · ')}</p>
      </header>

      <div className="divide-y divide-border border-t border-border">
        {hasVariants && (
          <Section title="其他写法与读音">
            <dl className="space-y-2 text-sm">
              {entry.other_forms?.length ? (
                <div className="flex gap-3">
                  <dt className="w-20 shrink-0 text-fg-muted">其他写法</dt>
                  <dd className="jp text-fg">{entry.other_forms.join('、')}</dd>
                </div>
              ) : null}
              {entry.other_readings?.length ? (
                <div className="flex gap-3">
                  <dt className="w-20 shrink-0 text-fg-muted">其他读音</dt>
                  <dd className="jp text-fg">{entry.other_readings.join('、')}</dd>
                </div>
              ) : null}
            </dl>
          </Section>
        )}

        <Section title="例句">
          {entry.examples?.length ? (
            <div className="divide-y divide-border">
              {entry.examples.map((example, index) => (
                <div key={`${example.ja}-${index}`} className="py-4 first:pt-0 last:pb-0">
                  <Furigana
                    text={example.furigana ?? example.ja}
                    className="jp text-lg leading-reading"
                  />
                  {example.zh && (
                    <p className="mt-2 text-sm leading-body text-fg-secondary">{example.zh}</p>
                  )}
                  <p className="mt-1 text-xs text-fg-muted">{example.en}</p>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="这个单词暂无例句" hint="OpenJLPT 中约 93% 的词有 Tatoeba 例句。" />
          )}
        </Section>
      </div>
    </div>
  )
}
