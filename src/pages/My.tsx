import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, ExternalLink, Upload, Trash2 } from 'lucide-react'
import { Rating, type Grade } from 'ts-fsrs'
import { loadAllGrammar, loadManifest } from '../data/loader'
import type { Grammar, Manifest } from '../types'
import { isDue, useProgress } from '../store/progress'
import { LevelBadge } from '../components/LevelBadge'
import { ErrorState, Loading } from '../components/States'

const RATINGS: { rating: Grade; label: string; className: string }[] = [
  { rating: Rating.Again, label: '忘记', className: 'border-accent/40 text-accent' },
  { rating: Rating.Hard, label: '模糊', className: 'border-sand-ink/30 text-sand-ink' },
  { rating: Rating.Good, label: '记住', className: 'border-moss/40 text-moss' },
  { rating: Rating.Easy, label: '简单', className: 'border-line text-ink' },
]

function CoverageRow({ label, value, total }: { label: string; value: number; total: number }) {
  const percent = total > 0 ? Math.round((value / total) * 100) : 0
  return (
    <div>
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted">{label}</span>
        <span className="text-muted">
          {value} / {total}
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-paper">
        <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
      </div>
    </div>
  )
}

export function My() {
  const [grammar, setGrammar] = useState<Grammar[]>([])
  const [manifest, setManifest] = useState<Manifest | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const progress = useProgress((state) => state.grammar)
  const favorites = useProgress((state) => state.favorites)
  const settings = useProgress((state) => state.settings)
  const setSetting = useProgress((state) => state.setSetting)
  const reviewGrammar = useProgress((state) => state.reviewGrammar)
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

  const stats = useMemo(() => {
    let learning = 0
    let known = 0
    let due = 0
    for (const entry of grammar) {
      const state = progress[entry.id]
      if (state?.status === 'learning') learning += 1
      if (state?.status === 'known') known += 1
      if (isDue(state)) due += 1
    }
    return { total: grammar.length, learning, known, due }
  }, [grammar, progress])

  const dueEntries = useMemo(
    () => grammar.filter((entry) => isDue(progress[entry.id])).slice(0, 8),
    [grammar, progress],
  )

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

  if (loading) return <Loading label="正在加载学习数据…" />
  if (error) return <ErrorState message={error} onRetry={retry} />

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-xl font-semibold">我的</h1>
        <p className="mt-1 text-sm text-muted">学习进度、复习队列和中文覆盖情况</p>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: '语法总数', value: stats.total },
          { label: '学习中', value: stats.learning },
          { label: '已掌握', value: stats.known },
          { label: '待复习', value: stats.due },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-line bg-card p-3">
            <div className="text-xs text-muted">{item.label}</div>
            <div className="mt-1 text-xl font-semibold">{item.value}</div>
          </div>
        ))}
      </div>

      <section className="rounded-2xl border border-line bg-card p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">待复习</h2>
          <Link to="/grammar" className="text-xs text-muted hover:text-accent">
            全部语法
          </Link>
        </div>
        {dueEntries.length === 0 ? (
          <p className="mt-2 text-sm text-muted">暂时没有到期的语法点。去语法详情页做一次复习，就会进入队列。</p>
        ) : (
          <div className="mt-3 space-y-3">
            {dueEntries.map((entry) => (
              <div key={entry.id} className="rounded-xl bg-paper p-3">
                <div className="flex items-start justify-between gap-2">
                  <Link to={`/grammar/${entry.id}`} className="min-w-0">
                    <div className="jp truncate text-sm font-medium">{entry.pattern}</div>
                    <div className="mt-0.5 truncate text-xs text-muted">{entry.meaning_zh ?? entry.meaning}</div>
                  </Link>
                  <LevelBadge level={entry.level} />
                </div>
                <div className="mt-2 grid grid-cols-4 gap-1.5">
                  {RATINGS.map((item) => (
                    <button
                      key={item.rating}
                      onClick={() => reviewGrammar(entry.id, item.rating)}
                      className={`rounded-lg border bg-card px-1 py-1.5 text-[11px] ${item.className}`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {favoriteEntries.length > 0 && (
        <section className="rounded-2xl border border-line bg-card p-5">
          <h2 className="text-sm font-semibold">收藏的语法</h2>
          <div className="mt-3 space-y-2">
            {favoriteEntries.map((entry) => (
              <Link
                key={entry.id}
                to={`/grammar/${entry.id}`}
                className="flex items-center justify-between rounded-lg bg-paper px-3 py-2 text-sm"
              >
                <span className="jp truncate">{entry.pattern}</span>
                <LevelBadge level={entry.level} />
              </Link>
            ))}
          </div>
        </section>
      )}

      {coverage && (
        <section className="rounded-2xl border border-line bg-card p-5">
          <h2 className="text-sm font-semibold">中文覆盖</h2>
          <p className="mt-1 text-xs text-muted">
            当前是示例覆盖。运行 <code className="rounded bg-paper px-1 py-0.5">python scripts/localize.py</code> 可批量补齐。
          </p>
          <div className="mt-3 space-y-3">
            <CoverageRow label="语法释义" value={coverage.grammarZh} total={coverage.grammarEntries} />
            <CoverageRow label="语法讲解" value={coverage.grammarNotes} total={coverage.grammarEntries} />
            <CoverageRow label="词汇释义" value={coverage.vocabZh} total={coverage.vocabEntries} />
            <CoverageRow label="汉字义项" value={coverage.kanjiZh} total={coverage.kanjiEntries} />
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-line bg-card p-5">
        <h2 className="text-sm font-semibold">设置</h2>
        <div className="mt-3 space-y-3">
          <label className="flex items-center justify-between text-sm">
            显示振假名
            <input
              type="checkbox"
              checked={settings.showFurigana}
              onChange={(event) => setSetting('showFurigana', event.target.checked)}
              className="h-4 w-4 accent-[#B23A2E]"
            />
          </label>
          <label className="flex items-center justify-between text-sm">
            显示中文
            <input
              type="checkbox"
              checked={settings.showZh}
              onChange={(event) => setSetting('showZh', event.target.checked)}
              className="h-4 w-4 accent-[#B23A2E]"
            />
          </label>
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-card p-5">
        <h2 className="text-sm font-semibold">进度备份</h2>
        <p className="mt-1 text-xs text-muted">
          进度只保存在本机浏览器。iOS 长期不用可能清理站点数据，建议定期导出。
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            onClick={downloadProgress}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-sm text-muted hover:text-ink"
          >
            <Download size={16} />
            导出进度
          </button>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-sm text-muted hover:text-ink">
            <Upload size={16} />
            导入进度
            <input type="file" accept="application/json" onChange={uploadProgress} className="hidden" />
          </label>
          <button
            onClick={() => {
              if (window.confirm('确定要清空所有学习进度吗？')) {
                reset()
                setMessage('进度已清空。')
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-accent/30 px-3 py-2 text-sm text-accent"
          >
            <Trash2 size={16} />
            清空进度
          </button>
        </div>
        {message && <p className="mt-2 text-xs text-muted">{message}</p>}
      </section>

      <section className="rounded-2xl border border-line bg-card p-5">
        <h2 className="text-sm font-semibold">数据与许可</h2>
        <ul className="mt-2 space-y-1.5 text-xs leading-6 text-muted">
          <li>
            数据集：
            <a
              href="https://github.com/evanclan/OpenJLPT"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 text-accent"
            >
              OpenJLPT <ExternalLink size={12} />
            </a>
            （CC BY-SA 4.0）
          </li>
          <li>词典：JMdict / KANJIDIC2 © EDRDG；等级列表：Jonathan Waller</li>
          <li>例句：Tatoeba（CC BY 2.0 FR）</li>
          <li>
            中文 overlay 由本项目构建期生成，同样以 CC BY-SA 4.0 共享。
            完整署名见
            <a
              href="https://github.com/evanclan/OpenJLPT/blob/main/NOTICE.md"
              target="_blank"
              rel="noreferrer"
              className="ml-1 inline-flex items-center gap-0.5 text-accent"
            >
              NOTICE.md <ExternalLink size={12} />
            </a>
          </li>
        </ul>
      </section>
    </div>
  )
}
