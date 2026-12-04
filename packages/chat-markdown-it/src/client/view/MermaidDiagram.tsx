/**
 * Mermaid diagram rendered from a chat fence or `:::mermaid` container.
 *
 * Mermaid itself is a separate ES module the Host serves lazily; the first
 * diagram imports it, every later diagram reuses the same promise. The diagram
 * follows the application's dark theme, and the stage supports Ctrl/Cmd + wheel
 * zoom, drag-to-pan, reset, and a fullscreen portal.
 */
import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react'
import { createPortal } from 'react-dom'

/** Localized labels for the diagram toolbar and fullscreen dialog. */
export interface MermaidLabels {
  readonly reset: string
  readonly fullscreen: string
  readonly hint: string
  readonly fullscreenHint: string
  readonly close: string
  readonly fullscreenLabel: string
  readonly loading: string
}

/** The subset of Mermaid's API this component calls. */
interface MermaidApi {
  initialize(config: Record<string, unknown>): void
  render(id: string, text: string): Promise<{ svg: string }>
}

let renderCounter = 0
let mermaidLoader: Promise<MermaidApi> | undefined
// Kept behind a Function so the bundler leaves the runtime URL dynamic.
const dynamicImport = new Function('url', 'return import(url)') as (url: string) => Promise<unknown>

/**
 * Load the Host-served Mermaid module once.
 * @returns the Mermaid API.
 */
function loadMermaid(): Promise<MermaidApi> {
  mermaidLoader ??= dynamicImport('/dsh-markdown-it/mermaid.js').then(module => {
    const api = (module as { default?: MermaidApi }).default
    if (api === undefined) throw new Error('mermaid module has no default export')
    return api
  })
  return mermaidLoader
}

/**
 * Read the application's current color scheme.
 * @returns the Mermaid theme name.
 */
function currentTheme(): 'dark' | 'default' {
  if (typeof document === 'undefined') return 'default'
  const dark = document.body?.hasAttribute('data-ds-dark-theme') === true
    || document.documentElement.classList.contains('dark')
  return dark ? 'dark' : 'default'
}

/**
 * Clamp one scale value.
 * @param value - candidate scale.
 * @param min - lower bound.
 * @param max - upper bound.
 * @returns the bounded scale.
 */
function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** Rendering states of one diagram. */
type DiagramState = 'loading' | 'ready' | 'error'

/**
 * Render one Mermaid diagram.
 * @param props - diagram source and localized labels.
 * @returns the diagram card with its toolbar and fullscreen portal.
 */
