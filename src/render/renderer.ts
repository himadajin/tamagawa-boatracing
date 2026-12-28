import * as T from 'three'
import type { Levels } from '../game/balance'
import type { Settings } from '../game/save'
import type { Race } from '../game/race'
import { approach, clamp } from '../game/math'
import { crestDistance, locate, swellHeight } from '../game/stages'
import { coarseView, PLAYER, PROXY } from './visibility'
import type { GearId } from '../game/gear'
import { buildPlayer, rivalGeometry } from './boat'
import { ChaseCam, type Detail, views } from './camera'
import { AsteroidField } from './asteroids'
import { Exhaust } from './exhaust'
import { Stardust } from './stardust'
import { Spindrift } from './spindrift'
import { disposeModel } from './geometry'
import { Traffic } from './objects'
import { Wreckage } from './wreckage'
import { Spray } from './particles'
import { Scenery } from './scenery'

import { FrameBudget, resolution } from './resolution'
import { WaterWorld } from './water'

export class GameRenderer {
  private renderer: T.WebGLRenderer
  private scene = new T.Scene()
  private world: WaterWorld
  private view = new ChaseCam()
  private marker = new T.Vector3()
  project = (x: number, y: number, z: number) => {
    const camera = this.view.camera
    const p = this.marker.setFromMatrixPosition(this.hero.head.matrixWorld)
    p.y += 0.192
    const helmet = p.project(camera).y
    const bow = p.set(0, 0.494, -1.642).applyMatrix4(this.hero.root.matrixWorld).project(camera).y
    const clearance = 0.5 - 0.5 * Math.max(bow, helmet)
    p.set(x, y + this.world.field.height(x, z), z).project(camera)
    return { x: 0.5 + 0.5 * p.x, y: 0.5 - 0.5 * p.y, clearance }
  }
  private imprint = new T.Mesh(
    rivalGeometry(0),
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
  )
  private hero: ReturnType<typeof buildPlayer>

  private prepared = new WeakSet<T.Material>()
  private shaders: T.Mesh[] = []
  private course = new Scenery((group) => {
    group.traverse((obj) => {
      if (obj instanceof T.Mesh && !Array.isArray(obj.material) && !this.prepared.has(obj.material)) {
        this.prepared.add(obj.material)
        this.shaders.push(obj)
      }
    })
  })
  private traffic = new Traffic((mesh) => this.shaders.push(mesh))
  private effects = new Spray()
  private wreckage = new Wreckage()
  private spray = new Spindrift()
  private rocks = new AsteroidField()
  private jets = new Exhaust()
  private dust = new Stardust()
  private budget = new FrameBudget()
  private low = false
  private phase = 0
  resultView?: { width: number; height: number }
  private compiled = false

  private garageYaw = 0
  private detail: Detail | null = null
  private roll = 0
  private pitch = 0
  private brace = 0
  private home = locate(0)
  private lastRun: Race | null = null
  readonly ready: Promise<unknown>

