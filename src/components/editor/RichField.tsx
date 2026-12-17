'use client'
import { useT } from '@/components/LangProvider'
import { Extension, type Editor } from '@tiptap/core'
import Bold from '@tiptap/extension-bold'
import Document from '@tiptap/extension-document'
import { BulletList, ListItem, ListKeymap } from '@tiptap/extension-list'
import Paragraph from '@tiptap/extension-paragraph'
import Text from '@tiptap/extension-text'
import { Placeholder, UndoRedo } from '@tiptap/extensions'
import { Slice } from '@tiptap/pm/model'
import { Plugin } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { EditorContent, useEditor } from '@tiptap/react'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import { Check, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { inlineTex, toLatex } from '@/lib/math-text'
import { docToText, textToDoc, type DocNode, type FieldMode } from '@/lib/rich-doc'
import { RichText } from '../rich/RichText'
import { runAction, type Target, type ToolAction } from './actions'
import { Glue, KATEX, MathBlock, MathInline } from './math-nodes'
import './rich-field.css'

/* A text field that shows formulas typeset while you write, Google Docs style.
   It stores the same plain text format as before (math-text.ts), so nothing else changes. */

/** "a) …", "b) …", "1. …" at the start of a line are shown as part labels, as students will see them. */
const PartLabels = Extension.create({
  name: 'partLabels',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          decorations(state) {
            const decos: Decoration[] = []
            state.doc.forEach((node, offset) => {
              if (node.type.name !== 'paragraph' || !node.firstChild?.isText) return
              const m = node.firstChild.text?.match(/^(\(?[a-h]\)|\d{1,2}[.)])\s/)
              if (m) decos.push(Decoration.inline(offset + 1, offset + 1 + m[1].length, { class: 'rf-label' }))
            })
            return DecorationSet.create(state.doc, decos)
          },
        },
      }),
    ]
  },
})

/** Options are one line: Enter does nothing. */
const SingleLine = Extension.create({
  name: 'singleLine',
  addKeyboardShortcuts() {
    return { Enter: () => true, 'Shift-Enter': () => true, 'Mod-Enter': () => true }
  },
})

interface MathEdit {
  pos: number
  draft: string
  original: string
  caret?: number
  top: number
  left: number
}

/** Lets editor extensions (built once) reach the formula panel of the current render. */
class PanelBridge {
  private handler: (pos: number, caret?: number) => void = () => {}
  connect(handler: (pos: number, caret?: number) => void) {
    this.handler = handler
  }
  open(pos: number, caret?: number) {
    this.handler(pos, caret)
  }
}

function renderPreview(latex: string): { html?: string; error?: string } {
  if (!latex.trim()) return {}
  try {
    return { html: katex.renderToString(inlineTex(latex), { ...KATEX, throwOnError: true }) }
  } catch (e) {
    return { error: e instanceof Error ? e.message.replace(/^KaTeX parse error:\s*/, '') : 'Unreadable formula' }
  }
}

export interface RichFieldProps {
  value: string
  onChange: (value: string) => void
  mode: FieldMode
  label: string
  placeholder?: string
  variant: 'prompt' | 'option' | 'notes'
  /** Tells the card which field the toolbar should act on. */
  onActivate: (target: Target) => void
}

