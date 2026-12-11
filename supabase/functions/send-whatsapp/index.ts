import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

// Phone number ID of the business WhatsApp number (+20 10 98404351) in Meta's WhatsApp Cloud API
const PHONE_NUMBER_ID = '1495722623624559'
const GRAPH_VERSION = 'v21.0'

// Only templates listed here can be sent. Each one maps to a template approved in WhatsApp Manager,
// with the number of body variables it expects ({{1}}, {{2}}, ...).
const TEMPLATES: Record<string, { language: string; params: number }> = {
  // م/ {{1}} / وصلتك دفعة بمبلغ {{2}} ج.م. / المتبقي معك {{3}} ج.م. / Legacy Design & Build
  custody_payment_received: { language: 'ar', params: 3 },
}

// Egyptian mobile numbers are stored as 01xxxxxxxxx; WhatsApp wants the international form without "+"
function toInternational(raw: string): string | null {
  const digits = raw.replace(/\D/g, '')
  if (/^201\d{9}$/.test(digits)) return digits
  if (/^01\d{9}$/.test(digits)) return '2' + digits
  if (/^1\d{9}$/.test(digits)) return '20' + digits
  return null
}

// Sends one approved WhatsApp template message. Only an active admin may call it.
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply({ error: 'method' }, 405)

  const token = Deno.env.get('WHATSAPP_TOKEN')
  if (!token) return reply({ error: 'not_configured' }, 500)

  const url = Deno.env.get('SUPABASE_URL')!
  const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  let callerId = ''
  try {
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    const claims = JSON.parse(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    if (claims.role === 'authenticated' && typeof claims.sub === 'string') callerId = claims.sub
  } catch {
    callerId = ''
  }
  if (!callerId) return reply({ error: 'unauthorized' }, 401)
  const { data: me } = await caller.from('profiles').select('role,is_active').eq('id', callerId).maybeSingle()
  if (!me || me.role !== 'admin' || !me.is_active) return reply({ error: 'forbidden' }, 403)

  let body: { template?: string; to?: string; params?: unknown }
  try {
    body = await req.json()
  } catch {
    return reply({ error: 'bad_request' }, 400)
  }

  const tpl = TEMPLATES[body.template ?? '']
  if (!tpl) return reply({ error: 'unknown_template' }, 400)
  const to = toInternational(String(body.to ?? ''))
  if (!to) return reply({ error: 'bad_phone' }, 400)
  const params = Array.isArray(body.params) ? body.params.map((p) => String(p).trim()) : []
  if (params.length !== tpl.params || params.some((p) => !p)) return reply({ error: 'bad_params' }, 400)

  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: {
        name: body.template,
        language: { code: tpl.language },
        components: [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text })) }],
      },
    }),
  })
  const out = await res.json().catch(() => ({}))
  if (!res.ok) return reply({ error: 'whatsapp_failed', detail: out?.error?.message ?? null }, 502)
  const messageId: string | null = out?.messages?.[0]?.id ?? null
  if (messageId) {
    // log it so whatsapp-webhook can follow its delivery; a failed log must not hide that the message went out
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    await admin.from('whatsapp_messages').insert({ message_id: messageId, template: body.template, to_phone: to })
  }
  return reply({ ok: true, message_id: messageId })
})
