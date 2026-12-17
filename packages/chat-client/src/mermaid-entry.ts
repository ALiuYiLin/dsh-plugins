/**
 * Standalone browser artifact: the Mermaid library.
 *
 * The renderer bundle never imports Mermaid directly. The Host serves this
 * module on the first diagram, and the page dynamic-imports it, so replies
 * without diagrams do not pay Mermaid's download or parse cost.
 */
import mermaid from 'mermaid'

export default mermaid
