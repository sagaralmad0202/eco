import { preload } from './query'
import { periodOf } from './periods'

/** The code of each page, loaded on its own. */
export const PAGES = {
  Orders: () => import('../pages/Orders'),
  OrderDetails: () => import('../pages/OrderDetails'),
  Products: () => import('../pages/Products'),
  ProductEditor: () => import('../pages/ProductEditor'),
  Transactions: () => import('../pages/Transactions'),
  Stock: () => import('../pages/Stock'),
  Categories: () => import('../pages/Categories'),
  Messages: () => import('../pages/Messages'),
  Customers: () => import('../pages/Customers'),
  CustomerDetails: () => import('../pages/CustomerDetails'),
  Reviews: () => import('../pages/Reviews'),
  Coupons: () => import('../pages/Coupons'),
  SalesReport: () => import('../pages/SalesReport'),
  NotificationsPage: () => import('../pages/NotificationsPage'),
  Performance: () => import('../pages/Performance'),
  Account: () => import('../pages/Account'),
}

export const dashboardParams = ({ category, state, method, ...filters }) => ({
  ...periodOf(filters),
  category,
  state,
  method,
})

const CATEGORIES = ['/admin/categories']
// [address, its code, what it asks the server for]
const ROUTES = [
  [/^\/$/, null, (filters) => [['/admin/dashboard', dashboardParams(filters)], CATEGORIES]],
  [/^\/reports$/, PAGES.SalesReport, (filters) => [['/admin/reports/sales', periodOf(filters)]]],
  [/^\/orders$/, PAGES.Orders, (filters) => [['/admin/orders', filters]]],
  [/^\/orders\/([^/]+)$/, PAGES.OrderDetails, (_, id) => [[`/admin/orders/${id}`]]],
  [/^\/transactions$/, PAGES.Transactions, (filters) => [['/admin/payments', filters]]],
  [/^\/products$/, PAGES.Products, (filters) => [['/admin/products', filters], CATEGORIES]],
  [/^\/products\/new$/, PAGES.ProductEditor, () => [CATEGORIES]],
  [/^\/products\/([^/]+)$/, PAGES.ProductEditor, (_, id) => [[`/admin/products/${id}`], CATEGORIES]],
  [/^\/stock$/, PAGES.Stock, (filters) => [['/admin/stock', filters]]],
  [/^\/categories$/, PAGES.Categories, () => [CATEGORIES]],
  [/^\/messages$/, PAGES.Messages, (filters) => [['/admin/messages', filters]]],
  [/^\/customers$/, PAGES.Customers, (filters) => [['/admin/customers', filters], ['/admin/customers/summary']]],
  [/^\/customers\/([^/]+)$/, PAGES.CustomerDetails, (_, id) => [[`/admin/customers/${id}`]]],
  [/^\/reviews$/, PAGES.Reviews, (filters) => [['/admin/reviews', filters]]],
  [/^\/coupons$/, PAGES.Coupons, (filters) => [['/admin/coupons', filters]]],
  [/^\/notifications$/, PAGES.NotificationsPage, (filters) => [['/notifications', filters]]],
  [/^\/performance$/, PAGES.Performance, (filters) => [['/admin/performance', filters]]],
  [/^\/account/, PAGES.Account, () => []],
]

/** Loads a page's code and data ahead of the click. `href` is an address in this app. */
export function prepare(href) {
  const { pathname, searchParams } = new URL(href, window.location.origin)
  for (const [pattern, code, asks] of ROUTES) {
    const found = pattern.exec(pathname)
    if (!found) continue
    const data = asks(Object.fromEntries(searchParams), found[1]).map(([path, params]) => preload(path, params))
    return Promise.allSettled([code?.(), ...data])
  }
  return Promise.resolve()
}

const MENU = [
  '/orders',
  '/products',
  '/transactions',
  '/customers',
  '/stock',
  '/messages',
  '/reviews',
  '/coupons',
  '/reports',
  '/',
]

/** Gets the menu's pages ready one after another, so they never compete with the page on screen. */
export function prepareMenu() {
  let stopped = false
  const timer = setTimeout(async () => {
    if (navigator.connection?.saveData) return
    for (const href of MENU) {
      if (stopped) return
      await prepare(href)
    }
    if (!stopped) Object.values(PAGES).forEach((code) => code().catch(() => {}))
  }, 1500)
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}
