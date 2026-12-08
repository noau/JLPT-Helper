import { useEffect, useMemo, useState } from 'react'
import { Download, ExternalLink, Trash2, Upload } from 'lucide-react'
import { loadAllGrammar, loadManifest } from '../data/loader'
import type { Grammar, Manifest } from '../types'
import { useProgress } from '../store/progress'
import { Button } from '../components/ui/Button'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { ListRow } from '../components/ui/ListRow'
import { ProgressBar } from '../components/ui/ProgressBar'
import { PageHeader, Section } from '../components/ui/Section'
import { LevelBadge } from '../components/ui/LevelBadge'
import { ErrorState, Loading, Notice } from '../components/ui/States'
import { ReadingSettingsPanel } from '../components/settings/ReadingSettingsPanel'

function formatTime(iso: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function CoverageRow({ label, value, total }: { label: string; value: number; total: number }) {
  return (
    <ProgressBar
      value={value}
      max={total}
      label={
        <>
          <span>{label}</span>
          <span>
            {value} / {total}
          </span>
        </>
      }
    />
  )
}

export function My() {
  const [grammar, setGrammar] = useState<Grammar[]>([])
  const [manifest, setManifest] = useState<Manifest | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [confirmReset, setConfirmReset] = useState(false)

  const favorites = useProgress((state) => state.favorites)
  const exportState = useProgress((state) => state.exportState)
  const importState = useProgress((state) => state.importState)
  const reset = useProgress((state) => state.reset)

  const retry = () => {
    setLoading(true)
    setError('')
    Promise.all([loadAllGrammar(), loadManifest()])
      .then(([entries, meta]) => {
        setGrammar(entries)
        setManifest(meta)
      })
      .catch((reason: unknown) => setError(String(reason)))
      .finally(() => setLoading(false))
  }

  useEffect(retry, [])

  const favoriteEntries = useMemo(
    () => grammar.filter((entry) => favorites.includes(entry.id)),
    [grammar, favorites],
  )

  const coverage = useMemo(() => {
    if (!manifest) return null
    let grammarEntries = 0
    let grammarZh = 0
    let grammarNotes = 0
    let vocabEntries = 0
    let vocabZh = 0
    let kanjiEntries = 0
    let kanjiZh = 0
    for (const level of Object.values(manifest.zh)) {
      grammarEntries += level.grammar.entries
      grammarZh += level.grammar.meaning_zh ?? 0
      grammarNotes += level.grammar.notes_zh ?? 0
      vocabEntries += level.vocab.entries
      vocabZh += level.vocab.meanings_zh ?? 0
      kanjiEntries += level.kanji.entries
      kanjiZh += level.kanji.meanings_zh ?? 0
    }
    return { grammarEntries, grammarZh, grammarNotes, vocabEntries, vocabZh, kanjiEntries, kanjiZh }
  }, [manifest])

  const downloadProgress = () => {
    const blob = new Blob([exportState()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'jlpt-helper-progress.json'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const uploadProgress = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    const text = await file.text()
    const ok = importState(text)
    setMessage(ok ? '进度已导入。' : '导入失败：文件格式不正确。')
    event.target.value = ''
  }

  if (error) return <ErrorState message={error} onRetry={retry} />
  if (loading || !manifest) return <Loading label="正在加载学习数据…" />

  return (
    <div>
      <PageHeader title="我的" description="收藏、阅读设置、进度备份与数据许可" />

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-8">
        <div className="divide-y divide-border border-t border-border lg:border-t-0">
          <Section title="收藏的语法">
            {favoriteEntries.length === 0 ? (
              <p className="text-sm text-fg-muted">还没有收藏。在语法详情页点书签图标即可收藏。</p>
            ) : (
              <div className="divide-y divide-border">
                {favoriteEntries.map((entry) => (
                  <ListRow
                    key={entry.id}
                    to={`/grammar/${entry.id}`}
                    title={<span className="jp">{entry.pattern}</span>}
                    subtitle={<span className="truncate">{entry.meaning_zh ?? entry.meaning}</span>}
                    trailing={<LevelBadge level={entry.level} />}
                  />
                ))}
              </div>
            )}
          </Section>

          {coverage && (
            <Section title="中文覆盖">
              <p className="mb-4 text-xs leading-body text-fg-muted">
                当前是示例覆盖。运行{' '}
                <code className="rounded-sm bg-surface-sunken px-1 py-0.5">
                  python scripts/localize.py
                </code>{' '}
                可批量补齐。
              </p>
              <div className="space-y-4">
                <CoverageRow
                  label="语法释义"
                  value={coverage.grammarZh}
                  total={coverage.grammarEntries}
                />
                <CoverageRow
                  label="语法讲解"
                  value={coverage.grammarNotes}
                  total={coverage.grammarEntries}
                />
                <CoverageRow
                  label="词汇释义"
                  value={coverage.vocabZh}
                  total={coverage.vocabEntries}
                />
                <CoverageRow label="汉字义项" value={coverage.kanjiZh} total={coverage.kanjiEntries} />
              </div>
            </Section>
          )}
        </div>

        <div className="divide-y divide-border border-t border-border lg:border-t-0">
          <Section title="设置">
            <ReadingSettingsPanel />
          </Section>

          <Section title="进度备份">
            <p className="text-xs leading-body text-fg-muted">
              进度只保存在本机浏览器。iOS 长期不用可能清理站点数据，建议定期导出。导入会覆盖当前的进度与设置。
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" icon={<Download size={16} />} onClick={downloadProgress}>
                导出进度
              </Button>
              <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-xs font-medium text-fg transition-colors hover:border-border-strong hover:bg-surface-sunken">
                <Upload size={16} />
                导入进度
                <input type="file" accept="application/json" onChange={uploadProgress} className="hidden" />
              </label>
              <Button
                variant="danger"
                size="sm"
                icon={<Trash2 size={16} />}
                onClick={() => setConfirmReset(true)}
              >
                清空进度
              </Button>
            </div>
            {message && (
              <Notice tone="info" className="mt-3">
                {message}
              </Notice>
            )}
          </Section>

          <Section title="数据与许可">
            <ul className="space-y-1.5 text-xs leading-body text-fg-muted">
              <li>
                数据集：
                <a
                  href="https://github.com/evanclan/OpenJLPT"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 text-accent hover:underline"
                >
                  OpenJLPT <ExternalLink size={12} />
                </a>
                （CC BY-SA 4.0）
              </li>
              <li>词典：JMdict / KANJIDIC2 © EDRDG；等级列表：Jonathan Waller</li>
              <li>例句：Tatoeba（CC BY 2.0 FR）</li>
              <li>
                中文 overlay 由本项目构建期生成，同样以 CC BY-SA 4.0 共享。完整署名见
                <a
                  href="https://github.com/evanclan/OpenJLPT/blob/main/NOTICE.md"
                  target="_blank"
                  rel="noreferrer"
                  className="ml-1 inline-flex items-center gap-0.5 text-accent hover:underline"
                >
                  NOTICE.md <ExternalLink size={12} />
                </a>
              </li>
            </ul>
          </Section>

          <Section title="版本">
            <dl className="space-y-1.5 text-xs leading-body text-fg-muted">
              <div className="flex justify-between gap-4">
                <dt>应用版本</dt>
                <dd className="text-fg">v{__APP_VERSION__}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt>构建时间</dt>
                <dd className="text-fg">{formatTime(__BUILD_TIME__)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt>数据生成</dt>
                <dd className="text-fg">{formatTime(manifest.generatedAt)}</dd>
              </div>
            </dl>
          </Section>
        </div>
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="清空所有学习进度"
        description="语法复习状态、收藏、写作草稿与历史都会被删除，且无法恢复。"
        confirmLabel="清空"
        tone="danger"
        onConfirm={() => {
          reset()
          setMessage('进度已清空。')
          setConfirmReset(false)
        }}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  )
}
