import { Outlet, useMatch } from 'react-router-dom'
import { BookOpen } from 'lucide-react'
import { cx } from '../lib/ui'
import { GrammarList } from './GrammarList'

export function GrammarLayout() {
  const detail = useMatch('/grammar/:id')

  return (
    <div className="lg:grid lg:grid-cols-[24rem_minmax(0,1fr)] lg:gap-8">
      <div
        className={cx(
          detail && 'hidden lg:block',
          'lg:sticky lg:top-14 lg:max-h-[calc(100dvh-3.5rem)] lg:self-start lg:overflow-y-auto lg:overscroll-contain',
        )}
      >
        <GrammarList />
      </div>
      <div className={cx(!detail && 'hidden lg:block')}>
        {detail ? (
          <Outlet />
        ) : (
          <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-6 text-center">
            <BookOpen size={28} strokeWidth={1.6} className="text-fg-faint" />
            <p className="text-sm font-medium text-fg">还没有选中语法点</p>
            <p className="max-w-xs text-xs leading-body text-fg-muted">
              在左侧列表中点击任意语法点，查看接续、例句与讲解，并记录复习状态。
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
