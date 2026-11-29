import { expect, test } from '@playwright/test'
import { mockApi, signIn } from './mockApi.ts'

// a fake microphone only exists in Chromium; the page logic is the same everywhere
test.use({
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
  permissions: ['microphone'],
})
test.skip(({ browserName }) => browserName !== 'chromium', 'needs a fake microphone')

const HEARD = {
  type: 'expense',
  project: 'فرش الحج مبروك',
  category: 'عمالة',
  item: 'نجارة',
  bank: 'CIB',
  amount: 5000,
  date: '2026-11-28',
}

for (const demo of [false, true]) {
  test(`a live call fills the cards (${demo ? 'trial' : 'real'})`, async ({ page }) => {
    const answer = (path: string) =>
      path.endsWith('/bank_accounts') ? [{ id: '99999999-9999-4999-8999-999999999991', name: 'CIB' }] : undefined
    const sent = await mockApi(page, { answer })
    await page.route('**/functions/v1/voice-entry', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ token: 'auth_tokens/x', model: 'live-model', demo }),
      }),
    )
    const received: string[] = []
    await page.routeWebSocket(/generativelanguage/, (socket) => {
      socket.onMessage((raw) => {
        const text = String(raw)
        received.push(text)
        if (text.includes('"setup"')) socket.send(JSON.stringify({ setupComplete: {} }))
        if (text.includes('realtimeInput') && !received.some((m) => m.includes('asked'))) {
          received.push('asked')
          socket.send(
            JSON.stringify({
              toolCall: {
                functionCalls: [{ id: '1', name: 'set_drafts', args: { reply: 'قيد واحد', drafts: [HEARD] } }],
              },
            }),
          )
        }
      })
    })
    await signIn(page)
    await page.goto('/#/voice-entry')
    await page.getByRole('button', { name: /مكالمة لحظية/ }).click()
    await expect(page.getByText('قيد واحد', { exact: true })).toBeVisible()
    await expect.poll(() => received.some((m) => m.includes('toolResponse'))).toBe(true)
    await page.getByRole('button', { name: 'إنهاء المكالمة' }).click()
    await expect(page.getByRole('button', { name: /مكالمة لحظية/ })).toBeVisible()
    const saved = () => sent.some((r) => r.method === 'POST' && r.path.endsWith('/entries'))
    expect(saved()).toBe(false)
    if (demo) return expect(page.getByRole('button', { name: /حفظ/ })).toHaveCount(0)
    await page.getByRole('button', { name: /حفظ/ }).click()
    await expect.poll(saved).toBe(true)
    expect(sent.find((r) => r.method === 'POST' && r.path.endsWith('/entries'))?.body).toMatchObject({
      amount: 5000,
      item: 'نجارة',
    })
  })
}

test('a report asked for by voice opens ready on the reports page', async ({ page }) => {
  const bank = { id: '99999999-9999-4999-8999-999999999991', name: 'CIB' }
  const answer = (path: string) => {
    if (path.endsWith('/bank_accounts')) return [bank]
    if (path.endsWith('/rpc/bank_summaries')) return [{ ...bank, opening_balance: 0, balance: 0 }]
    return undefined
  }
  await mockApi(page, { answer })
  await page.route('**/functions/v1/voice-entry', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ token: 'auth_tokens/x', model: 'live-model', demo: false }),
    }),
  )
  await page.routeWebSocket(/generativelanguage/, (socket) => {
    socket.onMessage((raw) => {
      if (!String(raw).includes('"setup"')) return
      socket.send(JSON.stringify({ setupComplete: {} }))
      const args = { kind: 'bank', name: 'CIB', from: '2026-11-01' }
      socket.send(JSON.stringify({ toolCall: { functionCalls: [{ id: '1', name: 'open_report', args }] } }))
    })
  })
  await signIn(page)
  await page.goto('/#/voice-entry')
  await page.getByRole('button', { name: /مكالمة لحظية/ }).click()
  await page.getByRole('button', { name: /افتح كشف حساب بنك: CIB/ }).click()
  const form = page.getByRole('region', { name: 'خيارات التقرير' })
  await expect(form.getByLabel('نوع التقرير')).toHaveValue('bank')
  await expect(form.getByLabel('من تاريخ')).toHaveValue('2026-11-01')
  // the statement is drawn without pressing "عرض التقرير"
  await expect(page.locator('.reports-preview').getByText('CIB').first()).toBeVisible()
  await page.screenshot({ path: 'test-results/voice-report.png', fullPage: true })
})

