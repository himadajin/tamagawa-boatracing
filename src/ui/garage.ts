import { PARTS, PART_DATA, type Part } from '../game/balance'
import {
  D,
  format,
  offer,
  partName,
  performanceChange,
  threshold,
  tier,
  yen,
  type Batch,
} from '../game/economy'
import type { Save } from '../game/save'
import { icon } from './icons'
import { fit, walletAmount } from './figures'
import { control, launch, wallet } from './title'

function partRow(part: Part, save: Save, batch: Batch) {
  const levels = save.levels
  const quote = offer(part, levels, new D(save.cash), batch)
  const { level, to, cost, canBuy, evolves, count } = quote
  const current = tier(level),
    born = threshold(current),
    next = threshold(current + 1)
  const item = PART_DATA[part]
  const changed = performanceChange(part, level, to)
  // If both speeds use the same long Japanese unit, print the suffix once.
  const suffix = changed.before.match(/[一-龯々]{3,}$/u)?.[0]
  const before =
    suffix && changed.after.endsWith(suffix) ? changed.before.slice(0, -suffix.length) : changed.before
  const after = changed.after
  const costText = yen(cost, true)
  const countText = (evolves ? '進化' : '強化') + ' ＋' + format(count, true)
  const levelText = 'Lv.' + format(level, true)
  const speedUnit = part === 'motor' ? ' km/h' : ''
  const reading = before + after + speedUnit
  return `<div class="part" data-part="${part}">
    <div class="part-icon">${icon(part)}</div>
    <div class="part-info">
      <div class="part-top"><b>${item.name}</b><strong style="font-size:${fit(levelText, 10)}"><span>${levelText}</span></strong></div>
      <div class="part-type">${partName(part, level)}</div>
      <div class="part-stats" style="--digits:${fit(reading, 18)}">${item.effect} <span>${before}</span> <i>▶</i> <b>${after}</b>${speedUnit}</div>
      <div class="evo"><span><i style="width:${((level - born) / (next - born)) * 100}%"></i></span>Lv.${format(next)}で進化</div>
    </div>
    <button class="buy${evolves && canBuy ? ' evolve' : ''}" data-action="buy" data-buy="${part}" ${canBuy ? '' : 'disabled'} aria-label="${item.name}を${count}回強化　${format(cost)}円">
      <small style="--count-scale:${fit(countText, 14)}">${countText}</small>
      <b style="font-size:${fit(costText, 8.5)}">${costText}</b>
    </button>
  </div>`
}

export function garageScreen(save: Save, batch: Batch) {
  return `<section class="screen garage">
    <header class="top"><div class="with-title">${control('home', 'タイトルに戻る', 'back')}<h1>ガレージ</h1></div>${wallet(format(save.cash))}</header>
    <div class="garage-drag">ドラッグで艇を回転</div>
    <div class="workshop">
      <div class="buy-size"><strong>一括強化</strong><div>${([1, 10, 'max'] as const).map((n) => `<button data-action="batch" data-count="${n}" aria-pressed="${n === batch}">${n === 'max' ? '最大' : '×' + n}</button>`).join('')}</div></div>
      <div class="parts">${PARTS.map((p) => partRow(p, save, batch)).join('')}</div>
      <div class="garage-go">${launch()}</div>
    </div>
  </section>`
}
export function refreshGarage(parent: HTMLElement, save: Save, batch: Batch) {
  walletAmount(parent.querySelector<HTMLElement>('[data-wallet]')!, format(save.cash))
  for (const b of parent.querySelectorAll<HTMLElement>('[data-count]'))
    b.setAttribute('aria-pressed', String(b.dataset.count === String(batch)))
  const parts = parent.querySelector<HTMLElement>('.parts')!
  const focus = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.buy : undefined
  parts.innerHTML = PARTS.map((p) => partRow(p, save, batch)).join('')
  if (focus)
    parts.querySelector<HTMLButtonElement>('[data-buy="' + focus + '"]')?.focus({ preventScroll: true })
}
