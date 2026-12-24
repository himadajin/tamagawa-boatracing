import type { Quality } from '../game/save'

const budgets = {
  high: { dpr: 2.5, pixels: 3_720_000 },
  medium: { dpr: 1.5, pixels: 1_760_000 },
  low: { dpr: 1, pixels: 780_000 },
  auto: { dpr: 1.8, pixels: 2_160_000 },
}

export function resolution(quality: Quality, width: number, height: number, dpr: number, scale = 1) {
  const limit = budgets[quality]
  const native = Math.min(limit.dpr, dpr, Math.sqrt(limit.pixels / (width * height)))
  const low = quality === 'low' || (quality === 'auto' && scale < 0.765)
  // Large, high-DPI desktops may already be below one pixel per CSS pixel.
  // Preserve the budget and never let the floor increase native resolution.
  const ratio = quality === 'auto' ? Math.max(Math.min(0.87, native), native * scale) : native
  return { low, ratio }
}

/** Use display intervals, independent of time dilation on impacts.
 * Degrade quickly under load, but require ~10 steady seconds before spending
 * more pixels. A single GC pause or a resume event should not change the preset. */
export class FrameBudget {
  private seconds = 0
  private frames = 0
  private steady30 = 0
  private fastWindows = 0
  private factor = 1

  get scale() {
    return this.factor
  }

  reset() {
    this.seconds = this.frames = this.steady30 = this.fastWindows = 0
    this.factor = 1
  }

  sample(dt: number) {
    if (!(dt > 0 && dt <= 0.18)) return false
    this.frames++
    this.seconds += dt
    if (Math.abs(dt - 1 / 30) < 0.002) this.steady30++
    if (this.seconds < 2.41) return false

    const fps = this.frames / this.seconds
    // Low-power modes cap RAF at 30 Hz. A fluctuating 20 to 60 Hz signal with
    // the same average represents actual load and must still permit a lower LOD.
    const capped = this.steady30 > this.frames * 0.93 && fps > 29.2 && fps < 30.8
    this.seconds = this.frames = this.steady30 = 0
    this.fastWindows = fps > 56 ? this.fastWindows + 1 : 0
    const old = this.factor
    if (fps < 51 && (!capped || this.factor > 0.9)) this.factor = Math.max(0.52, this.factor - 0.13)
    if (this.fastWindows >= 4) {
      this.factor = Math.min(1, this.factor + 0.07)
      this.fastWindows = 0
    }
    return old !== this.factor
  }
}
