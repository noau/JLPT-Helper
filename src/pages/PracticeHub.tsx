import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import type { Level } from '../types'
import { ACTIVE_LEVELS } from '../types'
import { useProgress } from '../store/progress'
import { countChars } from '../lib/writing'
import { buttonClass } from '../components/ui/Button'
import { Segmented } from '../components/ui/Chip'
import { PageHeader } from '../components/ui/Section'

type LevelFilter = Level | 'ALL'

const LEVEL_OPTIONS: { value: LevelFilter; label: string }[] = [
  { value: 'ALL', label: '全部' },
  ...ACTIVE_LEVELS.map((level) => ({ value: level as LevelFilter, label: level })),
]

export function PracticeHub() {
  const [params] = useSearchParams()
  const levelParam = params.get('level')
  const [level, setLevel] = useState<LevelFilter>(
    levelParam && ACTIVE_LEVELS.includes(levelParam as Level) ? (levelParam as Level) : 'ALL',
  )
  const draft = useProgress((state) => state.writingDraft)

  const quizTo = level === 'ALL' ? '/practice/quiz' : `/practice/quiz?level=${level}`
  const readingTo = level === 'ALL' ? '/practice/reading' : `/practice/reading?level=${level}`

  return (
    <div>
      <PageHeader title="练习" description="三种练习方式，答题与自评都会更新复习进度。" />

      <div className="divide-y divide-border border-t border-border">
        <section className="py-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-fg">语法测验</h2>
              <p className="mt-1 text-sm text-fg-muted">10 题 · 答对答错自动更新复习卡</p>
            </div>
            <Link to={quizTo} className={buttonClass('primary', 'sm')}>
              开始
              <ArrowRight size={14} />
            </Link>
          </div>
          <div className="mt-4">
            <div className="mb-2 text-xs text-fg-muted">级别</div>
            <Segmented label="测验级别" value={level} onChange={setLevel} options={LEVEL_OPTIONS} />
          </div>
        </section>

        <section className="py-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-fg">写作</h2>
              <p className="mt-1 text-sm text-fg-muted">
                {draft
                  ? `有未完成的草稿（${countChars(draft.text)} 字）`
                  : '随机单词 + 5 个语法，写 80–200 字'}
              </p>
            </div>
            <Link to="/practice/writing" className={buttonClass('secondary', 'sm')}>
              进入
              <ArrowRight size={14} />
            </Link>
          </div>
        </section>

        <section className="py-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-fg">阅读</h2>
              <p className="mt-1 text-sm text-fg-muted">6,000+ 例句 · 振假名 · 点击查词</p>
            </div>
            <Link to={readingTo} className={buttonClass('secondary', 'sm')}>
              进入
              <ArrowRight size={14} />
            </Link>
          </div>
        </section>
      </div>
    </div>
  )
}
