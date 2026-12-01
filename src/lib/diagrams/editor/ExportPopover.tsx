/** Popover compacto de exportación: SVG / PNG 2x / PNG 3x, tema de salida, pie técnico y padding. */
import { useEffect, useRef, useState } from 'react'
import { Check, Copy, Download } from 'lucide-react'
import type { DiagramDocument } from '../types'
import type { ExportTheme } from '../export/exportSvg'
import { downloadSvg } from '../export/exportSvg'
import { copyPng, downloadPng } from '../export/exportPng'
import { v } from '../themes'

export type ExportFormat = 'svg' | 'png2' | 'png3'

export interface ExportSettings {
  format: ExportFormat
  theme: ExportTheme
  footer: boolean
  padding: number
}

export const DEFAULT_EXPORT: ExportSettings = { format: 'png2', theme: 'current', footer: false, padding: 24 }

const FORMATS: { id: ExportFormat; label: string }[] = [
  { id: 'svg', label: 'SVG' },
  { id: 'png2', label: 'PNG (2x)' },
  { id: 'png3', label: 'PNG (3x)' },
]
const THEMES_OPT: { id: ExportTheme; label: string }[] = [
  { id: 'current', label: 'Actual' },
  { id: 'light', label: 'Claro' },
  { id: 'dark', label: 'Oscuro' },
  { id: 'transparent', label: 'Transparente' },
]

export interface ExportPopoverProps {
  doc: DiagramDocument
  /** Elemento del diagrama (para leer el tema "Actual"). */
  element: Element | null
  onClose: () => void
  style?: React.CSSProperties
}

export function ExportPopover({ doc, element, onClose, style }: ExportPopoverProps) {
  const [s, setS] = useState<ExportSettings>(DEFAULT_EXPORT)
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  const opts = { theme: s.theme, footer: s.footer, padding: s.padding, element: element ?? undefined }
  const run = async (fn: () => Promise<void> | void) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div ref={ref} className="dt-popover" role="dialog" aria-label="Exportar diagrama" style={{ width: 288, padding: 12, display: 'grid', gap: 10, ...style }} onPointerDown={(e) => e.stopPropagation()}>
      <div style={{ display: 'grid', gap: 6 }}>
        <span className="dt-label">Formato</span>
        <div className="dt-seg" role="group" aria-label="Formato">
          {FORMATS.map((f) => (
            <button key={f.id} type="button" aria-pressed={s.format === f.id} onClick={() => setS({ ...s, format: f.id })}>
              {f.label}
            </button>
          ))}
        </div>
      </div>
      <div style={{ display: 'grid', gap: 6 }}>
        <span className="dt-label">Tema de salida</span>
        <div className="dt-seg" role="group" aria-label="Tema de salida">
          {THEMES_OPT.map((t) => (
            <button key={t.id} type="button" aria-pressed={s.theme === t.id} onClick={() => setS({ ...s, theme: t.id })}>
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, cursor: 'pointer' }}>
        <span>Incluir pie técnico (título y versión/fecha)</span>
        <button
          type="button"
          role="switch"
          aria-checked={s.footer}
          onClick={() => setS({ ...s, footer: !s.footer })}
          style={{ width: 30, height: 18, borderRadius: 9, border: 0, padding: 2, cursor: 'pointer', background: s.footer ? v('accent') : v('line'), flex: 'none' }}
        >
          <span style={{ display: 'block', width: 14, height: 14, borderRadius: 7, background: '#fff', transform: s.footer ? 'translateX(12px)' : 'none', transition: 'transform 120ms' }} />
        </button>
      </label>
      <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span>Padding</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <input
            className="dt-input dt-mono"
            type="number"
            min={0}
            max={200}
            step={8}
            value={s.padding}
            onChange={(e) => setS({ ...s, padding: Math.max(0, Math.min(200, Number(e.target.value) || 0)) })}
            style={{ width: 64 }}
            aria-label="Padding en píxeles"
          />
          <span style={{ color: v('muted') }}>px</span>
        </span>
      </label>
      {error && <div style={{ color: v('danger') }}>{error}</div>}
      <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
        <button
          type="button"
          className="dt-btn"
          disabled={busy}
          style={{ border: `1px solid ${v('border')}`, padding: '0 10px' }}
          onClick={() =>
            run(async () => {
              await copyPng(doc, { ...opts, scale: s.format === 'png3' ? 3 : 2 })
              setCopied(true)
              setTimeout(() => setCopied(false), 1600)
            })
          }
        >
          {copied ? <Check size={14} strokeWidth={1.5} /> : <Copy size={14} strokeWidth={1.5} />}
          {copied ? 'Copiado' : 'Copiar PNG'}
        </button>
        <button
          type="button"
          className="dt-btn dt-btn-primary"
          disabled={busy}
          onClick={() =>
            run(async () => {
              if (s.format === 'svg') downloadSvg(doc, opts)
              else await downloadPng(doc, { ...opts, scale: s.format === 'png3' ? 3 : 2 })
              onClose()
            })
          }
        >
          <Download size={14} strokeWidth={1.5} />
          Descargar
        </button>
      </div>
    </div>
  )
}
