/** Browser half of chat-devtools: render `/chat-dev` as a fixture preview card. */
import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import {
  CHAT_MARKDOWN_LOCALE_NS,
  ChatMarkdownPreview,
  installIslandRuntime,
  setDemoSidebarRight,
} from '@dsh-plugins/chat-client/preview'
import {
  COMMAND_NAME,
  DEFAULT_DELAY_MS,
  FIXTURE_ROUTE_PATH,
  parseFixtureSelection,
} from './contracts.ts'
import type { FixtureFile, FixturesPayload, FixtureSelection } from './contracts.ts'

/** Package id used by the DSH client module loader. */
const PACKAGE_NAME = 'dsh-chat-devtools'

/** Client services this browser half waits for. */
export const inject = ['slots', 'locale']

/** Locale function shape accepted by the preview component. */
type Translate = (key: string, params?: Record<string, string | number>) => string

/** Minimal command node shape exposed by the chat commandview slot. */
interface CommandNode {
  readonly commandId: string
  readonly args?: string | null
  readonly outcome: { readonly kind: 'success' | 'error'; readonly text?: string } | null
}

/** Props passed to a `conversation.chat.commandview` keyed cell. */
interface CommandViewProps {
  readonly node: CommandNode
  readonly sessionId?: string | undefined
}

/** Optional DSH sidebar service used by previewed :::demo cards. */
interface SidebarRightService {
  openTab(kind: string, options?: { readonly params?: { readonly url?: string } }): void
}

/** Browser-side Cordis context subset. */
interface DevtoolsClientContext {
  readonly slots: {
    inject(name: string, factory: () => (() => void) | readonly (() => void)[]): () => void
    register(
      options: { readonly name: string; readonly key?: string; readonly priority?: number },
      component: (props: CommandViewProps) => ReactNode,
    ): () => void
  }
  readonly locale?: { bind(namespace: string): Translate } | undefined
  get?(name: string): unknown
  inject?(dependencies: string[], callback: (scope: DevtoolsClientContext) => void): void
  effect(callback: () => (() => void) | void): () => void
}

/** One active interval per session, so a new playback or `/chat-dev stop` can cancel it. */
const activeRuns = new Map<string, () => void>()

const STYLE = `
.dsh-chat-devtools {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  min-width: 0;
  color: inherit;
}
.dsh-chat-devtools__header {
  display: flex;
  align-items: baseline;
  gap: 8px;
  color: inherit;
  font-size: 12px;
  opacity: 0.62;
}
.dsh-chat-devtools__fixture {
  padding-top: 12px;
  border-top: 1px solid rgba(127, 127, 127, 0.22);
}
.dsh-chat-devtools__fixture:first-of-type {
  padding-top: 0;
  border-top: 0;
}
.dsh-chat-devtools__name {
  margin: 0 0 4px;
  color: inherit;
  font-size: 12px;
  font-weight: 600;
  opacity: 0.62;
  overflow-wrap: anywhere;
}
.dsh-chat-devtools__nested {
  min-width: 0;
  max-width: 100%;
}
.dsh-chat-devtools__list {
  margin: 0;
  padding-left: 20px;
  color: inherit;
  font-size: 13px;
  line-height: 1.7;
}
.dsh-chat-devtools__status,
.dsh-chat-devtools__error {
  color: inherit;
  font-size: 13px;
  opacity: 0.78;
}
.dsh-chat-devtools__error {
  color: #d5393b;
  opacity: 1;
  white-space: pre-wrap;
}
`

/**
 * Render the folded `/chat-dev` command as a fixture list or a sequential
 * Markdown preview. No model messages or LLM work are involved.
 * @param props - command slot props plus the locale translator.
 * @returns fixture preview rows.
 */
