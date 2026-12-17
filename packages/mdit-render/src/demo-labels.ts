/**
 * Demo card labels.
 *
 * Island payloads are built in the renderer, but their labels must follow the
 * active locale even when the Slot's `t` seat is absent or stale. The plugin
 * binds its namespace once at apply time and the renderer reads it here.
 */
import type { Translate } from '@dsh-plugins/mdit-contracts'

/** Active namespace translator, installed by the plugin apply. */
let translator: Translate | undefined

/**
 * Install the namespace translator.
 * @param next - translator from `locale.bind(namespace)`, or undefined on unload.
 */
export function setDemoTranslator(next: Translate | undefined): void {
  translator = next
}

/**
 * Resolve one localized label.
 * @param key - dictionary key, such as `demo.open`.
 * @param fallback - text used when no translator is installed.
 * @returns the localized label.
 */
export function demoLabel(key: string, fallback: string): string {
  return translator?.(key) ?? fallback
}
