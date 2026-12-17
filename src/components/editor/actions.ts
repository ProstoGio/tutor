import type { Editor, JSONContent } from '@tiptap/core'
import { NodeSelection } from '@tiptap/pm/state'
import { scriptEdit, toLatex, toSubscript, toSuperscript, type Sym, type TextEdit } from '@/lib/math-text'

/* What the formatting toolbar does, for the two kinds of fields it can act on:
   - the rich editor (question text, options, marking notes), where formulas are typeset nodes;
   - a plain input: typed answers ("plain", no LaTeX) or the formula panel's code box ("latex"). */

export type FieldEl = HTMLTextAreaElement | HTMLInputElement
export type FieldKind = 'rich' | 'line' | 'plain' | 'latex'

export type Target =
  | { type: 'editor'; editor: Editor; kind: 'rich' | 'line'; editMath: (pos: number, caret?: number) => void }
  | { type: 'input'; el: FieldEl; kind: 'plain' | 'latex' }

export type ToolAction = 'formula' | 'display' | 'sup' | 'sub' | 'frac' | 'sqrt' | 'vec' | 'bold' | 'bullets' | 'parts' | 'given' | { sym: Sym }

const TEMPLATES = { frac: ['\\frac{', '}{}'], sqrt: ['\\sqrt{', '}'], vec: ['\\vec{', '}'] } as const

/** Whether an action makes sense in this kind of field. */
export function allowed(action: ToolAction, kind: FieldKind): boolean {
  if (typeof action === 'object' || action === 'sup' || action === 'sub') return true
  if (kind === 'plain') return false
  if (kind === 'latex') return action === 'frac' || action === 'sqrt' || action === 'vec'
  if (kind === 'line') return !['display', 'bullets', 'parts', 'given'].includes(action)
  return true
}

export function inputKind(el: Element): 'plain' | 'latex' | null {
  const k = (el as HTMLElement).dataset?.kind
  return k === 'plain' || k === 'latex' ? k : null
}

/* ---------- plain inputs ---------- */

/** Writes an edit into an input so React sees it and the browser's undo (Ctrl+Z) still works. */
function writeEdit(el: FieldEl, ed: TextEdit) {
  const expected = el.value.slice(0, ed.from) + ed.text + el.value.slice(ed.to)
  el.focus()
  el.setSelectionRange(ed.from, ed.to)
  let done = false
  try {
    done = document.execCommand('insertText', false, ed.text)
  } catch {
    done = false
  }
  if (!done || el.value !== expected) {
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')?.set
    setter?.call(el, expected)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  }
  el.setSelectionRange(ed.selFrom, ed.selTo)
  requestAnimationFrame(() => el.setSelectionRange(ed.selFrom, ed.selTo))
}

function runInput(el: FieldEl, kind: 'plain' | 'latex', action: ToolAction) {
  const v = el.value
  const s = el.selectionStart ?? v.length
  const e = el.selectionEnd ?? s
  const sel = v.slice(s, e)
  const insert = (text: string, caret = text.length) => writeEdit(el, { from: s, to: e, text, selFrom: s + caret, selTo: s + caret })

  if (kind === 'plain') {
    if (typeof action === 'object') insert(action.sym.char)
    else if (action === 'sup' || action === 'sub') writeEdit(el, scriptEdit(v, s, e, action, false))
    return
  }
  // The formula panel: everything is LaTeX.
  if (typeof action === 'object') {
    const { latex } = action.sym
    const text = /^\\[A-Za-z]+$/.test(latex) && /[A-Za-z]/.test(v[e] ?? '') ? `${latex} ` : latex
    insert(text, latex.endsWith('{}') ? text.length - 1 : text.length)
  } else if (action === 'sup' || action === 'sub') {
    const text = `${action === 'sup' ? '^' : '_'}{${sel}}`
    insert(text, sel ? text.length : 2)
  } else if (action === 'frac' || action === 'sqrt' || action === 'vec') {
    const [open, close] = TEMPLATES[action]
    const text = open + sel + close
    const slot = text.indexOf('{}')
    insert(text, slot === -1 ? text.length : slot + 1)
  }
}

/* ---------- rich editor ---------- */

const isMath = (name: string) => name === 'mathInline' || name === 'mathBlock'

/** Finds the empty formula just inserted at or after `from`. */
function findEmptyMath(editor: Editor, from: number, type: string): number | null {
  let found: number | null = null
  editor.state.doc.descendants((node, pos) => {
    if (found !== null) return false
    if (node.type.name === type && !node.attrs.latex && pos >= from - 2) found = pos
    return true
  })
  return found
}

