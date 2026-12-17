'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Bold, CircleHelp, List, ListOrdered, NotebookPen, Radical, Sigma, SquareFunction } from 'lucide-react'
import { useState, useSyncExternalStore, type ReactNode } from 'react'
import {
  blockEdit,
  boldEdit,
  formulaEdit,
  GIVEN_FIND,
  GREEK_LOWER,
  GREEK_UPPER,
  PARTS,
  prefixLinesEdit,
  scriptEdit,
  symbolEdit,
  SYMBOLS,
  templateEdit,
  type Sym,
  type TextEdit,
} from '@/lib/math-text'

/* Formatting toolbar for question text: formulas, Greek letters, symbols and problem structure.
   It edits whichever text field of the card was focused last. */

export type FieldEl = HTMLTextAreaElement | HTMLInputElement
/** rich = multi-line with formulas; line = one line with formulas; plain = typed answers (no LaTeX). */
export type FieldKind = 'rich' | 'line' | 'plain'

export type ToolAction =
  | 'formula'
  | 'display'
  | 'sup'
  | 'sub'
  | 'frac'
  | 'sqrt'
  | 'vec'
  | 'bold'
  | 'bullets'
  | 'parts'
  | 'given'
  | { sym: Sym }

/** Writes an edit into a field so React sees it and the browser's undo (Ctrl+Z) still works. */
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

export function kindOf(el: FieldEl): FieldKind {
  const k = el.dataset.kind
  return k === 'line' || k === 'plain' ? k : 'rich'
}

/** Whether an action makes sense in this kind of field. */
export function allowed(action: ToolAction, kind: FieldKind): boolean {
  if (typeof action === 'object' || action === 'sup' || action === 'sub') return true
  if (kind === 'plain') return false
  if (kind === 'line') return !['display', 'bullets', 'parts', 'given'].includes(action)
  return true
}

export function runAction(el: FieldEl, action: ToolAction) {
  const kind = kindOf(el)
  if (!allowed(action, kind)) return
  const v = el.value
  const s = el.selectionStart ?? v.length
  const e = el.selectionEnd ?? s
  const latex = kind !== 'plain'
  let ed: TextEdit
  if (typeof action === 'object') ed = symbolEdit(v, s, e, action.sym, latex)
  else if (action === 'formula') ed = formulaEdit(v, s, e)
  else if (action === 'display') ed = formulaEdit(v, s, e, true)
  else if (action === 'sup' || action === 'sub') ed = scriptEdit(v, s, e, action, latex)
  else if (action === 'frac') ed = templateEdit(v, s, e, '\\frac{', '}{}')
  else if (action === 'sqrt') ed = templateEdit(v, s, e, '\\sqrt{', '}')
  else if (action === 'vec') ed = templateEdit(v, s, e, '\\vec{', '}')
  else if (action === 'bold') ed = boldEdit(v, s, e)
  else if (action === 'bullets') ed = s === e && !v.slice(v.lastIndexOf('\n', s - 1) + 1, s).trim() ? blockEdit(v, s, e, '- ') : prefixLinesEdit(v, s, e, '- ')
  else if (action === 'parts') ed = blockEdit(v, s, e, PARTS, 3)
  else ed = blockEdit(v, s, e, GIVEN_FIND, GIVEN_FIND.indexOf('- ') + 2)
  writeEdit(el, ed)
}

/** Ctrl/⌘ shortcuts inside question fields. Returns true when handled. */
export function shortcut(e: React.KeyboardEvent, el: FieldEl): boolean {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return false
  const key = e.key.toLowerCase()
  const action: ToolAction | null =
    key === 'm' ? (e.shiftKey ? 'display' : 'formula') : key === 'b' ? 'bold' : key === '.' ? 'sup' : key === ',' ? 'sub' : null
  if (!action || !allowed(action, kindOf(el))) return false
  e.preventDefault()
  runAction(el, action)
  return true
}

type Panel = 'greek' | 'symbols' | 'help' | null

function Tool({
  label,
  keys,
  onRun,
  disabled,
  pressed,
  children,
  wide,
}: {
  label: string
  keys?: string
  onRun: () => void
  disabled?: boolean
  pressed?: boolean
  children: ReactNode
  wide?: boolean
}) {
  return (
    <button
      type="button"
      className={`tt__btn${wide ? ' tt__btn--wide' : ''}`}
      aria-label={label}
      aria-pressed={pressed}
      aria-keyshortcuts={keys}
      title={keys ? `${label} (${keys})` : label}
      disabled={disabled}
      // Keep focus (and the selection) in the text field.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onRun}
    >
      {children}
    </button>
  )
}

function Keys({ syms, onPick }: { syms: Sym[]; onPick: (s: Sym) => void }) {
  return (
    <div className="tt__keys">
      {syms.map((s) => (
        <button
          key={s.name}
          type="button"
          className="tt__key"
          title={s.hint ? `${s.name}: ${s.hint}` : s.name}
          aria-label={s.hint ? `${s.name}, ${s.hint}` : s.name}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onPick(s)}
        >
          <span className="tt__glyph">{s.char}</span>
          <span className="tt__name">{s.name}</span>
        </button>
      ))}
    </div>
  )
}

