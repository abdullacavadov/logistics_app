import { AppRouter } from './app/router'
import BrowserPermissionGate from './features/auth/BrowserPermissionGate'

export default function App() {
  return <BrowserPermissionGate><AppRouter /></BrowserPermissionGate>
}
