/**
 * The demo card around a compiled component.
 *
 * The DOM and button behavior follow `@mdit-react/demo`: a description above a
 * bordered card, the live component in a soft showcase, and a right-aligned
 * toolbar with copy and source-toggle icon buttons. The source panel reuses the
 * chat highlighter, and the collapse button closes it.
 */
import { useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { renderFenceHtml } from '../render/plugins/fence.ts'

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
}

/** Props of the demo card. */
export interface DemoShellProps {
  /** Entry source, used for the source panel and the copy button. */
  readonly source: string
  /** Absolute entry path the open button hands to the desktop default application. */
  readonly entry: string
  /** Rendered description, shown above the card when non-empty. */
  readonly descriptionHtml?: string | undefined
  /** Localized labels. */
  readonly labels?: DemoLabels | undefined
  /** The mounted component. */
  readonly children: ReactNode
}

/** Copy icon: two overlapping documents. */
function CopyIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V6a2 2 0 0 1 2-2h9" />
    </svg>
  )
}

/** Copied icon: a check mark. */
function CheckIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="m5 12 4 4L19 6" />
    </svg>
  )
}

/** Source icon: code angles. */
function CodeIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="m8 8-4 4 4 4M16 8l4 4-4 4" />
    </svg>
  )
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

/** Collapse icon: a chevron pointing up. */
function ChevronUpIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="m6 15 6-6 6 6" />
    </svg>
  )
}

/**
 * Render the demo card.
 * @param props - source, description, labels, and the mounted component.
 * @returns the card, or the description plus the card.
 */
export function DemoShell({ source, entry, descriptionHtml, labels, children }: DemoShellProps) {
  const copyLabel = labels ?? DEFAULT_DEMO_LABELS
  const [sourceVisible, setSourceVisible] = useState(false)
  const [copied, setCopied] = useState(false)
  const [openError, setOpenError] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const sourceHtml = useMemo(
    () => renderFenceHtml(source, 'tsx', { copy: copyLabel.copy, copied: copyLabel.copied }, { copy: false }),
    [source, copyLabel.copy, copyLabel.copied],
  )

  const openFile = (): void => {
    void fetch('/dsh-markdown-it/open', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ entry }),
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

  const copyCode = (): void => {
    void navigator.clipboard.writeText(source).then(() => {
      setCopied(true)
      if (timer.current !== null) clearTimeout(timer.current)
      timer.current = setTimeout(() => { setCopied(false) }, 1500)
    }, () => undefined)
  }

  return (
    <>
      {descriptionHtml === undefined || descriptionHtml === ''
        ? null
        : <div className="demo-block__desc" dangerouslySetInnerHTML={{ __html: descriptionHtml }} />}
      <div className="demo-block">
        <div className="demo-block__showcase">{children}</div>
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
          <button
            type="button"
            className="demo-block__action"
            title={copied ? copyLabel.copied : copyLabel.copy}
            aria-label={copied ? copyLabel.copied : copyLabel.copy}
            onClick={copyCode}
          >
            {copied ? <CheckIcon /> : <CopyIcon />}
          </button>
          <button
            type="button"
            className="demo-block__action"
            title={sourceVisible ? copyLabel.hideSource : copyLabel.viewSource}
            aria-label={sourceVisible ? copyLabel.hideSource : copyLabel.viewSource}
            aria-expanded={sourceVisible}
            onClick={() => { setSourceVisible(value => !value) }}
          >
            <CodeIcon />
          </button>
        </div>
        {openError === null ? null : <div className="demo-block__error" role="alert">{openError}</div>}
        <div className="demo-block__source" hidden={!sourceVisible} dangerouslySetInnerHTML={{ __html: sourceHtml }} />
        <button
          type="button"
          className="demo-block__collapse"
          hidden={!sourceVisible}
          onClick={() => { setSourceVisible(false) }}
        >
          <ChevronUpIcon />
          {copyLabel.collapse}
        </button>
      </div>
    </>
  )
}

