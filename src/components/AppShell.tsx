import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BookOpen,
  CalendarCheck,
  Library,
  Monitor,
  Moon,
  Search,
  Sun,
  Target,
  Type,
  UserRound,
  X,
} from 'lucide-react'
import { cx, PAGE } from '../lib/ui'
import { isDue, useProgress, type ThemePreference } from '../store/progress'
import { ReadingSettingsPanel } from './settings/ReadingSettingsPanel'
import { UpdatePrompt } from './UpdatePrompt'

const NAV_ITEMS = [
  { to: '/', label: '今日', icon: CalendarCheck, end: true },
  { to: '/grammar', label: '语法', icon: BookOpen, end: false },
  { to: '/practice', label: '练习', icon: Target, end: false },
  { to: '/library', label: '词库', icon: Library, end: false },
  { to: '/me', label: '我的', icon: UserRound, end: false },
]

const THEME_ORDER: ThemePreference[] = ['light', 'dark', 'system']
const THEME_LABELS: Record<ThemePreference, string> = {
  light: '浅色',
  dark: '深色',
  system: '跟随系统',
}

function ThemeIcon({ theme }: { theme: ThemePreference }) {
  if (theme === 'light') return <Sun size={18} />
  if (theme === 'dark') return <Moon size={18} />
  return <Monitor size={18} />
}

const ICON_BUTTON =
  'flex h-9 w-9 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-sunken hover:text-fg'

export function AppShell() {
  const navigate = useNavigate()
  const location = useLocation()
  const searchRef = useRef<HTMLInputElement>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [query, setQuery] = useState('')
  const [settingsOpen, setSettingsOpen] = useState(false)

  const grammar = useProgress((state) => state.grammar)
  const theme = useProgress((state) => state.settings.theme)
  const setSetting = useProgress((state) => state.setSetting)

  const dueCount = useMemo(
    () => Object.values(grammar).filter((entry) => isDue(entry)).length,
    [grammar],
  )

  const onLibrary = location.pathname.startsWith('/library')

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (settingsOpen && !dialog.open) dialog.showModal()
    if (!settingsOpen && dialog.open) dialog.close()
  }, [settingsOpen])

  const cycleTheme = () => {
    const next = THEME_ORDER[(THEME_ORDER.indexOf(theme) + 1) % THEME_ORDER.length]
    setSetting('theme', next)
  }

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-border bg-surface-raised/95 backdrop-blur">
        <div className={cx(PAGE, 'flex h-14 items-center gap-3')}>
          <Link to="/" className="flex shrink-0 items-center gap-2.5">
            <span className="jp flex h-8 w-8 items-center justify-center rounded-md bg-accent-solid text-base text-accent-contrast">
              語
            </span>
            <span className="hidden text-sm font-semibold text-fg sm:block">JLPT Helper</span>
          </Link>

          {!onLibrary && (
            <form
              className="hidden flex-1 md:block"
              onSubmit={(event) => {
                event.preventDefault()
                if (query.trim()) navigate(`/library?q=${encodeURIComponent(query.trim())}`)
                else navigate('/library')
              }}
            >
              <div className="mx-auto flex max-w-md items-center gap-2 rounded-md border border-border bg-surface px-3 py-1.5">
                <Search size={16} className="shrink-0 text-fg-muted" />
                <input
                  ref={searchRef}
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="搜索词汇、汉字、语法…"
                  aria-label="全局搜索"
                  className="hide-search-cancel w-full bg-transparent text-sm text-fg placeholder:text-fg-faint"
                />
              </div>
            </form>
          )}

          <div className="ml-auto flex items-center gap-1">
            <Link
              to="/library"
              state={{ focus: true }}
              aria-label="搜索"
              className={cx(ICON_BUTTON, 'md:hidden', onLibrary && 'hidden')}
            >
              <Search size={18} />
            </Link>
            <button
              type="button"
              onClick={cycleTheme}
              aria-label={`主题：${THEME_LABELS[theme]}，点击切换`}
              className={ICON_BUTTON}
            >
              <ThemeIcon theme={theme} />
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="阅读设置"
              className={ICON_BUTTON}
            >
              <Type size={18} />
            </button>
          </div>
        </div>
      </header>

      <div className={cx(PAGE, 'flex gap-8')}>
        <aside className="hidden w-56 shrink-0 md:block">
          <nav className="sticky top-14 space-y-1 py-6">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cx(
                    'flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors',
                    isActive
                      ? 'bg-accent-soft font-medium text-accent'
                      : 'text-fg-muted hover:bg-surface-sunken hover:text-fg',
                  )
                }
              >
                <item.icon size={18} strokeWidth={1.8} />
                {item.label}
                {item.to === '/' && dueCount > 0 && (
                  <span className="ml-auto rounded-pill bg-accent-solid px-1.5 py-0.5 text-xs leading-4 text-accent-contrast">
                    {dueCount}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
        </aside>

        <main className="min-w-0 flex-1 pb-24 md:pb-12">
          <Outlet />
        </main>
      </div>

      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface-raised/95 backdrop-blur md:hidden">
        <div className="mx-auto flex max-w-md">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cx(
                  'flex flex-1 flex-col items-center gap-1 py-2 text-xs transition-colors',
                  isActive ? 'text-accent' : 'text-fg-muted',
                )
              }
            >
              <item.icon size={21} strokeWidth={1.8} />
              {item.label}
            </NavLink>
          ))}
        </div>
      </nav>

      <dialog
        ref={dialogRef}
        onCancel={(event) => {
          event.preventDefault()
          setSettingsOpen(false)
        }}
        className="m-auto w-full max-w-md rounded-lg border border-border bg-surface-raised p-6 text-fg shadow-md"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">阅读设置</h2>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            aria-label="关闭"
            className={ICON_BUTTON}
          >
            <X size={18} />
          </button>
        </div>
        <ReadingSettingsPanel />
      </dialog>

      <UpdatePrompt />
    </div>
  )
}
