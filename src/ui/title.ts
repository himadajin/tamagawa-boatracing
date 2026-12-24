import { icon, coin, type Icon } from './icons'
import { wordmark } from './logo'
import { fit } from './figures'

export function control(action: string, name: string, glyph: Icon) {
  return `<button class="tool" data-action="${action}" aria-label="${name}" title="${name}">${icon(glyph)}</button>`
}
export function wallet(amount: string) {
  return `<div class="wallet" aria-label="所持賞金">${coin}<span data-wallet style="font-size:${fit(amount, 8.1)}">${amount}</span><small>円</small></div>`
}
export function launch(text = '出走する') {
  return `<button class="launch race-btn" data-action="race"><span class="face"><b>${text}</b>${icon('arrows')}</span></button>`
}
export function garage() {
  return `<button class="secondary race-btn" data-action="garage"><span class="face">${icon('wrench')}<b>ガレージ</b></span></button>`
}
export function title(amount: string) {
  return `<section class="screen title">
    <header class="top">${wallet(amount)}<nav>${control('stats', '戦績', 'trophy')}${control('settings', '設定', 'settings')}</nav></header>
    <div class="brand">${wordmark()}<div class="motto"><i></i><strong>多摩川から、どこまでも。</strong><i></i></div></div>
    <div class="menu">${launch()}${garage()}</div>
  </section>`
}
