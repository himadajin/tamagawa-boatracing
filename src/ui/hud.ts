import { D, distance, format } from '../game/economy'
import { RACE } from '../game/balance'
import { isGold } from '../game/course'
import { clamp } from '../game/math'
import type { GameEvent, Race } from '../game/race'
import { icon, coin } from './icons'
import { control } from './title'
import { fit } from './figures'

const hud = `
<section class="screen racing">
  <div id="rays"></div><div id="speed-wall"></div>
  <div class="readouts">
    <div class="readout money">${coin}<strong id="earnings">0</strong><small>円</small></div>
    <div class="readout speed"><strong id="speed">0</strong><small>km/h</small></div>
    ${control('pause', '一時停止', 'pause')}
  </div>
  <div class="road"><span>${icon('pin')}<b id="area"></b></span><span id="distance"></span></div>
  <div class="combo"><div><b id="combo">0</b><i> COMBO</i></div><div class="mult"><span id="combo-time"></span><b id="multiplier"></b></div></div>
  <div id="double"></div>
  <div id="news"><b></b><span></span></div>
  <div id="fuel-target" class="target">${icon('fuel')}</div><div id="rare-target" class="target">${icon('charm')}</div>
  <div id="loot"></div>
  <div id="guide"><span>«</span> 左右にドラッグして操舵 <span>»</span></div>
  <div id="load"></div>
  <div id="damage">${icon('shield')}<b></b></div>
  <div class="gauges">
    <div class="gauge fuel">${icon('fuel')}<div><div class="g-text"><span>燃料</span><b></b></div><div class="track"><i></i></div></div></div>
    <div class="gauge fever">${icon('fire')}<div><div class="g-text"><span>FEVER</span><b></b></div><div class="track"><i></i></div></div></div>
  </div>
</section>`

const write = (el: HTMLElement, s: string) => {
  if (el.textContent !== s) el.textContent = s
}
function meter(el: HTMLElement, value: number) {
  el.style.transform = 'scaleX(' + clamp(value) + ')'
}
function pulse(el: HTMLElement, amount = 1.19) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  el.getAnimations().forEach((anim) => anim.cancel())
  el.animate([{ transform: 'scale(' + amount + ')' }, { transform: 'scale(1)' }], {
    duration: 235,
    easing: 'ease-out',
  })
}
function number(el: HTMLElement, value: D) {
  const s = format(value, true)
  if (el.textContent === s) return
  write(el, s)
  el.style.fontSize = fit(s, 5.65)
}

type Bulletin = Extract<GameEvent, { type: 'message' }>
export class Hud {
  private root: HTMLElement
  private ui: Record<string, HTMLElement> = {}
  private shown = new D(0)
  private area = -1
  private refresh = 0
  private popupTime = 0
  private popupCash = new D(0)
  private label = ''
  private rich = false
  private newsTime = 0
  private current?: Bulletin
  private pending: Bulletin[] = []
  private priority = 0
  private lastCombo = 0
  private serial = 0
  constructor(parent: HTMLElement, first: boolean) {
    parent.innerHTML = hud
    this.root = parent.querySelector('.racing')!
    for (const el of this.root.querySelectorAll<HTMLElement>('[id]')) this.ui[el.id] = el
    for (const selector of [
      '.combo',
      '.fuel',
      '.fever',
      '.fuel i',
      '.fever i',
      '.fuel b',
      '.fever b',
      '.fever span',
      '#damage b',
      '#news b',
      '#news span',
    ]) {
      this.ui[selector] = this.root.querySelector(selector)!
    }
    this.ui.guide.hidden = !first
    if (first && matchMedia('(pointer:fine)').matches)
      this.ui.guide.textContent = 'ドラッグ または ← → キーで操舵'
  }

  targets(r: Race, project: (x: number, y: number, z: number) => { x: number; y: number }) {
    let fuelX = -1,
      fuelY = -1
    for (const rare of [false, true]) {
      const el = this.ui[rare ? 'rare-target' : 'fuel-target']
      const e = r.course.entities.find(
        (e) =>
          (rare ? isGold(e.kind) : e.kind === 'fuel') &&
          e.z > 5.5 &&
          e.z < Math.min(162, 72 + r.boat.speed * 1.32) &&
          !e.passed &&
          !e.flight,
      )
      el.hidden = !e
      if (!e) continue
      const p = project(e.x, rare ? 3.6 : 1.89, -e.z)
      const edge = clamp(p.x, 0.065, 0.935)
      let y = clamp(p.y, 0.225, 0.68)
      if (!rare) {
        fuelX = edge
        fuelY = y
      } else if (Math.abs(edge - fuelX) * innerWidth < 33 && Math.abs(y - fuelY) * innerHeight < 36) {
        y = fuelY + (fuelY < 0.31 ? 37 : -37) / innerHeight
      }
      el.style.left = edge * 100 + '%'
      el.style.top = y * 100 + '%'
      el.classList.toggle('left', p.x < edge)
      el.classList.toggle('right', p.x > edge)
    }
  }

