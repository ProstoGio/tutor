/* Question text format, shared by the editor and (later) the quiz screen.

   Plain text with a few marks the admin rarely types by hand, because the editor toolbar writes them:
     $…$        inline formula (LaTeX)          \$  a literal dollar sign
     $$…$$      formula on its own line
     **…**      bold
     - item     bullet line
     a) …       numbered part of a problem (also "1." / "1)")
   Everything here is pure string work so it can be unit-tested and used on the server. */

/* ---------- symbols ---------- */

export interface Sym {
  char: string
  latex: string
  name: string
  /** What it usually means in school physics, shown as a hint. */
  hint?: string
}

export const GREEK_LOWER: Sym[] = [
  { char: 'α', latex: '\\alpha', name: 'alpha', hint: 'angle, angular acceleration' },
  { char: 'β', latex: '\\beta', name: 'beta', hint: 'angle, beta particle' },
  { char: 'γ', latex: '\\gamma', name: 'gamma', hint: 'gamma rays, Lorentz factor' },
  { char: 'δ', latex: '\\delta', name: 'delta', hint: 'small change' },
  { char: 'ε', latex: '\\varepsilon', name: 'epsilon', hint: 'EMF, permittivity' },
  { char: 'ζ', latex: '\\zeta', name: 'zeta' },
  { char: 'η', latex: '\\eta', name: 'eta', hint: 'efficiency, viscosity' },
  { char: 'θ', latex: '\\theta', name: 'theta', hint: 'angle' },
  { char: 'ι', latex: '\\iota', name: 'iota' },
  { char: 'κ', latex: '\\kappa', name: 'kappa', hint: 'conductivity' },
  { char: 'λ', latex: '\\lambda', name: 'lambda', hint: 'wavelength, decay constant' },
  { char: 'μ', latex: '\\mu', name: 'mu', hint: 'friction coefficient, micro-' },
  { char: 'ν', latex: '\\nu', name: 'nu', hint: 'frequency' },
  { char: 'ξ', latex: '\\xi', name: 'xi' },
  { char: 'π', latex: '\\pi', name: 'pi', hint: '3.14159…' },
  { char: 'ρ', latex: '\\rho', name: 'rho', hint: 'density, resistivity' },
  { char: 'σ', latex: '\\sigma', name: 'sigma', hint: 'surface charge, stress' },
  { char: 'τ', latex: '\\tau', name: 'tau', hint: 'torque, time constant' },
  { char: 'υ', latex: '\\upsilon', name: 'upsilon' },
  { char: 'φ', latex: '\\varphi', name: 'phi', hint: 'phase, angle, potential' },
  { char: 'χ', latex: '\\chi', name: 'chi' },
  { char: 'ψ', latex: '\\psi', name: 'psi', hint: 'wave function' },
  { char: 'ω', latex: '\\omega', name: 'omega', hint: 'angular velocity' },
]

/** Capitals that differ from Latin letters (Α, Β… look like A, B and aren't used). */
export const GREEK_UPPER: Sym[] = [
  { char: 'Γ', latex: '\\Gamma', name: 'Gamma' },
  { char: 'Δ', latex: '\\Delta', name: 'Delta', hint: 'change in (Δt, Δv)' },
  { char: 'Θ', latex: '\\Theta', name: 'Theta' },
  { char: 'Λ', latex: '\\Lambda', name: 'Lambda' },
  { char: 'Ξ', latex: '\\Xi', name: 'Xi' },
  { char: 'Π', latex: '\\Pi', name: 'Pi' },
  { char: 'Σ', latex: '\\Sigma', name: 'Sigma', hint: 'sum' },
  { char: 'Φ', latex: '\\Phi', name: 'Phi', hint: 'magnetic flux' },
  { char: 'Ψ', latex: '\\Psi', name: 'Psi' },
  { char: 'Ω', latex: '\\Omega', name: 'Omega', hint: 'ohm' },
]

