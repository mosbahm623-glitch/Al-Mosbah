import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { registerSW } from 'virtual:pwa-register'
import { reportError } from './lib/notifications/errorLog'

// a new version installs in the background and reloads the app by itself, so the installed phone app never keeps showing an old one
registerSW({ immediate: true })

// after a new version goes live, a tab opened on the old one asks for page files that no longer exist (blank page):
// clear the old cached copy and reload once so the user gets the new version without doing anything
const KEY = 'reloaded-for-new-version'
// false when it already reloaded a moment ago: the caller must then let the error through (not swallow it),
// otherwise the failed page import resolves to nothing and the page stays blank
async function recover(): Promise<boolean> {
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0)
    if (Date.now() - last < 30_000) return false
    sessionStorage.setItem(KEY, String(Date.now()))
  } catch {
    // storage blocked: still try once below
  }
  try {
    const regs = await navigator.serviceWorker?.getRegistrations()
    await Promise.all((regs ?? []).map((r) => r.unregister()))
    const keys = await caches?.keys()
    await Promise.all((keys ?? []).map((k) => caches.delete(k)))
  } catch {
    // reload anyway
  }
  window.location.reload()
  return true
}
function recentlyReloaded() {
  try {
    return Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < 30_000
  } catch {
    return false
  }
}
window.addEventListener('vite:preloadError', (e) => {
  if (recentlyReloaded()) return
  e.preventDefault()
  void recover()
})
window.addEventListener('unhandledrejection', (e) => {
  if (
    /dynamically imported module|Importing a module script failed|error loading dynamically/i.test(
      String(e.reason?.message ?? e.reason),
    )
  ) {
    if (recentlyReloaded()) return
    e.preventDefault()
    void recover()
  }
})

// anything else that breaks outside a page (a failed click handler, a rejected request nobody caught) is reported too;
// the old-version file errors above are not bugs, and a browser's harmless resize warning is ignored
window.addEventListener('error', (e) => {
  if (e.error && !/ResizeObserver/i.test(e.message)) reportError(e.error)
})
window.addEventListener('unhandledrejection', (e) => {
  if (
    !/dynamically imported module|Importing a module script failed|error loading dynamically/i.test(
      String(e.reason?.message ?? e.reason),
    )
  )
    reportError(e.reason)
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
