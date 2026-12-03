/**
 * Browser half: render assistant rows with markdown-it.
 *
 * The shipped `assistant-step` renderer is replaced by reusing its keyed Slot
 * cell at a lower priority, which the Slot registry documents as an intentional
 * presentation replacement. No shipped code is patched or forked, and removing
 * the bundle restores the built-in renderer.
 */
import type { ClientContext } from './contracts.ts'
import { AssistantStepView } from './view/AssistantStepView.tsx'
import { NS, en, zh } from './locale.ts'
import styles from './view/styles.css'

/** Package name; the browser kernel registers the bundle under this id. */
const PACKAGE_NAME = '@dsh-plugins/chat-markdown-it'

/** Cordis services this browser half reads. */
export const inject = ['slots', 'locale']

/**
 * Mount the replacement renderer, its stylesheet, and its dictionaries.
 * @param ctx - Client root context.
 */
export function apply(ctx: ClientContext): void {
  ctx.effect(() => {
    const style = document.createElement('style')
    style.dataset.plugin = PACKAGE_NAME
    style.textContent = styles
    document.head.appendChild(style)
    return () => { style.remove() }
  })
  ctx.effect(() => ctx.locale.register(NS, { en, zh }))
  ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
    name: 'conversation.chat.node',
    key: 'assistant-step',
    priority: -1,
    locale: NS,
  }, AssistantStepView))
}
