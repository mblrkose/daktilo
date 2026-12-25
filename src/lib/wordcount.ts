/** Counts words the way a reader would: any run of non-whitespace characters is one word. */
export function countWords(text: string): number {
  const matches = text.trim().match(/\S+/g);
  return matches ? matches.length : 0;
}
