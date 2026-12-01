/**
 * Rasterizado a PNG (2x / 3x) con fondo configurable; descarga o copia al portapapeles.
 * Las fuentes del documento (Inter / JetBrains Mono) se incrustan como data URL para que
 * el SVG renderizado como imagen no caiga en fuentes del sistema.
 */
import type { DiagramDocument } from '../types'
import { buildExportSvg, downloadBlob, fileSafe, type SvgExportOptions } from './exportSvg'

export interface PngExportOptions extends SvgExportOptions {
  scale: 2 | 3
  embedFonts?: boolean
}

let fontCssCache: Promise<string> | null = null

/** Recolecta @font-face de Inter / JetBrains Mono (subset latino) y las incrusta en base64. */
export function collectFontCss(): Promise<string> {
  if (fontCssCache) return fontCssCache
  fontCssCache = (async () => {
    const rules: CSSFontFaceRule[] = []
    for (const sheet of Array.from(document.styleSheets)) {
      let list: CSSRuleList
      try {
        list = sheet.cssRules
      } catch {
        continue // hoja de otro origen
      }
      for (const r of Array.from(list)) {
        if (r instanceof CSSFontFaceRule) {
          const fam = r.style.getPropertyValue('font-family')
          const range = r.style.getPropertyValue('unicode-range')
          const weight = r.style.getPropertyValue('font-weight')
          const style = r.style.getPropertyValue('font-style')
          if (!/Inter|JetBrains Mono/i.test(fam) || /italic/i.test(style)) continue
          if (range && !/U\+0000-00FF/i.test(range)) continue
          if (weight && !/^(400|500|600|700)$/.test(weight.trim()) && !/\d+ \d+/.test(weight)) continue
          rules.push(r)
        }
      }
    }
    const out: string[] = []
    for (const r of rules.slice(0, 12)) {
      const src = r.style.getPropertyValue('src')
      const m = src.match(/url\(["']?([^"')]+\.woff2[^"')]*)["']?\)/) ?? src.match(/url\(["']?([^"')]+)["']?\)/)
      if (!m) continue
      try {
        const href = new URL(m[1], r.parentStyleSheet?.href ?? location.href).href
        const buf = await (await fetch(href)).arrayBuffer()
        let bin = ''
        const bytes = new Uint8Array(buf)
        for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
        const css = r.cssText.replace(/src:[^;]+;/, `src: url(data:font/woff2;base64,${btoa(bin)}) format('woff2');`)
        out.push(css)
      } catch {
        /* sin la fuente: se usa la del sistema */
      }
    }
    return out.join('\n')
  })()
  return fontCssCache
}

export async function renderPngBlob(doc: DiagramDocument, opts: PngExportOptions): Promise<Blob> {
  const fontCss = opts.embedFonts === false ? '' : await collectFontCss().catch(() => '')
  const { svg, width, height } = buildExportSvg(doc, { ...opts, fontCss: (opts.fontCss ?? '') + fontCss })
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }))
  try {
    const img = new Image()
    img.decoding = 'async'
    await new Promise<void>((res, rej) => {
      img.onload = () => res()
      img.onerror = () => rej(new Error('No se pudo rasterizar el SVG'))
      img.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * opts.scale)
    canvas.height = Math.round(height * opts.scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D no disponible')
    ctx.scale(opts.scale, opts.scale)
    ctx.drawImage(img, 0, 0, width, height)
    return await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('PNG vacío'))), 'image/png'))
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function downloadPng(doc: DiagramDocument, opts: PngExportOptions) {
  const blob = await renderPngBlob(doc, opts)
  downloadBlob(blob, `${fileSafe(doc.title)}@${opts.scale}x.png`)
}

/** Copia el PNG al portapapeles (navigator.clipboard.write). */
export async function copyPng(doc: DiagramDocument, opts: PngExportOptions): Promise<void> {
  if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') throw new Error('El navegador no permite copiar imágenes')
  // Safari exige pasar la promesa dentro del gesto del usuario
  const item = new ClipboardItem({ 'image/png': renderPngBlob(doc, opts) })
  await navigator.clipboard.write([item])
}