test('an owner saves with his own bank, picks the invoice and contractor choices, and waits for approval', async ({
  page,
}) => {
  const bank = { id: '99999999-9999-4999-8999-999999999991', name: 'CIB' }
  const other = { id: '99999999-9999-4999-8999-999999999992', name: 'الأهلي' }
  const answer = (path: string) => {
    if (path.endsWith('/bank_accounts')) return [bank, other]
    if (path.endsWith('/user_bank_access')) return [{ bank_id: bank.id }]
    return undefined
  }
  const sent = await mockApi(page, { owner: true, voice: true, answer })
  const asked: { context?: { banks?: string[] } }[] = []
  await page.route('**/functions/v1/voice-entry', (route) => {
    asked.push(route.request().postDataJSON() ?? {})
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ token: 'auth_tokens/x', model: 'live-model', demo: false }),
    })
  })
  await page.routeWebSocket(/generativelanguage/, (socket) => {
    socket.onMessage((raw) => {
      if (!String(raw).includes('"setup"')) return
      socket.send(JSON.stringify({ setupComplete: {} }))
      const args = { reply: 'قيد واحد', drafts: [HEARD] }
      socket.send(JSON.stringify({ toolCall: { functionCalls: [{ id: '1', name: 'set_drafts', args }] } }))
    })
  })
  await signIn(page)
  await page.goto('/#/voice-entry')
  await page.getByRole('button', { name: /مكالمة لحظية/ }).click()
  await expect(page.getByText('قيد واحد', { exact: true })).toBeVisible()
  // only the owner's own banks go to the model
  expect(asked[0].context?.banks).toEqual(['CIB'])
  await page.getByRole('button', { name: 'إنهاء المكالمة' }).click()
  const save = page.getByRole('button', { name: /حفظ/ })
  await expect(save).toBeDisabled()
  await page.getByLabel('بدون مقاول').check()
  await page.getByLabel(/بدون فاتورة/).check()
  await save.click()
  await expect(page.getByText(/مستنّي موافقة الأدمن/)).toBeVisible()
  expect(sent.find((r) => r.method === 'POST' && r.path.endsWith('/entries'))?.body).toMatchObject({
    bank_id: bank.id,
  })
})

test('a call the newer model does not open is retried once with the older one', async ({ page }) => {
  await mockApi(page)
  const asked: boolean[] = []
  await page.route('**/functions/v1/voice-entry', (route) => {
    const fallback = Boolean(route.request().postDataJSON()?.fallback)
    asked.push(fallback)
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ token: 'auth_tokens/x', model: fallback ? 'old-model' : 'new-model', demo: false }),
    })
  })
  await page.routeWebSocket(/generativelanguage/, (socket) => {
    socket.onMessage((raw) => {
      const text = String(raw)
      if (text.includes('new-model')) return void socket.close({ code: 1008, reason: 'model not found' })
      if (text.includes('"setup"')) socket.send(JSON.stringify({ setupComplete: {} }))
    })
  })
  await signIn(page)
  await page.goto('/#/voice-entry')
  await page.getByRole('button', { name: /مكالمة لحظية/ }).click()
  await expect(page.getByText(/سامعك/)).toBeVisible()
  expect(asked).toEqual([false, true])
})

test('the older model can be picked by hand', async ({ page }) => {
  await mockApi(page)
  const asked: boolean[] = []
  await page.route('**/functions/v1/voice-entry', (route) => {
    asked.push(Boolean(route.request().postDataJSON()?.fallback))
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ token: 'auth_tokens/x', model: 'old-model', demo: false }),
    })
  })
  await page.routeWebSocket(/generativelanguage/, (socket) => {
    socket.onMessage((raw) => {
      if (String(raw).includes('"setup"')) socket.send(JSON.stringify({ setupComplete: {} }))
    })
  })
  await signIn(page)
  await page.goto('/#/voice-entry')
  await page.screenshot({ path: 'test-results/voice-two-buttons.png' })
  await page.getByRole('button', { name: 'مكالمة بالموديل القديم' }).click()
  await expect(page.getByText(/سامعك/)).toBeVisible()
  expect(asked).toEqual([true])
  // the fake microphone beeps: the status shows sound leaving, and no answer from Google
  await expect(page.getByText(/اتبعت: [1-9]/)).toBeVisible()
  await expect(page.getByText('جوجل: لسه ما ردتش')).toBeVisible()
  await page.screenshot({ path: 'test-results/voice-status.png' })
})

