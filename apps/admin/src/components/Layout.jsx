import {
  AppstoreFilled,
  AppstoreOutlined,
  BarChartOutlined,
  BellOutlined,
  CloseOutlined,
  CreditCardFilled,
  CreditCardOutlined,
  ExportOutlined,
  HomeFilled,
  HomeOutlined,
  InboxOutlined,
  LogoutOutlined,
  MailFilled,
  MailOutlined,
  MenuFoldOutlined,
  MenuOutlined,
  MenuUnfoldOutlined,
  MoonOutlined,
  PlusCircleFilled,
  PlusCircleOutlined,
  RightOutlined,
  SearchOutlined,
  SettingFilled,
  SettingOutlined,
  ShopOutlined,
  ShoppingFilled,
  ShoppingOutlined,
  SkinFilled,
  SkinOutlined,
  StarFilled,
  StarOutlined,
  SunOutlined,
  TagFilled,
  TagOutlined,
  TeamOutlined,
} from '@ant-design/icons'
import { Suspense, useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { notify } from '../lib/notify'
import { useAuth } from '../lib/auth'
import { count } from '../lib/format'
import { useMarker } from '../lib/motion'
import { prepare, prepareMenu } from '../lib/pages'
import { setDark, useDark } from '../lib/theme'
import { TitleSlot } from '../lib/titleSlot'
import { todoItems } from '../lib/todo'
import { useApi } from '../lib/useApi'
import Assistant from './Assistant'
import ErrorBoundary from './ErrorBoundary'
import { Avatar, IconButton } from './ui'

// [address, name, icon, icon when chosen, what its badge counts, how a screen reader says it]
const GROUPS = [
  [
    'Main menu',
    [
      ['/', 'Dashboard', HomeOutlined, HomeFilled],
      ['/orders', 'Orders', ShoppingOutlined, ShoppingFilled, 'toPack', 'to pack'],
      ['/customers', 'Customers', TeamOutlined, TeamOutlined],
      ['/coupons', 'Coupons', TagOutlined, TagFilled],
      ['/categories', 'Categories', AppstoreOutlined, AppstoreFilled],
      ['/transactions', 'Transactions', CreditCardOutlined, CreditCardFilled, 'refunds', 'to check'],
      ['/reports', 'Sales report', BarChartOutlined, BarChartOutlined],
      ['/messages', 'Messages', MailOutlined, MailFilled, 'messages', 'new'],
    ],
  ],
  [
    'Product',
    [
      ['/products/new', 'Add product', PlusCircleOutlined, PlusCircleFilled],
      ['/products', 'Products', SkinOutlined, SkinFilled],
      ['/stock', 'Stock', InboxOutlined, InboxOutlined, 'outOfStock', 'out of stock'],
      ['/reviews', 'Reviews', StarOutlined, StarFilled],
    ],
  ],
  ['Admin', [['/account', 'Account & settings', SettingOutlined, SettingFilled]]],
]
const ADDRESSES = GROUPS.flatMap(([, items]) => items.map(([to]) => to))
/** The menu item a page belongs to: the longest address that starts it. */
const itemOf = (pathname) =>
  ADDRESSES.filter((to) => pathname === to || (to !== '/' && pathname.startsWith(`${to}/`))).sort(
    (a, b) => b.length - a.length,
  )[0]

const SHOP_URL = import.meta.env.VITE_SHOP_URL || (import.meta.env.DEV ? 'http://localhost:5173' : '')
const SLIM_KEY = 'eco-admin-slim-menu'

const Logo = () => (
  <span className="flex items-center gap-2.5">
    <span
      aria-hidden
      className="grid size-9 shrink-0 place-items-center rounded-lg bg-action text-xl/none font-bold text-on-action"
    >
      e
    </span>
    <span className="text-2xl/9 font-bold group-data-slim/menu:sr-only">eco</span>
  </span>
)

function NavItem({ item: [to, label, Outline, Filled, , meaning], badge, onNavigate }) {
  const chosen = itemOf(useLocation().pathname) === to
  const Icon = chosen ? Filled : Outline
  return (
    <li>
      <NavLink
        to={to}
        end
        onClick={onNavigate}
        title={label}
        data-chosen={chosen}
        aria-current={chosen ? 'page' : undefined}
        className={`group relative flex h-11 items-center gap-3 rounded-md px-3.5 text-[15px] transition-colors xl:h-10 ${
          chosen ? 'font-bold text-on-action' : 'text-fg-secondary hover:bg-surface-muted hover:text-fg'
        }`}
      >
        <Icon className="size-5 transition-transform group-hover:scale-110 group-active:scale-90" aria-hidden />
        <span className="truncate group-data-slim/menu:sr-only">{label}</span>
        {badge > 0 && (
          <span
            key={badge}
            className={`ml-auto animate-pop rounded-full px-2 text-xs/5 font-bold tabular-nums group-data-slim/menu:absolute group-data-slim/menu:top-0 group-data-slim/menu:right-0 group-data-slim/menu:px-1.5 ${
              chosen ? 'bg-surface text-fg-accent' : 'bg-mint text-fg-accent'
            }`}
          >
            {count(badge)}
            <span className="sr-only"> {meaning}</span>
          </span>
        )}
      </NavLink>
    </li>
  )
}

/** A pill with the sun on one side and the moon on the other. */
function ThemeSwitch({ className = '' }) {
  const dark = useDark()
  const side = (on) =>
    `relative grid size-7 place-items-center transition-colors ${on ? 'text-on-action' : 'text-fg-tertiary'}`
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Dark mode"
      title="Dark mode"
      onClick={(event) => setDark(!dark, event.currentTarget)}
      className={`relative h-9 shrink-0 items-center rounded-full bg-surface-muted p-1 ${className}`}
    >
      <span
        aria-hidden
        className={`absolute top-1 left-1 size-7 rounded-full bg-action transition-transform duration-240 ${dark ? 'translate-x-7' : ''}`}
      />
      <span className={side(!dark)}>
        <SunOutlined className="size-4" aria-hidden />
      </span>
      <span className={side(dark)}>
        <MoonOutlined className="size-4" aria-hidden />
      </span>
    </button>
  )
}

