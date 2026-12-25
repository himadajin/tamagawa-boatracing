const paths = {
  done: '<path d="M4 12.6 9.2 18 20 6.6"/>',
  stripes:
    '<path d="m2 6 10 6L22 6M2 11l10 6 10-6M4.5 17.5 12 22l7.5-4.5"/><path d="m12 1 4 3.4L12 7 8 4.4z" fill="currentColor" stroke="none"/>',
  inspect: '<path d="M3 10V3h7m4 0h7v7m0 4v7h-7m-4 0H3v-7M8 12h8m-4-4v8"/>',
  settings:
    '<path d="m9.5 2-.6 2.6-2 .9-2.4-1.2L2 8.5l2.2 1.9v3.2L2 15.5l2.5 4.2 2.4-1.2 2 .9.6 2.6h5l.6-2.6 2-.9 2.4 1.2 2.5-4.2-2.2-1.9v-3.2L22 8.5l-2.5-4.2-2.4 1.2-2-.9-.6-2.6z"/><circle cx="12" cy="12" r="3.6"/>',
  trophy: '<path d="M6 3h12v5c0 5-3 8-6 8s-6-3-6-8zM6 5H2q0 8 6 8m10-8h4q0 8-6 8m-4 3v5m-5 0h10"/>',
  wrench:
    '<path fill="currentColor" fill-rule="evenodd" stroke="none" d="M22 4.8a7 7 0 0 1-8.5 9.3L6 21.5a3.1 3.1 0 0 1-4.5-4.4l7.4-7.4A7 7 0 0 1 18.3 1L14 5.4 15 8l2.7 1zM4.2 18.1A1.2 1.2 0 1 0 5.9 19.8 1.2 1.2 0 0 0 4.2 18.1"/>',
  arrows: '<path d="M3 12h17m-7-7 7 7-7 7"/>',
  rotate: '<ellipse cx="12" cy="12" rx="10" ry="5" stroke-dasharray="35 7"/><path d="M8 14l4 3-4 3"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  boost: '<path d="m13 2-9 12h7l-1 8L20 9h-7z"/>',
  home: '<path d="m2 11 10-9 10 9M5 10v11h5v-7h4v7h5V10"/>',
  back: '<path d="m14 5-7 7 7 7m-7-7h14"/>',
  close: '<path d="m5 5 14 14M5 19 19 5"/>',
  pause: '<path stroke-width="3.2" stroke-linecap="butt" d="M8 4v16m8-16v16"/>',
  play: '<path d="M5 3v18l15-9z" fill="currentColor" stroke="none"/>',
  pin: '<path d="M19.5 10c0 5-7.5 12-7.5 12S4.5 15 4.5 10a7.5 7.5 0 1 1 15 0Z"/><circle cx="12" cy="10" r="2.6"/>',
  fuel: '<path d="M4 21V4a1 1 0 0 1 1-1h8v18M2 21h13M4 10h9m0 3c5-2 1 6 5 6s1-8 2-11l-3-4m1 3-1 3 3 1"/>',
  fire: '<path fill="currentColor" stroke="none" d="M10 1c0 6-6 8-6 13a8 8 0 1 0 16 0c0-3-2-7-3-8l-2 5q1-6-5-10m2 11c0 3 3 4 3 6a3 3 0 1 1-6 0q0-2 3-6"/>',
  motor: '<path d="M5 8h13l1 3h3v8h-4l-2 2H9l-3-3H3V9h2m3-5h8m-4 0v4M1 11v5m11-5-2 4h4l-2 3"/>',
  rudder:
    '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/><path d="M12 2v8m0 4v8m-10-10h8m4 0h8M5 5l5.5 5.5m3 3L19 19M5 19l5.5-5.5m3-3L19 5"/>',
  hull: '<path d="m2 12 10-4 10 4-4 7H6zm4-2 1-6h10l1 6M12 8v11M2 22q2-2 5 0t5 0q2-2 5 0t5 0"/>',
  tank: '<path d="M4 21V4a1 1 0 0 1 1-1h8v18M2 21h13M4 10h9m0 3c5-2 1 6 5 6s1-8 2-11l-3-4m1 3-1 3 3 1"/>',
  sponsor: '<path d="M6 22V2m0 1h12v11H6"/><path d="M9.5 8.5h5M12 6v5"/>',
  horn: '<path d="M2 10v4h4l12 6V4L6 10zM21 9q2 3 0 6M7 14l1 6h3l-1-4.5"/>',
  ram: '<path d="M12 2 3 17l4 3 5-9 5 9 4-3zM12 11v11"/>',
  turbo:
    '<circle cx="11" cy="13" r="8"/><circle cx="11" cy="13" r="2"/><path d="M11 5h11v4h-4M11 11q1-4 4-4m-2 7q4 1 4 4m-7-3q-3 3-6 1m5-4q-4-1-4-4"/>',
  charm: '<path d="m12 2 3.1 6.3 7 1-5.1 5 1.2 7L12 18 5.8 21.3 7 14.2l-5.1-5 7-1z"/>',
  shield: '<path d="m12 2 8 3v6q0 6-8 11-8-5-8-11V5zM12 7v8M8 11h8"/>',
  up: '<path d="M12 21V4m-7 7 7-7 7 7"/>',
  flag: '<path d="M4 22V3q4-2 8 0t8 0v11q-4 2-8 0t-8 0"/><path fill="currentColor" stroke="none" d="M4 3h4v5H4zm4 5h4v6H8zm4-5 4 1v5l-4-1zm4 6 4-1v6l-4 1z"/>',
}
export type Icon = keyof typeof paths
export function icon(name: Icon) {
  return `<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" fill="none">${paths[name]}</svg>`
}
export const coin = '<span class="currency" aria-hidden="true">¥</span>'
