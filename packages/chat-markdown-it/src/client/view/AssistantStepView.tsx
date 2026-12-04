import { memo, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { AssistantBlock, AssistantStepProps, ImageAttachmentRef, MessageImageLoader, OpenFile } from '../contracts.ts'
import { selectBlocks, summarizeReasoning } from './blocks.ts'
import { mountIslands } from './islands.tsx'
import type { MarkdownEnv } from '../render/env.ts'
import { IncrementalMarkdownRenderer } from '../render/incremental.ts'
import type { RenderedBlock } from '../render/incremental.ts'
import { renderMarkdown } from '../render/markdown.ts'

/** Localized copy the row needs; the locale seat normally supplies it. */
interface RowCopy {
  readonly reasoning: string
  readonly stopped: string
  readonly imageLoading: string
  readonly unknownBlock: string
  readonly codeCopy: string
  readonly codeCopied: string
}

/** Copy used when the renderer runs without the bundle's locale seat. */
const FALLBACK_COPY: RowCopy = {
  reasoning: 'Reasoning',
  stopped: 'Stopped',
  imageLoading: 'Loading image…',
  unknownBlock: 'Unsupported block',
  codeCopy: 'Copy code',
  codeCopied: 'Copied',
}

/**
 * Replacement renderer for the `assistant-step` Chat node.
 *
 * The Chat flow dispatches this node by kind, so the component receives the
 * node, the requested `groupPart`, the Session image loader, and the locale
 * seat. Streaming and settled replies share the component: markdown-it renders
 * the accumulated text on every update.
 * @param props - Slot renderer props of the keyed `conversation.chat.node` cell.
 * @returns the assistant row, or null when the node has nothing to draw.
 */
export const AssistantStepView = memo(function AssistantStepView({
  node, groupPart, loadImage, cwd, openFile, t,
}: AssistantStepProps): ReactNode {
  const data = node.data
  const { reasoning, response } = useMemo(() => selectBlocks(data.blocks, groupPart), [data.blocks, groupPart])
  const copy = useMemo<RowCopy>(() => ({
    reasoning: t?.('reasoning') ?? FALLBACK_COPY.reasoning,
    stopped: t?.('stopped') ?? FALLBACK_COPY.stopped,
    imageLoading: t?.('imageLoading') ?? FALLBACK_COPY.imageLoading,
    unknownBlock: t?.('unknownBlock') ?? FALLBACK_COPY.unknownBlock,
    codeCopy: t?.('codeCopy') ?? FALLBACK_COPY.codeCopy,
    codeCopied: t?.('codeCopied') ?? FALLBACK_COPY.codeCopied,
  }), [t])
  // Stable per locale revision: the streaming renderer discards its frozen
  // prefix when this identity changes, so a fresh object per render would
  // rebuild every block on each chunk.
  const env = useMemo<MarkdownEnv>(() => ({
    copyLabel: copy.codeCopy,
    copiedLabel: copy.codeCopied,
    containerTitles: {
      tip: t?.('container.tip') ?? 'TIP',
      info: t?.('container.info') ?? 'INFO',
      warning: t?.('container.warning') ?? 'WARNING',
      danger: t?.('container.danger') ?? 'DANGER',
      note: t?.('container.note') ?? 'NOTE',
      important: t?.('container.important') ?? 'IMPORTANT',
      caution: t?.('container.caution') ?? 'CAUTION',
      details: t?.('container.details') ?? 'Details',
    },
    request: { turn: data.turn, step: data.step },
    cwd,
    demoLabels: {
      loading: t?.('demo.loading') ?? 'Loading demo…',
      open: t?.('demo.open') ?? 'Open',
      openFailed: t?.('demo.openFailed') ?? 'Could not open the file',
      copy: t?.('demo.copy') ?? 'Copy code',
      copied: t?.('demo.copied') ?? 'Copied',
      viewSource: t?.('demo.viewSource') ?? 'View source',
      hideSource: t?.('demo.hideSource') ?? 'Hide source',
      collapse: t?.('demo.collapse') ?? 'Collapse code',
    },
  }), [copy, t, cwd, data.turn, data.step])
  const running = data.status === 'running'
  const interrupted = data.status === 'interrupted'
  if (reasoning.length === 0 && response.length === 0 && !interrupted) return null
  return (
    <div className="dsh-mdit" data-dsh-markdown-it="" data-status={data.status}>
      {reasoning.map((block, index) => (
        <details className="dsh-mdit-think" key={`reasoning-${index}`}>
          <summary className="dsh-mdit-think__summary">
            {summarizeReasoning(block.text) || copy.reasoning}
            {running ? '…' : ''}
          </summary>
          <div className="dsh-mdit-think__body">
            <MarkdownBlock text={block.text} compact streaming={running} env={env} openFile={openFile} />
          </div>
        </details>
      ))}
      {response.map((block, index) => (
        <BlockView key={`block-${index}`} block={block} loadImage={loadImage} copy={copy} streaming={running} env={env} />
      ))}
      {interrupted && groupPart !== 'reasoning' && <span className="dsh-mdit-stopped">{copy.stopped}</span>}
    </div>
  )
})

/**
 * Render one response block.
 * @param props - the block, the image loader, the row copy, and the streaming flag.
 * @returns the block's element, or null for blocks other rows own.
 */
function BlockView({ block, loadImage, copy, streaming, env, openFile }: {
  block: AssistantBlock
  loadImage?: MessageImageLoader | undefined
  copy: RowCopy
  streaming: boolean
  env: MarkdownEnv
  openFile?: OpenFile | undefined
}): ReactNode {
  switch (block.kind) {
    case 'text':
      return <MarkdownBlock text={block.text} streaming={streaming} env={env} openFile={openFile} />
    case 'image':
      return <ImageView attachment={block.attachment} loadImage={loadImage} loadingLabel={copy.imageLoading} />
    case 'other':
      return <pre className="dsh-mdit-unknown">{formatUnknown(block.block, copy.unknownBlock)}</pre>
    case 'reasoning':
      // Rendered by the reasoning list above so the disclosure state survives.
      return null
    case 'tool-call':
      // Tool calls get their own Chat rows from their own events; drawing the
      // head here would duplicate them.
      return null
  }
}

/**
 * Render one Markdown document as HTML.
 *
 * The HTML comes from markdown-it with raw HTML disabled, so no author markup
 * reaches the DOM. A streaming message renders block by block through the
 * incremental renderer, so a growing reply re-parses only its tail and React
 * reuses every frozen block element. The click handler opens HTTP(S) links
 * beside the application and copies a code block from its copy button.
 * @param props - Markdown source, compact variant flag, streaming flag, and render context.
 * @returns the rendered document.
 */
function MarkdownBlock({ text, compact = false, streaming, env, openFile }: {
  text: string
  compact?: boolean | undefined
  streaming: boolean
  env: MarkdownEnv
  openFile?: OpenFile | undefined
}): ReactNode {
  const rendererRef = useRef<IncrementalMarkdownRenderer | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const blocks = useMemo<readonly RenderedBlock[]>(() => {
    // A settled message renders once and heals anything the streaming
    // approximations could not resolve, such as reference definitions.
    if (!streaming) {
      rendererRef.current = null
      return [{ key: 0, html: renderMarkdown(text, env) }]
    }
    rendererRef.current ??= new IncrementalMarkdownRenderer()
    return rendererRef.current.render(text, env).blocks
  }, [text, streaming, env])
  // Author `jsx` fences become real components only after the row settles:
  // their source is final then, and a still-streaming row would remount them
  // on every chunk.
  useEffect(() => {
    if (streaming) return
    const container = containerRef.current
    if (container === null) return
    return mountIslands(container)
  }, [blocks, streaming])
  // Delegated through a native capture listener: the blocks are assigned with
  // dangerouslySetInnerHTML, and a listener on the container is the reliable
  // path for links and copy buttons inside that unmanaged HTML.
  useEffect(() => {
    const container = containerRef.current
    if (container === null) return
    const onClick = (event: MouseEvent): void => {
      const target = event.target
      if (!(target instanceof Element)) return
      const button = target.closest('[data-dsh-mdit-copy]')
      if (button instanceof HTMLElement) {
        event.preventDefault()
        const code = button.parentElement?.querySelector('pre code')?.textContent ?? ''
        if (code === '') return
        void navigator.clipboard.writeText(code).then(
          () => {
            button.classList.add('copied')
            window.setTimeout(() => { button.classList.remove('copied') }, 1200)
          },
          () => {
            // A denied clipboard write leaves the button unchanged.
          },
        )
        return
      }
      const anchor = target.closest('a[href]')
      if (!(anchor instanceof HTMLAnchorElement)) return
      // Never let a link navigate the application away: a relative destination
      // has no application route, and an HTTP(S) destination opens beside it.
      event.preventDefault()
      const href = anchor.getAttribute('href')
      if (href !== null && /^https?:\/\//iu.test(href)) {
        window.open(href, '_blank', 'noopener,noreferrer')
      }
    }
    container.addEventListener('click', onClick, true)
    return () => { container.removeEventListener('click', onClick, true) }
  }, [openFile])
  // File links are buttons inside the unmanaged HTML; a listener on each one
  // runs at the target phase even when an ancestor capture listener does not
  // forward the event.
  useEffect(() => {
    const container = containerRef.current
    if (container === null) return
    const handlers: { element: HTMLElement; listener: (event: MouseEvent) => void }[] = []
    for (const element of container.querySelectorAll<HTMLElement>('button[data-dsh-file-link]')) {
      const listener = (event: MouseEvent): void => {
        event.preventDefault()
        event.stopPropagation()
        const path = decodeURIComponent(element.dataset.dshFileLink ?? '')
        console.info('[chat-markdown-it] file link', {
          path,
          line: element.dataset.dshFileLine,
          hasOpenFile: openFile !== undefined,
        })
        if (openFile === undefined || path === '') return
        const line = Number(element.dataset.dshFileLine ?? '')
        openFile(path, Number.isSafeInteger(line) && line > 0 ? { line } : undefined)
      }
      element.addEventListener('click', listener)
      handlers.push({ element, listener })
    }
    return () => {
      for (const { element, listener } of handlers) element.removeEventListener('click', listener)
    }
  }, [blocks, openFile])
  return (
    <div
      ref={containerRef}
      className={compact ? 'dsh-mdit-prose dsh-mdit-prose--compact' : 'dsh-mdit-prose'}
    >
      {blocks.map(block => (
        <div
          key={block.key}
          className="dsh-mdit-block"
          dangerouslySetInnerHTML={{ __html: block.html }}
        />
      ))}
    </div>
  )
}

/**
 * Resolve one durable image reference through the Session-authorized loader.
 * @param props - the reference, the loader, and the placeholder label.
 * @returns the image, or the placeholder until the URL resolves.
 */
function ImageView({ attachment, loadImage, loadingLabel }: {
  attachment: ImageAttachmentRef
  loadImage?: MessageImageLoader | undefined
  loadingLabel: string
}): ReactNode {
  const [url, setUrl] = useState<string | undefined>(() => loadImage?.peek?.(attachment))
  useEffect(() => {
    if (url !== undefined || loadImage === undefined) return
    let live = true
    loadImage(attachment).then(
      (next) => { if (live) setUrl(next) },
      () => {
        // A failed load keeps the placeholder; the rest of the reply stays readable.
      },
    )
    return () => { live = false }
  }, [attachment, loadImage, url])
  return url === undefined
    ? <span className="dsh-mdit-imagePending">{loadingLabel}</span>
    : <img className="dsh-mdit-image" src={url} alt="" />
}

/**
 * Show one block this renderer does not understand.
 * @param value - the recorded block payload.
 * @param label - fallback text when the payload is not serializable.
 * @returns JSON text for the payload.
 */
function formatUnknown(value: unknown, label: string): string {
  try {
    return JSON.stringify(value, null, 2) ?? label
  } catch {
    return label
  }
}