export const SYMBOLS: Sym[] = [
  { char: '×', latex: '\\times', name: 'times' },
  { char: '·', latex: '\\cdot', name: 'dot' },
  { char: '÷', latex: '\\div', name: 'divide' },
  { char: '±', latex: '\\pm', name: 'plus-minus' },
  { char: '≈', latex: '\\approx', name: 'approximately' },
  { char: '≠', latex: '\\ne', name: 'not equal' },
  { char: '≤', latex: '\\le', name: 'less or equal' },
  { char: '≥', latex: '\\ge', name: 'greater or equal' },
  { char: '∝', latex: '\\propto', name: 'proportional to' },
  { char: '∞', latex: '\\infty', name: 'infinity' },
  { char: '°', latex: '^\\circ', name: 'degree' },
  { char: '→', latex: '\\to', name: 'arrow' },
  { char: '⇒', latex: '\\Rightarrow', name: 'implies' },
  { char: '√', latex: '\\sqrt{}', name: 'square root' },
  { char: '∑', latex: '\\sum', name: 'sum' },
  { char: '∫', latex: '\\int', name: 'integral' },
  { char: '∂', latex: '\\partial', name: 'partial' },
  { char: '∇', latex: '\\nabla', name: 'nabla' },
  { char: 'ℏ', latex: '\\hbar', name: 'h-bar', hint: 'reduced Planck constant' },
  { char: 'Å', latex: '\\text{Å}', name: 'ångström' },
  { char: '∠', latex: '\\angle', name: 'angle' },
  { char: '⊥', latex: '\\perp', name: 'perpendicular' },
  { char: '∥', latex: '\\parallel', name: 'parallel' },
  { char: '′', latex: "'", name: 'prime' },
]

const ALL_SYMS = [...GREEK_LOWER, ...GREEK_UPPER, ...SYMBOLS]
const GREEK_NAMES = [...GREEK_LOWER, ...GREEK_UPPER].map((g) => g.name).concat(['epsilon', 'phi', 'vartheta'])

/* ---------- unicode super/subscripts ---------- */

const SUP: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻', '−': '⁻', '=': '⁼', '(': '⁽', ')': '⁾', n: 'ⁿ', i: 'ⁱ',
}
const SUB: Record<string, string> = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  '+': '₊', '-': '₋', '−': '₋', '=': '₌', '(': '₍', ')': '₎',
  a: 'ₐ', e: 'ₑ', h: 'ₕ', i: 'ᵢ', k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ', o: 'ₒ', p: 'ₚ', r: 'ᵣ', s: 'ₛ', t: 'ₜ', u: 'ᵤ', v: 'ᵥ', x: 'ₓ',
}
const SUP_BACK = Object.fromEntries(Object.entries(SUP).filter(([k]) => k !== '−').map(([k, v]) => [v, k]))
const SUB_BACK = Object.fromEntries(Object.entries(SUB).filter(([k]) => k !== '−').map(([k, v]) => [v, k]))

/** "2" → "²", "-1" → "⁻¹". Null when a character has no Unicode superscript. */
export function toSuperscript(s: string): string | null {
  const out = [...s].map((c) => SUP[c])
  return s && out.every(Boolean) ? out.join('') : null
}

export function toSubscript(s: string): string | null {
  const out = [...s].map((c) => SUB[c])
  return s && out.every(Boolean) ? out.join('') : null
}

/* ---------- shorthand → LaTeX ---------- */

/** Reads a balanced group starting at s[i] (which is "(" or "{"). Returns its inside and the index after it. */
function group(s: string, i: number): { inner: string; end: number } | null {
  const open = s[i]
  const close = open === '(' ? ')' : open === '{' ? '}' : null
  if (!close) return null
  let depth = 0
  for (let j = i; j < s.length; j++) {
    if (s[j] === open) depth++
    else if (s[j] === close && --depth === 0) return { inner: s.slice(i + 1, j), end: j + 1 }
  }
  return null
}

/** Wraps what follows ^ or _ in braces: 10^2 → 10^{2}, x^-1 → x^{-1}, v_0 → v_{0}, x^(n+1) → x^{n+1}. */
function braceScripts(s: string): string {
  let out = ''
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    out += c
    if ((c !== '^' && c !== '_') || s[i - 1] === '\\') continue
    let j = i + 1
    while (s[j] === ' ') j++
    if (s[j] === '{') continue
    if (s[j] === '(') {
      const g = group(s, j)
      if (g) {
        out += `{${g.inner}}`
        i = g.end - 1
        continue
      }
    }
    const m = s.slice(j).match(/^(\\[a-zA-Z]+|[-+]?\d+(?:[.,]\d+)?|[-+]?[a-zA-Z]+|[-+]?\S)/)
    if (m) {
      out += `{${m[0]}}`
      i = j + m[0].length - 1
    }
  }
  return out
}

/* A fraction side: (group), a word or number, or a command with what it applies to (\Delta v),
   but never an operator such as \times. Braced arguments and ^{…}/_{…} stay attached. */
