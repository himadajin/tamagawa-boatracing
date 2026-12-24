// Three cuts through a single forward-raked alphabet. All artwork is local.
const type = {
  T: [52, 'M0 0h52v9H32v31H20V9H0z'],
  A: [58, 'M21 0h16l21 40H44l-3.9-8H17.7l4.1-8.6h14L29 9.6 14 40H0z'],
  M: [64, 'M0 40V0h16l16 23L48 0h16v40H52V13L35 37h-6L12 13v27z'],
  G: [56, 'M16 0h39v9H17q-5 0-5 5v12q0 5 5 5h27v-7H25v-8h31v24H16Q0 40 0 26V14Q0 0 16 0'],
  W: [77, 'M0 0h14l11.2 27L33.4 0h11L53 27 63 0h14L60 40H46.8l-8-24-7.3 24H18z'],
} as const
const sub = {
  B: 'M0 0h9q5 0 5 3.8 0 2.1-2.1 3.1Q15 7.5 15 10q0 4-5 4H0zM3 2.5v3.2h6q2 0 2-1.6t-2-1.6zM3 8v3.5h7q2 0 2-1.8T10 8z',
  O: 'M5 0h6q5 0 5 5v4q0 5-5 5H5Q0 14 0 9V5Q0 0 5 0M5 2.6q-2 0-2 2.4v4q0 2.4 2 2.4h6q2 0 2-2.4V5q0-2.4-2-2.4z',
  A: 'M0 14 7 0h4l7 14h-3.6l-1.6-3.3H5.1L3.5 14zM6.4 8.2h5.1L9 2.8z',
  T: 'M0 0h15v2.6H9V14H6V2.6H0z',
  R: 'M0 0h11q4 0 4 4.4 0 3.3-3.4 4.3l4.6 5.3h-4l-4.1-5H3v5H0zM3 2.6v3.8h7q2 0 2-2t-2-1.8z',
  C: 'M5 0h9v2.6H5Q3 2.6 3 5v4q0 2.4 2 2.4h9V14H5Q0 14 0 9V5Q0 0 5 0',
  I: 'M0 0h3v14H0z',
  N: 'M0 14V0h3l10 10V0h3v14h-3L3 4v10z',
  G: 'M5 0h10v2.6H5Q3 2.6 3 5v4q0 2.4 2 2.4h7.4v-3H7V6h8.4v8H5Q0 14 0 9V5Q0 0 5 0',
}
export function wordmark() {
  let x = 0
  const main = Array.from('TAMAGAWA', (ch, i) => {
    const [w, d] = type[ch as keyof typeof type]
    const elem = `<path transform="translate(${x} 0)" d="${d}"/>`
    x += w + [-10, 3, 3, 2, 3, -8, -8, 0][i]
    return elem
  }).join('')
  let j = 0
  const line = Array.from('BOATRACING', (ch) => {
    const elem = `<path transform="translate(${j} 0)" d="${sub[ch as keyof typeof sub]}"/>`
    j += (ch === 'I' ? 3 : 16) + 14
    return elem
  }).join('')
  const w = j - 14
  const left = (x - w) / 2
  return `<svg class="wordmark" aria-label="TAMAGAWA BOATRACING" role="img" viewBox="0 0 ${x + 12} 72" fill="currentColor" fill-rule="evenodd">
    <g transform="translate(10 1) skewX(-12)">${main}</g>
    <g transform="translate(${left + 5} 56) skewX(-12)">${line}</g>
    <path opacity=".8" d="M3 62.5h${left - 17}v1.3H3zM${left + w + 23} 62.5h${left - 17}v1.3h-${left - 17}z"/>
  </svg>`
}
