# eco

Fashion e-commerce platform: a web storefront with a merchant admin area, a mobile shopping app, and the API that serves both.

## Repository layout

```text
eco/
├── apps/
│   ├── web/        React 19 + Vite storefront and admin (Tailwind CSS 4, Redux Toolkit)
│   ├── admin/      React 19 + Vite website for running the shop: orders, products, sales
│   ├── backend/    Express REST API: Prisma (PostgreSQL), Redis, API gateway, background jobs
│   └── mobile/     Expo (React Native) app with Expo Router
├── docs/
│   ├── architecture/   System design, production-readiness review, architecture diagrams
│   ├── product/        Product requirements and delivery blueprint
│   └── design/         HTML mock-ups of the mobile screens
├── local/          Git-ignored, machine-only: product photo staging (local/media) and seed-run logs
└── DESIGN.md       Design guidelines shared by the web and mobile apps
```

Each app is self-contained, with its own `package.json`, lockfile, `.env` and `node_modules`. Run every command from inside the app's folder.

## Running the apps

| App | Folder | Start | Other scripts |
|---|---|---|---|
| API | `apps/backend` | `npm run dev:all` (gateway and core API) or `npm run dev` (core API only) | `npm test`, `npm run lint`, `npm run db:*` |
| Web | `apps/web` | `npm run dev` | `npm run build`, `npm run lint`, `npm run preview` |
| Admin | `apps/admin` | `npm run dev` (http://localhost:5174, admins only) | `npm run build`, `npm run lint`, `npm test` |
| Mobile | `apps/mobile` | `npm run start:dev` (development build) or `npm start` (Expo Go) | `npm run ios`, `npm run android`, `npm run lint` |

Run `npm install` in an app's folder before its first start. The backend reads its settings from `apps/backend/.env`; `apps/backend/.env.example` lists every variable. Database, OAuth, rate-limiting and Razorpay webhook setup are described in [`apps/backend/docs`](apps/backend/docs).

In development the web app sends `/api` requests to its own Vite server, which forwards them to `VITE_API_BASE_URL` (see `apps/web/vite.config.js` and `apps/web/.env`).

## Catalogue photos

Studio photos are staged in `local/media/<Collection>/` (git-ignored) and uploaded to Cloudinary by the seed scripts in `apps/backend/scripts` (for example `node scripts/seedMenIndianWear.js --apply`). Run a script without `--apply` first for a dry run.

## Documentation

- [System design](docs/architecture/SYSTEM_DESIGN.md) and [production readiness](docs/architecture/PRODUCTION_READINESS.md)
- [Product requirements](docs/product/requirement.md)
- [Design guidelines](DESIGN.md), with mobile specifics in [`apps/mobile/DESIGN.md`](apps/mobile/DESIGN.md) and [`apps/mobile/DESIGN_SYSTEM.md`](apps/mobile/DESIGN_SYSTEM.md)
- [Notifications](apps/backend/docs/NOTIFICATIONS.md): live, in the notification centre and by email
- API and setup guides in [`apps/backend/docs`](apps/backend/docs)

## Deployment

Hosting services build each app from its own folder: set the backend service's root directory to `apps/backend` and the web project's root directory to `apps/web`.

The web build also reads product close-up photos from `apps/backend/public/products/women-tops-shirts` (see `apps/web/src/components/product/ProductGallery.jsx`), so the web host must include files outside `apps/web` when it builds.
