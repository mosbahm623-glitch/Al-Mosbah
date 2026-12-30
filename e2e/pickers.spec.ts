import { expect, test } from '@playwright/test'
import { mockApi, P1, signIn } from './mockApi.ts'

test.use({ viewport: { width: 390, height: 700 } })

const many = (word: string) =>
  Array.from({ length: 60 }, (_, i) => ({ id: `${word}${i}`, name: `${word} ${i + 1}`, expense_items: [], logo: null }))

test('the lists float inside the screen, one at a time, and never make the form longer', async ({ page }) => {
  const sent = await mockApi(page, {
    answer: (path) =>
      path.endsWith('/expense_categories')
        ? many('بند')
        : path.endsWith('/contractors')
          ? many('مقاول')
          : path.endsWith('/bank_accounts')
            ? many('بنك')
            : undefined,
  })
  await signIn(page)
  await page.goto(`/#/projects/${P1}`)
  await page.getByRole('button', { name: 'قيد جديد' }).click()
  const dialog = page.getByRole('dialog')
  const height = () => dialog.evaluate((el) => el.scrollHeight)
  const before = await height()
  const list = page.locator('.bank-picker-list')
  for (const field of [
    dialog.getByRole('textbox', { name: 'البند', exact: true }),
    dialog.getByRole('textbox', { name: 'اسم المقاول', exact: true }),
    dialog.getByPlaceholder('مدفوع من أنهي بنك'),
  ]) {
    await field.click()
    await expect(list).toHaveCount(1)
    await expect(list.getByRole('option').first()).toBeVisible()
    const box = (await list.boundingBox())!
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.y + box.height).toBeLessThanOrEqual(700)
    expect(box.height).toBeLessThanOrEqual(301)
    expect(await height()).toBe(before)
  }

  // the date reads day/month/year, and an impossible one is not saved
  const date = dialog.getByPlaceholder('dd/mm/yyyy')
  await expect(date).toHaveValue(/^\d\d\/\d\d\/\d{4}$/)
  await dialog.getByRole('button', { name: 'وارد', exact: true }).click()
  await dialog.getByPlaceholder('مثلاً: دفعة عميل').fill('دفعة')
  await dialog.getByPlaceholder('اتودّع في أنهي بنك').click()
  await list.getByRole('option').first().click()
  await dialog.getByLabel('المبلغ (ج.م)').fill('10')
  await date.fill('12/30/2026')
  await dialog.getByRole('button', { name: 'حفظ القيد' }).click()
  expect(sent.some((r) => r.path.endsWith('/entries'))).toBe(false)
  await date.fill('05/12/2026')
  await dialog.getByRole('button', { name: 'حفظ القيد' }).click()
  await expect.poll(() => JSON.stringify(sent.find((r) => r.path.endsWith('/entries'))?.body)).toContain('"2026-12-05"')
})
