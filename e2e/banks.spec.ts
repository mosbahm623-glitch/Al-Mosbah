import { expect, test } from '@playwright/test'
import { mockApi, signIn } from './mockApi.ts'

const CIB = 'a0000000-0000-4000-8000-000000000001'
const AHLY = 'a0000000-0000-4000-8000-000000000002'
const bank = (id: string, name: string) => ({
  id,
  name,
  logo: null,
  opening_balance: 10000,
  income: 0,
  expenses: 6000,
  transfers_in: 0,
  transfers_out: 0,
})
// 60 expenses of 100; the dates run against the numbers so date order and number order differ
const MOVEMENTS = Array.from({ length: 60 }, (_, i) => ({
  id: `e0000000-0000-4000-8000-0000000000${String(i + 10)}`,
  seq: 20260001 + i,
  kind: 'expense',
  entry_date: `2026-${i < 30 ? '12' : '11'}-${String((i % 28) + 1).padStart(2, '0')}`,
  category: 'سباكة',
  item: `بيان ${i + 1}`,
  notes: null,
  amount: 100,
  project_id: 'b0000000-0000-4000-8000-000000000001',
  project_name: 'فيلا',
  contractor: null,
  created_at: new Date(Date.UTC(2026, 10, 1, i)).toISOString(),
}))

test('bank movements come in pages by entry number, newest first', async ({ page }) => {
  await mockApi(page, {
    answer: (path: string) => {
      if (path.endsWith('/rpc/bank_summaries')) return [bank(CIB, 'CIB'), bank(AHLY, 'Al Ahly')]
      if (path.endsWith('/rpc/bank_movements')) return MOVEMENTS
      return undefined
    },
  })
  await signIn(page)
  await page.goto(`/#/banks/${CIB}`)
  const rows = page.locator('.table tbody tr:visible')
  await expect(rows).toHaveCount(25)
  await expect(rows.first()).toContainText('#20260060')
  await expect(rows.first()).toContainText('4,000')
  await page.getByRole('button', { name: 'صفحة 3' }).click()
  // ten entries and the opening balance under them
  await expect(rows).toHaveCount(11)
  await expect(rows.last()).toContainText('رصيد افتتاحي')
  await page.getByRole('button', { name: 'حسب المشروع' }).click()
  await expect(rows).toHaveCount(1)
  await page.getByRole('navigation', { name: 'البنوك' }).getByRole('link', { name: 'Al Ahly' }).click()
  await expect(page).toHaveURL(new RegExp(AHLY))
  await expect(rows).toHaveCount(25)
})
