import * as T from 'three'
import { orbitalLeg } from './orbits'
import type { Race } from '../game/race'
import { SURGE } from '../game/balance'
import { approach, clamp, mix, smooth } from '../game/math'

export const views = {
  hull: { height: 0.51, center: 0.043, yaw: 2.396, range: 4.61, rise: 1.23, radius: 1.962, halfHeight: 1.53 },
  motor: { height: 0.43, center: 1.36, yaw: 2.786, range: 1.78, rise: 0.58, radius: 0.562, halfHeight: 0.76 },
  driver: {
    height: 0.847,
    center: 0.138,
    yaw: 1.093,
    range: 1.94,
    rise: 0.286,
    radius: 0.522,
    halfHeight: 0.731,
  },
}
export type Detail = keyof typeof views
/** Lens shifts keep the optical axis horizontal during steering. */
export class ChaseCam {
  camera = new T.PerspectiveCamera(53, 1, 0.085, 2800)
  private aspect = 1
  private elevation = 0
  resize(w: number, h: number) {
    this.camera.aspect = this.aspect = w / h
  }
  frameBoat(_t: number, garage: boolean, yaw = 0) {
    const a = this.aspect,
      wide = a >= 1.17
    const angle = (garage ? 1.16 : 2.446) + yaw
    const cam = this.camera
    const f = wide ? Math.max(0.36, 0.715 / a) : Math.max(0.57, 0.446 / a)
    const range = garage ? 4.65 : 3.89
    cam.fov = (2 * Math.atan(f) * 180) / Math.PI
    cam.position.set(-range * Math.sin(angle), garage ? 1.94 : 1.238, -range * Math.cos(angle))
    cam.lookAt(0, 0.52, 0)
    this.offset(
      wide ? (garage ? 0.731 : 0.666) : garage ? 0.5 : 0.437,
      garage ? (wide ? 0.47 : 0.218) : wide ? 0.575 : 0.53,
    )
  }
  // Manual inspection of the actual upgraded meshes, separate from the
  // race rig. Keep the motor above the mounting bracket while orbiting it.
  inspect(detail: Detail, yaw: number) {
    const cam = this.camera
    const v = views[detail]
    const angle = v.yaw + yaw
    const distance = Math.hypot(v.range, v.rise)
    const field = Math.max(v.radius / this.aspect, v.halfHeight)
    cam.position.set(-v.range * Math.sin(angle), v.height + v.rise, v.center - v.range * Math.cos(angle))
    cam.lookAt(0, v.height, v.center)
    cam.fov = (2 * Math.atan(field / distance) * 180) / Math.PI
    this.offset(0.5, this.aspect > 1.17 ? 0.473 : 0.455)
  }
  reset() {
    this.elevation = 0
    this.camera.far = 2800
  }
  chase(r: Race, dt: number, ocean: number, drop = 0) {
    const cam = this.camera
    // Include the tower beyond Shiba on the approach to Tokyo Bay. Keep
    // the shorter depth range everywhere else, including the garage.
    cam.far = r.place.stage.id === 'rainbow' || r.place.next.id === 'rainbow' ? 4650 : 2800
    const wide = clamp((this.aspect - 0.72) / 0.7)
    // Preserve the 2.12 m / 5.8 m camera from the approved chase shot.
    // The rig rises gently on fast craft so the passing side stays visible.
    const fast = clamp((r.boat.speed - 26) / 63)
    this.elevation = approach(this.elevation, r.boat.height + ocean, 12, dt)
    const distance = 5.8 + 0.89 * fast + 0.46 * wide
    const falling = Math.sin(Math.PI * drop)
    const height = 2.12 + 0.56 * fast + 0.18 * wide + 0.66 * falling
    cam.position.set(r.boat.x, height + this.elevation * 0.95, distance)
    cam.rotation.set(-(0.157 + 0.03 * fast + 0.036 * wide + 0.118 * falling), 0, 0)
    const space = orbitalLeg(r.place)
    cam.fov =
      mix(53, 46 + 7 * space, wide) +
      fast * 2.5 +
      7 * clamp((r.boat.speed - 30) / 150) +
      // The course no longer passes any faster, but the lens keeps widening with the speedometer.
      6 * Math.min(1.7, r.haste) +
      9 * r.rush +
      5 * smooth(Math.min(r.boat.surge, SURGE.seconds - r.boat.surge) * 2.5) * Number(r.boat.surge > 0)
    this.offset(0.5, 0.5 + space * (0.084 + 0.013 * wide))
  }
  // Recompose a single frozen finish frame into the unobscured part of
  // the same framebuffer. Keep the driver's pose, world position and lens
  // axis, and change both pixel scales together so the boat stays in proportion.
  finish(width: number, height: number) {
    const camera = this.camera
    const p = camera.projectionMatrix.elements
    const scale = height < 1 ? Math.min(1, 1.14 * height) : 1
    p[0] *= scale
    p[5] *= scale
    p[8] += 1 - width
    p[9] = (1 + p[9]) * height - 1
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  }
  private offset(x: number, y: number) {
    const cam = this.camera
    cam.updateProjectionMatrix()
    cam.projectionMatrix.elements[8] += (0.5 - x) * 2
    cam.projectionMatrix.elements[9] += (y - 0.5) * 2
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
  }
}
