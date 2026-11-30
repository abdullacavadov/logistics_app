import { useState } from 'react'
import { Bell, Bookmark, ChevronDown, LogOut, Menu, Moon, Sun, UserRound, User } from 'lucide-react'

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

  return (
    <header className="topbar">
      <button className="mobile-menu-trigger icon-button" onClick={onToggleMobileMenu} aria-label="Menyunu aç"><Menu /></button>
      <div className="page-title"><h1>{page}</h1></div>
      <div className="top-actions">
        <label className="country-select language-select">
          <span className="country-select-value">{country.replace(country.split(' ')[0], '').trim()}</span>
          <select aria-label="Dil seçimi" value={country} onChange={event => onCountryChange(event.target.value)}>
            <option value="AZ Azərbaycanca">Azərbaycanca</option>
            <option value="RU Русский">Русский</option>
            <option value="TR Türkçe">Türkçe</option>
            <option value="GB English">English</option>
          </select>
          <ChevronDown size={15} />
        </label>
        <button className="icon-button desktop-only" aria-label="Saxlanılmışlar" onClick={() => onNavigate('Yadda saxlanılanlar')}><Bookmark /></button>
        <div className="notice-wrap">
          <button className="icon-button" aria-label="Bildirişlər" onClick={onToggleNotices}><Bell /><i className="notification-dot" /></button>
          {showNotices && <div className="notice-popover"><strong>Bildirişlər</strong><p>Yeni elanlar və müraciət yenilikləri burada görünəcək.</p></div>}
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
