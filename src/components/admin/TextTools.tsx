'use client'
import { useT } from '@/components/LangProvider'
import { AnimatePresence, motion } from 'motion/react'
import { Bold, CircleHelp, List, ListOrdered, NotebookPen, Radical, Sigma, SquareFunction } from 'lucide-react'
import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { GREEK_LOWER, GREEK_UPPER, SYMBOLS, type Sym } from '@/lib/math-text'
import { allowed, runAction, type FieldKind, type Target, type ToolAction } from '../editor/actions'

/* Formatting toolbar for question text: formulas, Greek letters, symbols and problem structure.
   It acts on whichever field of the card was focused last (see editor/actions.ts). */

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
  const t = useT()
  return (
    <button
      type="button"
      className={`tt__btn${wide ? ' tt__btn--wide' : ''}`}
      aria-label={t(label)}
      aria-pressed={pressed}
      aria-keyshortcuts={keys}
      title={keys ? `${t(label)} (${keys})` : t(label)}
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
  const t = useT()
  return (
    <div className="tt__keys">
      {syms.map((s) => (
        <button
          key={s.name}
          type="button"
          className="tt__key"
          title={s.hint ? `${t(s.name)}: ${t(s.hint)}` : t(s.name)}
          aria-label={s.hint ? `${t(s.name)}, ${t(s.hint)}` : t(s.name)}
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

export function TextTools({ getTarget, kind }: { getTarget: () => Target | null; kind: FieldKind }) {
  const t = useT()
  const [panel, setPanel] = useState<Panel>(null)
  const MOD = useModKey()
  const run = (a: ToolAction) => {
    const target = getTarget()
    if (target) runAction(target, a)
  }
  const can = (a: ToolAction) => allowed(a, kind)
  const toggle = (p: Panel) => setPanel((cur) => (cur === p ? null : p))

  return (
    <div className="tt" role="toolbar" aria-label={t('Text tools')} onKeyDown={(e) => e.key === 'Escape' && setPanel(null)}>
      <div className="tt__row">
        <div className="tt__group">
          <Tool label="Make formula" keys={`${MOD}+M`} onRun={() => run('formula')} disabled={!can('formula')} wide>
            <SquareFunction size={17} aria-hidden="true" />
            <span>{t('Formula')}</span>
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
            <span>{t('Greek')}</span>
          </Tool>
          <Tool label="Symbols" onRun={() => toggle('symbols')} pressed={panel === 'symbols'} wide>
            <span className="tt__txt">±≈</span>
            <span>{t('Symbols')}</span>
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
            <span>{t('Given / Find')}</span>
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
                <p className="tt__note">{t('Hover a letter to see what it usually stands for.')}</p>
              </>
            )}
            {panel === 'symbols' && <Keys syms={SYMBOLS} onPick={(sym) => run({ sym })} />}
            {panel === 'help' && (
              <div className="tt__help">
                <p>
                  {t('Type a formula the way you would on paper, select it and press Formula ({keys}). It becomes a typeset formula:', { keys: `${MOD}+M` })}
                </p>
                <dl>
                  <div>
                    <dt>10^2, x^-1</dt>
                    <dd>{t('powers')}</dd>
                  </div>
                  <div>
                    <dt>v_0, F_net</dt>
                    <dd>{t('indices')}</dd>
                  </div>
                  <div>
                    <dt>3x10^8</dt>
                    <dd>3 × 10⁸</dd>
                  </div>
                  <div>
                    <dt>a/b, (a+b)/2</dt>
                    <dd>{t('fractions')}</dd>
                  </div>
                  <div>
                    <dt>sqrt(2gh)</dt>
                    <dd>{t('roots')}</dd>
                  </div>
                  <div>
                    <dt>alpha, Delta t</dt>
                    <dd>{t('Greek letters')}</dd>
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
                  {t('Click a formula to change it. You can also type it between dollar signs, like $10^2$, and it turns into a formula as you close it. Outside formulas, x² and x₀ make real small digits.')}
                </p>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
