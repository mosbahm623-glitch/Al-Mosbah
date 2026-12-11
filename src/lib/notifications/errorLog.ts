import { supabase } from '../supabase'
import { APP_VERSION } from '../core/version'

const sent = new Set<string>()
const MAX_PER_SESSION = 5

/**
 * Tells the admin that something broke on this device (the database also dedupes and limits it).
 * Never throws and never waits: a failing report must not break the app a second time.
 */
export function reportError(error: unknown, route = window.location.hash): void {
  try {
    const e = error instanceof Error ? error : new Error(String(error))
    if (sent.size >= MAX_PER_SESSION || sent.has(e.message)) return
    sent.add(e.message)
    void Promise.resolve(
      supabase.rpc('log_client_error', {
        p_message: e.message,
        p_stack: e.stack ?? '',
        p_route: route,
        p_version: APP_VERSION,
      }),
    ).catch(() => undefined)
  } catch {
    // nothing to do
  }
}