const noop = () => () => {}
/** "⌘" on Apple devices, "Ctrl" elsewhere (and during server rendering, to match hydration). */
function useModKey() {
  return useSyncExternalStore(noop, () => (/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'), () => 'Ctrl')
}

export function TextTools({ getField, kind }: { getField: () => FieldEl | null; kind: FieldKind }) {
  const [panel, setPanel] = useState<Panel>(null)
  const MOD = useModKey()
  const run = (a: ToolAction) => {
    const el = getField()
    if (el) runAction(el, a)
  }
  const can = (a: ToolAction) => allowed(a, kind)
  const toggle = (p: Panel) => setPanel((cur) => (cur === p ? null : p))

  return (
    <div className="tt" role="toolbar" aria-label="Text tools" onKeyDown={(e) => e.key === 'Escape' && setPanel(null)}>
      <div className="tt__row">
        <div className="tt__group">
          <Tool label="Make formula" keys={`${MOD}+M`} onRun={() => run('formula')} disabled={!can('formula')} wide>
            <SquareFunction size={17} aria-hidden="true" />
            <span>Formula</span>
          </Tool>
          <Tool label="Formula on its own line" keys={`${MOD}+Shift+M`} onRun={() => run('display')} disabled={!can('display')}>
            <Sigma size={17} aria-hidden="true" />
          </Tool>
        </div>
        <div className="tt__group">
          <Tool label="Superscript (power)" keys={`${MOD}+.`} onRun={() => run('sup')}>
            <span className="tt__txt">
              x<sup>2</sup>
            </span>
          </Tool>
          <Tool label="Subscript (index)" keys={`${MOD}+,`} onRun={() => run('sub')}>
            <span className="tt__txt">
              x<sub>0</sub>
            </span>
          </Tool>
          <Tool label="Fraction" onRun={() => run('frac')} disabled={!can('frac')}>
            <span className="tt__frac" aria-hidden="true">
              <span>a</span>
              <span>b</span>
            </span>
          </Tool>
          <Tool label="Square root" onRun={() => run('sqrt')} disabled={!can('sqrt')}>
            <Radical size={17} aria-hidden="true" />
          </Tool>
          <Tool label="Vector" onRun={() => run('vec')} disabled={!can('vec')}>
            <span className="tt__txt tt__vec">v</span>
          </Tool>
        </div>
        <div className="tt__group">
          <Tool label="Greek letters" onRun={() => toggle('greek')} pressed={panel === 'greek'} wide>
            <span className="tt__txt">αβ</span>
            <span>Greek</span>
          </Tool>
          <Tool label="Symbols" onRun={() => toggle('symbols')} pressed={panel === 'symbols'} wide>
            <span className="tt__txt">±≈</span>
            <span>Symbols</span>
          </Tool>
        </div>
        <div className="tt__group">
          <Tool label="Bold" keys={`${MOD}+B`} onRun={() => run('bold')} disabled={!can('bold')}>
            <Bold size={17} aria-hidden="true" />
          </Tool>
          <Tool label="Bullet list" onRun={() => run('bullets')} disabled={!can('bullets')}>
            <List size={17} aria-hidden="true" />
          </Tool>
          <Tool label="Parts a) b) c)" onRun={() => run('parts')} disabled={!can('parts')}>
            <ListOrdered size={17} aria-hidden="true" />
          </Tool>
          <Tool label="Given / Find layout" onRun={() => run('given')} disabled={!can('given')} wide>
            <NotebookPen size={17} aria-hidden="true" />
            <span>Given / Find</span>
          </Tool>
        </div>
        <Tool label="How formulas work" onRun={() => toggle('help')} pressed={panel === 'help'}>
          <CircleHelp size={17} aria-hidden="true" />
        </Tool>
      </div>

      <AnimatePresence initial={false}>
        {panel && (
          <motion.div
            key={panel}
            className="tt__panel"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            transition={{ type: 'spring', stiffness: 500, damping: 36 }}
          >
            {panel === 'greek' && (
              <>
                <Keys syms={GREEK_LOWER} onPick={(sym) => run({ sym })} />
                <Keys syms={GREEK_UPPER} onPick={(sym) => run({ sym })} />
                <p className="tt__note">Hover a letter to see what it usually stands for. Inside a formula it’s written as a command, e.g. \lambda.</p>
              </>
            )}
            {panel === 'symbols' && <Keys syms={SYMBOLS} onPick={(sym) => run({ sym })} />}
            {panel === 'help' && (
              <div className="tt__help">
                <p>
                  Type a formula the way you would on paper, select it and press <strong>Formula</strong> ({MOD}+M). It becomes a typeset formula:
                </p>
                <dl>
                  <div>
                    <dt>10^2, x^-1</dt>
                    <dd>powers</dd>
                  </div>
                  <div>
                    <dt>v_0, F_net</dt>
                    <dd>indices</dd>
                  </div>
                  <div>
                    <dt>3x10^8</dt>
                    <dd>3 × 10⁸</dd>
                  </div>
                  <div>
                    <dt>a/b, (a+b)/2</dt>
                    <dd>fractions</dd>
                  </div>
                  <div>
                    <dt>sqrt(2gh)</dt>
                    <dd>roots</dd>
                  </div>
                  <div>
                    <dt>alpha, Delta t</dt>
                    <dd>Greek letters</dd>
                  </div>
                  <div>
                    <dt>&lt;= &gt;= != +- -&gt;</dt>
                    <dd>≤ ≥ ≠ ± →</dd>
                  </div>
                  <div>
                    <dt>30deg, F*d</dt>
                    <dd>30°, F·d</dd>
                  </div>
                </dl>
                <p>
                  Formulas are stored between $ signs. Click inside one and press Formula again to tidy it. Write \$ for a real dollar sign. In plain text, x² and x₀ make
                  real small digits.
                </p>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
