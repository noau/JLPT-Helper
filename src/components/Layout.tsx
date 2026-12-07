import { NavLink, Outlet } from 'react-router-dom'
import { BookOpen, Languages, PenLine, Search, UserRound } from 'lucide-react'

const NAV_ITEMS = [
  { to: '/grammar', label: '语法', icon: BookOpen },
  { to: '/writing', label: '写作', icon: PenLine },
  { to: '/reading', label: '阅读', icon: Languages },
  { to: '/browse', label: '浏览', icon: Search },
  { to: '/me', label: '我的', icon: UserRound },
]

function navClass({ isActive }: { isActive: boolean }) {
  return [
    'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors',
    isActive ? 'bg-accent-soft text-accent font-medium' : 'text-muted hover:bg-black/5 hover:text-ink',
  ].join(' ')
}

function mobileNavClass({ isActive }: { isActive: boolean }) {
  return [
    'flex flex-1 flex-col items-center gap-1 py-2 text-[11px] transition-colors',
    isActive ? 'text-accent' : 'text-muted',
  ].join(' ')
}

export function Layout() {
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-line/80 bg-paper/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-lg text-card jp">語</div>
          <div className="min-w-0">
            <div className="text-[15px] font-semibold leading-tight">JLPT Helper</div>
            <div className="text-xs text-muted">N5–N3 · 中文备考</div>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-5xl gap-8 px-4">
        <aside className="hidden w-44 shrink-0 py-6 md:block">
          <nav className="sticky top-24 space-y-1">
            {NAV_ITEMS.map((item) => (
              <NavLink key={item.to} to={item.to} className={navClass}>
                <item.icon size={18} strokeWidth={1.8} />
                {item.label}
              </NavLink>
            ))}
          </nav>
        </aside>

        <main className="min-w-0 flex-1 pb-24 pt-5 md:pb-12">
          <Outlet />
        </main>
      </div>

      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card/95 backdrop-blur md:hidden">
        <div className="mx-auto flex max-w-md">
          {NAV_ITEMS.map((item) => (
            <NavLink key={item.to} to={item.to} className={mobileNavClass}>
              <item.icon size={21} strokeWidth={1.8} />
              {item.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