export function RichField({ value, onChange, mode, label, placeholder, variant, onActivate }: RichFieldProps) {
  const wrap = useRef<HTMLDivElement>(null)
  const last = useRef(value)
  const [math, setMath] = useState<MathEdit | null>(null)
  const [bridge] = useState(() => new PanelBridge())
  const targetRef = useRef<() => Target | null>(() => null)
  const changeRef = useRef(onChange)
  const activateRef = useRef(onActivate)
  useEffect(() => {
    changeRef.current = onChange
    activateRef.current = onActivate
  })

  const extensions = useMemo(() => {
    const onEdit = (pos: number) => bridge.open(pos)
    const run = (a: ToolAction) => () => {
      const t = targetRef.current()
      if (t) runAction(t, a)
      return true
    }
    const shortcuts = Extension.create({
      name: 'toolShortcuts',
      addKeyboardShortcuts() {
        return {
          'Mod-m': run('formula'),
          'Mod-Shift-m': run('display'),
          'Mod-.': run('sup'),
          'Mod-,': run('sub'),
        }
      },
    })
    return [
      mode === 'line' ? Document.extend({ content: 'paragraph' }) : Document,
      Paragraph,
      Text,
      Bold,
      Glue,
      MathInline.configure({ onEdit }),
      ...(mode === 'rich' ? [BulletList, ListItem, ListKeymap, MathBlock.configure({ onEdit }), PartLabels] : [SingleLine]),
      UndoRedo,
      Placeholder.configure({ placeholder: placeholder ?? '' }),
      shortcuts,
    ]
    // The editor is created once per field; the placeholder is read at creation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, bridge])

  const editor = useEditor({
    extensions,
    content: textToDoc(value, mode),
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: `rf__pm rf__pm--${variant}`,
        'aria-label': label,
        role: 'textbox',
        'aria-multiline': mode === 'rich' ? 'true' : 'false',
        spellcheck: 'true',
      },
      // Pasted text with $…$ becomes formulas; copied text keeps them as $…$.
      clipboardTextParser: (text, _ctx, _plain, view) => {
        const doc = view.state.schema.nodeFromJSON(textToDoc(text, mode))
        return Slice.maxOpen(doc.content)
      },
      clipboardTextSerializer: (slice) => {
        const nodes = slice.content.toJSON() ?? []
        const blocks = nodes.length && nodes[0].type !== 'text' && nodes[0].type !== 'mathInline' ? nodes : [{ type: 'paragraph', content: nodes }]
        return docToText({ type: 'doc', content: blocks } as DocNode, mode)
      },
    },
    onUpdate: ({ editor }) => {
      const text = docToText(editor.getJSON() as DocNode, mode)
      if (text === last.current) return
      last.current = text
      changeRef.current(text)
    },
    onFocus: () => {
      const t = targetRef.current()
      if (t) activateRef.current(t)
    },
  })

  function openMath(ed: Editor, pos: number, caret?: number) {
    const node = ed.state.doc.nodeAt(pos)
    if (!node || !node.type.name.startsWith('math') || !wrap.current) return
    ed.commands.setNodeSelection(pos)
    const dom = ed.view.nodeDOM(pos) as HTMLElement | null
    const box = wrap.current.getBoundingClientRect()
    const r = dom?.getBoundingClientRect() ?? box
    const width = Math.min(352, box.width)
    setMath({
      pos,
      draft: node.attrs.latex,
      original: node.attrs.latex,
      caret,
      top: r.bottom - box.top + 6,
      left: Math.max(0, Math.min(r.left - box.left, box.width - width)),
    })
  }

  // The editor and the formula panel are wired up through refs so the editor isn't rebuilt.
  useEffect(() => {
    if (!editor) return
    const target: Target = { type: 'editor', editor, kind: mode, editMath: (pos, caret) => bridge.open(pos, caret) }
    targetRef.current = () => target
    bridge.connect((pos, caret) => openMath(editor, pos, caret))
  })

  // Value changed from outside (another card's undo, a loaded draft): show it.
  useEffect(() => {
    if (!editor || value === last.current) return
    last.current = value
    editor.commands.setContent(textToDoc(value, mode), { emitUpdate: false })
  }, [editor, value, mode])

  function closeMath(apply: boolean, refocus: boolean) {
    if (!editor || !math) return
    const node = editor.state.doc.nodeAt(math.pos)
    setMath(null)
    if (!node || !node.type.name.startsWith('math')) return
    const latex = apply ? toLatex(math.draft).trim() : math.original
    const end = math.pos + node.nodeSize
    const chain = refocus ? editor.chain().focus() : editor.chain()
    if (!latex) chain.deleteRange({ from: math.pos, to: end }).run()
    else {
      chain
        .command(({ tr }) => {
          if (latex !== node.attrs.latex) tr.setNodeMarkup(math.pos, undefined, { latex })
          return true
        })
        .run()
      if (refocus) editor.commands.setTextSelection(end)
    }
  }

  return (
    <div ref={wrap} className={`rf rf--${variant}`}>
      {editor ? (
        <EditorContent editor={editor} />
      ) : (
        // Shown for the instant before the editor starts, so the page doesn't jump.
        <div className={`rf__pm rf__pm--${variant} rf__static`}>
          {value ? <RichText text={value} /> : <p className="rf__placeholder">{placeholder}</p>}
        </div>
      )}
      {math && editor && (
        <MathPanel
          key={math.pos}
          edit={math}
          onDraft={(draft) => setMath((m) => (m ? { ...m, draft } : m))}
          onDone={() => closeMath(true, true)}
          onCancel={() => closeMath(false, true)}
          onLeave={() => closeMath(true, false)}
          onRemove={() => {
            const node = editor.state.doc.nodeAt(math.pos)
            setMath(null)
            if (node) editor.chain().focus().deleteRange({ from: math.pos, to: math.pos + node.nodeSize }).run()
          }}
          onActivate={(el) => activateRef.current({ type: 'input', el, kind: 'latex' })}
        />
      )}
    </div>
  )
}

