import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { MarketplaceSidebar } from './MarketplaceSidebar'
import { pagePaths } from '../config/navigation'

export function MyWorkspaceSidebar() {
  const location = useLocation()
  const navigate = useNavigate()
  const [theme] = useState<'light' | 'dark'>('light')
  const exactPage = Object.entries(pagePaths).find(([, path]) => path === location.pathname)?.[0]
  const parentPage = Object.entries(pagePaths)
    .filter(([, path]) => path !== '/' && location.pathname.startsWith(path + '/'))
    .sort((a, b) => b[1].length - a[1].length)[0]?.[0]
  const page = exactPage ?? (location.pathname === '/my/business-places' || location.pathname.startsWith('/my/business-places/') ? 'Məkanlar' : parentPage) ?? 'Bütün elanlar'

  return <MarketplaceSidebar theme={theme} page={page} onNavigate={(label) => navigate(pagePaths[label] ?? '/')} />
}
