import { lazy, Suspense } from 'react'
import { createBrowserRouter, createHashRouter, Navigate } from 'react-router-dom'
import { PublicLayout } from '../layouts/PublicLayout'
import { AuthLayout } from '../layouts/AuthLayout'
import { CustomerLayout } from '../layouts/CustomerLayout'
import { RiderLayout } from '../layouts/RiderLayout'
import { LaundryLayout } from '../layouts/LaundryLayout'
import { AdminLayout } from '../layouts/AdminLayout'
import { TeamHomeRedirect } from '../layouts/TeamHomeRedirect'
import { PageSkeleton } from '../components/ui/Spinner'
import { RouteError } from '../components/navigation/RouteError'
import { withStaleReload } from '../utils/staleBuild'

const page = (load) => {
  const Page = lazy(withStaleReload(load))
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Page />
    </Suspense>
  )
}

// Log in and Sign up are one page with two tabs: sharing the element means switching
// tabs never reloads the page or flashes a loading skeleton.
const authTabs = page(() => import('../pages/LoginPage'))

const pages = [
  {
    element: <PublicLayout />,
    children: [
      { path: '/', element: page(() => import('../pages/HomePage')) },
      { path: '/services', element: page(() => import('../pages/ServicesPage')) },
    ],
  },
  {
    element: <AuthLayout />,
    children: [
      { path: '/login', element: authTabs },
      { path: '/register', element: authTabs },
      { path: '/team-login', element: page(() => import('../pages/TeamLoginPage')) },
      { path: '/forgot-password', element: page(() => import('../pages/ForgotPasswordPage')) },
      { path: '/reset-password', element: page(() => import('../pages/ResetPasswordPage')) },
    ],
  },
  {
    path: '/customer',
    element: <CustomerLayout />,
    children: [
      { index: true, element: page(() => import('../pages/DashboardPage')) },
      { path: 'book', element: page(() => import('../pages/BookLaundryPage')) },
      { path: 'orders', element: page(() => import('../pages/MyOrdersPage')) },
      { path: 'orders/:orderId', element: page(() => import('../pages/OrderDetailsPage')) },
      { path: 'orders/:orderId/bill', element: page(() => import('../pages/OrderBillPage')) },
      { path: 'orders/:orderId/confirmation', element: page(() => import('../pages/BookingConfirmationPage')) },
      { path: 'orders/:orderId/tracking', element: page(() => import('../pages/LiveTrackingPage')) },
      { path: 'tracking', element: page(() => import('../pages/LiveTrackingPage').then((m) => ({ default: m.TrackingLatest }))) },
      { path: 'profile', element: page(() => import('../pages/ProfilePage')) },
      { path: 'notifications', element: page(() => import('../pages/NotificationsPage')) },
      { path: 'help', element: page(() => import('../pages/HelpPage')) },
      { path: 'addresses', element: page(() => import('../pages/AddressesPage')) },
      { path: '*', element: <Navigate to="/customer" replace /> },
    ],
  },
  {
    path: '/rider',
    element: <RiderLayout />,
    children: [
      { index: true, element: page(() => import('../pages/rider/RiderTodayPage')) },
      { path: 'pickups', element: page(() => import('../pages/rider/RiderPickupsPage')) },
      { path: 'deliveries', element: page(() => import('../pages/rider/RiderDeliveriesPage')) },
      { path: 'history', element: page(() => import('../pages/rider/RiderHistoryPage')) },
      { path: 'stops/:ref', element: page(() => import('../pages/rider/RiderStopPage')) },
      { path: '*', element: <Navigate to="/rider" replace /> },
    ],
  },
  {
    path: '/laundry',
    element: <LaundryLayout />,
    children: [
      { index: true, element: page(() => import('../pages/laundry/LaundryTodayPage')) },
      { path: 'pickups', element: page(() => import('../pages/laundry/LaundryPickupsPage')) },
      { path: 'intake', element: page(() => import('../pages/laundry/LaundryIntakePage')) },
      { path: 'process', element: page(() => import('../pages/laundry/LaundryProcessPage')) },
      { path: 'dispatch', element: page(() => import('../pages/laundry/LaundryDispatchPage')) },
      { path: 'history', element: page(() => import('../pages/laundry/LaundryHistoryPage')) },
      { path: '*', element: <Navigate to="/laundry" replace /> },
    ],
  },
  {
    path: '/admin',
    element: <AdminLayout />,
    children: [
      { index: true, element: page(() => import('../pages/admin/AdminOverviewPage')) },
      { path: 'orders', element: page(() => import('../pages/admin/AdminOrdersPage')) },
      { path: 'alerts', element: page(() => import('../pages/admin/AdminAlertsPage')) },
      { path: 'laundries', element: page(() => import('../pages/admin/AdminLaundriesPage')) },
      { path: 'team', element: page(() => import('../pages/admin/AdminTeamPage')) },
      { path: 'bags', element: page(() => import('../pages/admin/AdminBagsPage')) },
      { path: 'services', element: page(() => import('../pages/admin/AdminServicesPage')) },
      { path: 'payments', element: page(() => import('../pages/admin/AdminPaymentsPage')) },
      { path: 'settings', element: page(() => import('../pages/admin/AdminSettingsPage')) },
      { path: 'activity', element: page(() => import('../pages/admin/AdminActivityPage')) },
      { path: '*', element: <Navigate to="/admin" replace /> },
    ],
  },
  // Old team links go to the right portal.
  { path: '/staff/*', element: <TeamHomeRedirect /> },
  { path: '*', element: page(() => import('../pages/NotFoundPage')) },
]

// One error screen for every route, instead of React Router's developer page.
const routes = [{ errorElement: <RouteError />, children: pages }]

// Hash routing only for static previews where the host can't rewrite to index.html.
export const router = import.meta.env.VITE_HASH_ROUTER === 'true' ? createHashRouter(routes) : createBrowserRouter(routes)
