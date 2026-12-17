import { describe, expect, it } from 'vitest'
import { blockEdit, boldEdit, formulaEdit, inlineTex, templateEdit, GREEK_LOWER, hasMarkup, mathAt, parseRich, prefixLinesEdit, scriptEdit, segments, symbolEdit, toLatex, toSuperscript } from '@/lib/math-text'

const apply = (v: string, e: { from: number; to: number; text: string }) => v.slice(0, e.from) + e.text + v.slice(e.to)

describe('toLatex', () => {
  it.each([
    ['10^2', '10^{2}'],
    ['x^-1', 'x^{-1}'],
    ['x^(n+1)', 'x^{n+1}'],
    ['v_0', 'v_{0}'],
    ['v_max', 'v_{max}'],
    ['3x10^8', '3 \\times 10^{8}'],
    ['6.67*10^-11', '6.67 \\times 10^{-11}'],
    ['a/b', '\\frac{a}{b}'],
    ['(a+b)/2', '\\frac{a+b}{2}'],
    ['9.8 m/s^2', '9.8\\,\\mathrm{m/s^{2}}'],
    ['v = 20 m/s', 'v = 20\\,\\mathrm{m/s}'],
    ['g = 9.8 m/s²', 'g = 9.8\\,\\mathrm{m/s^{2}}'],
    ['R = 5 kΩ', 'R = 5\\,\\mathrm{k\\Omega}'],
    ['p = 2 kg m/s', 'p = 2\\,\\mathrm{kg\\,m/s}'],
    ['3x10^8 m/s', '3 \\times 10^{8}\\,\\mathrm{m/s}'],
    ['t = 5 s', 't = 5\\,\\mathrm{s}'],
    ['Delta v/Delta t', '\\frac{\\Delta v}{\\Delta t}'],
    ['3x10^8/2', '3 \\times \\frac{10^{8}}{2}'],
    ['2 seconds', '2 seconds'],
    ['v_0^2/(2g)', '\\frac{v_{0}^{2}}{2g}'],
    ['F = 2mg', 'F = 2mg'],
    ['sqrt(2gh)', '\\sqrt{2gh}'],
    ['F = m*a', 'F = m \\cdot a'],
    ['alpha + beta', '\\alpha + \\beta'],
    ['Delta t', '\\Delta t'],
    ['λ = c/ν', '\\lambda = \\frac{c}{\\nu}'],
    ['x² + y₀', 'x^{2} + y_{0}'],
    ['a <= b', 'a \\le b'],
    ['v = 5 +- 0.1', 'v = 5 \\pm 0.1'],
    ['30deg', '30^{\\circ}'],
    ['sin(theta)', '\\sin(\\theta)'],
    ['50% & #1', '50\\% \\& \\#1'],
  ])('%s → %s', (input, out) => {
    expect(toLatex(input)).toBe(out)
  })

  it('leaves LaTeX that is already written alone', () => {
    for (const s of ['\\frac{1}{2}mv^{2}', '\\alpha_{0}', '10^{-3}', '\\sqrt{x}', '\\varepsilon_{0}']) expect(toLatex(s)).toBe(s)
  })

  it('does not touch Greek names inside words', () => {
    expect(toLatex('beta')).toBe('\\beta')
    expect(toLatex('theta')).toBe('\\theta')
    expect(toLatex('alphabet')).toBe('alphabet')
  })
})

describe('segments and parsing', () => {
  it('finds inline and display formulas and keeps \\$ and lone $ literal', () => {
    expect(segments('Cost \\$5, $x^2$ and $$E=mc^2$$ but $ alone').map((s) => [s.kind, s.value])).toEqual([
      ['text', 'Cost $5, '],
      ['math', 'x^2'],
      ['text', ' and '],
      ['math', 'E=mc^2'],
      ['text', ' but $ alone'],
    ])
  })

  it('knows when the cursor is inside a formula', () => {
    const v = 'a $x^2$ b'
    expect(mathAt(v, 4)?.value).toBe('x^2')
    expect(mathAt(v, 1)).toBeNull()
    expect(mathAt(v, 8)).toBeNull()
  })

  it('lays out a structured problem', () => {
    const blocks = parseRich('A car brakes.\n\n**Given:**\n- $v_0 = 20$ m/s\n- $t = 4$ s\n$$a = \\frac{v}{t}$$\na) Find **a**.\nb) Find the distance.')
    expect(blocks.map((b) => b.type)).toEqual(['p', 'gap', 'p', 'bullet', 'bullet', 'math', 'part', 'part'])
    expect(blocks[2]).toEqual({ type: 'p', inlines: [{ t: 'text', v: 'Given:', bold: true }] })
    expect(blocks[3]).toEqual({ type: 'bullet', inlines: [{ t: 'math', v: 'v_0 = 20' }, { t: 'text', v: ' m/s', bold: false }] })
    expect(blocks[6]).toMatchObject({ type: 'part', label: 'a)' })
  })

  it('previews only text that has formatting', () => {
    expect(hasMarkup('Plain question?')).toBe(false)
    expect(hasMarkup('Speed is $v$')).toBe(true)
    expect(hasMarkup('a) first')).toBe(true)
  })
})

