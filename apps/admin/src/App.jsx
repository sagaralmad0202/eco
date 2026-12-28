import { lazy, Suspense, useEffect, useState } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { Notifications } from './components/Notifications'
import Layout from './components/Layout'
import { Button, Empty, LoadError } from './components/ui'
import { useAuth } from './lib/auth'
import { PAGES } from './lib/pages'
import Dashboard from './pages/Dashboard'
import SignIn from './pages/SignIn'

const Orders = lazy(PAGES.Orders)
const OrderDetails = lazy(PAGES.OrderDetails)
const Products = lazy(PAGES.Products)
const ProductEditor = lazy(PAGES.ProductEditor)
const Transactions = lazy(PAGES.Transactions)
const Stock = lazy(PAGES.Stock)
const Categories = lazy(PAGES.Categories)
const Messages = lazy(PAGES.Messages)
const Customers = lazy(PAGES.Customers)
const CustomerDetails = lazy(PAGES.CustomerDetails)
const Reviews = lazy(PAGES.Reviews)
const Coupons = lazy(PAGES.Coupons)
const SalesReport = lazy(PAGES.SalesReport)
const NotificationsPage = lazy(PAGES.NotificationsPage)
const Performance = lazy(PAGES.Performance)
const Account = lazy(PAGES.Account)

const Loading = ({ children }) => (
  <div role="status" className="flex min-h-60 flex-col items-center justify-center gap-1 px-6 text-center text-fg-secondary">
    Loading…
    {children}
  </div>
)

/** The first thing a visit asks for, so this is where a server that was asleep is waited for. */
function CheckingSession() {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 8_000)
    return () => clearTimeout(timer)
  }, [])
  return <Loading>{slow && <p>Waiting for the server. After a break it can need a few minutes to start.</p>}</Loading>
}

function RequireAdmin() {
  const { user, problem, checkAgain } = useAuth()
  const location = useLocation()
  if (problem) return <LoadError error={problem} onRetry={checkAgain} />
  if (user === undefined) return <CheckingSession />
  if (!user) return <Navigate to="/sign-in" replace state={{ from: location.pathname + location.search }} />
  return <Outlet />
}

const NotFound = () => (
  <div className="card">
    <Empty title="This page does not exist">
      <Button to="/" className="mt-4">
        Go to the dashboard
      </Button>
    </Empty>
  </div>
)

/** The screen was called Payments before. */
const OldPayments = () => <Navigate to={{ pathname: '/transactions', search: useLocation().search }} replace />

export default function App() {
  return (
    <>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/sign-in" element={<SignIn />} />
          <Route element={<RequireAdmin />}>
            <Route element={<Layout />}>
              <Route index element={<Dashboard />} />
              <Route path="orders" element={<Orders />} />
              <Route path="orders/:id" element={<OrderDetails />} />
              <Route path="products" element={<Products />} />
              <Route path="products/new" element={<ProductEditor />} />
              <Route path="products/:id" element={<ProductEditor />} />
              <Route path="transactions" element={<Transactions />} />
              <Route path="payments" element={<OldPayments />} />
              <Route path="stock" element={<Stock />} />
              <Route path="categories" element={<Categories />} />
              <Route path="messages" element={<Messages />} />
              <Route path="customers" element={<Customers />} />
              <Route path="customers/:id" element={<CustomerDetails />} />
              <Route path="reviews" element={<Reviews />} />
              <Route path="coupons" element={<Coupons />} />
              <Route path="reports" element={<SalesReport />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="performance" element={<Performance />} />
              <Route path="account" element={<Account />} />
              <Route path="account/security" element={<Account />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Route>
        </Routes>
      </Suspense>
      <Notifications />
    </>
  )
}
