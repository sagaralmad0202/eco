import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Header from "../components/layout/Header";
import Footer from "../components/layout/Footer";

/**
 * Unknown addresses get a helpful page with a way forward, never the sign-in
 * screen (DESIGN.md §7.9).
 */
export default function NotFound() {
  const navigate = useNavigate();
  const [term, setTerm] = useState("");

  const handleSubmit = (event) => {
    event.preventDefault();
    const query = term.trim();
    navigate(query ? `/shop?search=${encodeURIComponent(query)}` : "/shop");
  };

  return (
    <div className="flex min-h-screen flex-col bg-white text-neutral-900 dark:bg-neutral-900 dark:text-neutral-100">
      <div className="sticky top-0 z-50 border-b border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
        <Header />
      </div>

      <main className="container mx-auto flex flex-1 flex-col items-center justify-center px-4 py-20 text-center sm:py-28">
        <p className="text-xs font-semibold tracking-[0.12em] text-neutral-600 uppercase dark:text-neutral-300">
          Error 404
        </p>
        <h1 className="mt-3 text-3xl leading-tight font-semibold sm:text-4xl">Page not found</h1>
        <p className="mt-3 max-w-md text-base leading-7 text-neutral-600 dark:text-neutral-300">
          The page you’re looking for doesn’t exist or has moved. Search for what you need, or keep shopping.
        </p>

        <form role="search" onSubmit={handleSubmit} className="mt-8 flex w-full max-w-md gap-2">
          <label htmlFor="not-found-search" className="sr-only">
            Search products
          </label>
          <input
            id="not-found-search"
            type="search"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Search kurtas, shirts, shoes…"
            autoComplete="off"
            className="h-12 min-w-0 flex-1 rounded-full border border-line-control bg-white px-5 text-base text-neutral-900 placeholder:text-neutral-500 dark:bg-neutral-800 dark:text-neutral-100 dark:placeholder:text-neutral-400"
          />
          <button
            type="submit"
            className="h-12 shrink-0 rounded-full bg-neutral-900 px-6 text-sm font-semibold text-neutral-50 transition-colors hover:bg-neutral-700 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
          >
            Search
          </button>
        </form>

        <nav aria-label="Helpful links" className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-sm font-semibold">
          <Link to="/shop" className="underline underline-offset-4 hover:text-neutral-600 dark:hover:text-neutral-300">
            Browse the shop
          </Link>
          <Link to="/" className="underline underline-offset-4 hover:text-neutral-600 dark:hover:text-neutral-300">
            Go to the home page
          </Link>
          <Link to="/contact" className="underline underline-offset-4 hover:text-neutral-600 dark:hover:text-neutral-300">
            Contact us
          </Link>
        </nav>
      </main>

      <Footer />
    </div>
  );
}
