import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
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
  const shot = (name) => page.screenshot({ path: out + name + '.png', scale: 'css' })
  await page.goto(url.toString(), { waitUntil: 'networkidle' })
  await page.locator('#loading').waitFor({ state: 'detached' })
  await page.evaluate(() => document.fonts.ready)
  assert.equal(await page.evaluate(() => !!window.tamagawa), false, 'Developer inspection exposed in release')
  assert(await page.locator('#sea').evaluate((c) => !!c.getContext('webgl2')))
  await shot('title')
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
    'clouds.jpg',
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
