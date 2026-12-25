import './ui/style.css'
import './ui/hud.css'
import './ui/panels.css'
import type { Detail } from './render/camera'
import { GameRenderer } from './render/renderer'
import { buy, D, format, partName, type Batch } from './game/economy'
import { freshSave, newRecords, parseSave, settle, Storage, type Save, type Quality } from './game/save'
import { PART_DATA, type Part } from './game/balance'
import { Race } from './game/race'
import { STAGES } from './game/stages'
import { Input } from './game/input'
import { Sound } from './audio/sound'
import { title } from './ui/title'
import { Hud } from './ui/hud'
import { garageScreen, refreshGarage, inspectionScreen } from './ui/garage'
import {
  confirmScreen,
  nextTarget,
  pauseScreen,
  recordsScreen,
  resultScreen,
  resultView,
  rollResult,
  settingsScreen,
} from './ui/screens'

type Screen = 'home' | 'race' | 'garage' | 'inspect' | 'pause' | 'result' | 'records' | 'settings' | 'confirm'
const ui = document.querySelector<HTMLElement>('#ui')!
const canvas = document.querySelector<HTMLCanvasElement>('#sea')!
const loading = document.querySelector<HTMLElement>('#loading')!

/** `?stage=17&level=30` starts a development run at that waterway. Stripped from production builds. */
function trialRun() {
  if (!import.meta.env.DEV) return
  const query = new URLSearchParams(location.search)
  const stage = Number(query.get('stage'))
  if (!Number.isInteger(stage) || stage < 1 || stage > STAGES.length) return
  const level = Math.max(1, Math.floor(Number(query.get('level')) || 30))
  const start = STAGES.slice(0, stage - 1).reduce((sum, s) => sum + s.length, 0)
  const levels = { motor: level, rudder: level, hull: level }
  return new Race(levels, Math.floor(Math.random() * 0x7fffffff), start)
}

class Game {
  store = new Storage()
  save = this.store.load()
  screen: Screen = 'home'
  run: Race | null = null
  view = new GameRenderer(canvas, this.save.levels, this.save.settings)
  sound = new Sound(this.save.settings)
  input: Input
  private hud?: Hud
  private batch: Batch = 1
  private backTo: 'home' | 'pause' = 'home'
  private imported: Save | null = null
  private countUp?: (now: number) => void
  private scoreLayout = new ResizeObserver(() => {
    if (this.screen === 'result') this.redraw = true
  })
  private checkpointAt = 0
  private toastTimer = 0
  private previous = 0
  private redraw = true
  private stopTime = 0
  private contextLost = false
  /** A development run from a later waterway. It never touches the save. */
  private trial = false

