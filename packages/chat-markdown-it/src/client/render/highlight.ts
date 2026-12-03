/**
 * The client's syntax highlighter: one synchronous Shiki core on the
 * JavaScript regex engine (no oniguruma WASM), with GitHub light and dark
 * themes emitted as `--shiki-*` custom properties so the stylesheet decides
 * which theme is visible.
 *
 * Only a bounded grammar set ships in the bundle: every grammar module is
 * static, so a language outside this set renders as plain code instead of
 * loading another chunk. This bundle has no split chunks, so a larger table
 * would directly grow `lib/client.js`.
 */
import { createHighlighterCoreSync } from 'shiki/core'
import type { HighlighterCore } from 'shiki/core'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'
import githubDark from '@shikijs/themes/github-dark'
import githubLight from '@shikijs/themes/github-light'
import langCss from '@shikijs/langs/css'
import langDiff from '@shikijs/langs/diff'
import langHtml from '@shikijs/langs/html'
import langJson from '@shikijs/langs/json'
import langMarkdown from '@shikijs/langs/markdown'
import langPython from '@shikijs/langs/python'
import langShell from '@shikijs/langs/shellscript'
import langTs from '@shikijs/langs/typescript'
import langTsx from '@shikijs/langs/tsx'
import langYaml from '@shikijs/langs/yaml'

/** Theme names the emitted `--shiki-*` properties are keyed by. */
const LIGHT_THEME = 'github-light'
const DARK_THEME = 'github-dark'

/** Grammars bundled into the client artifact. */
const LANGS = [
  langTs,
  langTsx,
  langShell,
  langJson,
  langPython,
  langHtml,
  langCss,
  langMarkdown,
  langYaml,
  langDiff,
]

let singleton: HighlighterCore | undefined

/**
 * The shared highlighter, created on first use.
 * @returns the synchronous Shiki core.
 */
function highlighter(): HighlighterCore {
  singleton ??= createHighlighterCoreSync({
    themes: [githubLight, githubDark],
    langs: LANGS,
    engine: createJavaScriptRegexEngine({ forgiving: true }),
  })
  return singleton
}

/** Languages proven untokenizable (unknown, or a code sample the engine rejects). */
const unsupported = new Set<string>()

/**
 * Highlight one fenced block.
 * @param code - fence body without its closing newline.
 * @param lang - lowercased fence language word.
 * @returns Shiki's `<pre class="shiki …">` HTML, or undefined when the language
 * is absent, outside the bundled set, or rejected by the engine.
 */
export function highlightFence(code: string, lang: string): string | undefined {
  if (lang === '' || unsupported.has(lang)) return undefined
  try {
    return highlighter().codeToHtml(code, {
      lang,
      themes: { light: LIGHT_THEME, dark: DARK_THEME },
      defaultColor: false,
    })
  } catch {
    // An unknown language, or a sample the JavaScript regex engine rejects,
    // falls back to plain escaped code; the reply stays readable.
    unsupported.add(lang)
    return undefined
  }
}

