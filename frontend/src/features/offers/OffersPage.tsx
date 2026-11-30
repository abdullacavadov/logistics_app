import { useState } from 'react'
import { usePersistentTheme } from '../marketplace/hooks/usePersistentTheme'
import { useLocation, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Route, XCircle } from 'lucide-react'
import { MarketplaceSidebar } from '../marketplace/components/MarketplaceSidebar'
import { MarketplaceTopbar } from '../marketplace/components/MarketplaceTopbar'
import { MarketplaceMobileNav } from '../marketplace/components/MarketplaceMobileNav'
import { primaryNav, secondaryNav, pagePaths } from '../marketplace/config/navigation'
import { useAuth, useLogout } from '../auth/hooks/useAuth'
import { formatUsdPrice } from '../../lib/money'
import { routesApi, type CarrierRoute } from './routesApi'

const statusLabel: Record<CarrierRoute['status'], string> = { pending_moderation: 'Moderasiya gözləyir', active: 'Aktiv', rejected: 'Rədd edilib', cancelled: 'Ləğv edilib' }

export default function OffersPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const auth = useAuth()
  const logout = useLogout()
  const [theme, setTheme] = usePersistentTheme()
  const [country, setCountry] = useState('AZ Azərbaycanca')
  const [showNotices, setShowNotices] = useState(false)
  const [showMobileMenu, setShowMobileMenu] = useState(false)
  const page = Object.entries(pagePaths).find(([, path]) => path === location.pathname)?.[0] ?? 'Marşrutlarım'
  const changePage = (label: string) => { navigate(pagePaths[label] ?? '/'); setShowMobileMenu(false) }
  const client = useQueryClient()
  const routes = useQuery({ queryKey: ['my-routes'], queryFn: routesApi.mine })
  const cancel = useMutation({ mutationFn: routesApi.cancel, onSuccess: () => client.invalidateQueries({ queryKey: ['my-routes'] }) })
  const routeError = routes.error as { response?: { data?: { message?: string; error?: { message?: string } } }; message?: string } | null
  const routeErrorText = routeError?.response?.data?.error?.message ?? routeError?.response?.data?.message ?? routeError?.message ?? 'Marşrutları əldə etmək mümkün olmadı.'

  return (
    <div className="app-shell" data-theme={theme}>
      <MarketplaceSidebar theme={theme} page={page} onNavigate={changePage} />
      <div className="workspace">
        <MarketplaceTopbar page={page} theme={theme} country={country} onCountryChange={setCountry} onNavigate={changePage} onToggleTheme={() => setTheme(v => v === 'light' ? 'dark' : 'light')} showNotices={showNotices} onToggleNotices={() => setShowNotices(v => !v)} onLogin={() => navigate('/login')} userName={auth.data?.data.user.name ?? null} onLogout={() => logout.mutate()} onToggleMobileMenu={() => setShowMobileMenu(v => !v)} />
        {showMobileMenu && <div className="mobile-menu-panel">{[...primaryNav, ...secondaryNav].map(({ label, icon: Icon }) => <button key={label} onClick={() => changePage(label)}><Icon size={18} />{label}</button>)}</div>}
        <main className="content-area"><section className="form-page">
          <div className="form-page-heading"><div><span className="overline">CARRIER WORKSPACE</span><h2>Marşrutlarım</h2><p>Daşıma marşrutlarınızı idarə edin. Marşrut yaratmaq üçün nəqliyyat vasitəsi əlavə etmək tələb olunmur.</p></div><button className="primary-button" onClick={() => navigate('/my/routes/new')}><Plus size={16} /> Marşrut əlavə et</button></div>
          <section className="my-loads-section"><div className="my-loads-section-heading"><div><h3>Marşrut siyahısı</h3><p>{routes.data?.length ?? 0} marşrut</p></div><button className="my-loads-refresh" onClick={() => routes.refetch()} disabled={routes.isFetching}>Yenilə</button></div>
            {routes.isLoading ? <div className="my-loads-state">Marşrutlar yüklənir…</div> : routes.isError ? <div className="my-loads-state"><strong>Marşrutları əldə etmək mümkün olmadı</strong><p>{routeErrorText}</p><button className="my-loads-refresh" onClick={() => routes.refetch()}>Yenidən yoxla</button></div> : !routes.data?.length ? <div className="my-loads-state"><Route size={30} /><strong>Hələ marşrut əlavə etməmisiniz</strong><p>İlk marşrutunuzu yaradın.</p><button className="primary-button" onClick={() => navigate('/my/routes/new')}><Plus size={16} /> Marşrut əlavə et</button></div> : <div className="my-loads-list">{routes.data.map(route => <article className="my-load-card" key={route.id}><div className="my-load-card-main"><div className="my-load-card-top"><span className="my-load-id">RTE-{route.id}</span><span className="my-load-status status-published">{statusLabel[route.status]}</span></div><h4>{route.from_country_name ?? '—'}{route.from_location_name ? `, ${route.from_location_name}` : ''} → {route.to_country_name ?? '—'}{route.to_location_name ? `, ${route.to_location_name}` : ''}</h4><div className="my-load-meta"><span>{route.is_ready_for_loading ? 'Yüklənməyə hazırdır' : route.loading_date ? new Date(route.loading_date).toLocaleDateString('az-AZ') : 'Tarix göstərilməyib'}</span><span>{Number(route.weight_tons).toLocaleString('az-AZ')} ton · {route.quantity} maşın · {route.load_vehicle_type_name ?? 'Yük yeri növü'}<br />{route.price_negotiable || route.price === null ? 'Qiymət razılaşma ilə' : formatUsdPrice(route.price, route.currency)}{route.additional_info ? <><br />{route.additional_info}</> : null}</span></div></div><div className="my-load-actions">{route.status === 'active' && <button className="outline-action is-danger" disabled={cancel.isPending} onClick={() => cancel.mutate(route.id)}><XCircle size={14} /> Ləğv et</button>}</div></article>)}</div>}
          </section>
        </section></main>
      </div>
      <MarketplaceMobileNav page={page} onNavigate={changePage} onToggleMore={() => setShowMobileMenu(v => !v)} />
    </div>
  )
}
