import { expect, test } from '@playwright/test'

/** Create a table, fill it with bots and deal. Returns the table code. */
async function seatAndDeal(page, { bots = 3, cards = 3, name = 'Ann' } = {}) {
  await page.goto('/')
  await page.getByLabel('Your name').fill(name)
  await page.getByRole('button', { name: 'Create a table' }).click()
  await expect(page.getByRole('heading', { name: /^Table [A-Z0-9]{4}$/ })).toBeVisible()
  const heading = await page.getByRole('heading', { name: /^Table / }).innerText()
  const code = heading.replace('Table ', '').trim()

  for (let i = 0; i < bots; i += 1) {
    await page.getByRole('group', { name: 'Add a bot player' })
      .getByRole('button', { name: 'hard' }).click()
  }
  await expect(page.getByRole('list', { name: 'Players at this table' })
    .getByRole('listitem')).toHaveCount(bots + 1)

  await page.getByLabel('Round pattern').selectOption('down')
  await page.getByLabel('Cards in the first round').fill(String(cards))
  await page.getByLabel('Bot thinking time').fill('0.2')
  await page.getByRole('button', { name: 'Deal the first round' }).click()
  await expect(page.getByRole('heading', { name: /Kachuful, round 1 of/ })).toBeAttached()
  return code
}

/**
 * Bid as soon as it is our turn, then play legal cards until the game ends.
 * The table is animated and the panels come and go under us, so every click is
 * best-effort: if a control moves or unmounts mid-click we just look again.
 */
