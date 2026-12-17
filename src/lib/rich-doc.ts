/* Converts between the stored question text (see math-text.ts) and the rich editor's document.
   Pure JSON in and out, so it is testable without a browser. The stored format stays plain text:
   drafts, published versions and grading never depend on the editor. */

import { segments } from './math-text'

export type InlineNode = { type: 'text'; text: string; marks?: { type: 'bold' }[] } | { type: 'mathInline'; attrs: { latex: string } }
export type ParagraphNode = { type: 'paragraph'; content?: InlineNode[] }
export type BlockNode =
  | ParagraphNode
  | { type: 'bulletList'; content: { type: 'listItem'; content: ParagraphNode[] }[] }
  | { type: 'mathBlock'; attrs: { latex: string } }
export interface DocNode {
  type: 'doc'
  content: BlockNode[]
}

/** rich: several lines, lists, display formulas. line: one line (answer options). */
export type FieldMode = 'rich' | 'line'

type Line = InlineNode[] | { display: string }

function pushText(into: InlineNode[], text: string) {
  text.split(/\*\*(.+?)\*\*/g).forEach((t, k) => {
    if (t) into.push(k % 2 ? { type: 'text', text: t, marks: [{ type: 'bold' }] } : { type: 'text', text: t })
  })
}

const paragraph = (content: InlineNode[]): ParagraphNode => (content.length ? { type: 'paragraph', content } : { type: 'paragraph' })

export function textToDoc(text: string, mode: FieldMode = 'rich'): DocNode {
  const segs = segments(text)

  if (mode === 'line') {
    const content: InlineNode[] = []
    for (const s of segs) {
      if (s.kind === 'math') content.push({ type: 'mathInline', attrs: { latex: s.value } })
      else pushText(content, s.value.replace(/\n+/g, ' '))
    }
    return { type: 'doc', content: [paragraph(content)] }
  }

  // Split into lines; a display formula is its own line and owns the line breaks around it.
  const lines: Line[] = []
  let cur: InlineNode[] = []
  let raw = '' // the current line's plain-text start, for spotting "- " bullets
  const starts: string[] = []
  segs.forEach((s, i) => {
    if (s.kind === 'math' && s.display) {
      if (cur.length) {
        lines.push(cur)
        starts.push(raw)
      }
      lines.push({ display: s.value })
      starts.push('')
      cur = []
      raw = ''
      return
    }
    if (s.kind === 'math') {
      cur.push({ type: 'mathInline', attrs: { latex: s.value } })
      raw += '\u0000'
      return
    }
    const prev = segs[i - 1]
    const next = segs[i + 1]
    const pieces = s.value.split('\n')
    if (prev?.kind === 'math' && prev.display && pieces.length > 1 && pieces[0] === '') pieces.shift()
    if (next?.kind === 'math' && next.display && pieces.length > 1 && pieces.at(-1) === '') pieces.pop()
    pieces.forEach((p, k) => {
      if (k > 0) {
        lines.push(cur)
        starts.push(raw)
        cur = []
        raw = ''
      }
      if (!cur.length) raw = p
      else raw += p
      pushText(cur, p)
    })
  })
  if (cur.length || !lines.length || !('display' in (lines.at(-1) as object))) {
    lines.push(cur)
    starts.push(raw)
  }

  const content: BlockNode[] = []
  lines.forEach((line, i) => {
    if ('display' in line) {
      content.push({ type: 'mathBlock', attrs: { latex: line.display } })
      return
    }
    const bullet = starts[i].match(/^[-•] /)
    if (!bullet) {
      content.push(paragraph(line))
      return
    }
    // Drop the "- " marker from the first text node.
    const items = [...line]
    const first = items[0]
    if (first?.type === 'text') {
      const rest = first.text.slice(bullet[0].length)
      if (rest) items[0] = { ...first, text: rest }
      else items.shift()
    }
    const last = content.at(-1)
    const item = { type: 'listItem' as const, content: [paragraph(items)] }
    if (last?.type === 'bulletList') last.content.push(item)
    else content.push({ type: 'bulletList', content: [item] })
  })
  return { type: 'doc', content }
}

function inlineText(raw: InlineNode[] = []): string {
  // Neighbouring text with the same boldness is one run (editor-only marks may have split it).
  const nodes: InlineNode[] = []
  for (const n of raw) {
    const prev = nodes.at(-1)
    const isBold = (x: InlineNode) => x.type === 'text' && Boolean(x.marks?.some((m) => m.type === 'bold'))
    if (n.type === 'text' && prev?.type === 'text' && isBold(n) === isBold(prev)) nodes[nodes.length - 1] = { ...prev, text: prev.text + n.text }
    else nodes.push(n)
  }
  return nodes
    .map((n) => {
      if (n.type === 'mathInline') return n.attrs.latex.trim() ? `$${n.attrs.latex.trim()}$` : ''
      const t = n.text.replace(/\$/g, '\\$')
      return n.marks?.some((m) => m.type === 'bold') && t.trim() ? `**${t}**` : t
    })
    .join('')
}

export function docToText(doc: DocNode, mode: FieldMode = 'rich'): string {
  const lines: string[] = []
  for (const block of doc.content ?? []) {
    if (block.type === 'paragraph') lines.push(inlineText(block.content))
    else if (block.type === 'mathBlock') {
      if (block.attrs.latex.trim()) lines.push(mode === 'line' ? `$${block.attrs.latex.trim()}$` : `$$${block.attrs.latex.trim()}$$`)
    } else for (const item of block.content) lines.push(`- ${item.content.map((p) => inlineText(p.content)).join(' ')}`)
  }
  const text = mode === 'line' ? lines.join(' ') : lines.join('\n')
  return text.replace(/\n+$/, '')
}
