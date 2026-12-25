import { Navigate, Route, Routes } from 'react-router-dom'
import MarketplacePage from '../features/marketplace/pages/MarketplacePage'
import { pagePaths } from '../features/marketplace/config/navigation'
import LoginPage from '../features/auth/LoginPage'
import RegisterPage from '../features/auth/RegisterPage'
import VerifyPhonePage from '../features/auth/VerifyPhonePage'
import RequireAuth from '../features/auth/RequireAuth'
import MyLoadsPage from '../features/loads/MyLoadsPage'
import LoadFormPage from '../features/loads/LoadFormPage'
import LoadDetailsPage from '../features/loads/LoadDetailsPage'
import LoadsMapPage from '../features/loads/map/LoadsMapPage'
import VehiclesPage from '../features/vehicles/VehiclesPage'
import OffersPage from '../features/offers/OffersPage'
import RouteFormPage from '../features/offers/RouteFormPage'
import SubscriptionPage from '../features/subscriptions/SubscriptionPage'
import AdminSubscriptionPlansPage from '../features/subscriptions/AdminSubscriptionPlansPage'
import AssignmentsPage from '../features/assignments/AssignmentsPage'
import DriverOffersPage from '../features/assignments/DriverOffersPage'
import BusinessPlacesPage from '../features/business-places/BusinessPlacesPage'
import PublicBusinessPlacesPage from '../features/business-places/PublicBusinessPlacesPage'
import BusinessPlaceCheckoutPage from '../features/business-places/BusinessPlaceCheckoutPage'
import ProfilePage from '../features/account/ProfilePage'
import PhoneChangeVerifyPage from '../features/account/PhoneChangeVerifyPage'
import ForgotPasswordPage from '../features/account/ForgotPasswordPage'

export function AppRouter() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/verify-phone" element={<VerifyPhonePage />} />
      <Route path="/forget-password" element={<ForgotPasswordPage />} />
      <Route path="/profile" element={<RequireAuth><ProfilePage /></RequireAuth>} />
      <Route path="/profile/verify-phone" element={<RequireAuth><PhoneChangeVerifyPage /></RequireAuth>} />
      <Route path="/my/loads" element={<RequireAuth><MyLoadsPage /></RequireAuth>} />
      <Route path="/loads/new" element={<RequireAuth><LoadFormPage /></RequireAuth>} />
      <Route path="/loads/map" element={<LoadsMapPage />} />
      <Route path="/map" element={<Navigate to="/loads/map" replace />} />
      <Route path="/loads/:id" element={<LoadDetailsPage />} />
      <Route path="/loads/:id/edit" element={<RequireAuth><LoadFormPage /></RequireAuth>} />
      <Route path="/my/vehicles" element={<RequireAuth><VehiclesPage /></RequireAuth>} />
      <Route path="/my/routes" element={<RequireAuth><OffersPage /></RequireAuth>} />
      <Route path="/my/offers" element={<Navigate to="/my/routes" replace />} />
      <Route path="/my/routes/new" element={<RequireAuth><RouteFormPage /></RequireAuth>} />
      <Route path="/my/assignments" element={<RequireAuth><AssignmentsPage /></RequireAuth>} />
      <Route path="/drivers/offers" element={<RequireAuth><DriverOffersPage /></RequireAuth>} />
      <Route path="/pricing-analytics" element={<SubscriptionPage />} />
      <Route path="/business-places" element={<PublicBusinessPlacesPage />} />
      <Route path="/my/business-places" element={<RequireAuth><BusinessPlacesPage /></RequireAuth>} />
      <Route path="/my/business-places/checkout/:id" element={<RequireAuth><BusinessPlaceCheckoutPage /></RequireAuth>} />
      <Route path="/admin/subscription-plans" element={<RequireAuth><AdminSubscriptionPlansPage /></RequireAuth>} />
      {Object.values(pagePaths).filter((path) => path !== '/loads/map' && path !== '/my/loads' && path !== '/my/offers' && path !== '/my/routes' && path !== '/my/vehicles' && path !== '/my/assignments' && path !== '/pricing-analytics' && path !== '/profile' && path !== '/business-places' && path !== '/my/business-places').map((path) => (
        <Route key={path} path={path} element={<MarketplacePage />} />
      ))}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