describe('editing commands', () => {
  it('turns the selection into a formula', () => {
    const v = 'Speed after 10^2 s'
    const e = formulaEdit(v, 12, 16)
    expect(apply(v, e)).toBe('Speed after $10^{2}$ s')
  })

  it('re-converts the formula the cursor is in', () => {
    const v = 'x $3x10^8$ y'
    expect(apply(v, formulaEdit(v, 5, 5))).toBe('x $3 \\times 10^{8}$ y')
  })

  it('inserts an empty formula with the cursor inside', () => {
    const e = formulaEdit('ab', 1, 1)
    expect(apply('ab', e)).toBe('a$ $b')
    expect([e.selFrom, e.selTo]).toEqual([2, 3])
  })

  it('puts a display formula on its own line', () => {
    const v = 'Use E=mc^2 here'
    expect(apply(v, formulaEdit(v, 4, 10, true))).toBe('Use \n$$E=mc^{2}$$\n here')
  })

  it('writes Greek as a character in text and as a command in a formula', () => {
    const lambda = GREEK_LOWER.find((g) => g.name === 'lambda')!
    expect(apply('wave ', symbolEdit('wave ', 5, 5, lambda))).toBe('wave λ')
    expect(apply('$=c$', symbolEdit('$=c$', 1, 1, lambda))).toBe('$\\lambda=c$')
    expect(apply('$x$', symbolEdit('$x$', 1, 1, lambda))).toBe('$\\lambda x$')
    expect(apply('', symbolEdit('', 0, 0, lambda, false))).toBe('λ')
  })

  it('makes real superscripts in text and ^{} in formulas', () => {
    expect(toSuperscript('-11')).toBe('⁻¹¹')
    expect(apply('10-3', scriptEdit('10-3', 2, 4, 'sup'))).toBe('10⁻³')
    expect(apply('$x2$', scriptEdit('$x2$', 2, 3, 'sup'))).toBe('$x^{2}$')
    expect(apply('Fq', scriptEdit('Fq', 1, 2, 'sub'))).toBe('F$_{q}$'.replace('$_', '${}_'))
  })

  it('toggles bold and line prefixes, and places blocks on their own lines', () => {
    const b = boldEdit('a word', 2, 6)
    const bolded = apply('a word', b)
    expect(bolded).toBe('a **word**')
    expect(apply(bolded, boldEdit(bolded, b.selFrom, b.selTo))).toBe('a word')
    expect(apply('one\ntwo', prefixLinesEdit('one\ntwo', 0, 7, '- '))).toBe('- one\n- two')
    expect(apply('- one\n- two', prefixLinesEdit('- one\n- two', 0, 11, '- '))).toBe('one\ntwo')
    expect(apply('Text', blockEdit('Text', 4, 4, 'a) '))).toBe('Text\na) ')
  })
})

describe('templates', () => {
  it('builds a fraction around the selection with the cursor in the empty slot', () => {
    const e = templateEdit('v t', 0, 1, '\\frac{', '}{}')
    expect(apply('v t', e)).toBe('$\\frac{v}{}$ t')
    expect(e.selFrom).toBe('$\\frac{v}{'.length)
    const inside = templateEdit('$x$', 2, 2, '\\sqrt{', '}')
    expect(apply('$x$', inside)).toBe('$x\\sqrt{}$')
    expect(inside.selFrom).toBe(8)
  })
})

describe('inline typesetting', () => {
  it('shows inline fractions at full size and leaves the rest alone', () => {
    expect(inlineTex('\\frac{a}{b}')).toBe('\\displaystyle \\frac{a}{b}')
    expect(inlineTex('x^{2}')).toBe('x^{2}')
    expect(inlineTex('\\fraction')).toBe('\\fraction')
  })
})
