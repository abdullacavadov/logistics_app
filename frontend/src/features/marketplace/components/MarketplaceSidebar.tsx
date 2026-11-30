import { useLocation } from 'react-router-dom'
import logoLight from '../../../assets/img/logo-light.png'
import logoDark from '../../../assets/img/logo-dark.png'
import { primaryNav, secondaryNav, pagePaths } from '../config/navigation'

interface MarketplaceSidebarProps {
  theme: 'light' | 'dark'
  page: string
  onNavigate: (label: string) => void
}

export function MarketplaceSidebar({ theme, page, onNavigate }: MarketplaceSidebarProps) {
  const location = useLocation()
  const currentPath = location.pathname.replace(/\/+$/, '') || '/'
  const specialActivePage =
    currentPath === '/loads/new' || /^\/loads\/\d+\/edit$/.test(currentPath)
      ? 'Mənim elanlarım'
      : /^\/loads\/\d+$/.test(currentPath)
        ? 'Bütün elanlar'
        : currentPath === '/my/vehicles'\n          ? 'Marşrutlarım'\n          : currentPath === '/saved' || currentPath === '/messages'\n            ? 'Bütün elanlar'\n            : currentPath === '/drivers/offers'
          ? 'Sifarişlərim'
          : currentPath === '/admin/subscription-plans'
            ? 'Tariflər və Analitika'
            : null
  const activePage = specialActivePage ?? Object.entries(pagePaths)
    .filter(([, path]) => path === '/' ? currentPath === '/' : currentPath === path || currentPath.startsWith(path + '/'))
    .sort((a, b) => b[1].length - a[1].length)[0]?.[0] ?? page

  return (
    <aside className="sidebar">
      <button className="brand-lockup" onClick={() => onNavigate('Bütün elanlar')} aria-label="Yoldaş — Bütün elanlar">
        <img className="brand-logo" src={theme === 'dark' ? logoDark : logoLight} alt="Yoldaş" />
      </button>
      <div className="sidebar-scroll">
        <div className="nav-group">
          {primaryNav.map(({ label, icon: Icon }) => (
            <button key={label} className={'side-link ' + (activePage === label ? 'selected' : '')} onClick={() => onNavigate(label)} aria-current={activePage === label ? 'page' : undefined}>
              <Icon size={19} /><span>{label}</span>
              {label === 'Bütün elanlar' && <i className="nav-indicator" />}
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
      <div className="sidebar-version"><span className="status-light" /> LogisticsApp <span>v1.0</span></div>
    </aside>
  )
}
