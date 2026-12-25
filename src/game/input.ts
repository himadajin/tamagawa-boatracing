import { clamp, smooth } from './math'

const gasKeys = ['ArrowUp', 'KeyW', 'Space']
const steerKeys = ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD']

/** Screens that show the moored boat and let the player turn it. */
export const DOCKED = ['garage', 'gear', 'inspect']
export class Input {
  private pointer = -1
  private anchor = 0
  private prev = 0
  private touch = 0
  private releasedAt = -Infinity
  private keys = new Set<string>()
  sensitivity = 1
  get value() {
    const l = this.keys.has('ArrowLeft') || this.keys.has('KeyA')
    const r = this.keys.has('ArrowRight') || this.keys.has('KeyD')
    return l || r ? Number(r) - Number(l) : this.touch * this.hold
  }
  /** A finger cannot steer once it is lifted, so the last angle stays on and then fades. */
  private get hold() {
    if (this.pointer !== -1) return 1
    return 1 - smooth((performance.now() - this.releasedAt - 250) / 500)
  }
  /** Touching the water or holding the up key opens the throttle. */
  get gas() {
    return this.pointer !== -1 || gasKeys.some((k) => this.keys.has(k))
  }
  reset() {
    this.keys.clear()
    this.pointer = -1
    this.touch = 0
  }
  constructor(
    canvas: HTMLCanvasElement,
    mode: () => string,
    pause: () => void,
    rotate: (dx: number) => void,
    unlock: () => void,
  ) {
    window.addEventListener('pointerdown', unlock, { capture: true })
    // Touch activation can be granted at release rather than at contact.
    window.addEventListener('pointerup', unlock, { capture: true })
    canvas.addEventListener('pointerdown', (e) => {
      if (this.pointer !== -1 || e.button !== 0 || !['race', ...DOCKED].includes(mode())) return
      this.pointer = e.pointerId
      this.prev = this.anchor = e.clientX
      this.touch = 0
      canvas.setPointerCapture(e.pointerId)
    })
    canvas.addEventListener('pointermove', (e) => {
      if (this.pointer !== e.pointerId) return
      if (mode() === 'race') {
        const range = Math.max(52, Math.min(121, innerWidth * 0.202)) / this.sensitivity
        const delta = e.clientX - this.anchor
        this.touch = clamp(delta / range, -1, 1)
        if (Math.abs(delta) > range) this.anchor = e.clientX - this.touch * range
      } else if (DOCKED.includes(mode())) rotate(e.clientX - this.prev)
      this.prev = e.clientX
    })
    const release = (e: PointerEvent) => {
      if (this.pointer === e.pointerId) {
        this.pointer = -1
        this.releasedAt = performance.now()
      }
    }
    for (const type of ['pointercancel', 'pointerup', 'lostpointercapture'] as const)
      canvas.addEventListener(type, release)
    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (!e.repeat) unlock()
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
      if (!e.repeat && (e.code === 'Escape' || (e.code === 'KeyP' && ['race', 'pause'].includes(mode())))) {
        e.preventDefault()
        pause()
        return
      }
      if (DOCKED.includes(mode()) && ['ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault()
        rotate(e.code === 'ArrowLeft' ? -26 : 26)
        return
      }
      if (mode() !== 'race') return
      if (steerKeys.includes(e.code) || gasKeys.includes(e.code)) {
        e.preventDefault()
        this.keys.add(e.code)
      }
    })
    window.addEventListener('keyup', (e) => this.keys.delete(e.code))
    window.addEventListener('blur', () => this.reset())
    window.addEventListener('contextmenu', (e) => {
      if (mode() === 'race') e.preventDefault()
    })
  }
}