const OPERATORS = 'times|cdot|div|pm|mp|le|ge|ne|approx|to|Rightarrow|propto|equiv|sim'
const ATOM = String.raw`(?:\([^()]*\)|\\(?!(?:${OPERATORS})(?![A-Za-z]))[A-Za-z]+(?:\s*[A-Za-z0-9.,]+)?(?:\{[^{}]*\})*|[A-Za-z0-9.,]+(?:\{[^{}]*\})*)(?:[\^_]\{[^{}]*\})*`

/* Units written after a number and a space are set upright, as physics texts do: 20 m/s, 9.8 m/s², 5 kΩ.
   The space matters: "2g" is 2·g, "2 g" is two grams. */
const UNIT = '(?:min|atm|cal|h|[kMGmcμnp]?(?:Pa|Hz|eV|mol|Wb|rad|Ω|m|s|g|N|J|W|V|A|C|K|T|F|H|L))'
const POWER = String.raw`(?:\^\{?-?\d+\}?|[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+)?`
const UNITS = new RegExp(String.raw`(\d)\s+(${UNIT}${POWER}(?:(?:\s*[/·*]\s*|\s)${UNIT}${POWER})*)(?![A-Za-z0-9{\\])`, 'g')

function unitLatex(u: string): string {
  const body = u
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, (r) => `^{${[...r].map((c) => SUP_BACK[c]).join('')}}`)
    .replace(/\^\{?(-?\d+)\}?/g, '^{$1}')
    .replace(/\s*[·*]\s*/g, '\\cdot ')
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s+/g, '\\,')
    .replace(/Ω/g, '\\Omega ')
    .replace(/μ/g, '\\mu ')
  return `\\,\\mathrm{${body.trim()}}`
}
const FRACTION = new RegExp(`(${ATOM})\\s*/\\s*(${ATOM})`, 'g')
const unparen = (a: string) => (a.startsWith('(') && a.endsWith(')') ? a.slice(1, -1) : a)

/**
 * Turns what people type on a normal keyboard into LaTeX:
 *   10^2 → 10^{2}     3x10^8 → 3\times 10^{8}     v_0 → v_{0}      a/b → \frac{a}{b}
 *   sqrt(2gh) → \sqrt{2gh}   alpha, α → \alpha   <= → \le   +- → \pm   * → \cdot   30deg → 30^\circ
 * Text that is already LaTeX passes through unchanged.
 */
export function toLatex(input: string): string {
  let s = input.trim().replace(/\s+/g, ' ')

  // Unicode super/subscript runs: x² → x^{2}, v₀ → v_{0}
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ]+/g, (r) => `^{${[...r].map((c) => SUP_BACK[c]).join('')}}`)
  s = s.replace(/[₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₕᵢₖₗₘₙₒₚᵣₛₜᵤᵥₓ]+/g, (r) => `_{${[...r].map((c) => SUB_BACK[c]).join('')}}`)

  // Characters LaTeX treats specially.
  s = s.replace(/(?<!\\)([%#&])/g, '\\$1').replace(/(?<!\\)\$/g, '')

  // Units are set aside (as private-use placeholders) so later steps don't turn m/s into a fraction.
  const units: string[] = []
  s = s.replace(UNITS, (_, digit: string, u: string) => {
    units.push(unitLatex(u))
    return digit + String.fromCharCode(0xe000 + units.length - 1)
  })

  // ASCII operators.
  s = s
    .replace(/\+\/?-/g, ' \\pm ')
    .replace(/<=/g, ' \\le ')
    .replace(/>=/g, ' \\ge ')
    .replace(/!=/g, ' \\ne ')
    .replace(/~=/g, ' \\approx ')
    .replace(/->/g, ' \\to ')
    .replace(/=>/g, ' \\Rightarrow ')
    .replace(/(\d)\s*deg\b/g, '$1^\\circ')
    .replace(/(\d|\))\s*[x×*·]\s*10\s*\^/g, '$1 \\times 10^')

  // Unicode symbols and Greek → commands (the trailing space keeps "\alpha t" from becoming "\alphat").
  for (const sym of ALL_SYMS) {
    if (sym.char === '√' || sym.char === '′') continue
    if (s.includes(sym.char)) s = s.split(sym.char).join(sym.latex + ' ')
  }

  // Greek names written out: alpha → \alpha (not inside other words or existing commands).
  s = s.replace(new RegExp(`(?<![\\\\A-Za-z])(${GREEK_NAMES.join('|')})(?![A-Za-z])`, 'g'), (name) => {
    const fixed = name === 'epsilon' ? 'varepsilon' : name === 'phi' ? 'varphi' : name
    return `\\${fixed} `
  })

  // Functions.
  s = s.replace(/(?<![\\A-Za-z])(sin|cos|tan|cot|arcsin|arccos|arctan|ln|log|exp|lim)(?![A-Za-z])/g, '\\$1')
  for (let k = s.indexOf('sqrt'); k !== -1; k = s.indexOf('sqrt', k + 1)) {
    if (s[k - 1] === '\\' || /[A-Za-z]/.test(s[k - 1] ?? '')) continue
    const g = group(s, k + 4)
    if (g) s = `${s.slice(0, k)}\\sqrt{${g.inner}}${s.slice(g.end)}`
  }
  s = s.replace(/√\s*(\{[^{}]*\}|\([^()]*\)|[A-Za-z0-9.]+)/g, (_, a: string) => `\\sqrt{${a.replace(/^[({]|[)}]$/g, '')}}`)

  s = braceScripts(s)
  s = s.replace(/(?<!\\)\*/g, ' \\cdot ')
  s = s.replace(FRACTION, (_, a: string, b: string) => `\\frac{${unparen(a)}}{${unparen(b)}}`)

  s = s.replace(/[\ue000-\uefff]/g, (c) => units[c.charCodeAt(0) - 0xe000])
  return s.replace(/\s+/g, ' ').replace(/\s+([}^_)\],])/g, '$1').trim()
}

