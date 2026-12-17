import { Mark, Node } from '@tiptap/core'
import type { MarkType } from '@tiptap/pm/model'
import { Plugin, type EditorState, type Transaction } from '@tiptap/pm/state'
import { ReplaceStep } from '@tiptap/pm/transform'
import katex from 'katex'
import { inlineTex, toLatex } from '@/lib/math-text'

/* Formula nodes for the rich editor. A formula is one unit in the text (like a picture):
   it shows typeset, and clicking it opens the formula panel (see RichField). */

export interface MathOptions {
  /** Called with the node's position when the formula is clicked. */
  onEdit: (pos: number) => void
}

const KATEX = { throwOnError: false, trust: false, strict: 'ignore', maxSize: 20, maxExpand: 200 } as const

function mathNode(name: 'mathInline' | 'mathBlock') {
  const inline = name === 'mathInline'
  const tag = inline ? 'span' : 'div'
  return Node.create<MathOptions>({
    name,
    group: inline ? 'inline' : 'block',
    inline,
    atom: true,
    selectable: true,
    draggable: false,

    addOptions() {
      return { onEdit: () => {} }
    },

    addAttributes() {
      return { latex: { default: '' } }
    },

    parseHTML() {
      return [{ tag: `${tag}[data-math]`, getAttrs: (el) => ({ latex: (el as HTMLElement).dataset.latex ?? '' }) }]
    },

    renderHTML({ node }) {
      return [tag, { 'data-math': '', 'data-latex': node.attrs.latex }]
    },

    // What copy/paste and text search see: the formula in the stored $…$ form.
    renderText({ node }) {
      return inline ? `$${node.attrs.latex}$` : `$$${node.attrs.latex}$$`
    },

    addNodeView() {
      const onEdit = (pos: number) => this.options.onEdit(pos)
      return ({ node, getPos }) => {
        const dom = document.createElement(tag)
        dom.className = inline ? 'rf-math' : 'rf-math rf-math--block'
        dom.contentEditable = 'false'
        let current = node
        const draw = (latex: string) => {
          dom.dataset.latex = latex
          if (!latex.trim()) {
            dom.classList.add('rf-math--empty')
            dom.textContent = 'formula'
          } else {
            dom.classList.remove('rf-math--empty')
            katex.render(inline ? inlineTex(latex) : latex, dom, { ...KATEX, displayMode: !inline })
          }
          dom.setAttribute('aria-label', latex.trim() ? `Formula ${latex}. Click to edit.` : 'Empty formula. Click to edit.')
        }
        draw(node.attrs.latex)
        dom.addEventListener('mousedown', (e) => {
          e.preventDefault()
          const pos = getPos()
          if (typeof pos === 'number') onEdit(pos)
        })
        return {
          dom,
          update: (next) => {
            if (next.type !== current.type) return false
            if (next.attrs.latex !== current.attrs.latex) draw(next.attrs.latex)
            current = next
            return true
          },
          ignoreMutation: () => true,
          stopEvent: (e) => e.type === 'mousedown',
        }
      }
    },

    // Typing $…$ (e.g. "$10^2$") turns into a formula as soon as the closing $ is typed.
    // Done after each typed "$" (whatever way the browser delivered it), but never on undo,
    // so Ctrl+Z after a conversion gives the raw text back.
    addProseMirrorPlugins() {
      if (!inline) return []
      const type = this.type
      const pair = /(?<![\\$])\$([^$\s](?:[^$]*?[^$\s\\])?)\$/g
      return [
        new Plugin({
          appendTransaction(trs, _old, state) {
            if (trs.some((tr) => tr.getMeta('history$') || tr.getMeta('paste') || tr.getMeta('uiEvent') === 'paste')) return null
            // How much text ending in "$" was just typed (one key, or a chunk from dictation/autocorrect).
            let typed = 0
            for (const tr of trs)
              for (const st of tr.steps) {
                if (!(st instanceof ReplaceStep)) continue
                const t = st.slice.content.textBetween(0, st.slice.content.size)
                if (t.includes('$')) typed = Math.max(typed, t.length)
              }
            const { $from, empty } = state.selection
            if (!typed || !empty || !$from.parent.isTextblock) return null
            const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '\ufffc')
            const start = before.length - typed
            const found = [...before.matchAll(pair)].filter((m) => m.index + m[0].length > start)
            if (!found.length) return null
            const tr = state.tr
            const base = $from.start()
            for (const m of found.reverse()) {
              tr.replaceWith(base + m.index, base + m.index + m[0].length, type.create({ latex: toLatex(m[1]) }))
            }
            return tr
          },
        }),
      ]
    },
  })
}

export const MathInline = mathNode('mathInline')
export const MathBlock = mathNode('mathBlock')
export { KATEX }

/* ---------- keeping "formula." together ----------
   Browsers may wrap a line right after a formula, leaving "." alone at the start of the next line.
   Only a shared parent with white-space: nowrap prevents that, so formula + following punctuation
   get an invisible "glue" mark (rendered as one span). It's recomputed on every change and never
   stored: docToText ignores it. */

const PUNCT = /^[.,;:!?)\]…»”’]+/

function glueTransaction(state: EditorState, type: MarkType): Transaction | null {
  const tr = state.tr
  let changed = false
  state.doc.descendants((block, blockPos) => {
    if (!block.isTextblock) return true
    const want = new Set<number>()
    block.forEach((child, offset, i) => {
      if (child.type.name !== 'mathInline') return
      const next = i + 1 < block.childCount ? block.child(i + 1) : null
      const m = next?.isText ? next.text?.match(PUNCT) : null
      if (!m) return
      want.add(offset)
      for (let k = 0; k < m[0].length; k++) want.add(offset + child.nodeSize + k)
    })
    // Compare with what is glued now, character by character.
    let differs = false
    block.forEach((child, offset) => {
      for (let k = 0; k < child.nodeSize && !differs; k++) {
        if (Boolean(type.isInSet(child.marks)) !== want.has(offset + k)) differs = true
      }
    })
    if (!differs) return false
    const start = blockPos + 1
    tr.removeMark(start, start + block.content.size, type)
    for (const off of [...want].sort((a, b) => a - b)) tr.addMark(start + off, start + off + 1, type.create())
    changed = true
    return false
  })
  return changed ? tr.setMeta('addToHistory', false) : null
}

export const Glue = Mark.create({
  name: 'glue',
  inclusive: false,
  parseHTML: () => [],
  renderHTML: () => ['span', { class: 'rf-nobr' }, 0],
  onCreate() {
    const tr = glueTransaction(this.editor.state, this.type)
    if (tr) this.editor.view.dispatch(tr)
  },
  addProseMirrorPlugins() {
    const type = this.type
    return [
      new Plugin({
        appendTransaction: (trs, _old, state) => (trs.some((t) => t.docChanged) ? glueTransaction(state, type) : null),
      }),
    ]
  },
})
