import { PARTS, PART_DATA, type Part } from '../game/balance'
import {
  capabilities,
  spoolUp,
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
import { breakable } from '../game/collision'
import { factor, GEAR, GEAR_IDS, unlocked, type GearId } from '../game/gear'
import { STAGES } from '../game/stages'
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
  const countText = (evolves ? '進化' : '強化') + ' +' + format(count, true)
  const levelText = 'Lv.' + format(level, true)
  const speedUnit = part === 'motor' ? ' km/h' : part === 'tank' ? ' L' : ''
  const reading = before + after + speedUnit
  return `<div class="part" data-part="${part}">
    <div class="part-icon">${icon(part)}</div>
    <div class="part-info">
      <div class="part-top"><b>${item.name}</b><strong style="font-size:${fit(levelText, 10)}"><span>${levelText}</span></strong></div>
      <div class="part-type">${partName(part, level)}</div>
      <div class="part-stats" style="--size:${parseFloat(fit(reading, 18))}">${item.effect} <span>${before}</span> <i>→</i> <b>${after}</b>${speedUnit}</div>
      <div class="evo"><span><i style="width:${((level - born) / (next - born)) * 100}%"></i></span>Lv.${format(next)}で進化</div>
    </div>
    <button class="buy${evolves && canBuy ? ' evolve' : ''}" data-action="buy" data-buy="${part}" ${canBuy ? '' : 'disabled'} aria-label="${item.name}を${count}回強化　${format(cost)}円">
      <small style="--size:${parseFloat(fit(countText, 14))}">${countText}</small>
      <b style="font-size:${fit(costText, 8.5)}">${costText}</b>
    </button>
  </div>`
}

const might = (save: Save) => `<dl class="might">
    <div><dt>全速で続けて壊せる競艇艇</dt><dd>${format(breakable(capabilities(save.levels)))} 隻</dd></div>
    <div><dt>最高速に届くまで</dt><dd>${spoolUp(save.levels.motor).toFixed(1)} 秒</dd></div>
  </dl>`
const partList = (save: Save, batch: Batch) =>
  PARTS.map((p) => partRow(p, save, batch)).join('') + might(save)

function gearChip(save: Save) {
  const { gear, bestArea } = save
  const any = GEAR_IDS.some((id) => unlocked(id, bestArea))
  const text = gear ? GEAR[gear].name : any ? 'なし' : '未入手'
  return `<button class="gear-chip" data-action="gear">${icon(gear ?? 'charm')}<span>装備</span><b>${text}</b>${icon('chevron')}</button>`
}
function gearRow(id: GearId, save: Save) {
  const { name, effect, detail, area } = GEAR[id]
  const open = unlocked(id, save.bestArea)
  return `<button class="gear-row" data-action="fit" data-gear="${id}" aria-pressed="${save.gear === id}" ${open ? '' : 'disabled'}>
    <span class="part-icon">${icon(id)}</span>
    <span class="gear-info"><b>${name}</b><span>${open ? detail : STAGES[area].name + 'に到達すると手に入る'}</span></span>
    <span class="gear-effect"><small>${effect}</small><b>×${format(factor(id, save.bestArea), true)}</b></span>
  </button>`
}
export function gearScreen(save: Save) {
  return `<section class="screen garage gear">
    <header class="top"><div class="with-title">${control('garage', 'ガレージに戻る', 'back')}<h1>装備</h1></div></header>
    <div class="garage-drag">${icon('rotate')} ドラッグで艇を回転</div>
    <div class="workshop">
      <p class="gear-note">1つだけ付けられます。1周するたびに、倍率が2倍になります。</p>
      <div class="gear-list">${GEAR_IDS.map((id) => gearRow(id, save)).join('')}</div>
      <div class="garage-go">${launch()}</div>
    </div>
  </section>`
}

export function garageScreen(save: Save, batch: Batch) {
  return `<section class="screen garage">
    <header class="top"><div class="with-title">${control('home', 'タイトルに戻る', 'back')}<h1>ガレージ</h1></div>${wallet(format(save.cash))}</header>
    <div class="enlarge">${control('inspect', '艇を拡大', 'inspect')}</div>
    ${gearChip(save)}
    <div class="garage-drag">${icon('rotate')} ドラッグで艇を回転</div>
    <div class="workshop">
      <div class="buy-size"><strong>強化回数</strong><div>${([1, 10, 'max'] as const).map((n) => `<button data-action="batch" data-count="${n}" aria-pressed="${n === batch}">${n === 'max' ? '最大' : '×' + n}</button>`).join('')}</div></div>
      <div class="parts">${partList(save, batch)}</div>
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
  parts.innerHTML = partList(save, batch)
  if (focus)
    parts.querySelector<HTMLButtonElement>('[data-buy="' + focus + '"]')?.focus({ preventScroll: true })
}

export function inspectionScreen(save: Save) {
  const labels = { hull: '艇全体', motor: '船外機', driver: '選手' }
  const names = {
    hull: partName('hull', save.levels.hull),
    motor: partName('motor', save.levels.motor),
    driver: '1号艇　レーシングスーツ',
  }
  return `<section class="screen inspection">
   <header class="top">
     <div class="with-title">${control('garage', 'ガレージに戻る', 'back')}<h1>1号艇</h1></div>
     <div class="inspect-rotate">${icon('rotate')}ドラッグで回転</div>
   </header>
   <div class="inspect-choices">
    <div class="inspect-name" aria-live="polite">${names.hull}</div>
    <div class="inspect-modes" role="group" aria-label="表示箇所">
     ${(['hull', 'motor', 'driver'] as const).map((key) => `<button data-action="focus" data-focus="${key}" data-name="${names[key]}" aria-pressed="${key === 'hull'}">${labels[key]}</button>`).join('')}
    </div>
    <button class="secondary race-btn" data-action="garage"><span class="face"><b>閉じる</b></span></button>
   </div>
 </section>`
}
