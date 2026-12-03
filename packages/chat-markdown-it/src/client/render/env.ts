/** Per-render context handed to markdown-it's `env` argument. */
export interface MarkdownEnv {
  /** Localized label of the code-block copy button. */
  readonly copyLabel?: string | undefined
  /** Localized label shown after a code block was copied. */
  readonly copiedLabel?: string | undefined
  /** Localized callout titles, keyed by container kind. */
  readonly containerTitles?: Readonly<Record<string, string>> | undefined
}
