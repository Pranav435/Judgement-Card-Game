import { expect, test } from '@playwright/test'

const swReady = (page) => page.evaluate(
  () => navigator.serviceWorker.ready.then((r) => !!r.active))

test('ships an installable web app manifest', async ({ page }) => {
  await page.goto('/')
  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  expect(href).toBe('/manifest.webmanifest')

  const manifest = await (await page.request.get(href)).json()
  expect(manifest.name).toBe('Kachuful Judgement')
  expect(manifest.short_name.length).toBeLessThanOrEqual(12)   // fits under an icon
  expect(manifest.display).toBe('standalone')
  expect(manifest.start_url).toBe('/')
  expect(manifest.theme_color).toBeTruthy()
  expect(manifest.background_color).toBeTruthy()

  // Installability needs a 192 and a 512, and Android needs a maskable one or
  // it puts the whole square inside a circle.
  const sizes = manifest.icons.map((i) => i.sizes)
  expect(sizes).toContain('192x192')
  expect(sizes).toContain('512x512')
  expect(manifest.icons.some((i) => i.purpose === 'maskable')).toBe(true)

  for (const icon of manifest.icons) {
    const res = await page.request.get(icon.src)
    expect(res.status(), `${icon.src} is missing`).toBe(200)
    expect(res.headers()['content-type']).toContain('image/png')
  }
})

test('registers a service worker and precaches the app', async ({ page }) => {
  await page.goto('/')
  expect(await swReady(page)).toBe(true)

  const cached = await page.evaluate(async () => {
    const names = await caches.keys()
    const all = []
    for (const name of names) {
      const keys = await (await caches.open(name)).keys()
      all.push(...keys.map((r) => new URL(r.url).pathname))
    }
    return all
  })
  expect(cached.some((u) => u === '/index.html' || u === '/')).toBe(true)
  expect(cached.some((u) => u.endsWith('.js'))).toBe(true)
  expect(cached.some((u) => u.endsWith('.css'))).toBe(true)
  expect(cached.some((u) => u.startsWith('/sounds/'))).toBe(true)
  expect(cached.some((u) => u.startsWith('/icons/'))).toBe(true)
})

test('opens from cache with the network down and says it is offline', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.waitForTimeout(800)          // let the precache settle

  await context.setOffline(true)
  await page.reload()

  // The shell still loads - that is the whole point of installing it.
  await expect(page.getByRole('heading', { name: /Kachuful/ })).toBeVisible()
  // And it is honest about what it cannot do.
  await expect(page.locator('.net-banner')).toContainText('You are offline')
  await expect(page.locator('.home-offline')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Create a table' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Join with a code' })).toBeDisabled()

  await context.setOffline(false)
  await expect(page.locator('.net-banner')).toBeHidden({ timeout: 15_000 })
  await expect(page.getByRole('button', { name: 'Create a table' })).toBeEnabled()
})

test('warns when the device is online but the server is not answering', async ({ page }) => {
  // Block only the socket, so navigator.onLine stays true: a different problem
  // from being offline, and it deserves a different message.  Both transports
  // have to go - page.route never sees the WebSocket, only the polling fallback.
  await page.routeWebSocket('**/socket.io/**', (ws) => ws.close())
  await page.route('**/socket.io/**', (route) => route.abort())
  await page.goto('/')
  await expect(page.locator('.net-banner')).toContainText('Cannot reach the game server',
    { timeout: 25_000 })
  // Not the offline message - the device is fine, the server is not.
  await expect(page.locator('.net-banner')).not.toContainText('You are offline')
  await expect(page.locator('.home-offline')).toBeHidden()
})