  private tell(message: Bulletin, commentary: boolean) {
    const { title, priority } = message
    const line =
      commentary || ['FEVER!', '接触・減速', '弾き返された！', '燃料残りわずか'].includes(title)
        ? message.line
        : ''
    if (this.newsTime > 0.46) {
      if (this.current?.title === title) return
      if (message.keep && (this.priority >= 5 || this.current?.keep)) {
        this.pending.push(message)
        return
      }
      if (this.priority > priority || (this.current?.keep && priority < 5)) return
      if (this.current?.keep && this.newsTime > 1.65) this.pending.unshift(this.current)
    }
    this.current = message
    const n = this.ui.news
    write(this.ui['#news b'], title)
    write(this.ui['#news span'], line)
    n.classList.toggle('big', title === 'FEVER!')
    n.classList.toggle('intro', title === '多摩川ボートレース場')
    n.classList.add('show')
    this.newsTime = priority >= 3 ? 2.5 : 2.12
    this.priority = priority
    pulse(this.ui['#news b'], 1.28)
  }
  private popup() {
    if (!this.label) return
    const box = document.createElement('div')
    box.className = 'reward' + (this.rich ? ' major' : '')
    const b = document.createElement('b')
    b.textContent = this.label
    const amt = document.createElement('span')
    amt.textContent = '+¥' + format(this.popupCash, true)
    amt.style.fontSize = fit(amt.textContent, 9.31)
    box.append(b, amt)
    box.style.setProperty('--shift', ++this.serial % 2 ? '6%' : '-14%')
    const layer = this.ui.loot
    while (layer.children.length >= 3) layer.firstElementChild?.remove()
    layer.append(box)
    box.addEventListener('animationend', () => box.remove(), { once: true })
    this.popupCash = new D(0)
    this.label = ''
    this.rich = false
    this.popupTime = 0.515
    pulse(this.ui.earnings, 1.107)
  }
  update(r: Race, dt: number, commentary: boolean, reduced: boolean) {
    const ui = this.ui
    this.refresh -= dt
    this.newsTime -= dt
    this.popupTime -= dt
    for (const e of r.events) {
      if (e.type === 'earn') {
        this.popupCash = this.popupCash.add(e.amount)
        if (!this.rich || e.important) this.label = e.label
        this.rich ||= e.important
      } else if (e.type === 'message') this.tell(e, commentary)
      else if (e.type === 'burst' && ['sonic', 'warp', 'plasma', 'light'].includes(e.effect) && !reduced) {
        ui['speed-wall'].className = e.effect
        ui['speed-wall'].animate(
          [
            { opacity: 0, scale: '.22' },
            { opacity: 0.8, scale: '.64', offset: 0.27 },
            { opacity: 0, scale: '1.4' },
          ],
          { duration: e.effect === 'warp' ? 900 : e.effect === 'light' ? 770 : 610 },
        )
      }
    }
    if (this.newsTime <= 0.15 && this.pending.length) this.tell(this.pending.shift()!, commentary)
    if (this.newsTime < 0) ui.news.classList.remove('show')
    if (this.popupTime <= 0) this.popup()
    if (this.refresh > 0) return
    this.refresh = 0.035
    this.shown = r.cash.sub(this.shown).lt(10) ? r.cash : this.shown.add(r.cash.sub(this.shown).mul(0.535))
    number(ui.earnings, this.shown.round())
    number(ui.speed, r.speed)
    const travelled = distance(r.distance)
    write(ui.distance, travelled)
    ui.distance.style.setProperty('--distance-scale', fit(travelled, 12))
    if (this.area !== r.place.index) {
      this.area = r.place.index
      if (!reduced) pulse(ui.area, 1.1)
      write(ui.area, (r.place.lap ? r.place.lap + 1 + '周目　' : '') + r.place.stage.name)
    }
    if (r.elapsed > 6.15 || Math.abs(r.boat.x) > 1.25) ui.guide.hidden = true
    const fuel = r.fuel / RACE.tank
    meter(ui['.fuel i'], fuel)
    write(ui['.fuel b'], Math.ceil(r.fuel) + ' / ' + RACE.tank)
    ui['.fuel'].classList.toggle('low', r.fuel < 14)
    const fever = !!r.fever
    this.root.classList.toggle('hot', fever)
    const progress = fever ? r.fever / Math.max(r.fever + r.feverTime, RACE.feverDuration) : r.gauge / 100
    meter(ui['.fever i'], progress)
    write(ui['.fever b'], fever ? r.fever.toFixed(1) + '秒' : Math.floor(progress * 100) + '%')
    write(ui['.fever span'], fever ? 'FEVER ×' + RACE.feverPayout : 'FEVER')
    ui.load.hidden = r.fuelRate < 1.39
    write(ui.load, '燃料消費 ×' + r.fuelRate.toFixed(1))
    ui.damage.hidden = r.boat.integrity >= 99.5
    write(ui['#damage b'], Math.max(0, Math.ceil(r.boat.integrity)) + '%')
    ui.damage.classList.toggle('critical', r.boat.integrity < 34)
    ui['.combo'].hidden = r.combo < 2
    write(ui.combo, format(r.combo))
    if (this.lastCombo !== r.combo) {
      pulse(ui.combo, 1.16)
      this.lastCombo = r.combo
    }
    meter(ui['combo-time'], r.streak)
    write(ui.multiplier, '×' + r.multiplier.toFixed(1))
    ui.double.hidden = !r.double
    write(ui.double, '賞金 ×2　' + Math.ceil(r.double) + '秒')
    const linePower = clamp((r.power - 0.26) * 1.15 + (r.boat.boost ? 0.36 : 0))
    ui.rays.style.opacity = String(reduced ? 0 : linePower * 0.62)
  }
}
