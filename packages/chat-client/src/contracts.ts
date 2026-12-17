/**
 * The subset of the DeepSeek Harness browser contracts this bundle consumes.
 *
 * These declarations mirror what `@deepseek-ai/dsh-client-ui-chat` and
 * `@deepseek-ai/dsh-client-ui-slots` expose in dsh 0.3.0-rc.2: the
 * `conversation.chat.node` keyed Slot and the `assistant-step` Chat node
 * payload. They are a cross-package contract with no runtime validation, so
 * re-read those packages after a dsh upgrade before trusting this file.
 */
import type { ReactNode } from 'react'
import type { Translate } from '@dsh-plugins/mdit-contracts'

export type { Translate }

/** Opaque durable image reference; only the owning Session's image loader interprets it. */
export type ImageAttachmentRef = unknown

/** One assistant content block, sorted by what a Chat row presents. */
export type AssistantBlock =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'reasoning'; readonly text: string }
  | { readonly kind: 'image'; readonly attachment: ImageAttachmentRef }
  | { readonly kind: 'tool-call'; readonly callId: string; readonly name: string; readonly argsRaw: string }
  | { readonly kind: 'other'; readonly block: unknown }

/**
 * Payload of the `assistant-step` Chat node. `running` and `settled` share one
 * row identity; `interrupted` is a frozen prefix of an aborted Turn.
 */
export interface AssistantChatData {
  readonly status: 'running' | 'settled' | 'interrupted'
  readonly turn: number
  readonly step: number
  readonly blocks: readonly AssistantBlock[]
  /** Unix epoch milliseconds of the recorded message boundary. */
  readonly time: number
}

/** The `assistant-step` node as the keyed Slot hands it to its renderer. */
export interface AssistantStepNode {
  readonly kind: 'assistant-step'
  readonly data: AssistantChatData
}

/** Session-authorized image loader with an optional synchronous cache read. */
export type MessageImageLoader = ((attachment: ImageAttachmentRef) => Promise<string>) & {
  readonly peek?: (attachment: ImageAttachmentRef) => string | undefined
}

/** Where in a file an open should land. */
export interface OpenFileOptions {
  /** 1-based line to reveal; absent = the file's beginning. */
  readonly line?: number
}

/** Open one local file, optionally at a line. */
export type OpenFile = (path: string, options?: OpenFileOptions) => void

/** Props the `conversation.chat.node` Slot passes to a registered renderer. */
export interface AssistantStepProps {
  readonly node: AssistantStepNode
  /** Set when the grouping Definition renders this node as one part of a split row. */
  readonly groupPart?: string | undefined
  /** Session-authorized image loader supplied by the Chat view. */
  readonly loadImage?: MessageImageLoader | undefined
  /** Workspace root, used to resolve relative local image destinations. */
  readonly cwd?: string | undefined
  /** Chat's local file opener; receives the authored path and line. */
  readonly openFile?: OpenFile | undefined
  /** Bound when the registration names this bundle's locale namespace. */
  readonly t?: Translate | undefined
}

/** Slot registration options this bundle uses. */
export interface SlotRegistration {
  readonly name: string
  readonly key?: string | undefined
  readonly priority?: number | undefined
  readonly locale?: string | undefined
}

/** The `ctx.slots` subset this bundle uses. */
export interface SlotsService {
  /**
   * Wait for a declaration, then run the factory.
   * @param name - Slot key to wait for.
   * @param factory - runs once the Slot is declared.
   * @returns disposer removing the contribution.
   */
  inject(name: string, factory: () => (() => void) | readonly (() => void)[]): () => void
  /**
   * Contribute one component to a declared Slot.
   * @param options - target Slot and cell identity.
   * @param component - renderer for the cell.
   * @returns disposer removing the contribution.
   */
  register(options: SlotRegistration, component: (props: AssistantStepProps) => ReactNode): () => void
}

/** The `ctx.locale` subset this bundle uses. */
export interface LocaleService {
  /**
   * Register dictionaries for one namespace.
   * @param namespace - locale namespace owned by this bundle.
   * @param dictionaries - locale id to flat dictionary.
   * @returns disposer removing the dictionaries.
   */
  register(namespace: string, dictionaries: Record<string, Record<string, string>>): () => void
  /**
   * Bind a namespace to a translator that reads the active locale per call.
   * @param namespace - locale namespace owned by this bundle.
   * @returns the translator.
   */
  bind(namespace: string): Translate
}

/** The Cordis client context subset this bundle uses. */
export interface ClientContext {
  readonly slots: SlotsService
  readonly locale: LocaleService
  /**
   * Look up an optional service without making it a hard dependency.
   * @param name - Cordis service name.
   * @returns the service, or undefined when absent.
   */
  get?(name: string): unknown
  /**
   * Run a callback when optional services become available.
   * @param dependencies - service names to wait for.
   * @param callback - receives the narrowed client scope.
   */
  inject?(dependencies: string[], callback: (scope: ClientContext) => void): void
  /**
   * Run a resource setup and own its cleanup.
   * @param callback - setup returning an optional disposer.
   * @returns disposer removing the effect.
   */
  effect(callback: () => (() => void) | void): () => void
}

/** The DSH right-Sidebar navigation service subset this bundle uses. */
export interface SidebarRightService {
  /**
   * Open one right-Sidebar page type.
   * @param kind - registered page type; `browser` is the built-in HTTP(S) tab.
   * @param options - page parameters, including the URL for the browser tab.
   */
  openTab(kind: string, options?: { readonly params?: { readonly url?: string } }): void
}
