import { D, distance, format } from '../game/economy'
import { ordinal, STAGES } from '../game/stages'
import { RACE } from '../game/balance'
import { isGold } from '../game/course'
import { clamp } from '../game/math'
import type { GameEvent, Race } from '../game/race'
import { icon, coin } from './icons'
import { control } from './title'
import { fit } from './figures'

const hud = `
<section class="screen racing">
  <div class="readouts">
    <div class="instruments">
      <div class="road"><span id="stage-no"></span><b id="area"></b></div>
      <div class="telemetry">
        <div class="readout odometer" id="distance"></div>
        <div class="readout money">${coin}<strong id="earnings">0</strong></div>
      </div>
    </div>
    <div class="readout speed"><strong id="speed">0</strong><small>km/h</small></div>
    ${control('pause', '一時停止', 'pause')}
  </div>
  <div id="news" role="status"><i></i><b></b><span></span></div>
  <div id="fuel-target" class="target">${icon('fuel')}</div><div id="rare-target" class="target">${icon('charm')}</div>
  <div id="loot"></div>
  <div class="systems">
    <div class="aux">
      <div>
        <div id="damage">${icon('shield')}<b></b></div>
        <div id="load"></div>
        <div id="double"></div>
      </div>
      <div class="combo">
        <div><b id="combo">0</b><span> COMBO</span><b id="multiplier"></b></div>
        <div class="mult"><i id="combo-time"></i></div>
      </div>
    </div>
    <div class="gauges">
      <div class="gauge fuel"><div class="g-text">${icon('fuel')}<span>燃料</span><b></b></div><div class="track"><i></i></div></div>
      <div class="gauge fever"><div class="g-text">${icon('boost')}<span>FEVER</span><b></b></div><div class="track"><i></i></div></div>
    </div>
  </div>
  <div id="guide"><span>←</span> 左右にドラッグして操舵 <span>→</span></div>
</section>`

