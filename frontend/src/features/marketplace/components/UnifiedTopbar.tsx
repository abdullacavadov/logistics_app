import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { MarketplaceTopbar } from './MarketplaceTopbar'
import { useAuth, useLogout } from '../../auth/hooks/useAuth'

interface UnifiedTopbarProps {
  page: string
}

export function UnifiedTopbar({ page }: UnifiedTopbarProps) {
  const navigate = useNavigate()
  const auth = useAuth()
  const logout = useLogout()
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const [language, setLanguage] = useState('AZ Azərbaycanca')
  const [showNotices, setShowNotices] = useState(false)
  const [showMobileMenu, setShowMobileMenu] = useState(false)

  useEffect(() => {
    const shell = document.querySelector<HTMLElement>('.app-shell')
    shell?.setAttribute('data-theme', theme)
  }, [theme])

  useEffect(() => {
    const sidebar = document.querySelector<HTMLElement>('.sidebar')
    sidebar?.classList.toggle('is-open', showMobileMenu)
  }, [showMobileMenu])

  return (
    <MarketplaceTopbar
      page={page}
      theme={theme}
      country={language}
      onCountryChange={setLanguage}
      onNavigate={label => navigate(label === 'Yadda saxlanılanlar' ? '/saved' : label === 'Profil' ? '/profile' : '/')}
      onToggleTheme={() => setTheme(value => value === 'light' ? 'dark' : 'light')}
      showNotices={showNotices}
      onToggleNotices={() => setShowNotices(value => !value)}
      onLogin={() => navigate('/login')}
      userName={auth.data?.data.user.name ?? null}
      onLogout={() => logout.mutate()}
      onToggleMobileMenu={() => setShowMobileMenu(value => !value)}
    />
  )
}
