/**
 * Markdown → plain text.
 *
 * Captured turns are stored twice: the Markdown you read and copy, and a flat
 * version that search, snippets, and titles run on. Indexing the Markdown
 * directly would put `frac`, `begin`, and stray `**` in the keyword list, and
 * would make a snippet open mid-fence.
 *
 * Dependency-free on purpose — the content script imports this too.
 */
export function markdownToPlain(md: string): string {
  if (!md) return ''

  return (
    md
      // Fenced code keeps its body; the fence and language line go.
      .replace(/^[ \t]*(`{3,}|~{3,})[^\n]*\n([\s\S]*?)^[ \t]*\1[ \t]*$/gm, '$2')
      .replace(/^[ \t]*(`{3,}|~{3,})[^\n]*$/gm, '')
      // Display math reads as its formula, on its own line.
      .replace(/\$\$\s*([\s\S]*?)\s*\$\$/g, '$1')
      .replace(/\$([^$\n]+)\$/g, '$1')
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/<(https?:[^>\s]+)>/g, '$1')
      .replace(/`+([^`]*)`+/g, '$1')
      .replace(/^[ \t]*#{1,6}[ \t]+/gm, '')
      .replace(/^[ \t]*>[ \t]?/gm, '')
      .replace(/^[ \t]*([-*+])[ \t]+/gm, '')
      // A separator row carries no content, so it goes with its newline.
      .replace(/^[ \t]*\|[-\s:|]+\|[ \t]*(?:\n|$)/gm, '')
      .replace(/^[ \t]*\|(.*)\|[ \t]*$/gm, (_row, cells: string) =>
        cells
          .split('|')
          .map((cell) => cell.trim())
          .join(' ')
          .trim(),
      )
      .replace(/^[ \t]*-{3,}[ \t]*$/gm, '')
      // The lookbehinds keep an escaped marker from being read as emphasis:
      // `\_word\_` is a literal underscore the page had, not italics.
      .replace(/(?<!\\)(\*\*|__)(?=\S)([\s\S]*?\S)(?<!\\)\1/g, '$2')
      .replace(/(?<!\\)(\*|_)(?=\S)([^*_\n]*?\S)(?<!\\)\1/g, '$2')
      .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '$1')
      // Undo the escaping domToMarkdown added on the way in.
      .replace(/\\([\\`*_[\]$#+\-.>|])/g, '$1')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  )
}
