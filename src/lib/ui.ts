export function cx(...values: (string | false | null | undefined)[]): string {
  return values.filter(Boolean).join(' ')
}

// 键盘快捷键不应抢走输入框的按键。
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT' ||
    target.isContentEditable
  )
}

export const PAGE = 'mx-auto w-full max-w-app px-4 sm:px-6'

export const READING_COLUMN = 'mx-auto w-full max-w-reading'

export const STICKY_SIDE = 'lg:sticky lg:top-20 lg:self-start'
