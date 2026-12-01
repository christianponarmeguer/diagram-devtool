/**
 * Tokens de color. El render usa SIEMPRE `var(--color-*)` (cambio de tema instantáneo);
 * la exportación sustituye esas variables por hex reales según el tema elegido.
 * Los nombres --color-* coinciden con src/styles/index.css de DevTool;
 * los --color-dg-* son propios de diagramas (definidos en diagrams.css).
 */

export type ThemeName = 'dark' | 'light'

export const TOKEN_VARS = {
  canvas: '--color-canvas',
  card: '--color-surface',
  header: '--color-subtle',
  border: '--color-line',
  line: '--color-line-strong',
  text: '--color-ink',
  muted: '--color-muted',
  accent: '--color-accent',
  accentBg: '--color-accent-bg',
  onAccent: '--color-on-accent',
  danger: '--color-danger',
  table: '--color-dg-table',
  view: '--color-dg-view',
  locked: '--color-dg-locked',
  spatial: '--color-dg-spatial',
  func: '--color-dg-function',
  trigger: '--color-dg-trigger',
  file: '--color-dg-file',
  grid: '--color-dg-grid',
  note: '--color-dg-note',
  noteBorder: '--color-dg-note-border',
  guide: '--color-dg-guide',
  /** Trazos de conexión (en claro más fuerte que --color-line-strong). */
  edge: '--color-dg-edge',
  /** Puntas de flecha, lifelines y activaciones. */
  arrow: '--color-dg-arrow',
} as const

export type TokenKey = keyof typeof TOKEN_VARS

/** Mapas explícitos para exportación portable (Precision Studio). */
export const THEMES: Record<ThemeName, Record<TokenKey, string>> = {
  dark: {
    canvas: '#0B0E14',
    card: '#12161F',
    header: '#151A24',
    border: '#242C3C',
    line: '#354157',
    text: '#F1F5F9',
    muted: '#94A3B8',
    accent: '#60A5FA',
    accentBg: '#16253B',
    onAccent: '#0B0E14',
    danger: '#F87171',
    table: '#60A5FA',
    view: '#22D3EE',
    locked: '#F59E0B',
    spatial: '#34D399',
    func: '#A78BFA',
    trigger: '#FBBF24',
    file: '#94A3B8',
    grid: '#1C2230',
    note: '#151A24',
    noteBorder: '#3B4760',
    guide: '#3B82F6',
    edge: '#354157',
    arrow: '#354157',
  },
  light: {
    canvas: '#F2F4F7',
    card: '#FFFFFF',
    header: '#F8FAFC',
    border: '#E2E8F0',
    line: '#CBD5E1',
    text: '#0F172A',
    muted: '#64748B',
    accent: '#2563EB',
    accentBg: '#EAF1FF',
    onAccent: '#FFFFFF',
    danger: '#DC2626',
    table: '#2563EB',
    view: '#0891B2',
    locked: '#D97706',
    spatial: '#059669',
    func: '#7C3AED',
    trigger: '#D97706',
    file: '#64748B',
    grid: '#D9DEE6',
    note: '#FFFFFF',
    noteBorder: '#CBD5E1',
    guide: '#1D4ED8',
    edge: '#94A3B8',
    arrow: '#64748B',
  },
}

/** `var(--color-…)` para usar en style={{ fill: v('card') }}. */
export const v = (k: TokenKey): string => `var(${TOKEN_VARS[k]})`

export const FONT_SANS = "Inter, ui-sans-serif, system-ui, sans-serif"
export const FONT_MONO = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace"

/** Lee los valores actuales de las variables CSS en `el` (tema "Actual"). */
export function resolveLiveTokens(el: Element): Record<TokenKey, string> {
  const cs = getComputedStyle(el)
  const fallback = THEMES[detectTheme(el)]
  const out = {} as Record<TokenKey, string>
  for (const k of Object.keys(TOKEN_VARS) as TokenKey[]) {
    const val = cs.getPropertyValue(TOKEN_VARS[k]).trim()
    out[k] = val || fallback[k]
  }
  return out
}

/** Tema efectivo: clase .dark en un ancestro (convención de useThemeStore). */
export function detectTheme(el: Element | null): ThemeName {
  if (el?.closest('.dark')) return 'dark'
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) return 'dark'
  return 'light'
}

/** Mapa nombre-de-variable → valor, a partir de un mapa de tokens. */
export function varMap(tokens: Record<TokenKey, string>): Record<string, string> {
  const m: Record<string, string> = {}
  for (const k of Object.keys(TOKEN_VARS) as TokenKey[]) m[TOKEN_VARS[k]] = tokens[k]
  return m
}

/** Sustituye `var(--x)` / `var(--x, fallback)` en un texto por el valor del mapa. */
export function resolveCssVars(text: string, map: Record<string, string>): string {
  let out = text
  // Repetir por si hay var() anidados en fallbacks
  for (let i = 0; i < 3 && out.includes('var('); i++) {
    out = out.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\))?[^()]*))?\)/g, (m, name: string, fb?: string) => {
      if (name in map) return map[name]
      return fb?.trim() || m
    })
  }
  return out
}

/** Color de acento por tipo de nodo (franja superior / chip). */
export function kindColor(kind: string | undefined): TokenKey {
  switch (kind) {
    case 'view':
    case 'matview':
      return 'view'
    case 'trigger':
      return 'trigger'
    case 'function':
    case 'transform':
      return 'func'
    case 'file':
      return 'file'
    case 'source':
      return 'spatial'
    case 'target':
      return 'accent'
    case 'interface':
      return 'view'
    case 'abstract':
      return 'func'
    case 'enum':
      return 'trigger'
    default:
      return 'table'
  }
}
