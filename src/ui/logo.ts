// Original slanted racing wordmark. Paths keep its counters intact at narrow phone widths.
const letters: Record<string, [number, string]> = {
  T: [66, 'M0 0H66V19H44V82H22V19H0Z'],
  A: [73, 'M0 82L20 0H54L74 82H51L48 67H25L22 82ZM29 49H44L37 16Z'],
  M: [86, 'M0 82V0H30L43 42L56 0H86V82H65V31L51 82H35L21 31V82Z'],
  G: [68, 'M0 15L15 0H68V19H26L22 23V59L26 63H46V50H33V33H68V82H14L0 68Z'],
  W: [98, 'M0 0H22L29 53L39 0H60L70 53L77 0H98L82 82H57L49 40L41 82H16Z'],
  B: [68, 'M0 0H55L66 11V33L58 40L68 49V70L56 82H0ZM22 17V32H42L45 29V20L42 17ZM22 49V65H43L46 62V52L43 49Z'],
  O: [68, 'M0 14L14 0H54L68 14V68L54 82H14L0 68ZM22 23V59L26 63H42L46 59V23L42 19H26Z'],
  R: [70, 'M0 0H55L68 13V40L55 52L71 82H46L32 55H22V82H0ZM22 19V37H42L46 33V23L42 19Z'],
  C: [64, 'M0 14L14 0H64V20H27L22 25V57L27 62H64V82H14L0 68Z'],
  I: [22, 'M0 0H22V82H0Z'],
  N: [71, 'M0 0H23L50 45V0H71V82H49L21 37V82H0Z'],
}
function row(text: string, x: number, y: number, width: number, height: number, id: string) {
  let offset = 0
  const paths = Array.from(text, (letter) => {
    const [w, d] = letters[letter],
      p = '<path transform="translate(' + offset + ',0)" d="' + d + '"/>'
    offset += w + 5
    return p
  }).join('')
  return (
    '<g id="' +
    id +
    '" transform="translate(' +
    x +
    ' ' +
    y +
    ') scale(' +
    width / (offset - 5) +
    ' ' +
    height / 82 +
    ')" fill-rule="evenodd">' +
    paths +
    '</g>'
  )
}

export function wordmark() {
  return `<svg class="logo" viewBox="0 0 860 285" role="img" aria-label="TAMAGAWA BOATRACING">
  <defs>
    <linearGradient id="ice" x2="0" y2="1">
      <stop stop-color="#fff"/><stop offset=".55" stop-color="#fff"/><stop offset="1" stop-color="#b3ebff"/>
    </linearGradient>
    <linearGradient id="gold" x2="0" y2="1">
      <stop stop-color="#fff68a"/><stop offset=".28" stop-color="#ffe727"/><stop offset=".66" stop-color="#ffca08"/><stop offset="1" stop-color="#ff9400"/>
    </linearGradient>
    <g id="type">
      ${row('TAMAGAWA', 125, 38, 646, 92, 'town')}
      ${row('BOATRACING', 88, 137, 722, 99, 'sport')}
    </g>
    <path id="slashes" d="M112 48H13L105 62ZM108 73H-6L101 88ZM103 97H35L96 112ZM75 152H-17L68 169ZM70 182H4L63 200Z"/>
  </defs>
  <g transform="translate(53 24) rotate(-3.5 406 119) skewX(-12)" stroke-linejoin="round">
    <g fill="#06214b" stroke="#fff" stroke-width="29" transform="translate(0 5)"><use href="#type"/></g>
    <g fill="#06214b" stroke="#06214b" stroke-width="22" transform="translate(0 9)"><use href="#type"/></g>
    <use href="#type" stroke="#071e4c" stroke-width="19" fill="#071e4c"/>
    <use href="#type" stroke="#075298" stroke-width="4" fill="#085494" transform="translate(0 4)"/>
    <use href="#town" fill="url(#ice)"/>
    <use href="#sport" fill="url(#gold)"/>
    <path d="M109 123L777 127L806 135L113 133Z" fill="#e61f2f"/>
    <use href="#slashes" fill="#e6222e" stroke="white" stroke-width="4" paint-order="stroke"/>
    <path d="M64 229H29L65 237Z" fill="#fff"/>
  </g>
</svg>`
}