export function MermaidDiagram({ source, labels }: { readonly source: string; readonly labels: MermaidLabels }) {
  const [svg, setSvg] = useState('')
  const [error, setError] = useState('')
  const [state, setState] = useState<DiagramState>('loading')
  const [theme, setTheme] = useState<'dark' | 'default'>('default')
  const [scale, setScale] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [dragging, setDragging] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)

  const normalStageRef = useRef<HTMLDivElement>(null)
  const fullscreenStageRef = useRef<HTMLDivElement>(null)
  const scaleRef = useRef(1)
  const offsetRef = useRef({ x: 0, y: 0 })
  const dragRef = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null)

  useEffect(() => {
    setTheme(currentTheme())
    if (typeof document === 'undefined') return
    const observer = new MutationObserver(() => { setTheme(currentTheme()) })
    const options = { attributes: true, attributeFilter: ['class', 'data-ds-dark-theme'] }
    observer.observe(document.documentElement, options)
    if (document.body !== null) observer.observe(document.body, options)
    return () => { observer.disconnect() }
  }, [])

  useEffect(() => {
    let cancelled = false
    setState('loading')
    setError('')
    loadMermaid()
      .then(async mermaid => {
        mermaid.initialize({
          startOnLoad: false,
          // Diagram source comes from the transcript; strict keeps HTML labels
          // inert. Zoom, pan, and fullscreen do not need Mermaid's click hooks.
          securityLevel: 'strict',
          theme,
          fontFamily: 'inherit',
          // SVG text labels stay vector-sharp when the chat column scales the
          // diagram down; HTML labels are rasterized as a foreignObject.
          flowchart: { htmlLabels: false },
        })
        const rendered = await mermaid.render(`mermaid-chat-${renderCounter++}`, source)
        if (cancelled) return
        setSvg(rendered.svg)
        setState('ready')
      })
      .catch((reason: unknown) => {
        if (cancelled) return
        setError(reason instanceof Error ? reason.message : String(reason))
        setState('error')
      })
    return () => { cancelled = true }
  }, [source, theme])

  useEffect(() => {
    if (!fullscreen || typeof document === 'undefined') return
    const onKeydown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setFullscreen(false)
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKeydown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeydown)
    }
  }, [fullscreen])

  useEffect(() => { scaleRef.current = scale }, [scale])
  useEffect(() => { offsetRef.current = offset }, [offset])

  useEffect(() => {
    const stages = [normalStageRef.current, fullscreenStageRef.current].filter((stage): stage is HTMLDivElement => stage !== null)
    const onWheel = (event: WheelEvent): void => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      const stage = event.currentTarget as HTMLDivElement
      const rect = stage.getBoundingClientRect()
      const pointerX = event.clientX - rect.left - rect.width / 2
      const pointerY = event.clientY - rect.top - rect.height / 2
      const previousScale = scaleRef.current
      const previousOffset = offsetRef.current
      const nextScale = clamp(previousScale * (event.deltaY < 0 ? 1.1 : 0.9), 0.4, 5)
      const ratio = nextScale / previousScale
      const nextOffset = {
        x: pointerX - (pointerX - previousOffset.x) * ratio,
        y: pointerY - (pointerY - previousOffset.y) * ratio,
      }
      scaleRef.current = nextScale
      offsetRef.current = nextOffset
      setScale(nextScale)
      setOffset(nextOffset)
    }
    for (const stage of stages) stage.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      for (const stage of stages) stage.removeEventListener('wheel', onWheel)
    }
  }, [fullscreen, svg])

  const reset = (): void => {
    scaleRef.current = 1
    offsetRef.current = { x: 0, y: 0 }
    setScale(1)
    setOffset({ x: 0, y: 0 })
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      originX: offset.x,
      originY: offset.y,
    }
    setDragging(true)
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // A pointer-capture refusal only loses capture; dragging still works.
    }
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (dragRef.current === null) return
    setOffset({
      x: dragRef.current.originX + event.clientX - dragRef.current.startX,
      y: dragRef.current.originY + event.clientY - dragRef.current.startY,
    })
  }

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>): void => {
    dragRef.current = null
    setDragging(false)
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }
    } catch {
      // The pointer is already released; nothing to undo.
    }
  }

  const stage = (ref: RefObject<HTMLDivElement | null>, isFullscreen = false) => (
    <div
      ref={ref}
      className={`mermaid-diagram__stage${dragging ? ' is-dragging' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      {state === 'ready' && svg !== ''
        ? (
            <div
              className="mermaid-diagram__zoom"
              // No transform at rest: a persistent transform layer makes the
              // browser rasterize the SVG once and scale that raster.
              style={scale === 1 && offset.x === 0 && offset.y === 0
                ? undefined
                : { transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})` }}
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          )
        : state === 'error'
          ? <pre className="mermaid-diagram__error">{error}</pre>
          : state === 'loading'
            ? (
                <div className="mermaid-diagram__loading">
                  <span className="mermaid-diagram__spinner" />
                  {labels.loading}
                </div>
              )
            : (
                <pre className="mermaid-diagram__fallback">
                  <code>{source}</code>
                </pre>
              )}
      {isFullscreen ? <div className="mermaid-fullscreen__hint">{labels.fullscreenHint}</div> : null}
    </div>
  )

  return (
    <>
      <section className="mermaid-diagram">
        <div className="mermaid-diagram__toolbar">
          <span className="mermaid-diagram__hint">{labels.hint}</span>
          <div className="mermaid-diagram__actions">
            <button type="button" className="mermaid-diagram__action" onClick={reset} title={labels.reset}>
              {labels.reset}
            </button>
            <button
              type="button"
              className="mermaid-diagram__action"
              onClick={() => { setFullscreen(true) }}
              title={labels.fullscreen}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3" />
              </svg>
              {labels.fullscreen}
            </button>
          </div>
        </div>
        {stage(normalStageRef)}
      </section>
      {fullscreen && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="mermaid-fullscreen"
              role="dialog"
              aria-modal="true"
              aria-label={labels.fullscreenLabel}
              onClick={event => {
                if (event.target === event.currentTarget) setFullscreen(false)
              }}
            >
              <div className="mermaid-fullscreen__panel dsh-mdit">
                <button
                  type="button"
                  className="mermaid-fullscreen__close"
                  title={labels.close}
                  aria-label={labels.close}
                  onClick={() => { setFullscreen(false) }}
                >
                  ×
                </button>
                {stage(fullscreenStageRef, true)}
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
