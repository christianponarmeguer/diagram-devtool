/** <foreignObject> temporal para editar textos (doble clic / F2). Enter confirma, Esc cancela. */
import { useEffect, useRef, useState } from 'react'
import { FONT_MONO, FONT_SANS, v } from '../themes'
import type { Box } from '../layout/geometry'

export interface InlineTextEditorProps {
  box: Box
  value: string
  mono?: boolean
  multiline?: boolean
  onCommit: (text: string) => void
  onCancel: () => void
}

export function InlineTextEditor({ box, value, mono, multiline, onCommit, onCancel }: InlineTextEditorProps) {
  const [text, setText] = useState(value)
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null)
  const done = useRef(false)
  useEffect(() => {
    ref.current?.focus({ preventScroll: true })
    ref.current?.select()
  }, [])
  const commit = () => {
    if (done.current) return
    done.current = true
    onCommit(text)
  }
  const style: React.CSSProperties = {
    width: '100%',
    height: '100%',
    boxSizing: 'border-box',
    padding: multiline ? '6px 8px' : '0 8px',
    border: `1.5px solid ${v('accent')}`,
    borderRadius: 6,
    background: v('card'),
    color: v('text'),
    font: `${mono ? 500 : 500} 12.5px ${mono ? FONT_MONO : FONT_SANS}`,
    outline: 'none',
    resize: 'none',
    boxShadow: `0 0 0 3px ${v('accentBg')}`,
  }
  const props = {
    ref,
    value: text,
    style,
    'aria-label': 'Editar texto',
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setText(e.target.value),
    onBlur: commit,
    onPointerDown: (e: React.PointerEvent) => e.stopPropagation(),
    onKeyDown: (e: React.KeyboardEvent) => {
      e.stopPropagation()
      if (e.key === 'Escape') {
        done.current = true
        onCancel()
      } else if (e.key === 'Enter' && (!multiline || e.ctrlKey || e.metaKey)) {
        e.preventDefault()
        commit()
      }
    },
  }
  return (
    <foreignObject x={box.x} y={box.y} width={Math.max(box.width, 80)} height={box.height} style={{ overflow: 'visible' }}>
      {multiline ? <textarea {...props} /> : <input {...props} />}
    </foreignObject>
  )
}