function MathPanel({
  edit,
  onDraft,
  onDone,
  onCancel,
  onLeave,
  onRemove,
  onActivate,
}: {
  edit: MathEdit
  onDraft: (v: string) => void
  onDone: () => void
  onCancel: () => void
  onLeave: () => void
  onRemove: () => void
  onActivate: (el: HTMLInputElement) => void
}) {
  const t = useT()
  const input = useRef<HTMLInputElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const preview = useMemo(() => renderPreview(toLatex(edit.draft)), [edit.draft])

  useEffect(() => {
    const el = input.current
    if (!el) return
    el.focus()
    const at = edit.caret ?? el.value.length
    el.setSelectionRange(at, at)
    // Only on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div
      ref={panel}
      className="mp"
      role="dialog"
      aria-label={t('Edit formula')}
      style={{ top: edit.top, left: edit.left }}
      onBlur={(e) => {
        // Leaving the panel (not to one of its own buttons) keeps the formula as typed.
        if (!panel.current?.contains(e.relatedTarget as Node | null)) onLeave()
      }}
    >
      <input
        ref={input}
        data-kind="latex"
        className="mp__input"
        value={edit.draft}
        spellCheck={false}
        autoComplete="off"
        placeholder={t('e.g. 10^2, v_0, a/b, sqrt(2gh), alpha')}
        aria-label={t('Formula')}
        onFocus={(e) => onActivate(e.currentTarget)}
        onChange={(e) => onDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            onDone()
          } else if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            onCancel()
          }
        }}
      />
      <div className="mp__preview" aria-live="polite">
        {preview.html ? (
          <span dangerouslySetInnerHTML={{ __html: preview.html }} />
        ) : preview.error ? (
          <span className="mp__error">{preview.error}</span>
        ) : (
          <span className="mp__hint">{t('Type the formula; it appears here as it will look.')}</span>
        )}
      </div>
      <div className="mp__foot">
        <span className="mp__keys">{t('Enter to finish · Esc to cancel')}</span>
        <button type="button" className="mp__btn mp__btn--ghost" onClick={onRemove} aria-label={t('Remove formula')} title={t('Remove formula')}>
          <Trash2 size={15} aria-hidden="true" />
        </button>
        <button type="button" className="mp__btn" onClick={onDone}>
          <Check size={15} aria-hidden="true" /> {t('Done')}
        </button>
      </div>
    </div>
  )
}