/* ---------- parsing ---------- */

export type Segment = { kind: 'text'; value: string; start: number; end: number } | { kind: 'math'; value: string; display: boolean; start: number; end: number }

/** Splits text into plain parts and formulas. An unclosed "$" stays literal text. */
export function segments(text: string): Segment[] {
  const out: Segment[] = []
  let buf = ''
  let bufStart = 0
  const flush = (end: number) => {
    if (buf) out.push({ kind: 'text', value: buf, start: bufStart, end })
    buf = ''
  }
  let i = 0
  while (i < text.length) {
    const c = text[i]
    if (c === '\\' && text[i + 1] === '$') {
      if (!buf) bufStart = i
      buf += '$'
      i += 2
      continue
    }
    if (c === '$') {
      const display = text[i + 1] === '$'
      const open = display ? 2 : 1
      let j = i + open
      let close = -1
      for (; j < text.length; j++) {
        if (text[j] === '\\') {
          j++
          continue
        }
        if (text[j] === '$' && (!display || text[j + 1] === '$')) {
          close = j
          break
        }
        // Inline formulas end at a blank line, so a lone "$5" doesn't swallow the rest.
        if (!display && text[j] === '\n' && text[j + 1] === '\n') break
      }
      if (close !== -1 && text.slice(i + open, close).trim()) {
        flush(i)
        out.push({ kind: 'math', value: text.slice(i + open, close).trim(), display, start: i, end: close + open })
        i = close + open
        continue
      }
    }
    if (!buf) bufStart = i
    buf += c
    i++
  }
  flush(text.length)
  return out
}

/** The formula the cursor is in, if any. */
export function mathAt(text: string, pos: number): Extract<Segment, { kind: 'math' }> | null {
  for (const s of segments(text)) if (s.kind === 'math' && pos > s.start && pos < s.end) return s
  return null
}

export type Inline = { t: 'text'; v: string; bold?: boolean } | { t: 'math'; v: string }
export type Block =
  | { type: 'p'; inlines: Inline[] }
  | { type: 'bullet'; inlines: Inline[] }
  | { type: 'part'; label: string; inlines: Inline[] }
  | { type: 'math'; v: string }
  | { type: 'gap' }

function boldSplit(v: string, into: Inline[]) {
  const parts = v.split(/\*\*(.+?)\*\*/g)
  parts.forEach((p, k) => p && into.push({ t: 'text', v: p, bold: k % 2 === 1 }))
}

