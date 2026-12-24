// A Japanese glyph occupies about two and a quarter Barlow Condensed digits.
// Bound the type size without measuring layout from the animation loop.
export function fit(text: string, columns: number) {
  let size = 0
  for (const ch of text) size += ch.charCodeAt(0) > 255 ? 2.27 : ch === '.' || ch === ',' ? 0.58 : 1
  return Math.min(1, columns / Math.max(1, size)).toFixed(3) + 'em'
}

export function walletAmount(el: HTMLElement, amount: string) {
  el.textContent = amount
  el.style.fontSize = fit(amount, 8.1)
}
