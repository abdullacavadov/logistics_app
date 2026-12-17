import { useEffect, useState, type ReactNode } from 'react'
import { BellRing, MapPin, ShieldCheck } from 'lucide-react'
import { useAuth } from './hooks/useAuth'

type GeoPermission = 'granted' | 'denied' | 'prompt' | 'unsupported'

export default function BrowserPermissionGate({ children }: { children: ReactNode }) {
  const auth = useAuth()
  const roles = auth.data?.data.roles ?? []
  const isDriver = roles.includes('carrier')
  const [notifications, setNotifications] = useState<NotificationPermission | 'unsupported'>(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission)
  const [geolocation, setGeolocation] = useState<GeoPermission>('prompt')
  const [busy, setBusy] = useState<'notifications' | 'gps' | null>(null)
  const [message, setMessage] = useState('')

  useEffect(() => {
    setNotifications(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission)
    if (!navigator.geolocation || !navigator.permissions?.query) {
      setGeolocation('prompt')
      return
    }
    navigator.permissions.query({ name: 'geolocation' }).then((permission) => {
      setGeolocation(permission.state)
      permission.onchange = () => setGeolocation(permission.state)
    }).catch(() => setGeolocation('prompt'))
  }, [auth.data])

  if (auth.isLoading || !auth.data?.data.user) return children
  const notificationsGranted = notifications === 'granted'
  const gpsGranted = !isDriver || geolocation === 'granted'
  if (notificationsGranted && gpsGranted) return children

  async function requestNotifications() {
    setBusy('notifications')
    setMessage('')
    try {
      if (typeof Notification === 'undefined') {
        setNotifications('unsupported')
        setMessage('Bu brauzer bildiriş icazəsini dəstəkləmir. Dəstəklənən brauzerdən istifadə edin.')
      } else {
        const permission = await Notification.requestPermission()
        setNotifications(permission)
        if (permission !== 'granted') setMessage('Bildiriş icazəsi verilmədi. Brauzer sayt icazələrindən bildirişləri aktiv edin və yenidən cəhd edin.')
      }
    } finally {
      setBusy(null)
    }
  }

  function requestGps() {
    setBusy('gps')
    setMessage('')
    if (!navigator.geolocation) {
      setGeolocation('unsupported')
      setMessage('Bu brauzer GPS/geolokasiya funksiyasını dəstəkləmir.')
      setBusy(null)
      return
    }
    navigator.geolocation.getCurrentPosition(
      () => {
        setGeolocation('granted')
        setBusy(null)
      },
      (error) => {
        setGeolocation(error.code === error.PERMISSION_DENIED ? 'denied' : 'prompt')
        setMessage(error.code === error.PERMISSION_DENIED
          ? 'GPS icazəsi rədd edildi. Brauzer sayt icazələrindən məkanı aktiv edin və yenidən cəhd edin.'
          : 'GPS məlumatını almaq mümkün olmadı. Məkan xidmətlərini aktiv edib yenidən cəhd edin.')
        setBusy(null)
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    )
  }

  return (
    <div className="permission-gate-backdrop" role="presentation">
      <section className="permission-gate-modal" role="dialog" aria-modal="true" aria-labelledby="permission-gate-title">
        <div className="permission-gate-icon"><ShieldCheck size={26} /></div>
        <h2 id="permission-gate-title">İcazələri aktiv edin</h2>
        <p className="permission-gate-intro">YolDaş-dan istifadəni davam etdirmək üçün tələb olunan brauzer icazələrini verməlisiniz. İcazələr verilməyənə qədər bu pəncərə bağlanmayacaq.</p>
        <div className="permission-gate-item">
          <div className="permission-gate-item-icon"><BellRing size={20} /></div>
          <div className="permission-gate-item-copy">
            <strong>Push bildirişləri</strong>
            <span>Yeni müraciət və sifariş yenilikləri brauzerdə bildiriş kimi göstərilsin.</span>
            <small className={notificationsGranted ? 'is-granted' : 'is-pending'}>{notificationsGranted ? 'İcazə verilib' : notifications === 'denied' ? 'Brauzerdə bloklanıb' : notifications === 'unsupported' ? 'Brauzer dəstəkləmir' : 'İcazə tələb olunur'}</small>
          </div>
          {!notificationsGranted && <button type="button" onClick={requestNotifications} disabled={busy !== null}>{busy === 'notifications' ? 'Gözləyin…' : 'İcazə ver'}</button>}
        </div>
        {isDriver && <div className="permission-gate-item">
          <div className="permission-gate-item-icon"><MapPin size={20} /></div>
          <div className="permission-gate-item-copy">
            <strong>GPS izlənməsi</strong>
            <span>Yük sahibi sifarişi təsdiqlədikdə sürücünün məkanı avtomatik paylaşılacaq.</span>
            <small className={gpsGranted ? 'is-granted' : 'is-pending'}>{gpsGranted ? 'İcazə verilib' : geolocation === 'denied' ? 'Brauzerdə bloklanıb' : geolocation === 'unsupported' ? 'Brauzer dəstəkləmir' : 'İcazə tələb olunur'}</small>
          </div>
          {!gpsGranted && <button type="button" onClick={requestGps} disabled={busy !== null}>{busy === 'gps' ? 'GPS yoxlanılır…' : 'GPS icazəsi ver'}</button>}
        </div>}
        {message && <p className="permission-gate-error" role="alert">{message}</p>}
        <p className="permission-gate-footnote">İcazəni rədd etmisinizsə, brauzerin ünvan sətrindəki sayt parametrlərindən Bildirişlər və Məkan icazəsini dəyişin.</p>
      </section>
    </div>
  )
}