  constructor(
    canvas: HTMLCanvasElement,
    levels: Levels,
    gear: GearId | null,
    public settings: Settings,
  ) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
    })
    this.renderer.shadowMap.type = T.PCFShadowMap
    // Keep one program layout across quality switches. Disabling the shadow
    // define forces a second compile of every ship and shore material, often
    // deferred until the first light probe refresh at the river.
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.info.autoReset = false
    this.world = new WaterWorld(this.scene, this.renderer, settings.quality === 'high')
    this.ready = Promise.all([this.world.ready, this.course.ready])

    this.hero = buildPlayer(levels, gear)
    if (settings.quality !== 'low')
      this.traffic.prepareFleet(
        // Rivals carry no extra equipment.
        !gear && Object.values(levels).every((level) => level < 10) ? this.hero : undefined,
      )
    this.prepareHero()
    this.scene.add(this.course.root, this.traffic.root, this.effects.root, this.spray.points)
    this.scene.add(this.wreckage.root)
    this.scene.add(this.rocks.root, this.jets.mesh, this.dust.root)
    this.shaders.push(this.rocks.meshes[0], this.jets.mesh, ...this.dust.meshes)
    this.view.camera.layers.enable(1)
    this.view.camera.layers.enable(PLAYER)
    this.resize()
  }

  // Three.js recreates its internal resource caches after a WebGL reset. Detach the
  // old disposal handlers while the old context is still lost, before they can
  // delete stale buffers during a later tile swap or garage evolution in WebKit.
  releaseContext() {
    this.traffic.releaseContext()
    this.compiled = false
    this.shaders.length = 0
    this.prepared = new WeakSet()
    this.scene.traverse((object) => {
      if (object instanceof T.InstancedMesh) object.dispose()
      if (object instanceof T.Mesh || object instanceof T.Points || object instanceof T.Line) {
        object.geometry.dispose()
        const materials = Array.isArray(object.material) ? object.material : [object.material]
        for (const m of materials) {
          if (m.map instanceof T.Texture) m.map.dispose()
        }
      }
    })
    this.world.releaseContext()
  }

  private prepareHero() {
    this.hero.root.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      o.layers.disable(0)
      o.layers.enable(PLAYER)
      if (o.material.vertexColors) {
        o.castShadow = true
        o.receiveShadow = true
      }
    })
    this.imprint.layers.set(PROXY)
    this.imprint.castShadow = true
    this.hero.root.add(this.imprint)
    this.scene.add(this.hero.root)
  }
  rebuild(levels: Levels, gear: GearId | null) {
    this.imprint.removeFromParent()
    disposeModel(this.hero.root)
    this.hero = buildPlayer(levels, gear)
    this.prepareHero()
  }
  focus(detail: Detail | null) {
    this.detail = detail
    this.garageYaw = 0
  }
  rotate(dx: number) {
    this.garageYaw += (dx * 4.561) / Math.min(innerWidth, innerHeight)
    if (this.detail === 'motor')
      this.garageYaw = clamp(this.garageYaw, 1.21 - views.motor.yaw, 5.07 - views.motor.yaw)
  }

  resize() {
    const w = innerWidth,
      h = innerHeight
    const quality = this.settings.quality
    if (quality !== 'auto') this.budget.reset()
    const { low, ratio } = resolution(quality, w, h, devicePixelRatio, this.budget.scale)
    if (!low) this.traffic.prepareFleet()
    this.low = low
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(w, h, false)
    this.view.resize(w, h)
    coarseView(this.view.camera, this.low)
    this.world.resize(
      Math.floor(w * ratio),
      Math.floor(h * ratio),
      this.low ? 'low' : quality === 'high' ? 'high' : 'medium',
    )
    this.effects.resize(h * ratio)
  }

  draw(dt: number, run: Race | null, garage: boolean, animate = true, frameInterval = dt) {
    if (run && animate && this.settings.quality === 'auto' && this.budget.sample(frameInterval)) this.resize()
    this.renderer.info.reset()
    const { root, rider, head, leg, prop } = this.hero
    const reduced = this.settings.reduced
    if (animate) this.phase += dt
    const t = this.phase
    if (this.lastRun !== run) {
      this.view.reset()
      this.roll = this.pitch = this.brace = 0
      this.effects.reset()
      this.wreckage.reset()
      this.lastRun = run
      if (!run) {
        const scaled = this.budget.scale < 1
        this.budget.reset()
        if (scaled) this.resize()
      }
      this.garageYaw = 0
    }

    this.traffic.root.visible = this.effects.root.visible = this.wreckage.root.visible = !!run
    if (!run) {
      // During the opening animation there is budget between 30 Hz title frames.
      this.course.prepareStart()
      this.course.home(this.low, reduced ? 0 : t)
      const sway = reduced ? 0.1 : 1
      root.position.set(0, 0.017 + 0.022 * Math.sin(t * 2) * sway, 0)
      root.rotation.set(0.016 * Math.sin(t * 1.119) * sway, 0, 0.023 * Math.sin(t * 1.87) * sway)
      rider.rotation.set(-0.081 + 0.032 * Math.sin(t * 2.2) * sway, 0.022, 0.015 * Math.cos(t * 1.27) * sway)
      head.rotation.set(
        -0.02 + 0.047 * Math.cos(t * 1.737) * sway,
        0.254 + 0.22 * Math.cos(t * 0.817) * sway,
        0,
      )
      if (!garage) this.garageYaw = 0
      prop.rotation.z = 0.687
      leg.rotation.y = 0
      if (this.detail) this.view.inspect(this.detail, this.garageYaw)
      else this.view.frameBoat(reduced ? 0 : t, garage, this.garageYaw)
      this.world.update(this.home, t, 0, null, reduced)
    } else {
      this.world.update(run.place, t, run.flow, run, reduced)
      const b = run.boat
      const clock = run.elapsed
      const tilt = clamp(b.vx / 13, -1, 1)
      const speed = clamp(b.throttle)
      // Rotate the actual shaft in slipstream and on take-off. Integrate
      // phase so acceleration never changes the previous blade angle.
      prop.rotation.z = (prop.rotation.z + dt * (13 + speed * 276)) % (2 * Math.PI)
      leg.rotation.y = approach(leg.rotation.y, -0.156 * b.steer, 17, dt)
      const crest = crestDistance(run.place)
      const ocean = swellHeight(crest, 0, b.x)
      const sea = this.world.field
      const bob = clamp(run.place.stage.wave * 0.59 + 0.14) * speed * sea.afloat(0)
      this.course.update(run.flow, run.place, clock, this.low, sea.drop.lower, sea.transit)
      const water = sea.height(b.x, 0, true) - sea.drop.water(0)
      const heel = sea.height(b.x + 0.58, 0, true) - sea.height(b.x - 0.58, 0, true)
      const trim = (sea.height(b.x, -0.94, true) - sea.height(b.x, 1.01, true)) * 0.5
      const contact = clamp(1 - b.height * 1.3)
      this.roll = approach(this.roll, clamp(heel, -0.19, 0.19) * contact, 13, dt)
      this.pitch = approach(this.pitch, clamp(trim, -0.195, 0.195) * contact, 14, dt)
      if (run.events.some((e) => e.type === 'bump')) this.brace = 1
      this.brace = approach(this.brace, 0, 7.1, dt)
      root.position.set(
        b.x,
        0.008 + 0.013 * bob * Math.sin(clock * 7.41) + b.height + ocean + (water - ocean) * contact,
        0,
      )
      root.rotation.set(
        0.051 * speed + b.pitch + this.pitch + Math.sin(clock * 5.6) * 0.012 * bob,
        -tilt * 0.317,
        -tilt * 0.196 + this.roll + 0.015 * bob * Math.sin(clock * 7.41),
      )
      const brace = clamp(-b.pitch * 3.8 + this.brace)
      rider.rotation.set(
        -0.078 - 0.14 * speed - 0.093 * brace + 0.012 * Math.sin(clock * 8),
        -tilt * 0.16,
        -tilt * 0.29,
      )
      head.rotation.set(0.096 + 0.076 * brace, -tilt * 0.22, tilt * 0.18)
      this.view.chase(run, dt, ocean, sea.drop.progress)
      if (this.resultView) this.view.finish(this.resultView.width, this.resultView.height)
      this.traffic.update(run, this.low, sea, this.view.camera, this.renderer.domElement.height, reduced)
      for (const e of run.events) {
        if (e.type === 'burst' && e.source && e.effect !== 'foam')
          this.wreckage.burst(e.source, e.x, e.z, run.boat.speed, this.low, e.id)
        if (e.type === 'burst')
          this.effects.burst(
            e.effect,
            e.x,
            e.z,
            e.y,
            this.low ? Math.ceil(e.count * 0.65) : e.count,
            sea.afloat(e.z) < 0.5,
            e.source,
          )
      }

      this.wreckage.update(dt, run, sea)
      this.effects.update(dt, run, this.world.sunlight, this.world.intensity)
    }
    this.hero.pose(run?.boat.steer ?? 0, run?.boat.throttle ?? 0)
    this.spray.points.visible = !!run
    if (!run) this.rocks.root.visible = this.jets.mesh.visible = this.dust.root.visible = false
    else {
      const { width, height } = this.renderer.domElement
      this.rocks.update(run, this.view.camera, height, this.low, this.world.field)
      this.jets.update(run, this.world.field)
      this.dust.update(
        run,
        this.view.camera,
        width,
        height,
        this.low,
        reduced,
        this.world.field,
        this.world.sunlight,
        this.world.sunDirection,
      )
    }
    if (run)
      this.spray.update(
        run,
        this.view.camera,
        this.renderer.domElement.height,
        this.world.sunlight,
        this.world.sunDirection,
        this.world.intensity,
        this.low,
        this.world.field,
      )
    this.renderer.shadowMap.needsUpdate = true
    this.world.render(
      this.renderer,
      this.scene,
      this.view.camera,
      this.resultView ? 1 : this.low ? 3 : run && this.settings.quality === 'auto' ? 2 : 1,
    )
    if (!run && !this.compiled && this.phase > 0.088) {
      this.compiled = true
      this.traffic.prepareStart()
      // Compile the racing materials while the title is visible, without blocking input.
      this.world.precompile(this.renderer, this.scene, this.scene, this.view.camera)
      this.shaders.length = 0
    } else if (this.shaders.length) {
      const next = this.shaders.shift()!
      this.world.precompile(this.renderer, next, this.scene, this.view.camera)
    }
  }
  settleQuality() {
    return this.world.settleQuality()
  }
  diagnostics() {
    const r = this.renderer.info
    return {
      calls: r.render.calls,
      triangles: r.render.triangles,
      textures: r.memory.textures,
      geo: r.memory.geometries,
      programs: r.programs?.length,
      scale: this.renderer.getPixelRatio(),
    }
  }
}
