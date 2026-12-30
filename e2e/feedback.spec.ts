import { expect, test } from '@playwright/test'
import { mockApi, PENDING_SEQ, signIn } from './mockApi.ts'

test('approving shows a green message and marks the card with who approved it', async ({ page }) => {
  await mockApi(page)
  await signIn(page)
  await page.goto('/#/approvals')
  await page.getByRole('button', { name: `موافقة على القيد ${PENDING_SEQ}` }).click()
  await expect(page.locator('.toast-approved')).toContainText(`تم اعتماد القيد رقم ${PENDING_SEQ}`)
  await expect(page.locator('.appr-card.is-approved')).toContainText('معتمد · محمود')
  // the card leaves the list after a moment, and the message goes away by itself
  await expect(page.locator('.appr-card')).toHaveCount(0)
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 8000 })
})

test('an approval the server refuses shows a red message that stays, and no success', async ({ page }) => {
  await mockApi(page)
  await signIn(page)
  await page.goto('/#/approvals')
  await page.route('https://mock.supabase.co/rest/v1/entries**', (route) =>
    route.request().method() === 'PATCH' ? route.fulfill({ status: 403, body: '{}' }) : route.fallback(),
  )
  await page.getByRole('button', { name: `موافقة على القيد ${PENDING_SEQ}` }).click()
  await expect(page.locator('.toast-error')).toBeVisible()
  await expect(page.locator('.toast-approved')).toHaveCount(0)
  await page.waitForTimeout(6000)
  await page.getByRole('button', { name: 'إغلاق الرسالة' }).click()
  await expect(page.locator('.toast')).toHaveCount(0)
  await expect(page.getByRole('button', { name: `موافقة على القيد ${PENDING_SEQ}` })).toBeEnabled()
})
