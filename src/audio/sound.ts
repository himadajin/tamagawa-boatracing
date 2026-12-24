import type { Settings } from '../game/save'
import type { Cue, Race } from '../game/race'
import { clamp } from '../game/math'

const BANKS = ['arcade', 'water', 'jackpot', 'summer'] as const
type Bank = (typeof BANKS)[number]
// The time slices reference original, locally bundled Sound recordings. No oscillators.
const slices: Record<Cue, [Bank, number, number, number, number]> = {
  coin: ['arcade', 0.181, 0.306, 0.31, 0.041],
  click: ['arcade', 1.089, 0.331, 0.42, 0.04],
  purchase: ['arcade', 2.043, 0.607, 0.39, 0.075],
  evolve: ['arcade', 5.423, 1.87, 0.63, 0.36],
  fever: ['arcade', 8.072, 1.849, 0.82, 1.5],
  boost: ['arcade', 11.113, 2.31, 0.43, 1.26],
  splash: ['water', 12.342, 0.948, 1.2, 0.14],
  bump: ['water', 13.982, 0.51, 1.39, 0.13],
  flip: ['water', 15.346, 1.181, 1.26, 0.108],
  heavy: ['water', 17.642, 3.29, 0.79, 0.615],
  cash: ['jackpot', 0.014, 0.863, 0.369, 0.514],
  boom: ['jackpot', 3.147, 2.722, 0.91, 0.78],
}

export class Sound {
  private context?: AudioContext
  private effects?: GainNode
  private music?: GainNode
  private motor?: AudioBufferSourceNode
  private water?: AudioBufferSourceNode
  private rumble?: GainNode
  private hiss?: GainNode
  private bgm?: AudioBufferSourceNode
  private buffers: Partial<Record<Bank, AudioBuffer>> = {}
  private pending: Partial<Record<Bank, { cue: Cue; time: number }>> = {}
  private times: Partial<Record<Cue, number>> = {}
  private targets = new WeakMap<AudioParam, number>()
  private settings: Settings
  private phase: 'menu' | 'race' | 'pause' = 'menu'
  private suspended = false
  private active = false
  constructor(settings: Settings) {
    this.settings = settings
    // On a cold device opening the sound driver can take several frames. Do it while
    // the title loads. No source is created or started until a real user gesture.
    if (!settings.muteEffects || !settings.muteMusic) {
      const ctx = this.open()
      if (ctx && ctx.state === 'running') void ctx.suspend().catch(() => {})
    }
  }
  private open() {
    if (!window.AudioContext) return
    try {
      return (this.context ??= new AudioContext())
    } catch {
      // Some browsers only permit construction inside a user gesture. Retry on input.
      return
    }
  }

  /** Called synchronously from a pointer or key gesture to allow playback in mobile Safari. */
  unlock() {
    const ctx = this.open()
    if (!ctx) return
    const first = !this.effects
    if (first) {
      this.effects = ctx.createGain()
      this.music = ctx.createGain()
      this.effects.gain.value = this.music.gain.value = 0
      const master = ctx.createDynamicsCompressor()
      master.threshold.value = -8
      master.ratio.value = 7
      master.connect(ctx.destination)
      this.effects.connect(master)
      this.music.connect(master)
      this.rumble = ctx.createGain()
      this.hiss = ctx.createGain()
      this.rumble.gain.value = this.hiss.gain.value = 0
      this.rumble.connect(this.effects)
      this.hiss.connect(this.effects)
      for (const bank of BANKS) {
        fetch(import.meta.env.BASE_URL + 'audio/' + bank + '.mp3')
          .then((res) => res.arrayBuffer())
          .then((bytes) => ctx.decodeAudioData(bytes))
          .then((buffer) => {
            this.buffers[bank] = buffer
            if (bank === 'water') {
              this.motor = this.loop(buffer, this.rumble!, 3.0815, 6.818, 0)
              this.water = this.loop(buffer, this.hiss!, 7.86525, 11.96108)
            }
            if (bank === 'summer') {
              this.bgm = this.loop(buffer, this.music!, 0, Math.min(64, buffer.duration))
            }
            this.apply()
            const pending = this.pending[bank]
            if (pending && performance.now() - pending.time < 520) this.play(pending.cue)
            delete this.pending[bank]
          })
          .catch(() => {
            /* Rendering and local saves remain available without audio. */
          })
      }
      this.apply()
    }
    if (first || ctx.state !== 'running') void ctx.resume().catch(() => {})
  }