function Sidebar({ todo, slim, onSlim, onNavigate }) {
  const { user, logout } = useAuth()
  // Read here so that a page change redraws the menu, and the highlight moves with it.
  useLocation()
  const { box, marker } = useMarker()
  return (
    <div
      data-slim={slim || undefined}
      className="group/menu flex h-full flex-col overflow-x-hidden overflow-y-auto px-4 pb-5"
    >
      <div className="flex h-16 shrink-0 items-center justify-between group-data-slim/menu:h-28 group-data-slim/menu:flex-col group-data-slim/menu:justify-center group-data-slim/menu:gap-2 xl:h-24">
        <Link to="/" onClick={onNavigate} aria-label="eco admin, dashboard">
          <Logo />
        </Link>
        {onSlim && (
          <IconButton
            icon={slim ? MenuUnfoldOutlined : MenuFoldOutlined}
            label={slim ? 'Show the menu names' : 'Hide the menu names'}
            onClick={onSlim}
          />
        )}
      </div>
      <nav aria-label="Main" ref={box} className="relative">
        <span ref={marker} aria-hidden className="marker bg-action" />
        {GROUPS.map(([heading, items], i) => (
          <div key={heading}>
            <p className={`${i ? 'mt-5' : ''} mb-1.5 px-1 text-[13px] text-fg-tertiary group-data-slim/menu:sr-only`}>
              {heading}
            </p>
            <ul
              className={`space-y-0.5 ${i ? 'group-data-slim/menu:mt-3 group-data-slim/menu:border-t group-data-slim/menu:border-line group-data-slim/menu:pt-3' : ''}`}
            >
              {items.map((item) => (
                <NavItem key={item[0]} item={item} badge={todo?.[item[4]]} onNavigate={onNavigate} />
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="mt-auto pt-6">
        {onNavigate && <ThemeSwitch className="mb-4 flex sm:hidden" />}
        <div className="flex items-center gap-2.5 group-data-slim/menu:flex-col">
          <Avatar user={user} />
          <div className="min-w-0 flex-1 group-data-slim/menu:sr-only">
            <p className="truncate font-bold">{user.fullName}</p>
            <p className="truncate text-xs text-fg-tertiary">{user.email}</p>
          </div>
          <IconButton
            icon={LogoutOutlined}
            label="Sign out"
            onClick={() => logout().catch((error) => notify.error('Could not sign out', error.message))}
          />
        </div>
        {SHOP_URL && (
          <a
            href={SHOP_URL}
            target="_blank"
            rel="noreferrer"
            title="Your shop"
            className="card mt-4 flex h-11 items-center gap-2.5 px-3.5 font-bold transition-colors hover:bg-surface-muted"
          >
            <ShopOutlined className="size-5" aria-hidden />
            <span className="group-data-slim/menu:sr-only">Your shop</span>
            <ExportOutlined className="ml-auto size-4 text-fg-tertiary group-data-slim/menu:hidden" aria-hidden />
          </a>
        )}
      </div>
    </div>
  )
}

/** The bell: what waits for somebody, from every page. */
function Waiting({ todo }) {
  const list = useRef(null)
  const items = todo ? todoItems(todo) : []
  return (
    <>
      <button
        type="button"
        popoverTarget="waiting"
        title="Waiting for you"
        aria-label={items.length ? `Waiting for you: ${items.length} kinds of work` : 'Waiting for you: nothing'}
        className="relative grid size-10 shrink-0 place-items-center rounded-full text-fg-secondary transition hover:bg-surface-muted hover:text-fg"
      >
        <BellOutlined className="size-5.5" aria-hidden />
        {items.length > 0 && (
          <span aria-hidden className="absolute top-2 right-2 size-2.5 rounded-full border-2 border-surface bg-dot-danger" />
        )}
      </button>
      <div
        ref={list}
        id="waiting"
        popover="auto"
        className="fixed inset-auto top-16 right-4 m-0 w-72 rounded-lg border border-line bg-surface-raised p-2 text-fg shadow-dialog xl:top-20"
      >
        <p className="px-3 pt-2 pb-1.5 font-bold">Waiting for you</p>
        {items.length ? (
          <ul>
            {items.map(({ n, label, to, icon: Icon }) => (
              <li key={to}>
                <Link
                  to={to}
                  onClick={() => list.current.hidePopover?.()}
                  className="flex h-11 items-center gap-2.5 rounded-md px-3 transition-colors hover:bg-surface-muted"
                >
                  <Icon className="size-5 text-fg-accent" aria-hidden />
                  <span>
                    <strong>{count(n)}</strong> {label}
                  </span>
                  <RightOutlined className="ml-auto size-3.5 text-fg-tertiary" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-3 pb-3 text-fg-secondary">Nothing right now.</p>
        )}
      </div>
    </>
  )
}

function OrderSearch({ className }) {
  const navigate = useNavigate()
  return (
    <form
      role="search"
      className={className}
      onSubmit={(event) => {
        event.preventDefault()
        const q = new FormData(event.currentTarget).get('q').trim()
        if (!q) return
        event.currentTarget.reset()
        navigate(`/orders?q=${encodeURIComponent(q)}`)
      }}
    >
      <div className="relative">
        <SearchOutlined
          className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-fg-tertiary"
          aria-hidden
        />
        <input
          name="q"
          type="search"
          maxLength={100}
          aria-label="Find an order"
          placeholder="Find an order: number, name or phone"
          className="field h-11 rounded-full pl-11"
        />
      </div>
    </form>
  )
}

// Pointing at a link, touching it or reaching it with Tab gets its page ready.
let aim
const getReady = (delay) => (event) => {
  const link = event.target.closest?.('a[href]')
  clearTimeout(aim)
  if (link && link.origin === window.location.origin) aim = setTimeout(() => prepare(link.href), delay)
}
const AHEAD = {
  // A short wait, so that passing over a list does not load every row.
  onPointerOver: getReady(60),
  onPointerDown: getReady(0),
  onFocus: getReady(60),
}

const visited = new Set()

/** The entrance plays the first time a page is opened. After that it would only be a wait. */
function Page({ pathname, children }) {
  const [seen] = useState(() => visited.has(pathname))
  useEffect(() => {
    visited.add(pathname)
  }, [pathname])
  return (
    <div data-seen={seen || undefined} className={seen ? undefined : 'animate-page'}>
      <ErrorBoundary>{children}</ErrorBoundary>
    </div>
  )
}

export default function Layout() {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const [slim, setSlim] = useState(() => {
    try {
      return localStorage.getItem(SLIM_KEY) === 'yes'
    } catch {
      return false
    }
  })
  const [titleSlot, setTitleSlot] = useState(null)
  const [open, setOpen] = useState(false)
  const drawer = useRef(null)
  // The counts follow what is saved here, and orders that came in meanwhile (see query.js).
  const { data: todo } = useApi('/admin/todo')

  useEffect(() => prepareMenu(), [])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  useEffect(() => {
    if (open) drawer.current.showModal()
    else drawer.current.close()
  }, [open])

  const toggleSlim = () => {
    try {
      localStorage.setItem(SLIM_KEY, slim ? 'no' : 'yes')
    } catch {
      // Private window: the choice lasts until the tab closes.
    }
    setSlim(!slim)
  }

  return (
    <div className={`min-h-dvh ${slim ? 'xl:pl-20' : 'xl:pl-65'}`} {...AHEAD}>
      <a
        href="#content"
        className="sr-only z-50 rounded-md bg-action px-4 py-2 text-on-action focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to the page
      </a>
      <aside className={`fixed inset-y-0 left-0 z-30 hidden bg-surface shadow-card xl:block ${slim ? 'w-20' : 'w-65'}`}>
        <Sidebar todo={todo} slim={slim} onSlim={toggleSlim} />
      </aside>
      <dialog
        ref={drawer}
        aria-label="Menu"
        onClose={() => setOpen(false)}
        onClick={(event) => event.target === drawer.current && setOpen(false)}
        className="drawer m-0 h-dvh max-h-none w-72 max-w-[85vw] bg-surface text-fg xl:hidden"
      >
        <IconButton
          icon={CloseOutlined}
          label="Close menu"
          onClick={() => setOpen(false)}
          className="absolute top-3 right-3 z-10"
        />
        <Sidebar todo={todo} onNavigate={() => setOpen(false)} />
      </dialog>

      <header className="sticky top-0 z-20 flex h-16 items-center gap-2 bg-surface px-4 shadow-card sm:gap-4 sm:px-6 xl:h-24">
        <IconButton
          icon={MenuOutlined}
          label="Open menu"
          aria-expanded={open}
          onClick={() => setOpen(true)}
          className="-ml-2 xl:hidden"
        />
        <div ref={setTitleSlot} className="min-w-0 flex-1" />
        <OrderSearch className="hidden w-full max-w-90 md:block" />
        <Assistant />
        <Waiting todo={todo} />
        <ThemeSwitch className="hidden sm:flex" />
        <Link to="/account" className="shrink-0 rounded-full" aria-label="Your account" title={user.fullName}>
          <Avatar user={user} />
        </Link>
      </header>
      <main id="content" tabIndex={-1} className="mx-auto max-w-360 p-4 outline-none sm:p-6">
        <TitleSlot value={titleSlot}>
          <Suspense
            fallback={
              <div role="status" className="py-20 text-center text-fg-secondary">
                Loading…
              </div>
            }
          >
            <Page key={pathname} pathname={pathname}>
              <Outlet />
            </Page>
          </Suspense>
        </TitleSlot>
      </main>
    </div>
  )
}
