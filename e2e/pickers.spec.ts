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
    // focusing opens nothing; the arrow of this field shows the whole list
    await field.click()
    await expect(list).toHaveCount(0)
    await field
      .locator('xpath=..')
      .getByRole('button', { name: /عرض كل الاختيارات/ })
      .click()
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
  await dialog.getByPlaceholder('اتودّع في أنهي بنك').fill('بنك')
  await list.getByRole('option').first().click()
  await dialog.getByLabel('المبلغ (ج.م)').fill('10')
  await date.fill('12/30/2026')
  await dialog.getByRole('button', { name: 'حفظ القيد' }).click()
  expect(sent.some((r) => r.path.endsWith('/entries'))).toBe(false)
  await date.fill('05/12/2026')
  await dialog.getByRole('button', { name: 'حفظ القيد' }).click()
  await expect.poll(() => JSON.stringify(sent.find((r) => r.path.endsWith('/entries'))?.body)).toContain('"2026-12-05"')
})

test('typing in a list field leaves only what has the same letters, and replaces the old value', async ({ page }) => {
  const list = (...names: string[]) =>
    names.map((name, i) => ({ id: `${name}${i}`, name, expense_items: [], logo: null }))
  await mockApi(page, {
    answer: (path) =>
      path.endsWith('/expense_categories')
        ? list('FEES', 'أعمال خشب', 'السلاب', 'اجهزة كهربائيه')
        : path.endsWith('/contractors')
          ? list('أحمد النجار', 'فايز')
          : path.endsWith('/bank_accounts')
            ? list('CIB', 'البنك الأهلي')
            : undefined,
  })
  await signIn(page)
  await page.goto(`/#/projects/${P1}`)
  await page.getByRole('button', { name: 'قيد جديد' }).click()
  const dialog = page.getByRole('dialog')
  const options = dialog.getByRole('option')
  const category = dialog.getByRole('textbox', { name: 'البند', exact: true })
  await category.click()
  await page.keyboard.type('سلا')
  await expect(options).toHaveText(['السلاب'])
  await options.first().click()
  await expect(category).toHaveValue('السلاب')

  const contractor = dialog.getByRole('textbox', { name: 'اسم المقاول', exact: true })
  await contractor.click()
  await page.keyboard.type('احمد')
  await expect(options).toHaveText(['أحمد النجار'])
  await options.first().click()

  const bank = dialog.getByPlaceholder('مدفوع من أنهي بنك')
  await bank.click()
  await page.keyboard.type('الاهلي')
  await expect(options).toHaveCount(1)
  await options.first().click()
  await expect(bank).toHaveValue('البنك الأهلي')

  // opened again: the old value is marked, so typing starts a new search, and leaving without a pick keeps it
  await category.click()
  await expect.poll(() => category.evaluate((el: HTMLInputElement) => el.selectionEnd! - el.selectionStart!)).toBe(6)
  await page.keyboard.type('خش')
  await expect(options).toHaveText(['أعمال خشب'])
  await dialog.getByLabel('المبلغ (ج.م)').click()
  await expect(options).toHaveCount(0)
  await expect(category).toHaveValue('السلاب')

  // the arrow shows everything, the chosen one first, and a press elsewhere closes it
  await dialog.getByRole('button', { name: 'عرض كل الاختيارات: البند' }).click()
  await expect(options).toHaveCount(4)
  await expect(options.first()).toHaveText('السلاب')
  await dialog.getByRole('heading', { name: 'قيد جديد' }).click()
  await expect(options).toHaveCount(0)
})
