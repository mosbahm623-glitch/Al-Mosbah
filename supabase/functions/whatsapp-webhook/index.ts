import { createClient } from 'npm:@supabase/supabase-js@2'

// Meta calls this address: GET once to verify it, then POST for each message status (sent / delivered / read / failed).
// Meta cannot send a Supabase login, so verify_jwt is off. It only updates rows that send-whatsapp already logged.
const VERIFY_TOKEN = 'legacy-wa-status-2026'
const RANK: Record<string, number> = { accepted: 0, sent: 1, delivered: 2, read: 3 }

Deno.serve(async (req) => {
  const url = new URL(req.url)
  if (req.method === 'GET') {
    const ok = url.searchParams.get('hub.mode') === 'subscribe' && url.searchParams.get('hub.verify_token') === VERIFY_TOKEN
    return ok ? new Response(url.searchParams.get('hub.challenge') ?? '', { status: 200 }) : new Response('forbidden', { status: 403 })
  }
  if (req.method !== 'POST') return new Response('method', { status: 405 })

  let body: { entry?: { changes?: { value?: { statuses?: Record<string, unknown>[] } }[] }[] }
  try {
    body = await req.json()
  } catch {
    return new Response('ok', { status: 200 })
  }
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const s of change.value?.statuses ?? []) {
        const id = String(s.id ?? '')
        const status = String(s.status ?? '')
        if (!id || !(status in RANK || status === 'failed')) continue
        const at = typeof s.timestamp === 'string' ? new Date(Number(s.timestamp) * 1000).toISOString() : new Date().toISOString()
        const { data: row } = await db.from('whatsapp_messages').select('status').eq('message_id', id).maybeSingle()
        if (!row) continue
        // statuses can arrive out of order: never step back from read to delivered
        if (status !== 'failed' && (RANK[status] ?? 0) <= (RANK[row.status] ?? 0)) continue
        const patch: Record<string, unknown> = { status, updated_at: new Date().toISOString() }
        if (status === 'delivered') patch.delivered_at = at
        if (status === 'read') patch.read_at = at
        if (status === 'failed') patch.error = JSON.stringify((s.errors as unknown[] | undefined)?.[0] ?? null).slice(0, 500)
        await db.from('whatsapp_messages').update(patch).eq('message_id', id)
      }
    }
  }
  return new Response('ok', { status: 200 })
})
