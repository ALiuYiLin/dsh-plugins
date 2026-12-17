/**
 * Browser half: render assistant rows with markdown-it.
 *
 * The shipped `assistant-step` renderer is replaced by reusing its keyed Slot
 * cell at a lower priority, which the Slot registry documents as an intentional
 * presentation replacement. No shipped code is patched or forked, and removing
 * the bundle restores the built-in renderer.
 *
 * The document styles are the VitePress default theme's sheets, scoped to the
 * row root: `base` is the preflight, `vars`/`fonts`/`icons` supply the design
 * variables, `vp-code*` the fenced-code chrome, `vp-doc` the document rules,
 * and `styles.css` the row's own variable bridge, chrome, and overrides.
 */
import type { ClientContext, SidebarRightService } from './contracts.ts'
import { AssistantStepView } from './view/AssistantStepView.tsx'
import { installIslandRuntime } from './view/islands.tsx'
import { setDemoSidebarRight } from './view/demo-open.ts'
import { setDemoTranslator } from '@dsh-plugins/mdit-render'
import { NS, en, zh } from './locale.ts'
import baseSheet from './view/styles/base.css'
import fontsSheet from './view/styles/fonts.css'
import iconsSheet from './view/styles/icons.css'
import rowSheet from './view/styles.css'
import utilsSheet from './view/styles/utils.css'
import varsSheet from './view/styles/vars.css'
import codeGroupSheet from './view/styles/components/vp-code-group.css'
import customBlockSheet from './view/styles/components/custom-block.css'
import demoBlockSheet from './view/styles/components/demo-block.css'
import markmapSheet from './view/styles/components/markmap.css'
import mermaidSheet from './view/styles/components/mermaid.css'
import codeSheet from './view/styles/components/vp-code.css'
import docSheet from './view/styles/components/vp-doc.css'
import katexSourceSheet from 'katex/dist/katex.min.css'

// KaTeX's stylesheet references `fonts/...` relative to itself; the page loads
// the fonts from the Host route, so every source becomes an absolute path.
const katexSheet = katexSourceSheet.replaceAll('url(fonts/', 'url(/dsh-markdown-it/katex/fonts/')

/** Package name; the browser kernel registers the bundle under this id. */
const PACKAGE_NAME = 'dsh-chat-markdown-it'

/**
 * Stylesheet order: theme layers first, the row's own variables and overrides
 * last, so the document follows the application palette rather than the
 * VitePress default one.
 */
const SHEETS: readonly { readonly name: string; readonly css: string }[] = [
  { name: 'base', css: baseSheet },
  { name: 'vars', css: varsSheet },
  { name: 'fonts', css: fontsSheet },
  { name: 'icons', css: iconsSheet },
  { name: 'utils', css: utilsSheet },
  { name: 'vp-code', css: codeSheet },
  { name: 'vp-code-group', css: codeGroupSheet },
  { name: 'custom-block', css: customBlockSheet },
  { name: 'demo-block', css: demoBlockSheet },
  { name: 'mermaid', css: mermaidSheet },
  { name: 'markmap', css: markmapSheet },
  { name: 'katex', css: katexSheet },
  { name: 'vp-doc', css: docSheet },
  { name: 'row', css: rowSheet },
]

/** Cordis services this browser half reads. */
export const inject = ['slots', 'locale']

/**
 * Mount the replacement renderer, its stylesheets, and its dictionaries.
 * Each sheet becomes one `<style data-plugin-css>` element; the effect removes
 * all of them when the plugin unloads.
 * @param ctx - Client root context.
 */
export function apply(ctx: ClientContext): void {
  installIslandRuntime()
  ctx.effect(() => {
    const installed = SHEETS.map(({ name, css }) => {
      const style = document.createElement('style')
      style.dataset.plugin = PACKAGE_NAME
      style.dataset.pluginCss = `${PACKAGE_NAME}/${name}`
      style.textContent = css
      document.head.appendChild(style)
      return style
    })
    return () => {
      for (const style of installed) style.remove()
    }
  })
  ctx.effect(() => ctx.locale.register(NS, { en, zh }))
  // Island labels are built in the renderer, so keep a namespace translator
  // that reads the active locale even when the Slot's 	 seat is absent.
  setDemoTranslator(typeof ctx.locale.bind === 'function' ? ctx.locale.bind(NS) : undefined)
  // The demo card's "Open" action belongs to DSH's right-sidebar Browser tab.
  // Adopt the optional service lazily so profiles without that tab still load
  // the renderer; the card reports an inline error if the service is absent.
  const adoptSidebarRight = (scope: ClientContext): void => {
    const candidate = (scope.get?.('sidebarRight') ?? (scope as unknown as { readonly sidebarRight?: SidebarRightService }).sidebarRight)
    if (typeof candidate !== 'object' || candidate === null) return
    const service = candidate as SidebarRightService
    if (service === undefined || typeof service.openTab !== 'function') return
    scope.effect(() => {
      setDemoSidebarRight(service)
      return () => { setDemoSidebarRight(undefined) }
    })
  }
  if (typeof ctx.inject === 'function') ctx.inject(['sidebarRight'], adoptSidebarRight)
  else adoptSidebarRight(ctx)
  ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
    name: 'conversation.chat.node',
    key: 'assistant-step',
    priority: -1,
    locale: NS,
  }, AssistantStepView))
}






