import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { loadAllVocab } from '../data/loader'
import type { Vocab } from '../types'
import { posLabels } from '../lib/pos'
import { Furigana } from '../lib/furigana'
import { LevelBadge } from '../components/LevelBadge'
import { EmptyState, ErrorState, Loading } from '../components/States'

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

  return (
    <div className="space-y-5">
      <Link to="/browse" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft size={16} />
        返回数据浏览
      </Link>

      <header className="rounded-2xl border border-line bg-card p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="jp text-2xl font-semibold">{entry.word}</div>
            <div className="jp mt-1 text-sm text-muted">{entry.reading}</div>
            <div className="mt-0.5 text-xs text-muted">{entry.romaji}</div>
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
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {posLabels(entry.pos).map((label) => (
            <span key={label} className="rounded-full bg-paper px-2.5 py-1 text-[11px] text-muted">
              {label}
            </span>
          ))}
        </div>

        {(entry.other_forms?.length || entry.other_readings?.length) && (
          <div className="mt-4 space-y-1 border-t border-line pt-3 text-xs text-muted">
            {entry.other_forms?.length ? (
              <div>
                其他写法：<span className="jp">{entry.other_forms.join('、')}</span>
              </div>
            ) : null}
            {entry.other_readings?.length ? (
              <div>
                其他读音：<span className="jp">{entry.other_readings.join('、')}</span>
              </div>
            ) : null}
          </div>
        )}
      </header>

      {entry.examples?.length ? (
        <section className="rounded-2xl border border-line bg-card p-5">
          <h2 className="text-sm font-semibold">例句</h2>
          <div className="mt-3 space-y-4">
            {entry.examples.map((example, index) => (
              <div key={`${example.ja}-${index}`} className={index > 0 ? 'border-t border-line pt-4' : ''}>
                <Furigana text={example.furigana ?? example.ja} className="jp text-lg leading-loose" />
                {example.zh && <p className="mt-2 text-sm text-ink/85">{example.zh}</p>}
                <p className="mt-1 text-xs text-muted">{example.en}</p>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <EmptyState title="这个单词暂无例句" hint="OpenJLPT 中约 93% 的词有 Tatoeba 例句。" />
      )}
    </div>
  )
}