  private loop(buffer: AudioBuffer, out: GainNode, start: number, end: number, offset = start) {
    const src = this.context!.createBufferSource()
    src.buffer = buffer
    src.loop = true
    src.loopStart = start
    src.loopEnd = end
    src.connect(out)
    src.start(0, offset)
    return src
  }
  private smooth(param: AudioParam | undefined, target: number, speed = 0.065) {
    if (!param || !this.context || this.targets.get(param) === target) return
    this.targets.set(param, target)
    param.setTargetAtTime(target, this.context.currentTime, speed)
  }
  private apply() {
    const s = this.settings
    const paused = this.phase === 'pause' || this.suspended
    this.smooth(this.effects?.gain, s.muteEffects || this.suspended ? 0 : s.effects)
    this.smooth(
      this.music?.gain,
      s.muteMusic || paused ? 0 : s.music * (this.phase === 'menu' ? 0.57 : 0.85),
      0.152,
    )
    this.smooth(this.rumble?.gain, 0)
    this.smooth(this.hiss?.gain, 0)
    this.active = false
  }
  setOptions(s: Settings) {
    this.settings = s
    this.apply()
  }
  screen(phase: 'menu' | 'race' | 'pause') {
    this.phase = phase
    this.apply()
  }
  visibility(hidden: boolean) {
    this.suspended = hidden
    this.apply()
    if (!this.effects) return
    if (hidden) void this.context?.suspend().catch(() => {})
    else if (this.context?.state === 'suspended') void this.context.resume().catch(() => {})
  }
  play(cue: Cue, combo = 0) {
    const [bank, offset, length, volume, interval] = slices[cue]
    const buffer = this.buffers[bank],
      ctx = this.context
    if (!ctx || !this.effects || this.settings.muteEffects || this.suspended) return
    if (!buffer) {
      this.pending[bank] = { cue, time: performance.now() }
      return
    }
    const now = ctx.currentTime
    const minTime = cue === 'coin' && combo > 48 ? 0.066 : interval
    if (now - (this.times[cue] ?? -10) < minTime) return
    this.times[cue] = now
    const gain = ctx.createGain(),
      source = ctx.createBufferSource()
    source.buffer = buffer
    const rate =
      cue === 'coin' ? 1 + Math.min(0.49, combo * 0.017) + (combo % 4) * 0.027 : cue === 'boost' ? 1.36 : 1
    source.playbackRate.value = rate
    const level = cue === 'coin' && combo > 48 ? volume * 0.72 : volume
    gain.gain.setValueAtTime(level, now)
    gain.gain.setValueAtTime(level, now + (length / rate) * 0.74)
    gain.gain.linearRampToValueAtTime(0, now + length / rate)
    gain.connect(this.effects)
    source.connect(gain)
    source.start(now, offset, length)
  }
  update(r: Race) {
    if (!this.context) return
    if (!this.active) {
      this.smooth(this.rumble?.gain, 0.96)
      this.smooth(this.hiss?.gain, 1.06)
      this.active = true
    }
    const throttle = clamp(r.boat.throttle, 0, 2.16)
    this.smooth(this.motor?.playbackRate, 0.621 + 0.406 * throttle + r.power * 0.29)
    this.smooth(this.water?.playbackRate, 0.74 + throttle * 0.36)
    this.smooth(this.hiss?.gain, r.boat.air ? 0.071 : 1.06 + 0.51 * Math.abs(r.boat.steer) + r.power * 0.44)
    this.smooth(this.bgm?.playbackRate, r.fever ? 1.077 : 1, 0.215)
    for (const e of r.events) if (e.type === 'sound') this.play(e.cue, r.combo)
  }
}
