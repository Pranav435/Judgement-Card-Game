import { expect, test } from '@playwright/test'
import fs from 'node:fs'
import http from 'node:http'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * A stand-in for the real deployment.
 *
 * Auto-update is the one behaviour that cannot be faked with `page.route`: the
 * browser fetches sw.js itself, outside any page, and byte-compares it against
 * the copy it already has. So this serves the actual build from disk over a
 * server whose bytes we control - flipping `deployed` appends a comment to
 * sw.js, which is exactly what a new build looks like to the browser - and
 * proxies /api and /socket.io through to the real game server so the app is
 * fully playable while we do it.
 */
const STATIC = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '../../backend/static')
const API = { host: '127.0.0.1', port: Number(process.env.API_PORT || 5001) }

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
}

function startServer(state) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost')
    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/socket.io')) {
      const upstream = http.request(
        { ...API, path: req.url, method: req.method, headers: req.headers },
        (up) => { res.writeHead(up.statusCode, up.headers); up.pipe(res) })
      upstream.on('error', () => { res.writeHead(502); res.end() })
      req.pipe(upstream)
      return
    }

    let file = path.join(STATIC, url.pathname === '/' ? 'index.html' : url.pathname)
    if (!file.startsWith(STATIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      file = path.join(STATIC, 'index.html')          // SPA fallback
    }
    let body = fs.readFileSync(file)
    if (url.pathname === '/sw.js' && state.deployed) {
      body = Buffer.concat([body, Buffer.from(`\n// deployed at ${state.deployed}\n`)])
    }
    res.writeHead(200, {
      'content-type': TYPES[path.extname(file)] || 'application/octet-stream',
      'cache-control': url.pathname === '/sw.js' || file.endsWith('index.html')
        ? 'no-cache' : 'public, max-age=60',
    })
    res.end(body)
  })

  // Socket.IO upgrades to a WebSocket: pipe the raw sockets through.
  server.on('upgrade', (req, socket, head) => {
    const upstream = net.connect(API.port, API.host, () => {
      upstream.write(`${req.method} ${req.url} HTTP/1.1\r\n`
        + Object.entries(req.headers).map(([k, v]) => `${k}: ${v}`).join('\r\n')
        + '\r\n\r\n')
      if (head?.length) upstream.write(head)
      socket.pipe(upstream).pipe(socket)
    })
    upstream.on('error', () => socket.destroy())
    socket.on('error', () => upstream.destroy())
  })

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }))
  })
}

let harness
let state

test.beforeEach(async () => {
  state = { deployed: null }
  harness = await startServer(state)
})

test.afterEach(async () => {
  // The proxied WebSocket keeps the server alive, so close() alone never
  // resolves - the open connections have to go first.
  harness.server.closeAllConnections?.()
  await new Promise((resolve) => {
    const done = setTimeout(resolve, 2000)
    harness.server.close(() => { clearTimeout(done); resolve() })
  })
})

const base = () => `http://127.0.0.1:${harness.port}`

/** Counts page loads across reloads, which is how we see the update land. */
const countLoads = (page) => page.addInitScript(() => {
  const n = Number(sessionStorage.getItem('__loads') || 0) + 1
  sessionStorage.setItem('__loads', String(n))
})

// Reload-safe: the very reload we are watching for destroys the execution
// context mid-call, which is a "keep polling", not a failure.
const loads = async (page) => {
  try {
    return await page.evaluate(() => Number(sessionStorage.getItem('__loads') || 0))
  } catch {
    return -1
  }
}

async function installed(page) {
  await page.evaluate(() => navigator.serviceWorker.ready)
  // The first load installs the worker but is not controlled by it; one reload
  // puts the page under the worker, which is the state a launched PWA is in.
  await page.reload()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, { timeout: 15_000 })
}

test('a deployment reaches an already-open app and installs itself', async ({ page }) => {
  await countLoads(page)
  await page.goto(base())
  await installed(page)
  const before = await loads(page)

  state.deployed = Date.now()          // ← the deploy

  // The app looks for a new build whenever it comes to the foreground; for an
  // installed PWA that is the moment somebody opens it.
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))

  await expect.poll(() => loads(page), { timeout: 30_000, intervals: [500] })
    .toBeGreaterThan(before)

  // It came back on its feet, not on an error page.
  await expect(page.getByRole('heading', { name: 'Kachuful Judgement' })).toBeVisible()
  expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
})

test('no deployment, no reload', async ({ page }) => {
  await countLoads(page)
  await page.goto(base())
  await installed(page)
  const before = await loads(page)

  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await page.waitForTimeout(4000)

  expect(await loads(page), 'the app reloaded itself for no reason').toBe(before)
})

test('an update waits rather than interrupting a hand in play', async ({ page }) => {
  await countLoads(page)
  await page.goto(base())
  await installed(page)

  // Sit down and deal.
  await page.getByLabel('Your name').fill('Ann')
  await page.getByRole('button', { name: 'Create a table' }).click()
  await page.getByRole('heading', { name: /^Table / }).waitFor()
  for (let i = 0; i < 2; i += 1) {
    await page.getByRole('group', { name: 'Add a bot player' })
      .getByRole('button', { name: 'hard' }).click()
  }
  await page.getByLabel('Round pattern').selectOption('down')
  await page.getByLabel('Cards in the first round').fill('5')
  await page.getByLabel('Bot thinking time').fill('0.2')
  await page.getByRole('button', { name: 'Deal the first round' }).click()
  await expect(page.getByRole('heading', { name: 'Your bid' })).toBeVisible()
  const before = await loads(page)

  state.deployed = Date.now()          // ← a deploy, mid-hand
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))

  // It tells the player, and waits.
  await expect(page.getByText('A new version is ready.')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('It will install when this game finishes.')).toBeVisible()

  // The hand is untouched: no reload, cards still in place.
  expect(await loads(page), 'the app reloaded mid-hand').toBe(before)
  await expect(page.getByRole('heading', { name: 'Your bid' })).toBeVisible()
  await expect(page.locator('#your-hand .hand-slot')).toHaveCount(5)

  // And the player can take it now if they would rather.
  await page.getByRole('button', { name: 'Update now' }).click()
  await expect.poll(() => loads(page), { timeout: 20_000 }).toBeGreaterThan(before)
})
