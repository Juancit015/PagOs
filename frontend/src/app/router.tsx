import { Navigate, Route, Routes } from 'react-router-dom'

import AboutPage from '../features/about/AboutPage'
import LoginPage from '../features/auth/LoginPage'
import RegisterPage from '../features/auth/RegisterPage'
import DashboardPage from '../features/dashboard/DashboardPage'
import ImportsPage from '../features/imports/ImportsPage'
import PaymentsPage from '../features/payments/PaymentsPage'
import ProfilePage from '../features/profile/ProfilePage'
import StatsPage from '../features/stats/StatsPage'
import AppLayout from './AppLayout'
import { ProtectedRoute, PublicOnlyRoute } from './RouteGuards'

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<PublicOnlyRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="/payments" element={<PaymentsPage />} />
          <Route path="/stats" element={<StatsPage />} />
          <Route path="/imports" element={<ImportsPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/about" element={<AboutPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
