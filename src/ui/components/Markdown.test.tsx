// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { Markdown } from './Markdown'

/**
 * The other half of the round trip: what dom-markdown.test.ts captures, this
 * puts back on screen. Between them a formula goes rendered → Markdown →
 * rendered without passing through flattened text at any point.
 */
const html = (source: string) => renderToStaticMarkup(<Markdown source={source} />)

describe('Markdown', () => {
  it('typesets inline maths instead of printing the TeX', () => {
    const out = html('奇异值：$\\sigma_1 = 5$。')
    expect(out).toContain('class="katex"')
    // KaTeX keeps the source in the same annotation the capture side reads.
    expect(out).toContain('\\sigma_1 = 5')
    expect(out).not.toContain('$\\sigma')
  })

  it('gives display maths its own block', () => {
    expect(html('$$\nA = U \\Sigma V^T\n$$')).toContain('md-math-block')
  })

  it('does not read underscores inside a formula as emphasis', () => {
    const out = html('$x_1 + x_2$')
    expect(out).not.toContain('<em>')
  })

  it('keeps list numbering, emphasis, and fenced code', () => {
    const out = html('2. **秩** 是 2\n3. 零空间\n\n```py\nx = 1\n```')
    expect(out).toContain('<ol start="2">')
    expect(out).toContain('<strong>秩</strong>')
    expect(out).toContain('data-lang="py"')
    expect(out).toContain('x = 1')
  })

  it('builds a real table', () => {
    const out = html('| a | b |\n| --- | --- |\n| 1 | 2 |')
    expect(out).toContain('<th')
    expect(out).toContain('<td')
  })

  it('shows html in a captured turn as text rather than running it', () => {
    const out = html('<img src=x onerror="alert(1)">')
    expect(out).not.toContain('onerror="alert(1)"')
  })

  it('drops a link scheme that is not a link', () => {
    expect(html('[click](javascript:alert(1))')).not.toContain('javascript:')
  })
})