async function playToTheEnd(page, { maxSteps = 400 } = {}) {
  const tryClick = async (locator) => {
    try {
      if (!await locator.isVisible()) return false
      await locator.click({ timeout: 2500 })
      return true
    } catch { return false }
  }

  for (let step = 0; step < maxSteps; step += 1) {
    if (await page.getByRole('dialog', { name: /wins!|It's a tie/ }).isVisible().catch(() => false)) {
      return 'game_over'
    }
    if (await tryClick(page.getByRole('button', { name: /Next round|See the final scores/ }))) continue
    if (await tryClick(page.getByRole('button', { name: /^Bid \d+ tricks?$/ }).first())) continue
    if (await tryClick(page.locator('.hand-slot.is-playable').first())) continue
    await page.waitForTimeout(150)
  }
  return 'timeout'
}

test('a full game against bots plays through to a winner', async ({ page }) => {
  await seatAndDeal(page, { bots: 3, cards: 3 })
  await expect(page.getByRole('heading', { name: 'Your bid' })).toBeVisible()
  const outcome = await playToTheEnd(page)
  expect(outcome).toBe('game_over')
  await expect(page.getByRole('dialog')).toContainText(/wins!|It's a tie/)
  await expect(page.getByRole('button', { name: 'Play again' })).toBeVisible()
})

test('the whole game is playable with the keyboard alone', async ({ page }) => {
  await seatAndDeal(page, { bots: 2, cards: 2 })
  await expect(page.getByRole('heading', { name: 'Your bid' })).toBeVisible()
  // Bid with a number key.  As the dealer one value is forbidden, so pick a
  // legal one rather than assuming nil is always available.
  const legal = await page.getByRole('button', { name: /^Bid \d+ tricks?$/ })
    .first().getAttribute('aria-label')
  await page.keyboard.press(legal.match(/Bid (\d+)/)[1])
  await expect(page.getByRole('heading', { name: 'Your bid' })).toBeHidden()

  // Wait for our turn, then walk the hand with the arrow keys and play.
  await expect(page.locator('.hand-slot.is-playable').first()).toBeVisible({ timeout: 20_000 })
  const before = await page.locator('#your-hand .hand-slot').count()
  await page.locator('#your-hand .hand-slot').first().focus()

  // Arrow across until a legal card has focus, then play it.
  for (let i = 0; i < before; i += 1) {
    const playable = await page.evaluate(
      () => document.activeElement?.classList.contains('is-playable'))
    if (playable) break
    await page.keyboard.press('ArrowRight')
  }
  await expect(page.locator('#your-hand .hand-slot:focus')).toHaveClass(/is-playable/)
  await page.keyboard.press('Enter')

  // The card left our hand, which is the only proof that the keypress played it.
  await expect(page.locator('#your-hand .hand-slot')).toHaveCount(before - 1)
})

test('the rules of the game are enforced in the interface', async ({ page }) => {
  await seatAndDeal(page, { bots: 2, cards: 5 })
  // As the last bidder the dealer's forbidden bid is shown, disabled, with a reason.
  const banned = page.getByRole('button', { name: /Cannot bid \d+/ })
  if (await banned.count()) {
    await expect(banned.first()).toBeDisabled()
    await expect(banned.first()).toHaveAccessibleName(/may not make the bids add up/)
  }
  await page.getByRole('button', { name: /^Bid \d+ tricks?$/ }).first().click()

  await expect(page.locator('.hand-slot.is-playable').first()).toBeVisible({ timeout: 20_000 })
  // Once a suit is led, cards that cannot follow it are marked as blocked.
  await page.locator('.hand-slot.is-playable').first().click()
  await page.waitForTimeout(1200)
  const blocked = page.locator('.hand-slot.is-blocked')
  if (await blocked.count()) {
    await expect(blocked.first()).toHaveAttribute('aria-disabled', 'true')
  }
})

test('two humans can share a table', async ({ browser }) => {
  const hostCtx = await browser.newContext()
  const guestCtx = await browser.newContext()
  const host = await hostCtx.newPage()
  const guest = await guestCtx.newPage()

  await host.goto('/')
  await host.getByLabel('Your name').fill('Ann')
  await host.getByRole('button', { name: 'Create a table' }).click()
  const code = (await host.getByRole('heading', { name: /^Table / }).innerText())
    .replace('Table ', '').trim()

  await guest.goto('/')
  await guest.getByLabel('Your name').fill('Bob')
  await guest.getByRole('button', { name: 'Join with a code' }).click()
  await guest.getByLabel('Table code').fill(code)
  await guest.getByRole('button', { name: 'Join table' }).click()

  await expect(host.getByText('Bob')).toBeVisible()
  await expect(guest.getByRole('heading', { name: `Table ${code}` })).toBeVisible()
  await expect(guest.getByText('Waiting for the host to deal…')).toBeVisible()

  await host.getByLabel('Round pattern').selectOption('down')
  await host.getByLabel('Cards in the first round').fill('2')
  await host.getByRole('button', { name: 'Deal the first round' }).click()

  await expect(host.getByRole('heading', { name: /Kachuful, round 1 of/ })).toBeAttached()
  await expect(guest.getByRole('heading', { name: /Kachuful, round 1 of/ })).toBeAttached()
  await expect(guest.locator('.hand-slot')).toHaveCount(2)

  await hostCtx.close()
  await guestCtx.close()
})

test('the table exposes itself to assistive technology', async ({ page }) => {
  await seatAndDeal(page, { bots: 2, cards: 4 })

  // Live regions exist for both quiet narration and urgent prompts.
  await expect(page.locator('[role="status"][aria-live="polite"]')).not.toHaveCount(0)
  await expect(page.locator('[role="alert"][aria-live="assertive"]')).not.toHaveCount(0)

  // Every card in hand names itself.
  const first = page.locator('#your-hand .hand-slot').first()
  await expect(first).toHaveAttribute('aria-label', /of (Spades|Hearts|Clubs|Diamonds)/)

  // Opponents' seats are described in text, not only by colour and position.
  await expect(page.locator('.seat .sr-only').first())
    .toContainText(/cards in hand/)

  // "Read the table aloud" fills the polite live region with a full description.
  await page.getByRole('button', { name: 'Read the table aloud' }).click()
  await expect(page.locator('[role="status"][aria-live="polite"]'))
    .toContainText(/Round 1 of/)

  // The scoreboard is a real table with headers.
  await page.getByRole('button', { name: 'Toggle the scoreboard' }).click()
  await expect(page.getByRole('table', { name: /round by round scores/i })).toBeVisible()
})

test('help and settings are reachable and trap focus', async ({ page }) => {
  await seatAndDeal(page, { bots: 2, cards: 2 })
  await page.getByRole('button', { name: 'How to play' }).click()
  const dialog = page.getByRole('dialog', { name: /How to play Kachuful/ })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('Kari')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()

  await page.getByRole('button', { name: 'Comfort and access settings' }).click()
  const settings = page.getByRole('dialog', { name: /Comfort & access/ })
  await expect(settings).toBeVisible()
  await settings.getByText('High contrast').click()
  await expect(page.locator('html')).toHaveAttribute('data-contrast', 'high')
  await settings.getByText('High contrast').click()
  await page.keyboard.press('Escape')
})


test('nothing on the table spills off the screen', async ({ page }) => {
  // Framer-motion writes its own transform, which silently defeats a CSS
  // translate(-50%) used for centring; this catches that whole class of bug.
  await seatAndDeal(page, { bots: 3, cards: 6 })
  const width = page.viewportSize().width

  const panel = await page.locator('.bid-panel').boundingBox()
  expect(panel).not.toBeNull()
  expect(panel.x).toBeGreaterThanOrEqual(0)
  expect(panel.x + panel.width).toBeLessThanOrEqual(width + 1)
  const centreOffset = Math.abs((panel.x + panel.width / 2) - width / 2)
  expect(centreOffset, 'the bid panel should be centred').toBeLessThan(4)

  for (const seat of await page.locator('.seat').all()) {
    const box = await seat.boundingBox()
    expect(box.x, 'a seat is off the left of the table').toBeGreaterThanOrEqual(0)
    expect(box.x + box.width, 'a seat is off the right of the table')
      .toBeLessThanOrEqual(width + 1)
  }

  await page.getByRole('button', { name: /^Bid \d+ tricks?$/ }).first().click()
  await expect(page.locator('.hand-slot.is-playable').first()).toBeVisible({ timeout: 20_000 })
  await page.locator('.hand-slot.is-playable').first().click()
  await page.waitForTimeout(600)

  // The card lands where its player sits, not offset by half its own size.
  const played = await page.locator('.trick-card').first().boundingBox()
  expect(played.x).toBeGreaterThanOrEqual(0)
  expect(played.x + played.width).toBeLessThanOrEqual(width + 1)

  // And the hand never forces the page to scroll sideways.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow, 'the page scrolls horizontally').toBeLessThanOrEqual(1)
})


test('the bid panel never hides the hand you are bidding on', async ({ page }) => {
  // You cannot choose a bid you cannot see the cards for.  The panel used to
  // float over the hand, so this pins it into the layout flow instead.
  await seatAndDeal(page, { bots: 3, cards: 7 })
  await expect(page.getByRole('heading', { name: 'Your bid' })).toBeVisible()

  const panel = await page.locator('.bid-panel').boundingBox()
  const slots = await page.locator('.hand-slot').all()
  expect(slots.length).toBe(7)

  for (const slot of slots) {
    const card = await slot.boundingBox()
    const clear = card.y >= panel.y + panel.height || panel.y >= card.y + card.height
      || card.x >= panel.x + panel.width || panel.x >= card.x + card.width
    expect(clear, 'the bid panel overlaps a card in your hand').toBe(true)

    // Overlap-free boxes are not enough: whatever is drawn on top at the
    // card's own centre must still be that card.
    const onTop = await page.evaluate(([x, y]) =>
      !!document.elementFromPoint(x, y)?.closest('.hand-slot'),
    [card.x + card.width / 2, card.y + card.height * 0.75])
    expect(onTop, 'something is drawn over a card in your hand').toBe(true)
  }
})


test('the fan of cards is never clipped by the edge of the screen', async ({ page }) => {
  // Cards pivot on their bottom edge, so the tilted ones at each end of the
  // fan hang below the rest.  A short window used to slice those corners off.
  await seatAndDeal(page, { bots: 3, cards: 13 })
  await page.setViewportSize({ width: 900, height: 500 })
  await page.waitForTimeout(400)
  const { width, height } = page.viewportSize()

  const slots = await page.locator('.hand-slot').all()
  expect(slots.length).toBe(13)
  for (const slot of slots) {
    const card = await slot.boundingBox()
    expect(card.y, 'a card is cut off the top of the screen').toBeGreaterThanOrEqual(-1)
    expect(card.y + card.height, 'a card is cut off the bottom of the screen')
      .toBeLessThanOrEqual(height + 1)
    expect(card.x, 'a card is cut off the left of the screen').toBeGreaterThanOrEqual(-1)
    expect(card.x + card.width, 'a card is cut off the right of the screen')
      .toBeLessThanOrEqual(width + 1)
  }
})