/** Puts the cursor at the end of the first empty-ish textblock at or after `from` matching `test`. */
function cursorInto(editor: Editor, from: number, test: (text: string) => boolean) {
  let target: number | null = null
  editor.state.doc.descendants((node, pos) => {
    if (target !== null) return false
    if (node.isTextblock && pos >= from - 1 && test(node.textContent)) target = pos + 1 + node.content.size
    return true
  })
  if (target !== null) editor.commands.setTextSelection(target)
}

const text = (t: string): JSONContent => ({ type: 'text', text: t })
const bold = (t: string): JSONContent => ({ type: 'text', text: t, marks: [{ type: 'bold' }] })
const para = (...content: JSONContent[]): JSONContent => (content.length ? { type: 'paragraph', content } : { type: 'paragraph' })
const list = (): JSONContent => ({ type: 'bulletList', content: [{ type: 'listItem', content: [para()] }] })

function runEditor(t: Extract<Target, { type: 'editor' }>, action: ToolAction) {
  const { editor } = t
  const { selection, doc } = editor.state
  const { from, to } = selection
  const mathSelected = selection instanceof NodeSelection && isMath(selection.node.type.name)
  const selected = doc.textBetween(from, to, ' ', (leaf) => (isMath(leaf.type.name) ? ` ${leaf.attrs.latex} ` : ''))

  const insertMath = (latex: string, type: 'mathInline' | 'mathBlock' = 'mathInline', caret?: number) => {
    const lead = selected.trim() ? selected.match(/^\s*/)![0] : ''
    const trail = selected.trim() ? selected.match(/\s*$/)![0] : ''
    const node: JSONContent = { type, attrs: { latex } }
    const content = type === 'mathInline' ? [lead && text(lead), node, trail && text(trail)].filter(Boolean) : node
    editor.chain().focus().insertContentAt({ from, to }, content as JSONContent).run()
    if (!latex || caret !== undefined) {
      const pos = findEmptyMath(editor, from, type) ?? (caret !== undefined ? from + (lead ? lead.length : 0) : null)
      if (pos !== null) t.editMath(pos, caret)
    }
  }

  if (typeof action === 'object') {
    // With a formula selected, put the character after it rather than replacing it.
    if (mathSelected) editor.chain().focus().setTextSelection(to).insertContent(text(action.sym.char)).run()
    else editor.chain().focus().insertContent(text(action.sym.char)).run()
    return
  }

  switch (action) {
    case 'formula':
    case 'display': {
      if (mathSelected) return t.editMath(from)
      const latex = selected.trim() ? toLatex(selected) : ''
      return insertMath(latex, action === 'display' && t.kind === 'rich' ? 'mathBlock' : 'mathInline')
    }
    case 'sup':
    case 'sub': {
      if (mathSelected) return t.editMath(from)
      const uni = action === 'sup' ? toSuperscript(selected || '2') : toSubscript(selected || '0')
      if (uni) {
        editor.chain().focus().insertContentAt({ from, to }, text(uni)).run()
        return
      }
      return insertMath(`{}${action === 'sup' ? '^' : '_'}{${toLatex(selected)}}`)
    }
    case 'frac':
    case 'sqrt':
    case 'vec': {
      if (mathSelected) return t.editMath(from)
      const [open, close] = TEMPLATES[action]
      const latex = open + (selected.trim() ? toLatex(selected) : '') + close
      const slot = latex.indexOf('{}')
      return insertMath(latex, 'mathInline', slot === -1 ? undefined : slot + 1)
    }
    case 'bold':
      editor.chain().focus().toggleBold().run()
      return
    case 'bullets':
      editor.chain().focus().toggleBulletList().run()
      return
    case 'parts':
      editor.chain().focus().insertContent([para(text('a) ')), para(text('b) ')), para(text('c) '))]).run()
      cursorInto(editor, from, (s) => s === 'a) ')
      return
    case 'given':
      editor.chain().focus().insertContent([para(bold('Given:')), list(), para(), para(bold('Find:')), list()]).run()
      cursorInto(editor, from, (s) => s === '')
      return
  }
}

export function runAction(target: Target, action: ToolAction) {
  if (!allowed(action, target.kind)) return
  if (target.type === 'input') runInput(target.el, target.kind, action)
  else runEditor(target, action)
}

/** Ctrl/⌘ shortcuts for plain inputs (the rich editor registers its own). Returns true when handled. */
export function inputShortcut(e: React.KeyboardEvent, target: Target): boolean {
  if (target.type !== 'input' || !(e.ctrlKey || e.metaKey) || e.altKey) return false
  const key = e.key.toLowerCase()
  const action: ToolAction | null = key === '.' ? 'sup' : key === ',' ? 'sub' : null
  if (!action) return false
  e.preventDefault()
  runAction(target, action)
  return true
}
