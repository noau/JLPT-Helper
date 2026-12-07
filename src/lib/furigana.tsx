import { Fragment } from 'react'

interface Segment {
  base: string
  ruby?: string
}

export function parseFurigana(text: string): Segment[] {
  const segments: Segment[] = []
  const pattern = /\{([^{}|]+)\|([^{}|]+)\}/g
  let lastIndex = 0
  for (const match of text.matchAll(pattern)) {
    if (match.index === undefined) continue
    if (match.index > lastIndex) {
      segments.push({ base: text.slice(lastIndex, match.index) })
    }
    segments.push({ base: match[1], ruby: match[2] })
    lastIndex = match.index + match[0].length
  }
  if (lastIndex < text.length) {
    segments.push({ base: text.slice(lastIndex) })
  }
  return segments.length ? segments : [{ base: text }]
}

export function Furigana({ text, className }: { text?: string | null; className?: string }) {
  if (!text) return null
  const segments = parseFurigana(text)
  return (
    <span className={className}>
      {segments.map((segment, index) =>
        segment.ruby ? (
          <ruby key={index}>
            {segment.base}
            <rt>{segment.ruby}</rt>
          </ruby>
        ) : (
          <Fragment key={index}>{segment.base}</Fragment>
        ),
      )}
    </span>
  )
}
