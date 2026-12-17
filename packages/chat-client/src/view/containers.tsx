/**
 * Callout cards for `:::` containers.
 *
 * The Markdown body is rendered by the same pipeline that renders the rest of
 * the row and reaches the card as HTML, so a card only owns its frame, title,
 * and the `details` disclosure. Styles come from the ported VitePress
 * `custom-block` sheet.
 */
import type { ReactNode } from 'react'
import { createElement } from 'react'

/** Props of one callout card. */
export interface ContainerCardProps {
  /** Container name, used as the style class (`tip`, `warning`, …). */
  readonly kind: string
  /** Localized or authored title. */
  readonly title: string
  /** Rendered Markdown body. */
  readonly html: string
}

/**
 * Render one callout card.
 * @param props - container kind, title, and body HTML.
 * @returns the card, or a `details` disclosure for the `details` kind.
 */
export function ContainerCard({ kind, title, html }: ContainerCardProps): ReactNode {
  if (kind === 'details') {
    return createElement(
      'details',
      { className: 'custom-block details' },
      createElement('summary', null, title),
      createElement('div', { dangerouslySetInnerHTML: { __html: html } }),
    )
  }
  return createElement(
    'div',
    { className: `custom-block ${kind}` },
    createElement('p', { className: 'custom-block-title' }, title),
    createElement('div', { dangerouslySetInnerHTML: { __html: html } }),
  )
}
