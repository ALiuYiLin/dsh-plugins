/**
 * Markmap mindmap rendered from a chat fence or a `:::markmap` container.
 *
 * The Markmap runtime is a separate ES module the Host serves lazily; the first
 * map imports it and every later map reuses the same promise. The map follows
 * the application's dark theme, supports drag-to-pan, wheel zoom, click-to-fold,
 * and the Markmap toolbar.
 */
import { useEffect, useRef, useState } from 'react'

/** Localized labels for the mindmap shell. */
export interface MarkmapLabels {
  readonly loading: string
  readonly ariaLabel: string
}

/** One mounted map returned by the lazy module. */
interface MarkmapHandle {
  destroy(): void
}

/** The subset of the lazy module's API this component calls. */
interface MarkmapApi {
  renderMarkmap(
    svg: SVGSVGElement,
    toolbar: HTMLElement | null,
    source: string,
    options: { readonly theme: 'light' | 'dark' },
  ): MarkmapHandle
}

let markmapLoader: Promise<MarkmapApi> | undefined
// Kept behind a Function so the bundler leaves the runtime URL dynamic.
const dynamicImport = new Function('url', 'return import(url)') as (url: string) => Promise<unknown>

/**
 * Load the Host-served Markmap module once.
 * @returns the Markmap rendering API.
 */
function loadMarkmap(): Promise<MarkmapApi> {
  markmapLoader ??= dynamicImport('/dsh-markdown-it/markmap.js').then(module => {
    const api = (module as { renderMarkmap?: MarkmapApi['renderMarkmap'] }).renderMarkmap
    if (api === undefined) throw new Error('markmap module has no renderMarkmap export')
    return { renderMarkmap: api }
  })
  return markmapLoader
}

/**
 * Read the application's current color scheme.
 * @returns the Markmap palette name.
 */
function currentTheme(): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'light'
  const dark = document.body?.hasAttribute('data-ds-dark-theme') === true
    || document.documentElement.classList.contains('dark')
  return dark ? 'dark' : 'light'
}

/** Rendering states of one map. */
type MapState = 'loading' | 'ready' | 'error'

/**
 * Render one Markmap mindmap.
 * @param props - Markdown source and localized labels.
 * @returns the map card with its toolbar.
 */
export function MarkmapDiagram({ source, labels }: {
  readonly source: string
  readonly labels: MarkmapLabels
}) {
  const svgRef = useRef<SVGSVGElement>(null)
  const toolbarRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<MapState>('loading')
  const [error, setError] = useState('')
  const [theme, setTheme] = useState<'light' | 'dark'>('light')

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
    const svg = svgRef.current
    if (svg === null) return
    let disposed = false
    let handle: MarkmapHandle | undefined
    setState('loading')
    setError('')
    loadMarkmap()
      .then(api => {
        if (disposed) return
        handle = api.renderMarkmap(svg, toolbarRef.current, source, { theme })
        setState('ready')
      })
      .catch((reason: unknown) => {
        if (disposed) return
        setError(reason instanceof Error ? reason.message : String(reason))
        setState('error')
      })
    return () => {
      disposed = true
      handle?.destroy()
    }
  }, [source, theme])

  useEffect(() => {
    const stage = stageRef.current
    if (stage === null) return
    // Markmap zooms on a bare wheel. Stop those events before they reach its
    // SVG, so an ordinary scroll still scrolls the transcript; Ctrl/Cmd + wheel
    // passes through and zooms the map.
    const onWheel = (event: WheelEvent): void => {
      if (!event.ctrlKey && !event.metaKey) event.stopPropagation()
    }
    stage.addEventListener('wheel', onWheel, true)
    return () => { stage.removeEventListener('wheel', onWheel, true) }
  }, [])

  return (
    <section className="markmap-diagram" aria-label={labels.ariaLabel} aria-busy={state === 'loading'}>
      <div className="markmap-diagram__stage" ref={stageRef}>
        <svg ref={svgRef} className="markmap-diagram__svg" role="img" aria-label={labels.ariaLabel} />
        <div className="markmap-diagram__toolbar" ref={toolbarRef} />
        {state === 'loading' ? (
          <>
            <pre className="markmap-diagram__fallback">
              <code>{source}</code>
            </pre>
            <span className="markmap-diagram__loading" role="status">{labels.loading}</span>
          </>
        ) : null}
        {state === 'error' ? <pre className="markmap-diagram__error">{error}</pre> : null}
      </div>
    </section>
  )
}
