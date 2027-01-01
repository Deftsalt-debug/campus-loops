import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

const clockKey = 'campus-loops:walk-session'
const savedKey = 'campus-loops-saved-v1'
const walks = (page: Page) => page.getByRole('list', { name: 'Suggested walks' }).getByRole('button')
const tap = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).tap()
const start = 'Walk it now with a live timer'

test.beforeEach(async ({ page }) => {
  // Route planning, storage and exports must keep working without tile requests.
  // street-map.spec.ts separately checks the live style, sprites, fonts and tiles.
  await page.route('https://tiles.openfreemap.org/**', (route) => route.abort())
  await page.clock.setFixedTime(new Date('2026-10-05T04:30:00Z'))
})
test.afterEach(async ({ page }) => {
  expect((await page.pageErrors()).map((error) => error.message)).toEqual([])
})

async function open(page: Page, path = './') {
  await page.goto(path)
  await expect(walks(page)).toHaveCount(3)
}

test.describe('mobile walk', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 375, height: 812 } })

  test('keeps the timer visible, protects it across route changes and resumes on reload', async ({
    page,
  }) => {
    await open(page)
    await tap(page, 'See 3 walks')
    await expect(page.locator('#outings')).toBeFocused()
    await expect(walks(page).last()).toBeInViewport()
    await page.locator('#outings').getByRole('button', { name: 'Itinerary' }).tap()
    await expect(page.locator('#itinerary')).toBeFocused()
    await tap(page, start)
    const timer = page.locator('#walk-timer')
    await expect(timer).toBeInViewport({ ratio: 0.98 })
    await expect(timer).toBeFocused()
    await expect(timer.getByRole('heading')).toHaveText('Walk to MIT Cafeteria')
    const before = await timer.getByRole('timer').innerText()
    await tap(page, '2 min')
    await expect(timer.getByRole('timer')).not.toHaveText(before)
    await expect(timer.locator('.is-late')).toBeVisible()
    await tap(page, 'Show this stop on the map')
    await expect(page.locator('.map-dock')).toBeInViewport({ ratio: 0.95 })
    await tap(page, 'Timer')
    await tap(page, 'I’m here')
    await expect(timer.getByRole('heading')).toHaveText('At MIT Cafeteria')
    await tap(page, 'See 3 walks')
    await walks(page).nth(1).tap()
    await expect(timer.locator('.timer-map')).toHaveCount(0)
    await tap(page, 'Back to walk timer')
    await expect(timer).toBeInViewport({ ratio: 0.98 })
    await expect(timer.getByRole('heading')).toHaveText('At MIT Cafeteria')
    await page.reload()
    await expect(timer.getByRole('heading')).toHaveText('At MIT Cafeteria')
    await expect(timer.locator('.timer-map')).toHaveCount(0)
    await tap(page, 'Leaving now')
    await expect(timer.getByRole('heading')).toHaveText('Walk back to Tiger Circle')
    await tap(page, 'I’m back')
    await expect(page.getByRole('region', { name: 'Walk finished' })).toBeVisible()
    await timer.getByRole('button', { name: 'Done' }).tap()
    await expect(timer).toHaveCount(0)
    expect(await page.evaluate((key) => sessionStorage.getItem(key), clockKey)).toBeNull()
  })

  test('fits the controls and progress segments at 320 px in dark mode', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.setViewportSize({ width: 320, height: 640 })
    await open(page)
    await expect(page.getByRole('button', { name: 'See 3 walks' })).toBeInViewport()
    const filters = page.locator('.map-categories button')
    await expect(filters).toHaveCount(4)
    expect(
      await filters.evaluateAll((items) =>
        items.every((item) => {
          const bounds = item.getBoundingClientRect()
          const parent = item.parentElement!.getBoundingClientRect()
          return (
            bounds.left >= parent.left - 1 &&
            bounds.right <= parent.right + 1 &&
            item.clientWidth >= item.scrollWidth - 1
          )
        }),
      ),
    ).toBe(true)
    await tap(page, start)
    await expect(page.locator('#walk-timer')).toBeInViewport({ ratio: 0.98 })
    const track = page.locator('.companion-track')
    await expect(track.locator('.seg').first()).toBeVisible()
    expect(
      await track.evaluate((element) => {
        const bounds = element.getBoundingClientRect()
        return Array.from(element.children).every(
          (child) => child.getBoundingClientRect().bottom <= bounds.bottom,
        )
      }),
    ).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
    await tap(page, 'End walk')
    await expect(page.locator('#walk-timer')).toHaveCount(0)
  })

  test('rechecks a stale departure and refuses to start tomorrow’s preview', async ({ page }) => {
    await open(page)
    await page.clock.setFixedTime(new Date('2026-10-05T16:30:00Z'))
    await tap(page, start)
    await expect(page.getByRole('button', { name: 'Preview tomorrow 10:00' })).toBeVisible()
    await expect(page.locator('#walk-timer')).toHaveCount(0)
    await tap(page, 'Preview tomorrow 10:00')
    await tap(page, start)
    await expect(page.locator('.toast')).toContainText('This is a preview')
    expect(await page.evaluate((key) => sessionStorage.getItem(key), clockKey)).toBeNull()
  })
})

