import * as T from 'three'
export async function readSurface(url: string, scalar: boolean) {
  if (typeof createImageBitmap === 'function') {
    try {
      // Decode off the animation thread. A single channel is enough for
      // radiance and density, both of which are scalar data rather than RGB.
      const bitmap = await new T.ImageBitmapLoader()
        .setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none' })
        .loadAsync(url)
      const texture = new T.Texture(bitmap)
      texture.flipY = false
      if (scalar) texture.format = T.RedFormat
      texture.needsUpdate = true
      return texture
    } catch {
      /* Some WebKit revisions cannot decode WebP to an ImageBitmap. */
    }
  }
  return new T.TextureLoader().loadAsync(url)
}
export function retire(texture: T.Texture | null) {
  if (!texture) return
  texture.dispose()
  if (typeof ImageBitmap !== 'undefined' && texture.image instanceof ImageBitmap) texture.image.close()
}

/** Stagger first use of large samplers that will enter a future pass.
 * Setting a uniform only schedules its upload on the first visible draw.
 * Upload through Three so its texture binding cache remains consistent. */
export class TextureStream {
  private tasks: (() => void)[] = []
  constructor(private renderer: T.WebGLRenderer) {}
  private next = () => {
    this.tasks.shift()?.()
    if (this.tasks.length) requestAnimationFrame(this.next)
  }
  warm(texture: T.Texture, current: () => boolean) {
    return new Promise<void>((resolve, reject) => {
      this.tasks.push(() => {
        try {
          if (current() && !this.renderer.getContext().isContextLost()) this.renderer.initTexture(texture)
          resolve()
        } catch (error) {
          retire(texture)
          reject(error)
        }
      })
      if (this.tasks.length === 1) requestAnimationFrame(this.next)
    })
  }
}
