/** Per-render context handed to markdown-it's `env` argument. */
export interface MarkdownEnv {
  /** Localized label of the code-block copy button. */
  readonly copyLabel?: string | undefined
  /** Localized label shown after a code block was copied. */
  readonly copiedLabel?: string | undefined
  /** Localized callout titles, keyed by container kind. */
  readonly containerTitles?: Readonly<Record<string, string>> | undefined
  /** The assistant message request, used to resolve relative demo paths. */
  readonly request?: { readonly turn: number; readonly step: number } | undefined
  /** Workspace root for relative local image destinations. */
  readonly cwd?: string | undefined
  /** Localized demo card button labels. */
  readonly demoLabels?: Readonly<Record<string, string>> | undefined
}



