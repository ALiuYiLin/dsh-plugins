/**
 * Host half of the bundle.
 *
 * The replacement renderer runs entirely in the browser. This row exists so the
 * Loader can activate the package and the browser kernel can read its
 * `dsh.client` declaration.
 */
export function apply(): void {}
