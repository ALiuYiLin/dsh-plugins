/**
 * The demo card around a static demo site.
 *
 * A demo is just a folder with `index.html`; it is rendered in a sandboxed
 * iframe. The iframe may use any frontend stack and can optionally post
 * `{ type: 'dsh-demo:resize', height }` / `{ type: 'dsh-demo:ready' }` messages
 * back to the card. The page never runs the demo's script in the chat document.
 */
import { useEffect, useRef, useState } from 'react'

/** Localized button labels and tooltips. */
export interface DemoLabels {
  readonly loading: string
  readonly open: string
  readonly openFailed: string
  readonly copy: string
  readonly copied: string
  readonly viewSource: string
  readonly hideSource: string
  readonly collapse: string
  readonly frameTitle: string
}

/** Default labels when the renderer supplies none. */
export const DEFAULT_DEMO_LABELS: DemoLabels = {
  loading: 'Loading demo…',
  open: 'Open',
  openFailed: 'Could not open the file',
  copy: 'Copy code',
  copied: 'Copied',
  viewSource: 'View source',
  hideSource: 'Hide source',
  collapse: 'Collapse code',
  frameTitle: 'Interactive demo',
}

/** Props of the demo card. */
export interface DemoShellProps {
  /** Stable demo id; the iframe loads `<id>/index.html` from the static route. */
  readonly id: string
  /** Rendered description, shown above the card when non-empty. */
  readonly descriptionHtml?: string | undefined
  /** Localized labels. */
  readonly labels?: DemoLabels | undefined
}

/** Open icon: an external link. */
function OpenIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M14 4h6v6" />
      <path d="M20 4l-9 9" />
      <path d="M19 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5" />
    </svg>
  )
}

/**
 * Render the sandboxed demo iframe.
 * @param props - demo id, description, and labels.
 * @returns the card, or the description plus the card.
 */
export function DemoShell({ id, descriptionHtml, labels }: DemoShellProps) {
  const copyLabel = labels ?? DEFAULT_DEMO_LABELS
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(480)
  const [loaded, setLoaded] = useState(false)
  const [openError, setOpenError] = useState<string | null>(null)

  useEffect(() => {
    const onMessage = (event: MessageEvent): void => {
      if (event.source !== iframeRef.current?.contentWindow) return
      const data = event.data as { type?: unknown; height?: unknown } | null
      if (data?.type === 'dsh-demo:resize' && typeof data.height === 'number' && Number.isFinite(data.height)) {
        setHeight(Math.min(2400, Math.max(160, Math.ceil(data.height))))
      } else if (data?.type === 'dsh-demo:ready') {
        setLoaded(true)
      }
    }
    window.addEventListener('message', onMessage)
    return () => { window.removeEventListener('message', onMessage) }
  }, [])

  useEffect(() => {
    const sendTheme = (): void => {
      const theme = document.body.hasAttribute('data-ds-dark-theme')
        || document.documentElement.classList.contains('dark') ? 'dark' : 'light'
      iframeRef.current?.contentWindow?.postMessage({ type: 'dsh-demo:theme', theme }, '*')
    }
    sendTheme()
    const observer = new MutationObserver(sendTheme)
    const options = { attributes: true, attributeFilter: ['class', 'data-ds-dark-theme'] }
    observer.observe(document.documentElement, options)
    observer.observe(document.body, options)
    return () => { observer.disconnect() }
  }, [loaded])

  const openFile = (): void => {
    void fetch('/dsh-markdown-it/open', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id }),
    }).then(async response => {
      if (response.ok) {
        setOpenError(null)
        return
      }
      const value = await response.json().catch(() => undefined)
      const message = (value as { error?: unknown } | null)?.error
      setOpenError(typeof message === 'string' ? message : copyLabel.openFailed)
    }, () => { setOpenError(copyLabel.openFailed) })
  }

  const src = `/dsh-markdown-it/demo/${encodeURIComponent(id)}/index.html`

  return (
    <>
      {descriptionHtml === undefined || descriptionHtml === ''
        ? null
        : <div className="demo-block__desc" dangerouslySetInnerHTML={{ __html: descriptionHtml }} />}
      <div className="demo-block">
        <div className="demo-block__showcase demo-block__showcase--frame">
          {!loaded ? (
            <div className="demo-block__frame-loading" role="status">
              <span className="dsh-mdit-island__spinner" aria-hidden="true" />
              {copyLabel.loading}
            </div>
          ) : null}
          <iframe
            ref={iframeRef}
            className="demo-block__frame"
            src={src}
            sandbox="allow-scripts allow-forms allow-modals allow-popups"
            allowFullScreen
            referrerPolicy="no-referrer"
            title={copyLabel.frameTitle}
            style={{ height }}
            onLoad={() => { setLoaded(true) }}
          />
        </div>
        <div className="demo-block__toolbar">
          <button
            type="button"
            className="demo-block__action"
            title={copyLabel.open}
            aria-label={copyLabel.open}
            onClick={openFile}
          >
            <OpenIcon />
          </button>
        </div>
        {openError === null ? null : <div className="demo-block__error" role="alert">{openError}</div>}
      </div>
    </>
  )
}