test('keeps damaged state intact and reports unavailable tab storage', async ({ page }) => {
  await open(page)
  const bad = await page.evaluate((key) => {
    const raw = JSON.stringify({
      plan: { id: 'g:test', totalSec: 3600, visits: [null] },
      adjustSec: 0,
      startedAtMs: Date.now(),
      startName: 'Example',
    })
    sessionStorage.setItem(key, raw)
    return raw
  }, clockKey)
  await page.reload()
  await expect(page.getByText(/previous timer expired/)).toBeVisible()
  expect(await page.evaluate((key) => sessionStorage.getItem(key), clockKey)).toBe(bad)
  await page.evaluate((key) => {
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function (k, v) {
      if (k === key) throw new DOMException('Full', 'QuotaExceededError')
      original.call(this, k, v)
    }
  }, clockKey)
  await page.getByRole('button', { name: start }).click()
  await expect(page.getByText(/Tab storage is unavailable/)).toBeVisible()
  await expect(page.getByRole('timer')).toBeVisible()
  expect(await page.evaluate((key) => sessionStorage.getItem(key), clockKey)).toBe(bad)
})

test('exports a clean calendar URL and restores a local backup from the keyboard', async ({ page }) => {
  await open(page, './?invite=sensitive-example')
  const link = page.getByRole('link', { name: 'Skip to suggested walks' })
  await page.keyboard.press('Tab')
  await expect(link).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('#outings')).toBeFocused()
  await page.getByText('More ways to take it').click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Add to calendar' }).click()
  const calendar = await readFile(await (await download).path(), 'utf8')
  expect(calendar).toContain('BEGIN:VEVENT')
  expect(calendar.replace(/\r?\n /g, '')).toContain('URL:' + page.url().split('?')[0] + '#')
  expect(calendar).not.toContain('sensitive-example')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  const saved = page.getByRole('button', { name: 'Saved walks, 1' })
  await saved.press('Enter')
  const backup = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export backup' }).press('Enter')
  const bytes = await readFile(await (await backup).path())
  expect(bytes.toString()).not.toContain('sensitive-example')
  await page.getByRole('button', { name: /Remove saved walk/ }).click()
  await expect(page.locator('.saved-open')).toHaveCount(0)
  await page
    .getByLabel('Restore saved walks')
    .setInputFiles({ name: 'saved.json', mimeType: 'application/json', buffer: bytes })
  await expect(page.locator('.saved-open')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await expect(saved).toBeFocused()
})

test('allows cancelling a destructive repair without changing any bytes', async ({ page }) => {
  await open(page)
  await page.evaluate((key) => localStorage.setItem(key, '{broken'), savedKey)
  await page.getByRole('button', { name: /Saved walks,/ }).click()
  const repair = page.getByRole('button', { name: 'Repair saved walks', exact: true })
  await repair.click()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(repair).toBeFocused()
  expect(await page.evaluate((key) => localStorage.getItem(key), savedKey)).toBe('{broken')
  await repair.click()
  await page.getByRole('button', { name: 'Confirm repair saved walks' }).click()
  await expect(repair).toHaveCount(0)
  expect(await page.evaluate((key) => localStorage.getItem(key), savedKey)).not.toBe('{broken')
})

test('names an invalid stop time while its editor is closed and returns to the field', async ({ page }) => {
  await open(page)
  const mustVisit = page.getByRole('button', { name: 'Must-visit', exact: true })
  await mustVisit.click()
  await page.getByRole('button', { name: 'Add MIT Cafeteria to must-visits' }).click()
  const field = page.getByLabel('MIT Cafeteria · minutes')
  await field.fill('')
  await page.getByRole('button', { name: 'Done' }).click()
  const error = page.locator('.builder > .error')
  await expect(error).toContainText('Check the stop time for MIT Cafeteria')
  const trigger = page.getByRole('button', { name: '1 must-visit' })
  await expect(trigger).toBeFocused()
  await expect(trigger).toHaveAccessibleDescription(/Check the stop time for MIT Cafeteria/)
  await trigger.click()
  await expect(field).toBeFocused()
  await expect(error).toHaveCount(0)
  await expect(trigger).toHaveAccessibleDescription(/Choose between 0 and/)
  await field.fill('5')
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(error).toHaveCount(0)
  await expect(trigger).toHaveAccessibleDescription('Custom stop times: MIT Cafeteria, 5 min')
})

test('keeps a custom time visible after its place stops being a must-visit', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Must-visit', exact: true }).click()
  await page.getByRole('button', { name: 'Add MIT Cafeteria to must-visits' }).click()
  await page.getByLabel('MIT Cafeteria · minutes').fill('7.5')
  await page.locator('.stop-chip').getByRole('button').click()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByText('Custom stop times: MIT Cafeteria, 7.5 min')).toBeVisible()
  await page.getByRole('button', { name: 'Stop times' }).click()
  await expect(page.getByLabel('MIT Cafeteria · minutes')).toHaveValue('7.5')
})
