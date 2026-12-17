import { APP_NAME } from '../../../config/app'
import logoDark from '../../../assets/img/logo-dark.png'
import logoLight from '../../../assets/img/logo-light.png'
import { useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '../../../lib/api'
import { primaryNav, secondaryNav, pagePaths } from '../config/navigation'

interface MarketplaceSidebarProps {
  theme: 'light' | 'dark'
  page: string
  onNavigate: (label: string) => void
}

export function MarketplaceSidebar({ page, onNavigate }: MarketplaceSidebarProps) {
  const location = useLocation()
  const notifications = useQuery({ queryKey: ['notifications'], queryFn: async () => (await api.get('/notifications')).data, refetchInterval: 5000, refetchOnWindowFocus: true })
  const hasUnreadApplications = Number(notifications.data?.application_unread_count ?? 0) > 0
  const currentPath = location.pathname.replace(/\/+$/, '') || '/'
  let specialActivePage: string | null = null

  if (currentPath === '/loads/new' || /^\/loads\/\d+\/edit$/.test(currentPath)) {
    specialActivePage = 'Mənim elanlarım'
  } else if (/^\/loads\/\d+$/.test(currentPath)) {
    specialActivePage = 'Bütün elanlar'
  } else if (currentPath === '/my/vehicles') {
    specialActivePage = 'Marşrutlarım'
  } else if (currentPath === '/saved' || currentPath === '/messages') {
    specialActivePage = 'Bütün elanlar'
  } else if (currentPath === '/drivers/offers') {
    specialActivePage = 'Sifarişlərim'
  } else if (currentPath === '/admin/subscription-plans') {
    specialActivePage = 'Tariflər və Analitika'
  }

  const activePage = specialActivePage ?? Object.entries(pagePaths)
    .filter(([, path]) => path === '/' ? currentPath === '/' : currentPath === path || currentPath.startsWith(path + '/'))
    .sort((a, b) => b[1].length - a[1].length)[0]?.[0] ?? page

  return (
    <aside className="sidebar">
      <button className="brand-lockup" onClick={() => onNavigate('Bütün elanlar')} aria-label={`${APP_NAME} — Bütün elanlar`}>
        <>
          <img className="brand-logo brand-logo-dark" src={logoDark} alt={APP_NAME} />
          <img className="brand-logo brand-logo-light" src={logoLight} alt="" aria-hidden="true" />
        </>
      </button>
      <div className="sidebar-scroll">
        <div className="nav-group">
          {primaryNav.map(({ label, icon: Icon }) => (
            <button key={label} className={'side-link ' + (activePage === label ? 'selected' : '')} onClick={() => onNavigate(label)} aria-current={activePage === label ? 'page' : undefined}>
              <Icon size={19} /><span>{label}</span>
              {label === 'Bütün elanlar' && <i className="nav-indicator" />}
              {label === 'Sifarişlərim' && hasUnreadApplications && <i className="application-nav-alert" aria-label="Oxunmamış müraciət" />}
            </button>
          ))}
        </div>
        <div className="nav-divider" />
        <div className="nav-group muted-group">
          {secondaryNav.map(({ label, icon: Icon }) => (
            <button key={label} className={'side-link ' + (activePage === label ? 'selected' : '')} onClick={() => onNavigate(label)} aria-current={activePage === label ? 'page' : undefined}>
              <Icon size={18} /><span>{label}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="sidebar-version"><span className="status-light" /> {APP_NAME} <span>v1.0</span></div>
    </aside>
  )
}