function ChatDevCommandView({
  node,
  sessionId,
  translate,
}: CommandViewProps & { readonly translate?: Translate | undefined }): ReactNode {
  const rawInput = node.args ?? ''
  const selection = useMemo<FixtureSelection>(() => parseFixtureSelection(rawInput), [rawInput])
  const sessionKey = sessionId ?? 'default'
  const outcome = node.outcome
  const needsPayload = selection.kind !== 'stop'
  const [payload, setPayload] = useState<FixturesPayload | undefined>(undefined)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [visible, setVisible] = useState(0)

  useEffect(() => {
    if (!needsPayload || outcome?.kind === 'error') return
    let cancelled = false
    setPayload(undefined)
    setLoadError(null)
    void fetch(FIXTURE_ROUTE_PATH, { cache: 'no-store' })
      .then(async response => {
        if (!response.ok) throw new Error(`fixture request failed (${String(response.status)})`)
        return await response.json() as FixturesPayload
      })
      .then(value => {
        if (!cancelled) setPayload(value)
      }, (error: unknown) => {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : String(error))
      })
    return () => { cancelled = true }
  }, [needsPayload, outcome?.kind, node.commandId])

  const selected = useMemo<FixtureFile[]>(() => {
    if (payload === undefined) return []
    if (selection.kind === 'all') return [...payload.fixtures]
    if (selection.kind !== 'names') return []
    const wanted = new Set(selection.names)
    return payload.fixtures.filter(fixture => wanted.has(fixture.name) || wanted.has(fixture.file))
  }, [payload, selection])

  useEffect(() => {
    if (selection.kind === 'stop') {
      activeRuns.get(sessionKey)?.()
      activeRuns.delete(sessionKey)
      return
    }
    if (payload === undefined || selection.kind === 'list' || selected.length === 0) return

    activeRuns.get(sessionKey)?.()
    let cancelled = false
    let timer: ReturnType<typeof setInterval> | undefined
    let count = 1
    setVisible(1)

    const stop = (): void => {
      if (cancelled) return
      cancelled = true
      if (timer !== undefined) clearInterval(timer)
      if (activeRuns.get(sessionKey) === stop) activeRuns.delete(sessionKey)
    }
    activeRuns.set(sessionKey, stop)

    if (selected.length > 1) {
      timer = setInterval(() => {
        if (cancelled) return
        count += 1
        if (count >= selected.length) {
          setVisible(selected.length)
          stop()
          return
        }
        setVisible(count)
      }, Math.max(0, payload.delayMs))
    }
    return () => { stop() }
  }, [payload, selection.kind, selected, sessionKey])

  if (outcome?.kind === 'error') {
    return <div className="dsh-chat-devtools dsh-chat-devtools__error" role="alert">{outcome.text ?? 'chat-devtools failed'}</div>
  }
  if (selection.kind === 'stop') {
    return <div className="dsh-chat-devtools dsh-chat-devtools__status">Fixture playback stopped.</div>
  }
  if (outcome === null) {
    return <div className="dsh-chat-devtools dsh-chat-devtools__status">Starting fixture playback…</div>
  }
  if (loadError !== null) {
    return <div className="dsh-chat-devtools dsh-chat-devtools__error" role="alert">{loadError}</div>
  }
  if (payload === undefined) {
    return <div className="dsh-chat-devtools dsh-chat-devtools__status">Loading fixtures…</div>
  }
  if (selection.kind === 'list') {
    return (
      <div className="dsh-chat-devtools">
        <div className="dsh-chat-devtools__header">chat-devtools · {payload.fixtures.length} fixture(s)</div>
        <ol className="dsh-chat-devtools__list">
          {payload.fixtures.map(fixture => (
            <li key={fixture.file}><code>{fixture.file}</code></li>
          ))}
        </ol>
      </div>
    )
  }
  if (selected.length === 0) {
    return <div className="dsh-chat-devtools dsh-chat-devtools__status">No matching fixtures.</div>
  }
  const shown = selected.slice(0, Math.max(0, visible))
  return (
    <div className="dsh-chat-devtools">
      <div className="dsh-chat-devtools__header">
        <span>chat-devtools</span>
        <span>·</span>
        <span>{Math.min(visible, selected.length)} / {selected.length} fixture(s)</span>
      </div>
      {shown.map((fixture, index) => (
        <section className="dsh-chat-devtools__fixture" data-dsh-chat-devtools-fixture={fixture.name} key={fixture.file}>
          <div className="dsh-chat-devtools__name">{fixture.file}</div>
          <div className="dsh-chat-devtools__nested">
            <ChatMarkdownPreview
              markdown={fixture.markdown}
              turn={index + 1}
              step={index + 1}
              time={index + 1}
              t={translate}
            />
          </div>
        </section>
      ))}
    </div>
  )
}

/**
 * Register the fixture commandview, its scoped styles and the island runtime.
 * @param ctx - browser plugin context.
 */
export function apply(ctx: DevtoolsClientContext): void {
  installIslandRuntime()
  ctx.effect(() => {
    const style = document.createElement('style')
    style.dataset.plugin = PACKAGE_NAME
    style.dataset.pluginCss = `${PACKAGE_NAME}/command-view`
    style.textContent = STYLE
    document.head.appendChild(style)
    return () => { style.remove() }
  })

  let translate: Translate | undefined
  try {
    if (ctx.locale !== undefined && typeof ctx.locale.bind === 'function') {
      translate = ctx.locale.bind(CHAT_MARKDOWN_LOCALE_NS)
    }
  } catch {
    // The preview falls back to the renderer's built-in English labels.
  }
  const View = (props: CommandViewProps): ReactNode => (
    <ChatDevCommandView {...props} translate={translate} />
  )
  const adoptSidebarRight = (scope: DevtoolsClientContext): void => {
    const candidate = scope.get?.('sidebarRight')
      ?? (scope as unknown as { readonly sidebarRight?: SidebarRightService }).sidebarRight
    if (typeof candidate !== 'object' || candidate === null) return
    const service = candidate as SidebarRightService
    if (typeof service.openTab !== 'function') return
    scope.effect(() => {
      setDemoSidebarRight(service)
      return () => { setDemoSidebarRight(undefined) }
    })
  }
  if (typeof ctx.inject === 'function') ctx.inject(['sidebarRight'], adoptSidebarRight)
  else adoptSidebarRight(ctx)
  ctx.effect(() => ctx.slots.inject('conversation.chat.commandview', () => ctx.slots.register({
    name: 'conversation.chat.commandview',
    key: COMMAND_NAME,
  }, View)))
}

export { DEFAULT_DELAY_MS, FIXTURE_ROUTE_PATH, COMMAND_NAME }