/** Lays text out as blocks: paragraphs, bullets, problem parts and display formulas. */
export function parseRich(text: string): Block[] {
  const lines: Inline[][] = [[]]
  const blocks: Block[] = []
  const pending: (Inline[] | { math: string })[] = []

  // The line break right before and right after a display formula belongs to it, not a blank line.
  const segs = segments(text)
  segs.forEach((seg, i) => {
    if (seg.kind === 'math' && seg.display) {
      const line = lines.pop()!
      if (line.length) pending.push(line)
      pending.push({ math: seg.value })
      lines.push([])
      return
    }
    if (seg.kind === 'math') {
      lines[lines.length - 1].push({ t: 'math', v: seg.value })
      return
    }
    const prev = segs[i - 1]
    const next = segs[i + 1]
    const pieces = seg.value.split('\n')
    if (prev?.kind === 'math' && prev.display && pieces.length > 1 && !pieces[0].trim()) pieces.shift()
    if (next?.kind === 'math' && next.display && pieces.length > 1 && !pieces.at(-1)!.trim()) pieces.pop()
    pieces.forEach((piece, k) => {
      if (k > 0) {
        pending.push(lines.pop()!)
        lines.push([])
      }
      if (piece) lines[lines.length - 1].push({ t: 'text', v: piece })
    })
  })
  pending.push(lines.pop()!)

  let lastWasGap = true
  for (const item of pending) {
    if ('math' in item) {
      blocks.push({ type: 'math', v: item.math })
      lastWasGap = false
      continue
    }
    const first = item[0]
    const raw = first?.t === 'text' ? first.v : ''
    if (!item.length || (item.length === 1 && !raw.trim())) {
      if (!lastWasGap) blocks.push({ type: 'gap' })
      lastWasGap = true
      continue
    }
    lastWasGap = false
    const inlines: Inline[] = []
    const rest = (strip: number) => {
      if (first.t === 'text') boldSplit(first.v.slice(strip), inlines)
      for (const x of item.slice(1)) {
        if (x.t === 'text') boldSplit(x.v, inlines)
        else inlines.push(x)
      }
    }
    const bullet = raw.match(/^\s*[-•]\s+/)
    const part = raw.match(/^\s*(\(?[a-h]\)|\d{1,2}[.)])\s+/)
    if (bullet) {
      rest(bullet[0].length)
      blocks.push({ type: 'bullet', inlines })
    } else if (part) {
      rest(part[0].length)
      blocks.push({ type: 'part', label: part[1], inlines })
    } else {
      rest(0)
      blocks.push({ type: 'p', inlines })
    }
  }
  while (blocks.at(-1)?.type === 'gap') blocks.pop()
  return blocks
}

/** Whether text uses any formatting worth previewing. */
export function hasMarkup(text: string): boolean {
  return segments(text).some((s) => s.kind === 'math') || /\*\*.+?\*\*/.test(text) || /^\s*([-•]|\(?[a-h]\)|\d{1,2}[.)])\s/m.test(text)
}

/* ---------- editing commands ---------- */

/** An edit to a text field: replace [from, to) with text, then select [selFrom, selTo) (absolute). */
export interface TextEdit {
  from: number
  to: number
  text: string
  selFrom: number
  selTo: number
}

const lineStart = (v: string, p: number) => v.lastIndexOf('\n', p - 1) + 1

/** Formula tool: converts the selection (or the formula the cursor is in) to LaTeX inside $…$. */
export function formulaEdit(value: string, start: number, end: number, display = false): TextEdit {
  const inside = mathAt(value, start)
  if (start === end && inside) {
    const latex = toLatex(inside.value)
    const d = display || inside.display
    const text = d ? `$$${latex}$$` : `$${latex}$`
    return { from: inside.start, to: inside.end, text, selFrom: inside.start + text.length, selTo: inside.start + text.length }
  }
  const sel = value.slice(start, end)
  if (!sel.trim()) {
    const text = display ? '$$ $$' : '$ $'
    const off = display ? 2 : 1
    return { from: start, to: end, text, selFrom: start + off, selTo: start + off + 1 }
  }
  const lead = sel.match(/^\s*/)![0]
  const trail = sel.match(/\s*$/)![0]
  const latex = toLatex(sel)
  let text = display ? `$$${latex}$$` : `$${latex}$`
  if (display) {
    const before = value.slice(0, start)
    const after = value.slice(end)
    if (before && !before.endsWith('\n')) text = `\n${text}`
    if (after && !after.startsWith('\n')) text = `${text}\n`
    return { from: start, to: end, text, selFrom: start + text.length, selTo: start + text.length }
  }
  text = lead + text + trail
  return { from: start, to: end, text, selFrom: start + text.length - trail.length, selTo: start + text.length - trail.length }
}

