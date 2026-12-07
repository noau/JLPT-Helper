import type { Ref } from 'react'
import { Search, X } from 'lucide-react'

interface SearchFieldProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  ariaLabel?: string
  inputRef?: Ref<HTMLInputElement>
}

export function SearchField({
  value,
  onChange,
  placeholder,
  ariaLabel,
  inputRef,
}: SearchFieldProps) {
  return (
    <div className="flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-2">
      <Search size={16} className="shrink-0 text-fg-muted" />
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="hide-search-cancel w-full bg-transparent text-sm text-fg placeholder:text-fg-faint"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="清空搜索"
          className="shrink-0 text-fg-muted transition-colors hover:text-fg"
        >
          <X size={16} />
        </button>
      )}
    </div>
  )
}
