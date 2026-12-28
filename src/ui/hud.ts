import { D, distance, format } from '../game/economy'
import { ordinal, STAGES } from '../game/stages'
import { SURGE } from '../game/balance'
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
    <div class="readout speed"><strong id="speed">0</strong><small>km/h</small><em id="light" hidden></em></div>
    ${control('pause', '一時停止', 'pause')}
  </div>
  <div id="news" role="status"><i></i><b></b><span></span></div>
  <div id="rare-target" class="target">${icon('charm')}</div>
  <div id="loot"></div>
  <div class="systems">
    <div class="gauges">
      <div class="gauge fuel"><div class="g-text">${icon('fuel')}<span>燃料</span><b></b></div><div class="track"><i></i></div></div>
      <div class="gauge surge"><div class="g-text">${icon('boost')}<span>大まくり</span><b></b></div><div class="track"><i></i></div></div>
    </div>
  </div>
  <div id="guide"></div>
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
function number(el: HTMLElement, value: D | number) {
  const s = format(value, true)
  if (el.textContent === s) return
  write(el, s)
  el.style.fontSize = fit(s, 5.65)
}

/** Two digits are enough, and more could not be read while they change. */
const percent = (share: number) => Number((share * 100).toPrecision(2)) + '%'

const stageOf = (title: string) => STAGES.findIndex((s) => title.endsWith(s.name))
type Bulletin = Extract<GameEvent, { type: 'message' }>
export class Hud {
  private root: HTMLElement
  private ui: Record<string, HTMLElement> = {}
  private shown = new D(0)
  private area = -1
  private refresh = 0
  private keyboard = false
  /** Seconds left to explain steering on the first run. */
  private coach = 0
  private popupTime = 0
  private popupCash = new D(0)
  private label = ''
  private rich = false
  private newsTime = 0
  private current?: Bulletin
  private pending: Bulletin[] = []
  private priority = 0
  private reduced = false
  constructor(parent: HTMLElement, first: boolean) {
    parent.innerHTML = hud
    this.root = parent.querySelector('.racing')!
    for (const el of this.root.querySelectorAll<HTMLElement>('[id]')) this.ui[el.id] = el
    for (const selector of [
      '.fuel',
      '.fuel i',
      '.fuel b',
      '.surge',
      '.surge i',
      '.surge b',
      '#news i',
      '#news b',
      '#news span',
    ]) {
      this.ui[selector] = this.root.querySelector(selector)!
    }
    this.keyboard = matchMedia('(pointer:fine)').matches
    this.coach = first ? 9 : 0
  }

  targets(
    r: Race,
    project: (x: number, y: number, z: number) => { x: number; y: number; clearance: number },
  ) {
    const el = this.ui['rare-target']
    const e = r.course.entities.find(
      (e) =>
        isGold(e.kind) &&
        e.z > 5.5 &&
        e.z < Math.min(r.sight - 40, 72 + r.boat.speed * 1.32) &&
        !e.passed &&
        !e.flight,
    )
    el.hidden = !e
    if (!e) return
    const p = project(e.x, 3.6, -e.z)
    // A jump can put far-away rewards visually behind the driver's back.
    // Keep the marker out of the helmet, especially at the Niagara drop.
    if (p.y > 0.74) {
      el.hidden = true
      return
    }
    const edge = clamp(p.x, 0.065, 0.935)
    const limit = Math.abs(edge - 0.5) < 0.26 ? Math.min(0.49, p.clearance - 7 / innerHeight) : 0.68
    el.style.left = edge * 100 + '%'
    el.style.top = clamp(p.y, 0.226, limit) * 100 + '%'
    el.classList.toggle('left', p.x < edge)
    el.classList.toggle('right', p.x > edge)
  }

  private tell(message: Bulletin, commentary: boolean) {
    const { title, priority } = message
    const line =
      commentary ||
      [
        '弾き返された！',
        '燃料残りわずか',
        '燃料切れ',
        'エンジン再始動！',
        '大まくり準備完了',
        '大まくり！',
      ].includes(title)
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
  /** Skilful steering earns speed, not money. */
  private note(label: string) {
    const box = document.createElement('div')
    box.className = 'reward'
    const b = document.createElement('b')
    b.textContent = label
    box.append(b)
    const layer = this.ui.loot
    while (layer.children.length >= 2) layer.firstElementChild?.remove()
    layer.append(box)
    box.addEventListener('animationend', () => box.remove(), { once: true })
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
      } else if (e.type === 'note') this.note(e.label)
      else if (e.type === 'message') this.tell(e, commentary)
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
    number(ui.speed, Math.round(r.speed))
    ui.light.hidden = r.light < 0.001
    if (!ui.light.hidden) write(ui.light, r.light >= 0.9995 ? '光速' : '光速の' + percent(r.light))
    const travelled = distance(new D(r.travelled))
    write(ui.distance, travelled)
    ui.distance.style.setProperty('--distance-scale', fit(travelled, 10).replace('em', ''))
    // The field waits for the player, so the first line stays until the throttle opens.
    if (r.started) this.coach = Math.max(0, this.coach - dt)
    ui.guide.hidden = r.started && !this.coach
    const [go, turn] = this.keyboard
      ? ['↑ キーを押して加速', '← → で操舵　↑ を離すと鋭く曲がる']
      : ['画面に触れて加速', '左右に動かして操舵　離すと鋭く曲がる']
    write(ui.guide, r.started ? turn : go)
    meter(ui['.fuel i'], r.fuel / r.stats.tank)
    write(ui['.fuel b'], Math.ceil(r.fuel) + ' / ' + Math.round(r.stats.tank))
    ui['.fuel'].classList.toggle('low', r.fuel < r.reserve)
    const { surge } = r.boat
    meter(ui['.surge i'], surge ? surge / SURGE.seconds : r.charge)
    write(
      ui['.surge b'],
      surge ? surge.toFixed(1) + ' 秒' : r.ready ? '満タン' : Math.floor(r.charge * 100) + '%',
    )
    ui['.surge'].classList.toggle('ready', r.ready || surge > 0)
    this.root.classList.toggle('surging', surge > 0)
  }
}
