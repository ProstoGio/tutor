import { describe, expect, it } from 'vitest'
import { docToText, textToDoc } from '@/lib/rich-doc'

const round = (t: string, mode: 'rich' | 'line' = 'rich') => docToText(textToDoc(t, mode), mode)

describe('text ⇄ editor document', () => {
  it.each([
    'Plain question?',
    'Light travels at $3 \\times 10^{8}\\,\\mathrm{m/s}$. Find the time.',
    'A car brakes.\n\n**Given:**\n- $v_0 = 20$ m/s\n- $t = 4$ s\n\n**Find:**\n- acceleration',
    'Use\n$$a = \\frac{\\Delta v}{\\Delta t}$$\na) Find $a$.\nb) Find the distance.',
    '$$E = mc^{2}$$',
    'Costs \\$5 and **bold $x$ text** here',
    'Line one\n\n\nLine four',
    '',
  ])('keeps %j unchanged', (t) => {
    expect(round(t)).toBe(t)
  })

  it('builds real nodes for formulas, bold and bullets', () => {
    expect(textToDoc('**Given:**\n- $v$ fast\n$$x^{2}$$')).toEqual({
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Given:', marks: [{ type: 'bold' }] }] },
        { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'mathInline', attrs: { latex: 'v' } }, { type: 'text', text: ' fast' }] }] }] },
        { type: 'mathBlock', attrs: { latex: 'x^{2}' } },
      ],
    })
  })

  it('keeps answer options on one line', () => {
    expect(round('t = $\\frac{1}{3}$ s', 'line')).toBe('t = $\\frac{1}{3}$ s')
    expect(textToDoc('a\nb', 'line').content).toHaveLength(1)
  })

  it('escapes dollar signs typed as text and drops empty formulas', () => {
    expect(
      docToText({
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Price $5 ' }, { type: 'mathInline', attrs: { latex: '  ' } }] }],
      }),
    ).toBe('Price \\$5 ')
  })
})

describe('editor-only marks', () => {
  it('ignores the glue mark and merges split runs', () => {
    expect(
      docToText({
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'Speed ' },
              { type: 'mathInline', attrs: { latex: 'v' } },
              { type: 'text', text: '.', marks: [{ type: 'glue' } as never] },
              { type: 'text', text: ' Then ' },
              { type: 'text', text: 'bold', marks: [{ type: 'bold' }] },
              { type: 'text', text: '!', marks: [{ type: 'bold' }, { type: 'glue' } as never] },
            ],
          },
        ],
      }),
    ).toBe('Speed $v$. Then **bold!**')
  })
})
