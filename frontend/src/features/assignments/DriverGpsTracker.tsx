import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../auth/hooks/useAuth'
import { api } from '../../lib/api'

type Assignment = {
  id: number
  status: string
  viewer_role: 'driver' | 'shipper'
}

export default function DriverGpsTracker() {
  const auth = useAuth()
  const isDriver = auth.data?.data.roles.includes('carrier') ?? false
  const assignments = useQuery({
    queryKey: ['driver-gps-assignments'],
    queryFn: async () => (await api.get<{ data: Assignment[] }>('/my/assignments')).data.data,
    enabled: Boolean(auth.data?.data.user && isDriver && typeof navigator !== 'undefined' && navigator.geolocation),
    refetchInterval: 30000,
    staleTime: 10000,
  })

  useEffect(() => {
    if (!isDriver || !navigator.geolocation || !assignments.data) return
    const active = assignments.data.filter(item => item.viewer_role === 'driver' && item.status === 'accepted')
    const watchIds = active.map(item => navigator.geolocation.watchPosition(
      async position => {
        try {
          await api.post(`/assignments/${item.id}/location`, {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy_m: position.coords.accuracy,
            recorded_at: new Date(position.timestamp).toISOString(),
          })
        } catch {
          // A later position update retries the API call.
        }
      },
      () => undefined,
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 },
    ))
    return () => watchIds.forEach(id => navigator.geolocation.clearWatch(id))
  }, [assignments.data, isDriver])

  return null
}
