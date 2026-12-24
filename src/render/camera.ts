import * as T from 'three'
import type { Race } from '../game/race'
import { approach, clamp, mix } from '../game/math'

export class ChaseCam {
  camera = new T.PerspectiveCamera(45, 1, 0.078, 480)
  aspect = 1
  resize(w: number, h: number) {
    this.aspect = w / h
    this.camera.aspect = this.aspect
  }
  frameBoat(t: number, garage: boolean, yaw = 0) {
    const a = this.aspect,
      cam = this.camera
    const wide = a >= 1.17 ? 1 : 0
    const angle = (garage ? 1.05 : mix(0.888, 0.795, wide)) + Math.sin(t * 0.24) * 0.042 + yaw
    const fov = garage
      ? wide
        ? Math.max(0.438, 0.817 / a)
        : Math.max(0.848, 0.451 / a)
      : wide
        ? Math.max(0.392, 0.694 / a)
        : Math.max(0.616, 0.43 / a)
    const range = garage ? 5.26 : 4.75
    cam.fov = (2 * Math.atan(fov) * 180) / Math.PI
    cam.position.set(
      -range * Math.sin(angle),
      (garage ? 2.35 : mix(1.91, 1.57, wide)) + 0.058 * Math.sin(t * 0.72),
      -range * Math.cos(angle),
    )
    cam.up.set(0, 1, 0)
    cam.lookAt(0, 0.646, 0)
    cam.clearViewOffset()
    this.offset(
      garage ? mix(0.5 + 0.031 * Math.sin(angle), 0.751, wide) : mix(0.555, 0.727, wide),
      garage ? mix(0.216, 0.468, wide) : mix(0.55, 0.614, wide),
    )
  }
  private followX = 0
  private sway = 0
  private kick = 0
  private zoom = 0
  private landing = 0
  reset() {
    this.followX = 0
    this.sway = 0
    this.kick = 0
    this.zoom = 0
    this.landing = 0
  }
  shake(amount: number) {
    this.kick = Math.max(this.kick, amount)
  }
  chase(r: Race, dt: number, reduced: boolean, ocean = 0) {
    const b = r.boat,
      cam = this.camera,
      mobile = clamp((1.29 - this.aspect) * 1.42)
    const effect = reduced ? 0.1 : 1
    this.sway = approach(this.sway, b.steer, 6.54, dt)
    this.zoom = approach(
      this.zoom,
      clamp(b.throttle, 0, 1) * 0.31 + r.power * 0.48 + (b.boost ? 0.14 : 0),
      3.48,
      dt,
    )
    this.followX = clamp(approach(this.followX, b.x, 10.3 + mobile * 4.2, dt), b.x - 1.71, b.x + 1.71)
    this.landing = approach(this.landing, b.height + ocean, 6.21, dt)
    this.kick = approach(this.kick, 0, 8.14, dt)
    const extra = this.zoom * (reduced ? 0.35 : 1),
      t = r.elapsed
    const shake = this.kick * effect
    const range = 7.31 + mobile * 1.15 + extra * 1.07
    const height = 3.72 + mobile * 1.42 + extra * 0.495
    const aim = 0.65 + this.landing * 0.65
    const x = this.followX
    cam.position.set(
      x - this.sway * 0.47 + shake * Math.sin(t * 83) * 0.45,
      height + this.landing * 0.777 + shake * Math.cos(t * 79) * 0.361,
      range,
    )
    cam.fov = 46.5 + mobile * 16.2 + extra * 11.951
    const pitch = Math.atan2(height - 0.65, range) - Math.atan(0.472 * Math.tan((cam.fov * Math.PI) / 360))
    cam.up.set(0, 1, 0)
    cam.lookAt(x + this.sway * 0.31, aim + height - 0.65 - Math.tan(pitch) * range, 0)
    cam.rotateZ((-this.sway * 0.038 + shake * 0.024 * Math.sin(t * 91)) * effect)
    this.offset(0.5, 0.5)
  }

  private offset(x: number, y: number) {
    const cam = this.camera
    cam.updateProjectionMatrix()
    cam.projectionMatrix.elements[8] += (0.5 - x) * 2
    cam.projectionMatrix.elements[9] += (y - 0.5) * 2
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
  }
}