test('an account the admin did not open has no voice page', async ({ page }) => {
  await mockApi(page, { owner: true })
  await signIn(page)
  await page.goto('/#/voice-entry')
  await expect(page.getByText('الصفحة مش موجودة')).toBeVisible()
  await expect(page.getByRole('button', { name: /مكالمة لحظية/ })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'التسجيل بالصوت' })).toHaveCount(0)
})

test('a custody holder the admin opened it for records a custody expense only', async ({ page }) => {
  const bank = { id: '99999999-9999-4999-8999-999999999991', name: 'CIB' }
  const custody = { id: '99999999-9999-4999-8999-999999999993', holder_name: 'أحمد', status: 'open' }
  const answer = (path: string) => {
    if (path.endsWith('/bank_accounts')) return [bank]
    if (path.endsWith('/rpc/advance_summaries')) return [custody]
    return undefined
  }
  const user = [{ module: 'advances', level: 'edit' as const }]
  await mockApi(page, { user, voice: true, answer })
  const asked: { context?: { banks?: string[]; custodies?: string[] } }[] = []
  await page.route('**/functions/v1/voice-entry', (route) => {
    asked.push(route.request().postDataJSON() ?? {})
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ token: 'auth_tokens/x', model: 'live-model', demo: false }),
    })
  })
  await page.routeWebSocket(/generativelanguage/, (socket) => {
    socket.onMessage((raw) => {
      if (!String(raw).includes('"setup"')) return
      socket.send(JSON.stringify({ setupComplete: {} }))
      const args = { reply: 'قيد واحد', drafts: [HEARD] }
      socket.send(JSON.stringify({ toolCall: { functionCalls: [{ id: '1', name: 'set_drafts', args }] } }))
    })
  })
  await signIn(page)
  await page.goto('/#/voice-entry')
  await page.getByRole('button', { name: /مكالمة لحظية/ }).click()
  await expect(page.getByText('قيد واحد', { exact: true })).toBeVisible()
  // no bank goes to the model
  expect(asked[0].context?.banks).toEqual([])
  expect(asked[0].context?.custodies).toEqual(['أحمد'])
  await page.getByRole('button', { name: 'إنهاء المكالمة' }).click()
  await expect(page.getByRole('option', { name: 'مصروف عهدة' })).toHaveCount(1)
  await expect(page.getByRole('option', { name: 'وارد' })).toHaveCount(0)
  await page.screenshot({ path: 'test-results/voice-custody.png', fullPage: true })
})

test('send all waits until every card is complete, and says what is missing', async ({ page }) => {
  const answer = (path: string) =>
    path.endsWith('/bank_accounts') ? [{ id: '99999999-9999-4999-8999-999999999991', name: 'CIB' }] : undefined
  const sent = await mockApi(page, { answer })
  await page.route('**/functions/v1/voice-entry', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ token: 'auth_tokens/x', model: 'live-model', demo: false }),
    }),
  )
  await page.routeWebSocket(/generativelanguage/, (socket) => {
    socket.onMessage((raw) => {
      if (!String(raw).includes('"setup"')) return
      socket.send(JSON.stringify({ setupComplete: {} }))
      const drafts = [HEARD, { ...HEARD, amount: 700 }, { ...HEARD, amount: 0 }]
      const args = { reply: 'تلات قيود', drafts }
      socket.send(JSON.stringify({ toolCall: { functionCalls: [{ id: '1', name: 'set_drafts', args }] } }))
    })
  })
  await signIn(page)
  await page.goto('/#/voice-entry')
  await page.getByRole('button', { name: /مكالمة لحظية/ }).click()
  await expect(page.getByText('تلات قيود', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'إنهاء المكالمة' }).click()
  const all = page.getByRole('button', { name: 'إرسال الكل (3)' })
  await expect(all).toBeDisabled()
  await expect(page.getByText('كارت 3: ناقص المبلغ')).toBeVisible()
  await page.screenshot({ path: 'test-results/voice-send-all.png', fullPage: true })
  const entries = () => sent.filter((r) => r.method === 'POST' && r.path.endsWith('/entries'))
  expect(entries()).toHaveLength(0)
  await page.getByLabel('المبلغ (ج.م)').nth(2).fill('300')
  await expect(all).toBeEnabled()
  await all.click()
  await expect.poll(() => entries().length).toBe(3)
  await expect(page.getByRole('button', { name: 'حذف' })).toHaveCount(0)
  expect(entries().map((r) => (r.body as { amount: number }).amount)).toEqual([5000, 700, 300])
})
