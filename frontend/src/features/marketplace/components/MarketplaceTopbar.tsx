import { useEffect, useRef, useState } from 'react'
import { Bell, Bookmark, ChevronDown, LogOut, Menu, Moon, Sun, UserRound, User } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../../../lib/api'

interface MarketplaceTopbarProps {
  page: string
  theme: 'light' | 'dark'
  country: string
  onCountryChange: (language: string) => void
  onNavigate: (label: string) => void
  onToggleTheme: () => void
  showNotices: boolean
  onToggleNotices: () => void
  onLogin: () => void
  userName: string | null
  onLogout: () => void
  onToggleMobileMenu: () => void
}

export function MarketplaceTopbar({
  page, theme, country, onCountryChange, onNavigate, onToggleTheme,
  showNotices, onToggleNotices, onLogin, userName, onLogout, onToggleMobileMenu,
}: MarketplaceTopbarProps) {
  const [profileOpen, setProfileOpen] = useState(false)
  const [languageOpen, setLanguageOpen] = useState(false)
  const queryClient = useQueryClient()
  const notifications = useQuery({ queryKey: ['notifications'], queryFn: async () => (await api.get('/notifications')).data, enabled: Boolean(userName), refetchInterval: 5000, refetchOnWindowFocus: true })
  const languageRef = useRef<HTMLDivElement>(null)
  const seenNotificationIds = useRef<Set<string> | null>(null)
  useEffect(() => {
    const items = notifications.data?.data
    if (!userName || !items || typeof Notification === 'undefined' || Notification.permission !== 'granted') return
    const ids = new Set<string>(items.map((item: any) => String(item.id)))
    if (seenNotificationIds.current === null) {
      seenNotificationIds.current = ids
      return
    }
    const fresh = items.filter((item: any) => !seenNotificationIds.current?.has(String(item.id)))
    ids.forEach(id => seenNotificationIds.current?.add(id))
    fresh.forEach((notice: any) => {
      const browserNotice = new Notification('YolDaş', {
        body: notice.data?.message || notice.data?.load_title || 'Yeni bildirişiniz var.',
        icon: '/favicon.ico',
      })
      browserNotice.onclick = () => {
        window.focus()
        if (notice.data?.application_id) window.location.href = `/my/assignments?applicationId=${notice.data.application_id}`
        else if (notice.data?.load_id) window.location.href = `/loads/${notice.data.load_id}`
      }
    })
  }, [notifications.data, userName])
  const languages = [
    { value: 'AZ Azərbaycanca', label: 'Azərbaycanca', flag: 'https://flagcdn.com/w40/az.png', code: 'AZ' },
    { value: 'RU Русский', label: 'Русский', flag: 'https://flagcdn.com/w40/ru.png', code: 'RU' },
    { value: 'TR Türkçe', label: 'Türkçe', flag: 'https://flagcdn.com/w40/tr.png', code: 'TR' },
    { value: 'GB English', label: 'English', flag: 'https://flagcdn.com/w40/gb.png', code: 'EN' },
  ]
  const selectedLanguage = languages.find(item => item.value === country) ?? languages[0]

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (!languageRef.current?.contains(event.target as Node)) setLanguageOpen(false)
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLanguageOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  return (
    <header className="topbar">
      <button className="mobile-menu-trigger icon-button" onClick={onToggleMobileMenu} aria-label="Menyunu aç"><Menu /></button>
      <div className="page-title"><h1>{page}</h1></div>
      <div className="top-actions">
        <div className={`language-dropdown${languageOpen ? ' is-open' : ''}`} ref={languageRef}>
          <button
            type="button"
            className="language-dropdown-trigger"
            aria-label="Dil seçimi"
            aria-haspopup="listbox"
            aria-expanded={languageOpen}
            onClick={() => setLanguageOpen(value => !value)}
          >
            <img className="language-flag" src={selectedLanguage.flag} alt="" />
            <span>{selectedLanguage.label}</span>
            <ChevronDown size={15} />
          </button>
          {languageOpen && (
            <div className="language-dropdown-menu" role="listbox" aria-label="Dil seçin">
              {languages.map(language => (
                <button
                  key={language.value}
                  type="button"
                  role="option"
                  aria-selected={country === language.value}
                  className={`language-dropdown-option${country === language.value ? ' is-selected' : ''}`}
                  onClick={() => {
                    onCountryChange(language.value)
                    setLanguageOpen(false)
                  }}
                >
                  <img className="language-flag" src={language.flag} alt="" />
                  <span>{language.label}</span>
                  {country === language.value && <span className="language-option-code">{language.code}</span>}
                </button>
              ))}
            </div>
          )}
        </div>
        <button className="icon-button desktop-only" aria-label="Saxlanılmışlar" onClick={() => onNavigate('Yadda saxlanılanlar')}><Bookmark /></button>
        <div className="notice-wrap">
          <button className="icon-button notification-bell" aria-label={notifications.data?.unread_count ? `Bildirişlər, ${notifications.data.unread_count} oxunmamış` : "Bildirişlər"} onClick={onToggleNotices}><Bell />{Number(notifications.data?.unread_count ?? 0) > 0 && <span className="notification-count-badge">{notifications.data.unread_count > 99 ? '99+' : notifications.data.unread_count}</span>}</button>
          {showNotices && <div className="notice-popover notification-popover"><strong>Bildirişlər</strong>
            {!userName ? <p>Bildirişlərə baxmaq üçün daxil olun.</p> : notifications.isLoading ? <p>Yüklənir…</p> : notifications.data?.data?.length ? notifications.data.data.map((notice: any) => <button key={notice.id} className={'notification-item' + (notice.read_at ? '' : ' is-unread')} onClick={async () => { await api.post(`/notifications/${notice.id}/read`, {}); await queryClient.invalidateQueries({ queryKey: ['notifications'] }); if (notice.data?.application_id) window.location.href = `/my/assignments?applicationId=${notice.data.application_id}`; else if (notice.data?.load_id) window.location.href = `/loads/${notice.data.load_id}` }}>
              <span>{notice.data?.message || 'Yeni bildiriş'}</span><small>{notice.data?.load_title || ''}</small>
            </button>) : <p>Yeni bildiriş yoxdur.</p>}
          </div>}
        </div>
        <button className="theme-toggle" onClick={onToggleTheme} aria-label="Mövzunu dəyiş">{theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}</button>
        <div className="notice-wrap profile-wrap">
          <button className="login-button profile-trigger" onClick={() => userName ? setProfileOpen(value => !value) : onLogin()} aria-expanded={profileOpen} aria-haspopup="menu">
            <UserRound size={16} /> {userName ?? 'Daxil ol'} <ChevronDown size={14} />
          </button>
          {profileOpen && userName && <div className="notice-popover profile-menu" role="menu">
            <button role="menuitem" onClick={() => { setProfileOpen(false); onNavigate('Profil') }}><User size={15} />Profil</button>
            <button role="menuitem" onClick={() => { setProfileOpen(false); onLogout() }}><LogOut size={15} /> Çıxış</button>
          </div>}
        </div>
      </div>
    </header>
  )
}
