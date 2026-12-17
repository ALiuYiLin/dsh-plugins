/** Stylesheets are bundled as their source text. */
declare module '*.css' {
  const text: string
  export default text
}
