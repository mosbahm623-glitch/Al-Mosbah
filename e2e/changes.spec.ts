import { expect, test } from '@playwright/test'
import { mockApi, signIn, P1 } from './mockApi.ts'

const REQUEST = {
  id: '99999999-9999-4999-8999-999999999991',
  target: 'entry',
  action: 'edit',
  entry_id: '77777777-7777-4777-8777-777777777771',
  old_data: { seq: 20260055, project_id: P1, amount: 1000, item: 'نجارة', entry_date: '2026-11-10' },
  new_data: { project_id: P1, amount: 1500, item: 'نجارة', entry_date: '2026-11-10' },
  reason: 'المبلغ كان ناقص',
  created_at: '2026-12-12T03:00:00Z',
  advance: null,
  creator: { full_name: 'المالك' },
}

test('the admin approves a request to change an approved entry', async ({ page }) => {
  const sent = await mockApi(page, { answer: (p) => (p.endsWith('/change_requests') ? [REQUEST] : undefined) })
  await page.setViewportSize({ width: 390, height: 844 })
  await signIn(page)
  await page.goto('/#/approvals')
  const card = page.getByRole('region', { name: 'طلبات التعديل والمسح' })
  await expect(card.getByText('كانت: 1,000 ج.م')).toBeVisible()
  await expect(card.getByText('بقت: 1,500 ج.م')).toBeVisible()
  if (process.env.SHOT) {
    await card.scrollIntoViewIfNeeded()
    await page.screenshot({ path: process.env.SHOT })
  }
  await card.getByRole('button', { name: /موافقة على طلب/ }).click()
  await expect
    .poll(() => sent.find((s) => s.path.endsWith('/rpc/decide_change'))?.body)
    .toEqual({ p_id: REQUEST.id, p_approve: true, p_reason: null })
})
