import { Group } from 'three'

/** Stage-length coordinates for fixed landmarks. Local +z points aft and the
 * driver passes -s when advance=s. Animators never change the simulation. */
export type Animate = (seconds: number, advance: number) => void
export class Region {
  readonly root = new Group()
  /** A through ship carries a long wake beyond the playable lane. */
  through?: Group
  readonly motion: Animate[] = []
  frame(t: number, s: number) {
    this.root.position.z = s
    for (const fn of this.motion) fn(t, s)
  }
}