/** Inserts a symbol: its LaTeX command inside a formula, the Unicode character in plain text. */
export function symbolEdit(value: string, start: number, end: number, sym: Sym, allowLatex = true): TextEdit {
  const inMath = allowLatex && mathAt(value, start)
  let text = inMath ? sym.latex : sym.char
  if (inMath && /^\\[A-Za-z]+$/.test(text) && /[A-Za-z]/.test(value[end] ?? '')) text += ' '
  const caret = inMath && sym.latex.endsWith('{}') ? start + text.length - 1 : start + text.length
  return { from: start, to: end, text, selFrom: caret, selTo: caret }
}

/** Superscript/subscript: ^{…} inside a formula; Unicode ² / ₂ in text when possible, else a small formula. */
export function scriptEdit(value: string, start: number, end: number, kind: 'sup' | 'sub', allowLatex = true): TextEdit {
  const sel = value.slice(start, end)
  const mark = kind === 'sup' ? '^' : '_'
  if (allowLatex && mathAt(value, start)) {
    const text = `${mark}{${sel}}`
    return { from: start, to: end, text, selFrom: start + 2, selTo: start + 2 + sel.length }
  }
  const uni = kind === 'sup' ? toSuperscript(sel || '2') : toSubscript(sel || '0')
  if (uni || !allowLatex) {
    const text = uni ?? sel
    return { from: start, to: end, text, selFrom: start, selTo: start + text.length }
  }
  const text = `${'$'}{}${mark}{${sel}}$`
  return { from: start, to: end, text, selFrom: start + text.length, selTo: start + text.length }
}

/** Wraps the selection in **bold** (or removes it when already bold). */
export function boldEdit(value: string, start: number, end: number): TextEdit {
  const sel = value.slice(start, end)
  if (value.slice(start - 2, start) === '**' && value.slice(end, end + 2) === '**') {
    return { from: start - 2, to: end + 2, text: sel, selFrom: start - 2, selTo: end - 2 }
  }
  const text = `**${sel}**`
  return { from: start, to: end, text, selFrom: start + 2, selTo: start + 2 + sel.length }
}

/** Puts a block on its own lines at the cursor. `caret` is where the cursor goes inside `block`. */
export function blockEdit(value: string, start: number, end: number, block: string, caret = block.length): TextEdit {
  const before = value.slice(0, start)
  const pre = before && !before.endsWith('\n') ? '\n' : ''
  const after = value.slice(end)
  const post = after && !after.startsWith('\n') ? '\n' : ''
  const text = pre + block + post
  const at = start + pre.length + caret
  return { from: start, to: end, text, selFrom: at, selTo: at }
}

/** Adds (or removes) a line prefix such as "- " on every selected line. */
export function prefixLinesEdit(value: string, start: number, end: number, prefix: string): TextEdit {
  const from = lineStart(value, start)
  const nl = value.indexOf('\n', end)
  const to = nl === -1 ? value.length : nl
  const lines = value.slice(from, to).split('\n')
  const all = lines.every((l) => l.startsWith(prefix))
  const text = lines.map((l) => (all ? l.slice(prefix.length) : prefix + l)).join('\n')
  return { from, to, text, selFrom: from + text.length, selTo: from + text.length }
}

/**
 * Inserts a LaTeX template such as \frac{…}{…} around the selection. Outside a formula the
 * template becomes a new $…$ formula. The cursor lands in the first empty {} slot.
 */
export function templateEdit(value: string, start: number, end: number, open: string, close: string): TextEdit {
  const inMath = Boolean(mathAt(value, start))
  const sel = value.slice(start, end).trim()
  const core = open + (sel && !inMath ? toLatex(sel) : sel) + close
  const text = inMath ? core : `$${core}$`
  const slot = core.indexOf('{}')
  const caret = start + (inMath ? 0 : 1) + (slot === -1 ? core.length : slot + 1)
  return { from: start, to: end, text, selFrom: caret, selTo: caret }
}

/** Template for a structured problem statement. */
export const GIVEN_FIND = '**Given:**\n- \n\n**Find:**\n- '
export const PARTS = 'a) \nb) \nc) '

/** How an inline formula is typeset: fractions, sums and integrals at full size so they stay
 *  readable inside a line of text (the editor and the student view both use this). */
export function inlineTex(latex: string): string {
  return /\\(d?frac|sum|int|prod|lim)\b/.test(latex) ? `\\displaystyle ${latex}` : latex
}