  constructor() {
    this.input = new Input(
      canvas,
      () => this.screen,
      () => this.back(),
      (dx) => this.view.rotate(dx),
      () => this.sound.unlock(),
    )
    this.input.sensitivity = this.save.settings.sensitivity
    ui.addEventListener('click', (e) => {
      const clicked = (e.target as HTMLElement).closest<HTMLElement>('[data-action]')
      if (clicked) this.action(clicked)
      else if (this.screen === 'result') this.countUp?.(Infinity)
    })
    ui.addEventListener('input', (e) => this.setRange(e.target as HTMLInputElement))
    ui.addEventListener('change', (e) => this.change(e.target as HTMLInputElement))
    window.addEventListener('resize', () => {
      this.view.resize()
      this.redraw = true
    })
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.background()
      this.sound.visibility(document.hidden)
      this.previous = 0
    })
    window.addEventListener('pagehide', () => this.background())
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault()
      this.contextLost = true
      this.background()
      this.view.releaseContext()
      this.toast('描画の復帰を待っています')
    })
    canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false
      this.previous = 0
      this.view.resize()
      this.redraw = true
    })
    this.show('home')
  }
  async start() {
    await this.view.ready
    loading.remove()
    this.frame(performance.now())
    if (!this.store.available) this.toast('自動保存ができません。設定から書き出せます。')
  }
  private frame = (now: number) => {
    const interval = this.previous ? (now - this.previous) / 1000 : 1 / 60
    const dt = Math.min(0.15, interval)
    if (document.hidden || this.contextLost) {
      requestAnimationFrame(this.frame)
      return
    }
    const active = this.screen === 'race'
    const frozen = !active && this.screen !== 'home' && this.screen !== 'garage' && this.screen !== 'inspect'
    this.countUp?.(now)
    if ((frozen && !this.redraw) || (!active && !this.redraw && dt < 1 / 34)) {
      requestAnimationFrame(this.frame)
      return
    }
    this.previous = now
    this.redraw = false
    const r = this.run
    let raceDt = dt
    if (active && r) {
      if (this.stopTime > 0) {
        this.stopTime = Math.max(0, this.stopTime - dt)
        raceDt *= 0.065
      }
      r.advance(raceDt, this.input.value, this.input.gas)
      if (!this.save.settings.reduced)
        for (const e of r.events)
          if (e.type === 'bump' && e.hold) this.stopTime = Math.max(this.stopTime, e.hold)
      this.hud!.update(r, dt, this.save.settings.commentary, this.save.settings.reduced)
      this.sound.update(r)
      if (r.elapsed >= this.checkpointAt) {
        this.checkpoint()
        this.checkpointAt = r.elapsed + 2
      }
    }
    if (this.screen === 'result') this.view.resultView = resultView(ui)
    this.view.draw(
      frozen ? 0 : raceDt,
      r,
      this.screen === 'garage' || this.screen === 'inspect',
      !frozen,
      interval,
    )
    if (r) {
      if (active) this.hud!.targets(r, this.view.project)
      r.events.length = 0
      if (r.end && active) this.finish()
    }
    requestAnimationFrame(this.frame)
  }

  private checkpoint() {
    if (this.trial) return
    if (this.run && ['race', 'pause', 'settings'].includes(this.screen)) {
      this.store.put(settle(this.save, this.run.result('recovered')))
    } else this.store.put(this.save)
  }
  private background() {
    // Every menu action is already persisted. Closing an idle tab must not replace a newer save.
    if (this.screen === 'race') this.show('pause')
    else if (this.run && this.screen !== 'result') this.checkpoint()
  }
  private toast(message: string, evolution = false) {
    window.clearTimeout(this.toastTimer)
    const el = document.querySelector<HTMLDivElement>('.toast') ?? document.createElement('div')
    el.className = 'toast' + (evolution ? ' special' : '')
    el.setAttribute('role', 'status')
    el.textContent = message
    const anchor = ui.querySelector('.garage') ?? document.body
    anchor.append(el)
    this.toastTimer = window.setTimeout(() => el.remove(), evolution ? 1910 : 1330)
  }

  private show(screen: Screen) {
    this.input.reset()
    this.screen = screen
    this.redraw = true
    this.previous = 0
    this.countUp = undefined
    this.scoreLayout.disconnect()
    this.view.resultView = undefined
    const save = this.save
    document.querySelector('.toast')?.remove()
    if (screen === 'home' || screen === 'garage') {
      this.run = null
      if (this.trial) this.view.rebuild(save.levels)
      this.trial = false
    }
    this.view.focus(screen === 'inspect' ? 'hull' : null)
    this.sound.screen(screen === 'race' ? 'race' : this.run && screen !== 'result' ? 'pause' : 'menu')
    switch (screen) {
      case 'home':
        ui.innerHTML = title(format(save.cash))
        break
      case 'garage':
        ui.innerHTML = garageScreen(save, this.batch)
        break
      case 'inspect':
        ui.innerHTML = inspectionScreen(save)
        break
      case 'pause':
        ui.innerHTML = pauseScreen()
        this.checkpoint()
        break
      case 'race':
        this.hud = new Hud(ui, save.runs === 0 && this.run!.elapsed < 5)
        break
      case 'records':
        ui.innerHTML = recordsScreen(save)
        break
      case 'settings':
        ui.innerHTML = settingsScreen(save.settings, this.backTo === 'pause', this.store.available)
        break
      case 'confirm':
        ui.innerHTML = confirmScreen(this.imported)
        break
    }
    canvas.setAttribute(
      'aria-label',
      screen === 'race'
        ? '画面に触れている間は加速、左右のドラッグで操舵。キーボードは上キーで加速、左右キーで操舵'
        : '多摩川ボートレース場',
    )
  }
  private race() {
    this.run = trialRun() ?? new Race(this.save.levels, Math.floor(Math.random() * 0x7fffffff))
    this.trial = this.run.levels !== this.save.levels
    if (this.trial) this.view.rebuild(this.run.levels)
    this.checkpointAt = 0
    this.stopTime = 0
    this.show('race')
    this.sound.play('splash')
  }
  private finish() {
    if (!this.run || !['race', 'pause'].includes(this.screen)) return
    if (this.trial) return this.show('home')
    const r = this.run.result()
    const records = newRecords(this.save, r)
    const previousTitle = this.save.title
    this.save = settle(this.save, r)
    this.store.put(this.save)
    this.show('result')
    ui.innerHTML = resultScreen(
      r,
      records,
      nextTarget(this.save, this.run.bouncedOffTanker && !this.run.tankers, r),
      this.save.title === previousTitle ? null : this.save.title,
    )
    this.scoreLayout.observe(ui.querySelector('.result')!)
    this.countUp = rollResult(ui, r, performance.now())
    if (this.save.settings.reduced) this.countUp(Infinity)
    this.sound.play('cash')
  }
  private back() {
    if (this.screen === 'race') this.show('pause')
    else if (this.screen === 'pause') this.show('race')
    else if (this.screen === 'settings') this.show(this.backTo)
    else if (this.screen === 'confirm') this.show('settings')
    else if (this.screen === 'inspect') this.show('garage')
    else if (this.screen !== 'home') this.show('home')
  }

  private upgrade(part: Part) {
    const result = buy(part, this.save.levels, new D(this.save.cash), this.batch)
    if (!result) return
    this.save.levels = result.levels
    this.save.cash = result.cash.toString()
    this.store.put(this.save)
    refreshGarage(ui, this.save, this.batch)
    const tile = ui.querySelector<HTMLElement>('[data-part="' + part + '"]')!
    if (!this.save.settings.reduced)
      tile.animate([{ scale: '.972', filter: 'brightness(1.5)' }, { scale: '1' }], { duration: 284 })
    if (result.evolves) {
      this.view.rebuild(this.save.levels)
      this.sound.play('evolve')
      this.toast(partName(part, result.to) + ' に進化', true)
    } else {
      this.sound.play('purchase')
      this.toast(PART_DATA[part].name + '　Lv.' + format(result.level) + ' → ' + format(result.to))
    }
  }
  private action(button: HTMLElement) {
    const action = button.dataset.action
    if (!['buy', 'skip', 'return', 'race'].includes(action ?? '')) this.sound.play('click')
    switch (action) {
      case 'home':
        this.show('home')
        break
      case 'garage':
        this.show('garage')
        break
      case 'stats':
        this.show('records')
        break
      case 'inspect':
        this.show('inspect')
        break
      case 'focus':
        this.view.focus(button.dataset.focus as Detail)
        for (const item of ui.querySelectorAll('[data-focus]'))
          item.setAttribute('aria-pressed', String(item === button))
        ui.querySelector('.inspect-name')!.textContent = button.dataset.name!
        break
      case 'race':
        this.race()
        break
      case 'pause':
        this.show('pause')
        break
      case 'resume':
        this.show('race')
        break
      case 'return':
        this.finish()
        break
      case 'skip':
        this.countUp?.(Infinity)
        break
      case 'back':
        this.back()
        break
      case 'settings':
        this.backTo = this.screen === 'pause' ? 'pause' : 'home'
        this.show('settings')
        break
      case 'batch':
        this.batch = button.dataset.count === 'max' ? 'max' : button.dataset.count === '10' ? 10 : 1
        refreshGarage(ui, this.save, this.batch)
        break
      case 'buy':
        this.upgrade(button.dataset.buy as Part)
        break
      case 'mute':
      case 'toggle': {
        const key = button.dataset.option as 'muteMusic' | 'muteEffects' | 'reduced' | 'commentary'
        const s = this.save.settings
        s[key] = !s[key]
        const on = action === 'mute' ? !s[key] : s[key]
        button.setAttribute('aria-pressed', String(on))
        button.textContent = on ? 'オン' : 'オフ'
        this.applySettings()
        if (key === 'muteEffects' && on) this.sound.play('purchase')
        break
      }
      case 'export':
        this.download()
        break
      case 'import':
        ui.querySelector<HTMLInputElement>('#upload')?.click()
        break
      case 'reset':
        this.imported = null
        this.show('confirm')
        break
      case 'cancel':
        this.show('settings')
        break
      case 'confirm':
        this.save = this.imported ?? freshSave()
        this.store.put(this.save, true)
        this.view.rebuild(this.save.levels)
        this.batch = 1
        this.applySettings(true)
        this.show('home')
        this.toast(this.imported ? 'データを読み込みました' : '初期化しました')
        this.imported = null
        break
    }
  }
  private applySettings(render = false) {
    const s = this.save.settings
    this.sound.setOptions(s)
    this.input.sensitivity = s.sensitivity
    this.view.settings = s
    if (render) {
      this.view.resize()
      this.redraw = true
    }
    this.checkpoint()
  }
  private setRange(el: HTMLInputElement) {
    if (el.type !== 'range') return
    const key = el.id as 'sensitivity' | 'music' | 'effects'
    this.save.settings[key] = Number(el.value) / 100
    if (key === 'sensitivity') ui.querySelector('output')!.textContent = el.value + '%'
    this.applySettings()
  }
  private async change(el: HTMLInputElement) {
    if (el.id === 'quality') {
      this.save.settings.quality = el.value as Quality
      this.applySettings(true)
    }
    if (el.id === 'effects') this.sound.play('purchase')
    const file = el.files?.[0]
    if (el.id === 'upload' && file) {
      el.value = ''
      try {
        if (file.size > 100000) throw Error()
        this.imported = parseSave(await file.text())
        if (this.screen === 'settings' && this.backTo === 'home') this.show('confirm')
      } catch {
        this.toast('セーブデータを読み込めませんでした')
      }
    }
  }
  private download() {
    const link = document.createElement('a')
    const blob = new Blob([JSON.stringify(this.save, null, 2)], { type: 'application/json' })
    link.href = URL.createObjectURL(blob)
    link.download = 'tamagawa-' + new Date().toISOString().slice(0, 10) + '.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(link.href), 5000)
  }
}

async function boot() {
  const game = new Game()
  // Dev-only opt-in inspection. A normal game never displays or exports testing controls.
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('inspect')) {
    Object.assign(window, { tamagawa: game })
  }
  await game.start()
}
boot().catch((err) => {
  console.error(err)
  loading.textContent = '起動できませんでした。WebGL 2が有効なブラウザで再読み込みしてください。'
})
