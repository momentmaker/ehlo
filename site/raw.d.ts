// Vitest can import a file as text with "?raw". This tells the type checker so.
declare module '*?raw' {
  const text: string;
  export default text;
}
