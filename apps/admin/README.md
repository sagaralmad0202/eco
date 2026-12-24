# eco admin

The website for running the eco shop: orders, transactions, products, categories, stock, customers, coupons, reviews, messages and sales. It is a separate React app next to the shop (`apps/web`). Only the admin account can sign in, with its email and password, and the server checks the role again on every request.

## Set the admin

Run `npm run admin:set` in `apps/backend` and type the name, email and password. That account becomes the only admin; every other admin becomes an ordinary customer. Run it again to change the password or the admin.

## Run it

1. Start the backend: `npm run dev` in `apps/backend`.
2. Copy `.env.example` to `.env` and set the port your backend uses.
3. Run `npm install` once, then `npm run dev`, and open http://localhost:5174.

Other commands: `npm test`, `npm run lint`, `npm run build`.

The screens show and change whatever database the backend is connected to. If that is the live one, a change here is live straight away.

## Putting it online (Netlify)

1. In Netlify, import this repository and set the base directory to `apps/admin`. `netlify.toml` has the rest.
2. The backend has to run this version of the code. Add the admin's address to its `CLIENT_ORIGIN` (comma-separated), and set `NODE_ENV=production` and `COOKIE_SECURE=true`. For Mira, also set `GEMINI_API_KEY` and `ASSISTANT_REAL_DATA` there, never in Netlify.
3. `public/_redirects` passes `/api` on to the backend. Change the address there if the backend moves.

## How it fits together

- `src/pages`: one file per screen. `src/components`: shared parts. `src/lib`: the API client, sign-in and formats.
- The server side is `apps/backend/src/routes/admin.routes.js` and `src/services/admin`. New products use the existing `POST /api/products`.
- A sale is an order that was paid and not cancelled or returned. Days and months follow Indian time.
- The dashboard can be narrowed by dates, category, state and payment method. With a category chosen, sales count only that category's items, before discounts, delivery and tax. The to-do list and the monthly target always cover the whole shop.
- The dashboard's cards can be dragged into another order at any time: with a mouse from anywhere on the card, on a touch screen by the handle on its top edge, or with the arrow keys on that handle. "Usual card order" puts them back. The order is saved in the browser (`src/lib/cardOrder.js`).
- Dates are picked in the admin's own calendar (`DateInput.jsx`). Underneath it is still the browser's date field, so typing works too, and phones show their own picker.
- Products can be shown as a list, a grid or a compact list. The browser remembers the choice (`ViewSwitch` and `DataList` in `ListPage.jsx`; another page only needs a `card`).
- Products, categories and coupons can be added, changed and deleted. Customers can be changed, switched off and deleted. Messages and reviews can be deleted. Kept as records: orders, payments and products that were ordered (hide those instead). A category must be empty before it can be deleted.
- An order moves only along allowed steps (`NEXT_STATUSES` in `orders.service.js`). Paid, packed, shipped and delivered can also be set back. Cancelling is possible until the order is shipped, is final, and puts the items back in stock. Refunds are made in Razorpay, not here.
- Expected delivery is 4 to 7 days after the order (`DELIVERY_DAYS` in `apps/backend/src/utils/delivery.js`). The admin can set other dates on an order; only those are stored, in `order_deliveries`. Customers see the dates in the shop and the app, and once they have passed, that the order is taking longer.
- Transactions are read only. "Refund to check" means the order was cancelled or returned after it was paid, and no refund is recorded.
- Five or fewer in stock counts as running out (`LOW_STOCK` in `stock.service.js`).
- Motion follows [DESIGN.md](../../DESIGN.md) section 6.9. The timings are in `src/index.css`, and everything holds still when the device asks for reduced motion.
- Data is kept in memory with TanStack Query (`src/lib/query.js`), never in browser storage. A page opened before shows at once and is refreshed behind the scenes after 30 seconds. After sign-in the menu's pages are loaded ahead, and pointing at a link loads its page (`src/lib/pages.js`). A new page needs an entry there. Saving something refreshes what it affects.
- The server reads admin lists through a second Prisma client with joined queries (`apps/backend/src/lib/adminReads.js`). `npx prisma generate` builds both clients.
- Every page gives its title to the top bar through `PageHeader`. Tables use `Table` or `DataList` (`src/components/ListPage.jsx`).
- Messages after an action go through `src/lib/notify.js`. Icons are from `@ant-design/icons`.
- Mira is the assistant behind the button in the top bar, or Cmd/Ctrl + K (`src/components/Assistant.jsx`, speech in `src/lib/voice.js`). The browser turns speech into text and reads answers aloud; Firefox can only type. The server asks Google Gemini, which may use the tools in `apps/backend/src/services/admin/assistant/tools.js`. A tool only looks things up or prepares a change: it is saved through the ordinary admin API after Confirm. Customers' names, phones, emails and addresses are left out of what the tools send to Google; what the admin says or types is sent as it is.
- Mira needs `GEMINI_API_KEY` in `apps/backend/.env`. It answers from a made-up shop until `ASSISTANT_REAL_DATA=true`. Turn that on only after billing is on for the key: on the free tier Google may use what it is sent. The free tier also allows only a few questions a minute.
- The bell in the top bar shows what waits for the admin and the latest notifications, live. All of them are at `/notifications`; what to be told about is set on Account & settings. The parts are in `src/components/notifications`, the data in `src/lib/notifications.js`. How it all works: [`NOTIFICATIONS.md`](../backend/docs/NOTIFICATIONS.md). (`Notifications.jsx` and `lib/notify.js` are the short messages in the corner.)
- The arrow beside the logo folds the menu to icons (saved in the browser).
- The monthly sales target is saved in the browser, not on the server.

## Put it online

Build with `VITE_API_BASE_URL` set to the public API address and `VITE_SHOP_URL` to the shop's address (without it the "Your shop" link is left out), serve `dist`, and add the admin's address to `CLIENT_ORIGIN` on the backend (keep the shop first: it is used for links in emails).

## Design

The look follows the "E-commerce Dashboard (Admin) UI Kits" file (Dealport): [Figma](https://www.figma.com/design/Mwdz5B18iRKxvYjIutjl8m/). Colours, type and sizes are the tokens in `src/index.css`, with a dark set added. Pages the file does not have (order details, products, stock, coupons, messages, reviews, sales report, sign-in) use the same parts. Figures in the file that eco does not record, such as visitors, are replaced by ones it does.

The first version followed "Sales E-commerce Dashboard UI Kits" (Culters) by dizora_creatives, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): [Figma community page](https://www.figma.com/community/file/1453016925688002749).
