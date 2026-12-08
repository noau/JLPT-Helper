import { useEffect, useRef } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { cx, PAGE } from '../lib/ui'
import { Button } from './ui/Button'

const CHECK_INTERVAL = 60 * 60 * 1000

export function UpdatePrompt() {
  const registrationRef = useRef<ServiceWorkerRegistration | undefined>(undefined)
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW: (_swUrl, registration) => {
      registrationRef.current = registration
    },
  })

  // 浏览器只在导航时检查 Service Worker 更新，已安装的 PWA 常常长时间不重新加载。
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'visible') registrationRef.current?.update()
    }
    const timer = window.setInterval(check, CHECK_INTERVAL)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  if (!needRefresh) return null

  return (
    <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-40 border-t border-border bg-surface-raised/95 backdrop-blur md:bottom-4 md:rounded-md md:border">
      <div className={cx(PAGE, 'flex items-center gap-3 py-3')}>
        <p className="min-w-0 flex-1 text-xs leading-body text-fg-secondary">
          发现新版本，更新后即可使用最新内容。
        </p>
        <Button variant="ghost" size="sm" onClick={() => setNeedRefresh(false)}>
          稍后
        </Button>
        <Button size="sm" onClick={() => void updateServiceWorker(true)}>
          立即更新
        </Button>
      </div>
    </div>
  )
}
