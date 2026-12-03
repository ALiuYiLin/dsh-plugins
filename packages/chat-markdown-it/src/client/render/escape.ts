/**
 * Escape text exactly as markdown-it's renderer does: `&`, `<`, `>`, and `"`.
 * Both the fence renderer and the streaming fence path use this one function,
 * so their output cannot diverge.
 */

const HTML_ESCAPE_TEST = /[&<>"]/u
const HTML_ESCAPE_REPLACE = /[&<>"]/gu
const HTML_REPLACEMENTS: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
}

/**
 * Escape one string for HTML text and attribute values.
 * @param text - raw source text.
 * @returns the text with the four escaped HTML characters replaced.
 */
export function escapeHtml(text: string): string {
  return HTML_ESCAPE_TEST.test(text)
    ? text.replace(HTML_ESCAPE_REPLACE, char => HTML_REPLACEMENTS[char] ?? char)
    : text
}
