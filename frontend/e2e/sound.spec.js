import { expect, test } from '@playwright/test'

/**
 * Records what the page asks the Web Audio API to do, so we can tell a real
 * recorded sample apart from the synthesised fallback: samples arrive as
 * AudioBufferSourceNodes with the duration of the file, the fallback builds
 * oscillators and reuses one 0.6 second noise buffer.
 */
const SPY = () => {
  window.__audio = { buffers: [], oscillators: 0 }
  const Ctor = window.AudioContext || window.webkitAudioContext
  if (!Ctor) return
  const realOsc = Ctor.prototype.createOscillator
  Ctor.prototype.createOscillator = function spyOsc(...args) {
    window.__audio.oscillators += 1
    return realOsc.apply(this, args)
  }
  const realSource = Ctor.prototype.createBufferSource
  Ctor.prototype.createBufferSource = function spySource(...args) {
    const node = realSource.apply(this, args)
    const realStart = node.start.bind(node)
    node.start = (...startArgs) => {
      if (node.buffer) {
        window.__audio.buffers.push(Number(node.buffer.duration.toFixed(3)))
      }
      return realStart(...startArgs)
    }
    return node
  }
}

async function sit(page, cards = '4') {
  await page.goto('/')
  await page.getByLabel('Your name').fill('Ann')
  await page.getByRole('button', { name: 'Create a table' }).click()
  await page.getByRole('heading', { name: /^Table / }).waitFor()
  for (let i = 0; i < 2; i += 1) {
    await page.getByRole('group', { name: 'Add a bot player' })
      .getByRole('button', { name: 'hard' }).click()
  }
  await page.getByLabel('Round pattern').selectOption('down')
  await page.getByLabel('Cards in the first round').fill(cards)
  await page.getByLabel('Bot thinking time').fill('0.2')
  await page.getByRole('button', { name: 'Deal the first round' }).click()
}

test('every sound file loads', async ({ page }) => {
  const seen = new Map()
  page.on('response', (res) => {
    if (res.url().includes('/sounds/')) seen.set(res.url().split('/').pop(), res.status())
  })
  await page.addInitScript(SPY)
  await sit(page)
  await expect(page.getByRole('heading', { name: 'Your bid' })).toBeVisible()
  await page.waitForTimeout(1500)

  expect(seen.size, 'no audio was requested at all').toBeGreaterThan(10)
  for (const [file, status] of seen) {
    expect(status, `${file} failed to load`).toBe(200)
  }
  // The card sounds, the bid cue and the jingles are all there.
  const names = [...seen.keys()].join(' ')
  for (const expected of ['card-place-1.mp3', 'card-deal-1.mp3', 'card-shuffle.mp3',
    'bid.mp3', 'trick-win.mp3', 'fanfare.mp3']) {
    expect(names, `${expected} was never requested`).toContain(expected)
  }
})

test('playing a card plays a recorded sample, not the fallback', async ({ page }) => {
  await page.addInitScript(SPY)
  await sit(page)
  await expect(page.getByRole('heading', { name: 'Your bid' })).toBeVisible()
  await page.waitForTimeout(1800)          // let the samples decode

  await page.evaluate(() => { window.__audio.buffers = []; window.__audio.oscillators = 0 })
  await page.getByRole('button', { name: /^Bid \d+ tricks?$/ }).first().click()
  await expect(page.locator('.hand-slot.is-playable').first()).toBeVisible({ timeout: 20_000 })
  await page.locator('.hand-slot.is-playable').first().click()
  await page.waitForTimeout(900)

  const audio = await page.evaluate(() => window.__audio)
  expect(audio.buffers.length, 'no audio buffer was played').toBeGreaterThan(0)
  // 0.6s exactly is the synthesised noise buffer; real samples are anything else.
  const samples = audio.buffers.filter((d) => d !== 0.6)
  expect(samples.length, `only fallback audio played: ${JSON.stringify(audio.buffers)}`)
    .toBeGreaterThan(0)
  expect(audio.oscillators, 'the synthesised fallback was used').toBe(0)
})

test('muting stops the sound and unmuting brings it back', async ({ page }) => {
  await page.addInitScript(SPY)
  await sit(page)
  await expect(page.getByRole('heading', { name: 'Your bid' })).toBeVisible()
  await page.waitForTimeout(1800)

  await page.getByRole('button', { name: 'Mute sound' }).click()
  await page.evaluate(() => { window.__audio.buffers = [] })
  await page.getByRole('button', { name: /^Bid \d+ tricks?$/ }).first().click()
  await page.waitForTimeout(500)
  expect(await page.evaluate(() => window.__audio.buffers.length),
    'muted audio still played').toBe(0)

  await page.getByRole('button', { name: 'Unmute sound' }).click()
  await expect(page.locator('.hand-slot.is-playable').first()).toBeVisible({ timeout: 20_000 })
  await page.locator('.hand-slot.is-playable').first().click()
  await page.waitForTimeout(700)
  expect(await page.evaluate(() => window.__audio.buffers.length),
    'unmuting did not restore sound').toBeGreaterThan(0)
})

test('the synthesised fallback covers for missing audio files', async ({ page }) => {
  // If the samples never arrive, the table should still make a noise.
  await page.route('**/sounds/*.mp3', (route) => route.abort())
  await page.addInitScript(SPY)
  await sit(page)
  await expect(page.getByRole('heading', { name: 'Your bid' })).toBeVisible()
  await page.waitForTimeout(1200)

  await page.evaluate(() => { window.__audio.oscillators = 0 })
  await page.getByRole('button', { name: /^Bid \d+ tricks?$/ }).first().click()
  await expect(page.locator('.hand-slot.is-playable').first()).toBeVisible({ timeout: 20_000 })
  await page.locator('.hand-slot.is-playable').first().click()
  await page.waitForTimeout(700)

  const audio = await page.evaluate(() => window.__audio)
  expect(audio.oscillators, 'no fallback audio when the files are unreachable')
    .toBeGreaterThan(0)
})
