/**
 * Small public seam for debug tools that need to render a Markdown fixture
 * through the same assistant row component chat-markdown-it uses.
 *
 * It is intentionally not part of the production slot registration; callers
 * pass synthetic assistant blocks and keep any playback state themselves.
 */
import { useMemo } from 'react'
import type { ReactNode } from 'react'
import type { Translate } from '@dsh-plugins/mdit-contracts'
import { AssistantStepView } from './view/AssistantStepView.tsx'
import type {
  AssistantBlock,
  AssistantChatData,
  AssistantStepNode,
  MessageImageLoader,
  OpenFile,
} from './contracts.ts'

/** Namespace used by the production renderer's locale dictionaries. */
export { NS as CHAT_MARKDOWN_LOCALE_NS } from './locale.ts'
/** Install the React runtime that compiled inline islands read. */
export { installIslandRuntime } from './view/islands.tsx'
/** Supply the sidebar opener used by previewed `:::demo` cards. */
export { setDemoSidebarRight } from './view/demo-open.ts'

/** Inputs for one fixture rendered through the production assistant view. */
export interface ChatMarkdownPreviewProps {
  /** Markdown source of one fixture; it is treated as a settled assistant text block. */
  readonly markdown: string
  /** Synthetic assistant lifecycle status; defaults to settled. */
  readonly status?: AssistantChatData['status'] | undefined
  /** Synthetic turn number available to Markdown environment callbacks. */
  readonly turn?: number | undefined
  /** Synthetic step number available to Markdown environment callbacks. */
  readonly step?: number | undefined
  /** Synthetic message timestamp in Unix epoch milliseconds. */
  readonly time?: number | undefined
  /** Optional translator bound to chat-markdown-it's locale namespace. */
  readonly t?: Translate | undefined
  /** Session-authorized image loader when a fixture includes local images. */
  readonly loadImage?: MessageImageLoader | undefined
  /** Workspace root for relative local paths. */
  readonly cwd?: string | undefined
  /** Chat's local file opener for fixture links. */
  readonly openFile?: OpenFile | undefined
}

/**
 * Render one Markdown fixture through the production `AssistantStepView`.
 * @param props - fixture Markdown and synthetic assistant-row context.
 * @returns the same `.dsh-mdit` row the chat renderer mounts for a text block.
 */
export function ChatMarkdownPreview({
  markdown,
  status = 'settled',
  turn = 1,
  step = 1,
  time = 0,
  t,
  loadImage,
  cwd,
  openFile,
}: ChatMarkdownPreviewProps): ReactNode {
  const blocks = useMemo<readonly AssistantBlock[]>(
    () => [{ kind: 'text', text: markdown }],
    [markdown],
  )
  const node = useMemo<AssistantStepNode>(() => ({
    kind: 'assistant-step',
    data: { status, turn, step, blocks, time },
  }), [status, turn, step, blocks, time])
  return (
    <AssistantStepView
      node={node}
      t={t}
      loadImage={loadImage}
      cwd={cwd}
      openFile={openFile}
    />
  )
}
