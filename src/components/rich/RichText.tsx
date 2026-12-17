import katex from 'katex'
import 'katex/dist/katex.min.css'
import { Fragment } from 'react'
import { inlineTex, parseRich, segments, type Inline } from '@/lib/math-text'
import './rich.css'

/* Renders question text (see src/lib/math-text.ts for the format). Plain text goes through React,
   so it is escaped; only KaTeX's own output is inserted as HTML, with untrusted commands disabled. */

const OPTIONS = {
  throwOnError: false,
  trust: false,
  strict: 'ignore',
  maxSize: 20,
  maxExpand: 200,
  output: 'htmlAndMathml',
} as const

function math(tex: string, displayMode: boolean) {
  return katex.renderToString(displayMode ? tex : inlineTex(tex), { ...OPTIONS, displayMode })
}

function Text({ x }: { x: Extract<Inline, { t: 'text' }> }) {
  return x.bold ? <strong>{x.v}</strong> : <>{x.v}</>
}

/** Browsers may break a line right after a formula, leaving "." or "," alone at the start of the
 *  next line. A formula and the punctuation right after it are kept together. */
function Inlines({ items }: { items: Inline[] }) {
  const out: React.ReactNode[] = []
  for (let i = 0; i < items.length; i++) {
    const x = items[i]
    if (x.t === 'text') {
      out.push(<Text key={i} x={x} />)
      continue
    }
    const formula = <span className="rt__math" dangerouslySetInnerHTML={{ __html: math(x.v, false) }} />
    const next = items[i + 1]
    const punct = next?.t === 'text' ? next.v.match(/^[.,;:!?)\]…»”’]+/)?.[0] : undefined
    if (next?.t === 'text' && punct) {
      out.push(
        <span key={i} className="rt__nobr">
          {formula}
          <Text x={{ ...next, v: punct }} />
        </span>,
      )
      if (next.v.length > punct.length) out.push(<Text key={`${i}r`} x={{ ...next, v: next.v.slice(punct.length) }} />)
      i++
    } else out.push(<Fragment key={i}>{formula}</Fragment>)
  }
  return out
}

export function RichText({ text, className }: { text: string; className?: string }) {
  const blocks = parseRich(text)
  return (
    <div className={`rt ${className ?? ''}`}>
      {blocks.map((b, i) => {
        switch (b.type) {
          case 'gap':
            return <div key={i} className="rt__gap" aria-hidden="true" />
          case 'math':
            return <div key={i} className="rt__display" dangerouslySetInnerHTML={{ __html: math(b.v, true) }} />
          case 'bullet':
            return (
              <p key={i} className="rt__bullet">
                <Inlines items={b.inlines} />
              </p>
            )
          case 'part':
            return (
              <p key={i} className="rt__part">
                <span className="rt__label">{b.label}</span>
                <span>
                  <Inlines items={b.inlines} />
                </span>
              </p>
            )
          default:
            return (
              <p key={i} className="rt__p">
                <Inlines items={b.inlines} />
              </p>
            )
        }
      })}
    </div>
  )
}

/** Single-line text such as an answer option: formulas and bold, no blocks. */
export function RichLine({ text }: { text: string }) {
  const items: Inline[] = []
  for (const s of segments(text)) {
    if (s.kind === 'math') items.push({ t: 'math', v: s.value })
    else s.value.split(/\*\*(.+?)\*\*/g).forEach((v, k) => v && items.push({ t: 'text', v, bold: k % 2 === 1 }))
  }
  return (
    <span className="rt rt--line">
      <Inlines items={items} />
    </span>
  )
}

/** Formulas that KaTeX can't read, with its message, so the editor can point at them. */
export function formulaErrors(text: string): { tex: string; message: string }[] {
  const out: { tex: string; message: string }[] = []
  for (const s of segments(text)) {
    if (s.kind !== 'math') continue
    try {
      katex.renderToString(s.value, { ...OPTIONS, throwOnError: true, displayMode: s.display })
    } catch (e) {
      out.push({ tex: s.value, message: e instanceof Error ? e.message.replace(/^KaTeX parse error:\s*/, '') : 'Unreadable formula' })
    }
  }
  return out
}
