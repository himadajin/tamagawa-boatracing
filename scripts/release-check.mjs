import { strict as assert } from 'node:assert'
import { mkdir, writeFile } from 'node:fs/promises'
import { openGame, apple } from './test-server.mjs'

const { browser, url, close } = await openGame(true)
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  })
  const failures = []
  const resources = new Set()
  const out = 'output/playwright/release-' + (apple ? 'webkit-' : 'chrome-')
  await mkdir('output/playwright', { recursive: true })
  page.setDefaultTimeout(15000)
  page.on('pageerror', (error) => failures.push(error.message))
  page.on('console', (m) => {
    if (m.type() === 'error') failures.push(m.text())
  })
  page.on('response', (response) => {
    const asset = new URL(response.url())
    if (!asset.protocol.startsWith('http')) return
    if (asset.origin !== url.origin || !asset.pathname.startsWith(url.pathname) || response.status() >= 400)
      failures.push(response.status() + ' ' + asset.pathname)
    resources.add(asset.pathname.slice(url.pathname.length))
  })
  page.on('requestfailed', (request) => failures.push(request.failure()?.errorText + ' ' + request.url()))
  const button = (name) => page.getByRole('button', { name, exact: true })
  const shot = (name) => page.screenshot({ path: out + name + '.png', scale: 'css', animations: 'disabled' })
  await page.addInitScript(() => {
    let appeared = false
    const watcher = new MutationObserver(() => {
      if (document.querySelector('#loading')) appeared = true
      else if (appeared) {
        watcher.disconnect()
        requestAnimationFrame(() => requestAnimationFrame(() => performance.mark('title-presented')))
      }
    })
    watcher.observe(document, { childList: true, subtree: true })
  })
  await page.goto(url.toString(), { waitUntil: 'networkidle' })
  await page.locator('#loading').waitFor({ state: 'detached' })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForFunction(() => performance.getEntriesByName('title-presented').length)
  const boot = await page.evaluate(() => {
    const resources = performance
      .getEntriesByType('resource')
      .filter((e) => e.name.startsWith(location.origin))
    const files = resources.map((e) => ({ file: new URL(e.name).pathname, bytes: e.encodedBodySize }))
    const jp = [...document.fonts].some(
      (face) => face.family.includes('Tamagawa UI JP') && face.status === 'loaded',
    )
    return {
      titleMs: Math.round(performance.getEntriesByName('title-presented')[0].startTime),
      localBodyBytes: files.reduce((n, f) => n + (f.bytes || 0), 0),
      japanese: jp && document.fonts.check('600 16px "Tamagawa UI JP"', '出走する 多摩川 競艇 選手'),
      files,
    }
  })
  assert(boot.japanese, 'The Japanese interface font was not applied')
  assert.equal(boot.files.filter((f) => /tamagawa-jp.*\.woff2$/.test(f.file)).length, 1)
  console.log('Title in ms, same-origin resource bytes', boot.titleMs, boot.localBodyBytes)
  await mkdir('output/performance', { recursive: true })
  await writeFile(
    'output/performance/boot-' + (apple ? 'webkit' : 'chrome') + '.json',
    JSON.stringify(boot, null, 2),
  )
  assert.equal(await page.evaluate(() => !!window.tamagawa), false, 'Developer inspection exposed in release')
  assert(await page.locator('#sea').evaluate((c) => !!c.getContext('webgl2')))
  // Do not compete with the boot sequence for files only used in orbit.
  assert(resources.has('terrain/fuchu.bin'))
  assert(!resources.has('surfaces/saturn.bin'))
  assert(!resources.has('surfaces/bsc5p.bin'))
  assert(resources.has('stratus-compact.webp'))
  assert(![...resources].some((path) => /stratus\.webp|\b(earth|lights|weather)(-compact)?\.webp/.test(path)))
  await shot('title')
  await button('設定').tap()
  const creditsURL = await page.locator('.credits').evaluate((el) => el.href)
  assert.equal(creditsURL, new URL('./licenses/environment.txt', url).href)
  const credits = await page.request.get(creditsURL)
  assert(credits.ok())
  const text = await credits.text()
  for (const provider of ['NASA', 'USGS', 'Solar System Scope', 'Poly Haven', 'CC BY 4.0'])
    assert(text.includes(provider) || (provider === 'USGS' && text.includes('Geological Survey')), provider)
  const heights = await page.request.get(new URL('./terrain/fuchu.bin', url).href)
  assert(heights.ok())
  assert.equal((await heights.body()).length, 573 * 101 * 2)
  const sky = await page.request.get(new URL('./surfaces/bsc5p.bin', url).href)
  assert(sky.ok())
  assert.equal((await sky.body()).length, 9096 * 6)
  const rings = await page.request.get(new URL('./surfaces/saturn.bin', url).href)
  assert(rings.ok())
  assert.equal((await rings.body()).length, 2048)
  const names = [
    'stratus',
    'stratus-compact',
    ...['earth', 'lights', 'weather'].flatMap((k) => ['surfaces/' + k, 'surfaces/' + k + '-compact']),
    ...['rock_face_03', 'concrete_wall_009', 'worn_plaster_wall'].flatMap((k) => [
      'surfaces/' + k + '_diff',
      'surfaces/' + k + '_nor_gl',
    ]),
  ]
  for (const name of names) {
    const resource = await page.request.get(new URL('./' + name + '.webp', url).href)
    assert(resource.ok(), name)
    assert.match(resource.headers()['content-type'], /^image\/webp/, name)
    assert.equal((await resource.body()).toString('ascii', 8, 12), 'WEBP', name)
  }
  await page.locator('[data-action="back"].launch').tap()
  await button('出走する').tap()
  await page.waitForTimeout(650)
  await shot('launch')
  await page.waitForTimeout(4300)
  await shot('race')
  await button('一時停止').tap()
  await button('賞金を受け取って帰還').tap()
  await page.locator('.prize').tap()
  await shot('result')
  await button('ガレージ').tap()
  const cash = await page.locator('[data-wallet]').innerText()
  assert.notEqual(cash, '0')
  await page.reload({ waitUntil: 'networkidle' })
  assert.equal(await page.locator('[data-wallet]').innerText(), cash)
  for (const file of ['three', 'decimal.js', 'barlow-condensed', 'noto-sans-jp', 'tamagawa-boatracing']) {
    const doc = await page.request.get(new URL('./licenses/' + file + '.txt', url).toString())
    assert(doc.ok())
    assert.match(await doc.text(), /Permission is hereby granted|SIL OPEN FONT LICENSE/i)
  }
  for (const file of [
    'stratus-compact.webp',
    'audio/summer.mp3',
    'audio/water.mp3',
    'audio/arcade.mp3',
    'audio/jackpot.mp3',
  ])
    assert(resources.has(file), file + ' missing from runtime requests')
  assert.deepEqual(failures, [])
  console.log('Subdirectory', url.pathname, 'loaded resources', resources.size)
  console.log('Passed: WebGL 2, bundled assets, developer controls excluded, local save and license files')
} finally {
  await close()
}
