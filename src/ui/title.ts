import { icon, coin, type Icon } from './icons'
import { wordmark } from './logo'
import { fit } from './figures'

export function control(action: string, name: string, glyph: Icon) {
  return `<button class="tool" data-action="${action}" aria-label="${name}" title="${name}">${icon(glyph)}</button>`
}
export function wallet(amount: string) {
  return `<div class="wallet" aria-label="所持賞金"><span class="wallet-label">所持賞金</span>${coin}<span data-wallet style="font-size:${fit(amount, 8.1)}">${amount}</span></div>`
}
export function launch(text = '出走する') {
  return `<button class="launch race-btn" data-action="race"><span class="face"><b>${text}</b>${icon('arrows')}</span></button>`
}
export function garage() {
  return `<button class="secondary race-btn" data-action="garage"><span class="face"><b>ガレージ</b>${icon('wrench')}</span></button>`
}
export function title(amount: string) {
  return `<section class="screen title">
    <header class="top">${wallet(amount)}<nav>${control('stats', '戦績', 'trophy')}${control('settings', '設定', 'settings')}</nav></header>
    <h1 class="brand">${wordmark()}<div class="motto">多摩川から、どこまでも。</div></h1>
    <div class="menu">${launch()}${garage()}</div>
  </section>`
}
