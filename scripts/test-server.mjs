import { chromium, webkit } from 'playwright'
import { createServer, preview } from 'vite'

export const apple = process.env.PW_BROWSER === 'webkit'

// Isolate the test from edits in the main checkout and from the player's saves.
// Hosting the distribution below a path also catches broken absolute asset URLs.
export async function openGame(release = false) {
  const host = '127.0.0.1'
  let server, browser
  async function close() {
    await browser?.close()
    await server?.close()
  }
  try {
    if (release) {
      server = await preview({ base: '/test/boats/', preview: { host, port: 5214 }, logLevel: 'error' })
    } else if (!process.env.GAME_URL) {
      server = await createServer({
        server: { host, port: 5210, hmr: false, watch: null },
        logLevel: 'error',
      })
      await server.listen()
    }
    const url = new URL(server?.resolvedUrls.local[0] ?? process.env.GAME_URL)
    url.searchParams.set('inspect', '')
    const options = { headless: true }
    if (process.env.PW_PATH) options.executablePath = process.env.PW_PATH
    else if (!apple && process.env.PW_BROWSER !== 'chromium') options.channel = 'chrome'
    browser = await (apple ? webkit : chromium).launch(options)
    return { browser, url, close }
  } catch (error) {
    await close()
    throw error
  }
}
