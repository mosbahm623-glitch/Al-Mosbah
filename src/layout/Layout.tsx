import WhatsappCards from '../components/WhatsappCards'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Bell, Command, LogOut, Menu, Moon, Search, Sun } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { NAV, visibleItems } from './nav'
import { useRoute } from './route'
import { usePendingCount } from './usePendingCount'
import { useUnread } from './useUnread'
import { startLive } from '../lib/core/live'
import { startSync } from '../lib/offline/queue'
import OfflineBar from './OfflineBar'
import CommandPalette from './CommandPalette'
import TabBar from './TabBar'
import Toasts from './Toasts'
import { clearTabs, useTabs } from './useTabs'
import BackupReminder from '../components/BackupReminder'
import { applyTheme, currentTheme, type Theme } from './theme'
import { APP_VERSION } from '../lib/core/version'

const DESKTOP = '(min-width: 900px)'
const KEY = 'mosbah-sidebar'

function initialOpen(): boolean {
  if (!window.matchMedia(DESKTOP).matches) return false
  try {
    return localStorage.getItem(KEY) !== 'closed'
  } catch {
    return true
  }
}

export default function Layout({ children }: { children: ReactNode }) {
  const { profile, signOut, can, isAdmin, isStaff, isOwner } = useAuth()
  const pending = usePendingCount(isAdmin)
  const unread = useUnread(pending, isAdmin)
  const route = useRoute()
  const [open, setOpen] = useState(initialOpen)
  const [theme, setTheme] = useState<Theme>(currentTheme)
  const [palette, setPalette] = useState(false)
  const { tabs, close } = useTabs(route, profile?.id ?? '')

  useEffect(() => startLive(), [])
  useEffect(() => startSync(), [])

  const searchTimer = useRef<number | undefined>(undefined)
  const goSearch = (raw: string) => {
    const q = raw.trim()
    if (!q && route !== 'search') return
    window.location.hash = `#/search${q ? `?q=${encodeURIComponent(q)}` : ''}`
  }

  function toggleSidebar() {
    const next = !open
    setOpen(next)
    if (window.matchMedia(DESKTOP).matches) {
      try {
        localStorage.setItem(KEY, next ? 'open' : 'closed')
      } catch {
        /* ignore */
      }
    }
  }

  function toggleTheme() {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    applyTheme(next)
    setTheme(next)
  }

  function onNavigate() {
    if (!window.matchMedia(DESKTOP).matches) setOpen(false)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // e.code keeps it working on the Arabic keyboard too (the same key types a different letter there)
      if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyK' || e.key.toLowerCase() === 'k')) {
        e.preventDefault()
        setPalette((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !window.matchMedia(DESKTOP).matches) setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <div className={`app ${open ? 'is-open' : 'is-closed'}`}>
      <header className="topbar">
        <button
          className="top-btn"
          onClick={toggleSidebar}
          aria-label={open ? 'إخفاء القائمة' : 'إظهار القائمة'}
          aria-expanded={open}
          aria-controls="sidebar"
        >
          <Menu size={22} />
        </button>
        <a className="brandmark" href="#/dashboard" aria-label="Legacy Design & Build">
          <span className="wordmark" aria-hidden="true" />
        </a>

        <form
          className="top-search"
          role="search"
          onSubmit={(e) => {
            e.preventDefault()
            window.clearTimeout(searchTimer.current)
            goSearch(new FormData(e.currentTarget).get('q')?.toString() ?? '')
          }}
        >
          <Search size={18} aria-hidden="true" />
          <input
            name="q"
            type="search"
            autoComplete="off"
            placeholder="بحث بالمبلغ أو رقم القيد أو البند أو البيان أو المشروع"
            aria-label="بحث"
            onChange={(e) => {
              // results appear while typing, once the typing pauses
              const v = e.target.value
              window.clearTimeout(searchTimer.current)
              searchTimer.current = window.setTimeout(() => goSearch(v), 400)
            }}
          />
        </form>

        <div className="top-actions">
          <button
            className="top-btn"
            onClick={() => setPalette(true)}
            aria-label="بحث سريع (Ctrl+K)"
            title="بحث سريع (Ctrl+K)"
          >
            <Command size={20} />
          </button>
          <a className="top-btn search-link" href="#/search" aria-label="بحث">
            <Search size={20} />
          </a>
          <button
            className="top-btn"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'التبديل للوضع الفاتح' : 'التبديل للوضع الداكن'}
            title={theme === 'dark' ? 'وضع فاتح' : 'وضع داكن'}
          >
            {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
          </button>
          <a
            className="top-btn bell"
            href="#/notifications"
            aria-label={
              unread > 0 ? (isAdmin ? `الإشعارات، ${unread} محتاج انتباهك` : `الإشعارات، ${unread} جديد`) : 'الإشعارات'
            }
          >
            <Bell size={20} />
            {unread > 0 && <span className="bell-badge">{unread > 99 ? '99+' : unread}</span>}
          </a>
          <div className="user">
            <span className="avatar" aria-hidden="true">
              {(profile?.full_name ?? 'م').trim().charAt(0)}
            </span>
            <span className="user-text">
              <span>{profile?.full_name ?? 'مستخدم'}</span>
              <span className="user-role">{isAdmin ? 'أدمن' : isStaff ? 'مالك' : 'مستخدم'}</span>
            </span>
          </div>
          <button
            className="top-btn"
            onClick={() => {
              clearTabs(profile?.id ?? '')
              void signOut()
            }}
            aria-label="تسجيل الخروج"
            title="تسجيل الخروج"
          >
            <LogOut size={20} />
          </button>
        </div>
      </header>

      {open && <div className="scrim" onClick={() => setOpen(false)} aria-hidden="true" />}

      <aside id="sidebar" className="sidebar" aria-label="القائمة الرئيسية" inert={!open}>
        <nav className="sidebar-nav">
          {NAV.map((group, i) => {
            const items = visibleItems(group.items, { can, isAdmin, isStaff, isOwner })
            if (items.length === 0) return null
            return (
              <div className="nav-group" key={i}>
                {group.title && <span className="nav-title">{group.title}</span>}
                {items.map(({ path, label, icon: Icon }) => {
                  const active = route === path || route.startsWith(`${path}/`)
                  return (
                    <a
                      key={path}
                      href={`#/${path}`}
                      className={`nav-link ${active ? 'nav-active' : ''}`}
                      aria-current={active ? 'page' : undefined}
                      onClick={onNavigate}
                    >
                      <Icon size={19} aria-hidden="true" />
                      <span>{label}</span>
                      {path === 'approvals' && pending > 0 && (
                        <span className="nav-badge" aria-label={`${pending} قيد مستني الموافقة`}>
                          {pending}
                        </span>
                      )}
                    </a>
                  )
                })}
              </div>
            )
          })}
        </nav>
        <p className="app-version">{APP_VERSION}</p>
      </aside>

      <main className="content">
        <TabBar tabs={tabs} route={route} onClose={close} />
        <OfflineBar />
        <BackupReminder />
        {isAdmin && <WhatsappCards />}
        {children}
      </main>
      <Toasts />
      {palette && <CommandPalette onClose={() => setPalette(false)} />}
    </div>
  )
}
