/**
 * Markmap mindmap rendered from a `:::markmap` container.
 *
 * The Markmap runtime is a separate ES module the Host serves lazily; the first
 * map imports it and every later map reuses the same promise. The map follows
 * the application's dark theme, supports drag-to-pan, wheel zoom, click-to-fold,
 * native zoom/fit/expand/Level toolbar controls, a node-shape selector, and a
 * fullscreen preview.
 */
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

/** Node shapes the toolbar can switch between. */
type MarkmapThemeName = 'classic' | 'cards' | 'minimal'

/** Localized labels for the mindmap shell. */
export interface MarkmapLabels {
  readonly loading: string
  readonly ariaLabel: string
  readonly theme: string
  readonly themeClassic: string
  readonly themeCards: string
  readonly themeMinimal: string
  readonly fullscreen: string
  readonly exitFullscreen: string
  readonly close: string
  readonly fullscreenLabel: string
}

/** One mounted map returned by the lazy module. */
interface MarkmapHandle {
  // Optional so a page that still has an older lazy runtime keeps rendering.
  fit?(): void
  destroy(): void
}

/** The subset of the lazy module's API this component calls. */
interface MarkmapApi {
  renderMarkmap(
    svg: SVGSVGElement,
    toolbar: HTMLElement | null,
    source: string,
    options: { readonly theme: 'light' | 'dark'; readonly themeName: MarkmapThemeName },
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
 * One map surface. A surface owns its own SVG, toolbar, and map instance, so
 * the fullscreen portal can mount a second copy without reparenting the map
 * that is already on screen.
 */
function MarkmapCanvas({ source, theme, themeName, labels }: {
  readonly source: string
  readonly theme: 'light' | 'dark'
  readonly themeName: MarkmapThemeName
  readonly labels: MarkmapLabels
}) {
  const svgRef = useRef<SVGSVGElement>(null)
  const toolbarRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<MapState>('loading')
  const [error, setError] = useState('')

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
        handle = api.renderMarkmap(svg, toolbarRef.current, source, { theme, themeName })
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
  }, [source, theme, themeName])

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
  )
}

/** Node-shape selector shared by the inline card and the fullscreen panel. */
function ThemeSelect({ value, onChange, labels }: {
  readonly value: MarkmapThemeName
  readonly onChange: (value: MarkmapThemeName) => void
  readonly labels: MarkmapLabels
}) {
  return (
    <label className="markmap-diagram__theme">
      <span className="markmap-diagram__theme-label">{labels.theme}</span>
      <select
        className="markmap-diagram__select"
        value={value}
        aria-label={labels.theme}
        onChange={event => { onChange(event.target.value as MarkmapThemeName) }}
      >
        <option value="classic">{labels.themeClassic}</option>
        <option value="cards">{labels.themeCards}</option>
        <option value="minimal">{labels.themeMinimal}</option>
      </select>
    </label>
  )
}

/**
 * Render one Markmap mindmap.
 * @param props - Markdown source and localized labels.
 * @returns the map card with its node-shape selector, toolbar, and fullscreen view.
 */
export function MarkmapDiagram({ source, labels }: {
  readonly source: string
  readonly labels: MarkmapLabels
}) {
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const [themeName, setThemeName] = useState<MarkmapThemeName>('cards')
  const [fullscreen, setFullscreen] = useState(false)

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

  return (
    <>
      <section className="markmap-diagram" aria-label={labels.ariaLabel}>
        <div className="markmap-diagram__header">
          <ThemeSelect value={themeName} onChange={setThemeName} labels={labels} />
          <button
            type="button"
            className="markmap-diagram__fullscreen"
            title={labels.fullscreen}
            aria-label={labels.fullscreen}
            onClick={() => { setFullscreen(true) }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3" />
            </svg>
            {labels.fullscreen}
          </button>
        </div>
        <MarkmapCanvas source={source} theme={theme} themeName={themeName} labels={labels} />
      </section>
      {fullscreen ? createPortal(
        <div
          className="markmap-fullscreen"
          role="dialog"
          aria-modal="true"
          aria-label={labels.fullscreenLabel}
          onClick={event => {
            if (event.target === event.currentTarget) setFullscreen(false)
          }}
        >
          <div className="markmap-fullscreen__panel dsh-mdit">
            <section className="markmap-diagram markmap-diagram--fullscreen">
              <div className="markmap-diagram__header">
                <button
                  type="button"
                  className="markmap-diagram__close"
                  title={labels.close}
                  aria-label={labels.close}
                  onClick={() => { setFullscreen(false) }}
                >
                  ×
                </button>
                <ThemeSelect value={themeName} onChange={setThemeName} labels={labels} />
                <button
                  type="button"
                  className="markmap-diagram__fullscreen"
                  title={labels.exitFullscreen}
                  aria-label={labels.exitFullscreen}
                  onClick={() => { setFullscreen(false) }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M8 3v5H3M16 3v5h5M8 21v-5H3M16 21v-5h5" />
                  </svg>
                  {labels.exitFullscreen}
                </button>
              </div>
              <MarkmapCanvas source={source} theme={theme} themeName={themeName} labels={labels} />
            </section>
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  )
}
