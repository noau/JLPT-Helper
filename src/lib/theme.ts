import { useEffect } from 'react'
import { useProgress, type Settings } from '../store/progress'

export function resolveDark(theme: Settings['theme']): boolean {
  if (theme === 'dark') return true
  if (theme === 'light') return false
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

export function applyTheme(settings: Settings): void {
  const root = document.documentElement
  root.classList.toggle('dark', resolveDark(settings.theme))
  root.dataset.fontSize = settings.fontSize
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) {
    const canvas = getComputedStyle(root).getPropertyValue('--canvas').trim()
    if (canvas) meta.setAttribute('content', canvas)
  }
}

// 主题与字号来自 store；system 模式下还要跟随系统主题实时切换。
export function useThemeSync(): void {
  const settings = useProgress((state) => state.settings)

  useEffect(() => {
    applyTheme(settings)
  }, [settings])

  useEffect(() => {
    if (settings.theme !== 'system') return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => applyTheme(settings)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [settings])
}
