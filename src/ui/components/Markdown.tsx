import { useMemo, type ReactNode } from 'react'
import { Marked, type Token, type Tokens } from 'marked'
import katex from 'katex'
import 'katex/dist/katex.min.css'

/**
 * Renders a captured turn.
 *
 * Turns are stored as Markdown with formulas left in their original `$…$` TeX
 * (see src/lib/dom-markdown.ts), so this is where a thread gets its headings,
 * lists, tables, code fences, and maths back.
 *
 * Tokens are walked into React elements rather than run through marked's HTML
 * renderer: nothing has to be sanitised if no HTML string is ever built, and
 * KaTeX's own output is the one exception, produced here with `trust` off.
 */

const inlineMath = {
  name: 'inlineMath',
  level: 'inline' as const,
  start: (src: string) => src.indexOf('$'),
  tokenizer(src: string) {
    const match = /^\$((?:\\.|[^$\\\n])+?)\$/.exec(src)
    if (match) return { type: 'inlineMath', raw: match[0], text: match[1] }
    return undefined
  },
  renderer: (token: Tokens.Generic) => String(token.text),
}

const blockMath = {
  name: 'blockMath',
  level: 'block' as const,
  start: (src: string) => src.indexOf('$$'),
  tokenizer(src: string) {
    const match = /^\$\$\s*([\s\S]+?)\s*\$\$(?:\n+|$)/.exec(src)
    if (match) return { type: 'blockMath', raw: match[0], text: match[1] }
    return undefined
  },
  renderer: (token: Tokens.Generic) => String(token.text),
}

// Maths has to be tokenised before emphasis, or `x_1 … x_2` inside a formula
// turns into italics and the TeX is gone.
const parser = new Marked({ gfm: true, breaks: true })
parser.use({ extensions: [inlineMath, blockMath] })

export function Markdown({ source, className }: { source: string; className?: string }) {
  const tokens = useMemo(() => (source ? parser.lexer(source) : []), [source])
  if (!source) return null
  return <div className={className ? `prose-md ${className}` : 'prose-md'}>{nodes(tokens)}</div>
}

/** Markdown reduced to one line, for list rows and other tight spaces. */
export function MarkdownLine({ source, className }: { source: string; className?: string }) {
  const tokens = useMemo(() => (source ? parser.lexer(source) : []), [source])
  if (!source) return null
  return <span className={className}>{nodes(tokens, true)}</span>
}

function nodes(tokens: Token[], flat = false): ReactNode[] {
  return tokens.map((token, i) => <Node key={i} token={token} flat={flat} />)
}

function Node({ token, flat }: { token: Token; flat: boolean }): ReactNode {
  const any = token as Tokens.Generic
  const kids = (t: Tokens.Generic): ReactNode[] => nodes((t.tokens ?? []) as Token[], flat)

  switch (token.type) {
    case 'space':
      return null

    case 'heading': {
      const level = Math.min(6, Math.max(1, (token as Tokens.Heading).depth))
      const Tag = `h${level}` as 'h1'
      return flat ? <>{kids(any)} </> : <Tag>{kids(any)}</Tag>
    }

    case 'paragraph':
      return flat ? <>{kids(any)} </> : <p>{kids(any)}</p>

    case 'text':
      return any.tokens ? <>{kids(any)}</> : <>{any.text}</>

    case 'escape':
      return <>{any.text}</>

    case 'strong':
      return <strong>{kids(any)}</strong>

    case 'em':
      return <em>{kids(any)}</em>

    case 'del':
      return <del>{kids(any)}</del>

    case 'codespan':
      return <code>{any.text}</code>

    case 'br':
      return flat ? <> </> : <br />

    case 'hr':
      return flat ? null : <hr />

    case 'link': {
      const link = token as Tokens.Link
      return (
        <a href={safeHref(link.href)} target="_blank" rel="noreferrer noopener">
          {kids(any)}
        </a>
      )
    }

    case 'image': {
      const image = token as Tokens.Image
      return flat ? <>{image.text}</> : <img src={safeHref(image.href)} alt={image.text} />
    }

    case 'code': {
      const code = token as Tokens.Code
      if (flat) return <code>{code.text}</code>
      return (
        <pre data-lang={code.lang || undefined}>
          <code>{code.text}</code>
        </pre>
      )
    }

    case 'blockquote':
      return flat ? <>{kids(any)} </> : <blockquote>{kids(any)}</blockquote>

    case 'list': {
      const list = token as Tokens.List
      if (flat) return <>{list.items.map((item, i) => <Node key={i} token={item} flat />)}</>
      const items = list.items.map((item, i) => (
        <li key={i}>
          <Node token={item} flat={false} />
        </li>
      ))
      return list.ordered ? (
        <ol start={typeof list.start === 'number' ? list.start : undefined}>{items}</ol>
      ) : (
        <ul>{items}</ul>
      )
    }

    case 'list_item':
      return <>{kids(any)}</>

    case 'table': {
      const table = token as Tokens.Table
      if (flat) return <>{table.header.map((cell, i) => <Node key={i} token={cell as unknown as Token} flat />)}</>
      return (
        <div className="md-scroll">
          <table>
            <thead>
              <tr>
                {table.header.map((cell, i) => (
                  <th key={i} style={align(table.align[i])}>
                    {nodes(cell.tokens as Token[])}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, c) => (
                    <td key={c} style={align(table.align[c])}>
                      {nodes(cell.tokens as Token[])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
    }

    case 'inlineMath':
      return <Formula tex={String(any.text)} display={false} />

    case 'blockMath':
      return <Formula tex={String(any.text)} display={!flat} />

    // Raw HTML is shown as the text it is: the capture path never produces it,
    // and rendering someone else's markup is not worth the hole it opens.
    case 'html':
      return <>{any.raw}</>

    default:
      return any.tokens ? <>{kids(any)}</> : <>{any.raw ?? ''}</>
  }
}

function Formula({ tex, display }: { tex: string; display: boolean }) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(tex, {
        displayMode: display,
        throwOnError: false,
        // `trust` off is what makes it safe to insert this: no \href, no \html*.
        trust: false,
        strict: false,
        output: 'htmlAndMathml',
      })
    } catch {
      return ''
    }
  }, [tex, display])

  // A formula KaTeX cannot parse still reads better as its source than as a gap.
  if (!html) return <code>{tex}</code>
  return display ? (
    <div className="md-math-block" dangerouslySetInnerHTML={{ __html: html }} />
  ) : (
    <span dangerouslySetInnerHTML={{ __html: html }} />
  )
}

function align(value: 'center' | 'left' | 'right' | null): { textAlign?: 'center' | 'left' | 'right' } {
  return value ? { textAlign: value } : {}
}

/** Captured links point back at the page they came from; anything else is dropped. */
function safeHref(href: string): string | undefined {
  return /^(https?:|mailto:|#|\/)/i.test(href) ? href : undefined
}