const write = (el: HTMLElement, s: string) => {
  if (el.textContent !== s) el.textContent = s
}
function meter(el: HTMLElement, value: number) {
  el.style.transform = 'scaleX(' + clamp(value) + ')'
}
function pulse(el: HTMLElement, amount = 1.04) {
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

const stageOf = (title: string) => STAGES.findIndex((s) => title.endsWith(s.name))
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
  private reduced = false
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
      '#news i',
      '#news b',
      '#news span',
    ]) {
      this.ui[selector] = this.root.querySelector(selector)!
    }
    this.ui.guide.hidden = !first
    if (first && matchMedia('(pointer:fine)').matches)
      this.ui.guide.textContent = 'ドラッグ または ← → キーで操舵'
  }

  targets(
    r: Race,
    project: (x: number, y: number, z: number) => { x: number; y: number; clearance: number },
  ) {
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
      // A jump can put far-away rewards visually behind the driver's back.
      // Keep both markers out of the helmet, especially at the Niagara drop.
      if (p.y > 0.74) {
        el.hidden = true
        continue
      }
      const edge = clamp(p.x, 0.065, 0.935)
      const limit = Math.abs(edge - 0.5) < 0.26 ? Math.min(0.49, p.clearance - 7 / innerHeight) : 0.68
      let y = clamp(p.y, 0.226, limit)
      if (!rare) {
        fuelX = edge
        fuelY = y
      } else if (Math.abs(edge - fuelX) * innerWidth < 33 && Math.abs(y - fuelY) * innerHeight < 36) {
        const offset = 37 / innerHeight
        y = fuelY - offset > 0.216 ? fuelY - offset : fuelY + offset
        if (y > limit) {
          el.hidden = true
          continue
        }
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
    const stage = stageOf(title)
    if (stage >= 0) {
      // Announce the current waterway once. Obsolete milestones must not
      // queue up over the next location at high speed.
      this.pending.length = 0
    }
    if (this.newsTime > 0.46 && stage < 0) {
      if (this.current?.title === title) return
      if (message.keep && (this.priority >= 5 || this.current?.keep)) {
        if (this.pending.length < 2 && !this.pending.some((e) => e.title === title))
          this.pending.push(message)
        return
      }
      if (this.priority > priority || (this.current?.keep && priority < 5)) return
      if (this.current?.keep && this.newsTime > 1.65 && stageOf(this.current.title) < 0)
        this.pending.unshift(this.current)
    }
    this.current = message
    const n = this.ui.news
    const caption =
      stage >= 0 ? 'STAGE  ' + String(stage + 1).padStart(2, '0') + '   /   ' + STAGES.length : ''
    write(this.ui['#news i'], caption)
    write(this.ui['#news b'], title.replace(/[!！]$/u, ''))
    write(this.ui['#news span'], line)
    n.classList.toggle('big', title === 'FEVER!')
    this.root.classList.toggle('intro', stage >= 0)
    if (!this.reduced)
      n.animate(
        [
          { opacity: 0, translate: '0 -4px' },
          { opacity: 1, translate: '0 0' },
        ],
        { duration: 280, easing: 'ease-out' },
      )
    n.classList.add('show')
    this.newsTime = stage >= 0 ? 2.42 : priority >= 3 ? 2.15 : 1.98
    this.priority = priority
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

    const layer = this.ui.loot
    while (layer.children.length >= 2) layer.firstElementChild?.remove()
    layer.append(box)
    box.addEventListener('animationend', () => box.remove(), { once: true })
    this.popupCash = new D(0)
    this.label = ''
    this.rich = false
    this.popupTime = 0.82
    if (!this.reduced) pulse(this.ui.earnings)
  }
  update(r: Race, dt: number, commentary: boolean, reduced: boolean) {
    const ui = this.ui
    this.reduced = reduced
    if (this.area !== ordinal(r.place)) {
      this.area = ordinal(r.place)
      const { index, stage, lap } = r.place
      this.root.classList.toggle('orbital', index >= 16)
      write(ui['stage-no'], String(index + 1).padStart(2, '0'))
      const round = lap ? String(lap + 1) + '周目 ' : ''
      write(ui.area, round + stage.name)
      // Reserve the physical area of the Japanese glyphs. Don't measure
      // the DOM or force reflow each time a kilometre passes.
      ui.area.style.setProperty(
        '--letters',
        String(stage.name.length * 1.04 + (lap ? 2.45 + (round.length - 3) * 0.6 : 0)),
      )
    }
    this.refresh -= dt
    this.newsTime -= dt
    this.popupTime -= dt
    for (const e of r.events) {
      if (e.type === 'earn') {
        this.popupCash = this.popupCash.add(e.amount)
        if (!this.rich || e.important) this.label = e.label
        this.rich ||= e.important
      } else if (e.type === 'message') this.tell(e, commentary)
    }
    if (this.newsTime <= 0.15 && this.pending.length) this.tell(this.pending.shift()!, commentary)
    if (this.newsTime < 0 && this.current) {
      ui.news.classList.remove('show')
      this.root.classList.remove('intro')
      this.current = undefined
    }
    if (this.popupTime <= 0) this.popup()
    if (this.refresh > 0) return
    this.refresh = 0.035
    this.shown = r.cash.sub(this.shown).lt(10) ? r.cash : this.shown.add(r.cash.sub(this.shown).mul(0.535))
    number(ui.earnings, this.shown.round())
    number(ui.speed, r.speed)
    const travelled = distance(r.distance)
    write(ui.distance, travelled)
    ui.distance.style.setProperty('--distance-scale', fit(travelled, 10).replace('em', ''))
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
      if (!reduced) pulse(ui.combo, 1.06)
      this.lastCombo = r.combo
    }
    meter(ui['combo-time'], r.streak)
    write(ui.multiplier, '×' + r.multiplier.toFixed(1))
    ui.double.hidden = !r.double
    write(ui.double, '賞金 ×2　' + Math.ceil(r.double) + '秒')
  }
}
