// Where most visits go next. The code of these pages is fetched once the first
// page is complete, so opening them needs no waiting.
const NEXT = [
  () => import("../pages/SaleCollection"),
  () => import("../pages/ProductPage"),
  () => import("../pages/Cart"),
];

// The page on the screen goes first: its pictures only start after the "load"
// event, and on a slow phone everything shares one narrow line.
async function pageIsComplete() {
  await new Promise((done) => setTimeout(done, 3000));
  const pictures = [...document.images].filter((image) => !image.complete && image.loading !== "lazy");
  await Promise.allSettled(pictures.map((image) => image.decode()));
}

export async function preloadPages() {
  const { saveData, effectiveType = "" } = navigator.connection ?? {};
  if (saveData || effectiveType.includes("2g")) return;
  await pageIsComplete();
  // A failure costs nothing here: the page is fetched again when it is opened.
  const start = () => NEXT.forEach((load) => load().catch(() => {}));
  if (window.requestIdleCallback) requestIdleCallback(start, { timeout: 5000 });
  else setTimeout(start, 2000);
}
