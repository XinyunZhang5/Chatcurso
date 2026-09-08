// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import katex from 'katex'
import { domToMarkdown } from './dom-markdown'
import { markdownToPlain } from './markdown'

/**
 * The markup here is shaped like what the sites actually render, because the
 * bugs being pinned down are all in that shape: KaTeX draws a subscript as a
 * separately positioned span, and a ChatGPT code block keeps its own buttons
 * inside the <pre>.
 */

function render(html: string): string {
  const host = document.createElement('div')
  host.innerHTML = html
  return domToMarkdown(host)
}

/** A KaTeX span: the TeX in an annotation, the drawn glyphs beside it. */
function katexMarkup(tex: string, glyphs: string, display = false): string {
  const inner =
    '<span class="katex"><span class="katex-mathml">' +
    '<math xmlns="http://www.w3.org/1998/Math/MathML"><semantics><mrow><mi>x</mi></mrow>' +
    `<annotation encoding="application/x-tex">${tex}</annotation>` +
    '</semantics></math></span>' +
    `<span class="katex-html" aria-hidden="true"><span class="base">${glyphs}</span></span></span>`
  return display ? `<span class="katex-display">${inner}</span>` : inner
}

describe('math', () => {
  it('recovers the original TeX instead of the drawn glyphs', () => {
    // The glyphs are what innerText used to return: "σ" and "1" on their own
    // lines, because the subscript is positioned rather than written inline.
    const glyphs =
      '<span class="mord mathnormal">σ</span><span class="msupsub"><span class="vlist">' +
      '<span class="mord mtight">1</span></span></span><span class="mrel">=</span>' +
      '<span class="mord">5</span>'

    const md = render(`<p>奇异值：${katexMarkup('\\sigma_1 = 5', glyphs)}。</p>`)

    expect(md).toBe('奇异值：$\\sigma_1 = 5$。')
    expect(md).not.toContain('σ')
  })

  it('puts display math on its own block', () => {
    const md = render(`<p>前</p>${katexMarkup('A = U \\Sigma V^T', '<span>A</span>', true)}`)
    expect(md).toBe('前\n\n$$\nA = U \\Sigma V^T\n$$')
  })

  it('falls back to MathML when there is no TeX annotation', () => {
    const md = render(
      '<p><math><mrow><msub><mi>v</mi><mn>3</mn></msub><mo>≠</mo><mn>0</mn></mrow></math></p>',
    )
    expect(md).toBe('$v_3\\ne 0$')
  })
})

describe('round trip through real KaTeX', () => {
  // The fixtures above are hand-written; these run the actual renderer the
  // sites use, so a change in KaTeX's output shows up here rather than in a
  // notebook full of scrambled formulas.
  const cases = [
    '\\sigma_1 = 5',
    'A = U \\operatorname{diag}(5, 1, 0) V^T',
    '\\operatorname{Null}(A) = \\operatorname{span}\\{v_3\\}',
    '\\frac{\\partial L}{\\partial w} = \\sum_{i=1}^{n} x_i',
  ]

  for (const tex of cases) {
    it(`recovers ${tex}`, () => {
      const html = katex.renderToString(tex, { throwOnError: false })
      expect(render(`<p>${html}</p>`)).toBe(`$${tex}$`)
    })
  }

  it('recovers display maths as a block', () => {
    const tex = 'A = \\sum_{i=1}^{3} \\sigma_i u_i v_i^{T}'
    const html = katex.renderToString(tex, { displayMode: true, throwOnError: false })
    expect(render(html)).toBe(`$$\n${tex}\n$$`)
  })
})

describe('structure', () => {
  it('keeps list numbering and emphasis', () => {
    const md = render(
      '<ol start="2">' +
        '<li><strong>秩</strong>：rank 为 2。</li>' +
        '<li><strong>零空间</strong>：<em>span</em></li>' +
        '</ol>',
    )
    expect(md).toBe('2. **秩**：rank 为 2。\n3. **零空间**：*span*')
  })

  it('indents a nested list under its parent item', () => {
    const md = render('<ul><li>a<ul><li>b</li></ul></li></ul>')
    expect(md).toBe('- a\n\n  - b')
  })

  it('fences code and leaves the site’s own buttons out of it', () => {
    const md = render(
      '<pre><div><div class="header">python</div>' +
        '<div><button>Copy</button><button>Edit</button></div>' +
        '<code class="language-python">print("hi")\n</code></div></pre>',
    )
    expect(md).toBe('```python\nprint("hi")\n```')
  })

  it('reads a language out of the header when the code tag has no class', () => {
    const md = render('<pre><div class="head">bash</div><code>ls -la</code></pre>')
    expect(md).toBe('```bash\nls -la\n```')
  })

  it('rebuilds a table', () => {
    const md = render(
      '<table><thead><tr><th>σ</th><th>值</th></tr></thead>' +
        '<tbody><tr><td>1</td><td>5</td></tr><tr><td>2</td><td>1</td></tr></tbody></table>',
    )
    expect(md).toBe('| σ | 值 |\n| --- | --- |\n| 1 | 5 |\n| 2 | 1 |')
  })

  it('keeps headings, quotes, and links', () => {
    const md = render(
      '<h3>第一步</h3><blockquote><p>先看秩</p></blockquote>' +
        '<p>见 <a href="https://example.com/svd">SVD</a></p>',
    )
    expect(md).toBe('### 第一步\n\n> 先看秩\n\n见 [SVD](https://example.com/svd)')
  })

  it('drops screen-reader duplicates and interface chrome', () => {
    const md = render(
      '<p>答案<span class="sr-only">screen reader copy</span>' +
        '<span aria-hidden="true">decorative</span></p><button>Copy</button>',
    )
    expect(md).toBe('答案')
  })

  it('keeps the line breaks in a pre-wrap turn, which is how your own prompt is written', () => {
    const md = render('<div style="white-space: pre-wrap">第一行\n第二行\n\n第四行</div>')
    expect(md).toBe('第一行\n第二行\n\n第四行')
  })

  it('still collapses newlines that are only source indentation', () => {
    const md = render('<p>\n  一句话\n  接着写\n</p>')
    expect(md).toBe('一句话 接着写')
  })

  it('escapes punctuation that would otherwise become syntax', () => {
    const md = render('<p>用 * 号和 _下划线_ 以及 [方括号]</p>')
    expect(markdownToPlain(md)).toBe('用 * 号和 _下划线_ 以及 [方括号]')
  })
})

describe('markdownToPlain', () => {
  it('flattens markdown for search without leaking syntax', () => {
    const plain = markdownToPlain(
      '## 标题\n\n1. **粗体**：$\\sigma_1 = 5$\n\n```py\nx = 1\n```\n\n| a | b |\n| --- | --- |\n| 1 | 2 |',
    )
    expect(plain).toBe('标题\n\n1. 粗体：\\sigma_1 = 5\n\nx = 1\n\na b\n1 2')
  })
})
