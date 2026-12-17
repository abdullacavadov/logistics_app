import { AppRouter } from './app/router'
import BrowserPermissionGate from './features/auth/BrowserPermissionGate'
import DriverGpsTracker from './features/assignments/DriverGpsTracker'

export default function App() {
  return <BrowserPermissionGate><DriverGpsTracker /><AppRouter /></BrowserPermissionGate>
}