// --------------------------------------------------------------- back button
async function seat(page, { bots = 2, cards = '3' } = {}) {
  await page.goto('/')
  await page.getByLabel('Your name').fill('Ann')
  await page.getByRole('button', { name: 'Create a table' }).click()
  await page.getByRole('heading', { name: /^Table / }).waitFor()
  for (let i = 0; i < bots; i += 1) {
    await page.getByRole('group', { name: 'Add a bot player' })
      .getByRole('button', { name: 'hard' }).click()
  }
  await page.getByLabel('Round pattern').selectOption('down')
  await page.getByLabel('Cards in the first round').fill(cards)
  await page.getByLabel('Bot thinking time').fill('0.2')
  // Back is only meaningful once the table owns a history entry; pressing it
  // in the frame before that would - correctly - just leave the app.
  await page.waitForFunction(() => window.history.state?.kachuful >= 1)
}

test('Back closes a dialog rather than leaving the table', async ({ page }) => {
  await seat(page)
  await page.getByRole('button', { name: 'How to play' }).click()
  await expect(page.getByRole('dialog', { name: /How to play/ })).toBeVisible()

  await page.goBack()
  await expect(page.getByRole('dialog', { name: /How to play/ })).toBeHidden()
  // Still at the table, not thrown back to the home screen.
  await expect(page.getByRole('heading', { name: /^Table / })).toBeVisible()
})

test('Back unwinds nested layers one at a time', async ({ page }) => {
  await seat(page)
  await page.getByRole('button', { name: 'Comfort and access settings' }).click()
  await expect(page.getByRole('dialog', { name: /Comfort & access/ })).toBeVisible()
  await page.getByRole('button', { name: 'Close dialog' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()

  // Closing with the button must have consumed its history entry too, so this
  // Back leaves the lobby instead of silently closing an already shut dialog.
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Kachuful Judgement' })).toBeVisible()
})

test('Back leaves the lobby and returns to the home screen', async ({ page }) => {
  await seat(page)
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Kachuful Judgement' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Create a table' })).toBeVisible()
})

test('Back mid-game asks before abandoning the hand', async ({ page }) => {
  await seat(page, { cards: '4' })
  await page.getByRole('button', { name: 'Deal the first round' }).click()
  await expect(page.getByRole('heading', { name: 'Your bid' })).toBeVisible()

  await page.goBack()
  const confirm = page.getByRole('dialog', { name: 'Leave this table?' })
  await expect(confirm).toBeVisible()

  // Staying keeps you in the game...
  await confirm.getByRole('button', { name: 'Stay' }).click()
  await expect(confirm).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Your bid' })).toBeVisible()

  // ...and Back still offers the way out rather than doing nothing.
  await page.goBack()
  await expect(confirm).toBeVisible()
  await confirm.getByRole('button', { name: 'Leave the game' }).click()
  await expect(page.getByRole('heading', { name: 'Kachuful Judgement' })).toBeVisible()
})

test('Back closes the scoreboard drawer', async ({ page }) => {
  await seat(page, { cards: '3' })
  await page.getByRole('button', { name: 'Deal the first round' }).click()
  await expect(page.getByRole('heading', { name: 'Your bid' })).toBeVisible()
  await page.getByRole('button', { name: 'Toggle the scoreboard' }).click()
  await expect(page.getByRole('complementary', { name: /Scores and history/ })).toBeVisible()

  await page.goBack()
  await expect(page.getByRole('complementary', { name: /Scores and history/ })).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Your bid' })).toBeVisible()
})

test('no two elements share an id while a dialog is open', async ({ page }) => {
  // A duplicate id silently breaks aria-labelledby: the dialog would announce
  // itself with whichever element the browser found first.
  await seat(page)
  await page.getByRole('button', { name: 'Comfort and access settings' }).click()
  await expect(page.getByRole('dialog', { name: 'Comfort & access' })).toBeVisible()

  const duplicates = await page.evaluate(() => {
    const seen = new Map()
    for (const el of document.querySelectorAll('[id]')) {
      seen.set(el.id, (seen.get(el.id) || 0) + 1)
    }
    return [...seen].filter(([, n]) => n > 1).map(([id]) => id)
  })
  expect(duplicates).toEqual([])
})
