import { Link } from "react-router-dom";
import heroRightImage from "../../assets/hero-right-4.webp";

export default function HeroSection() {
  return (
    <section className="container" aria-labelledby="season-collection">
      <div className="store-hero home-feature rounded-2xl bg-[#F7F0EA] dark:bg-neutral-800">
        <div className="store-hero-copy">
          <p className="font-semibold text-neutral-600 dark:text-neutral-300">
            New in women’s clothing
          </p>
          <h1 id="season-collection">Tops &amp; shirts for every day.</h1>
          <Link to="/shop?category=women-tops-shirts" className="home-search-link inline-flex min-h-11 items-center gap-2 rounded-full bg-neutral-950 px-6 py-3 font-medium text-white dark:bg-white dark:text-neutral-950">
            Shop tops
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
            >
              <path d="M17 17L21 21" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" />
              <path d="M19 11C19 15.4183 15.4183 19 11 19C6.58172 19 3 15.4183 3 11C3 6.58172 6.58172 3 11 3C15.4183 3 19 6.58172 19 11Z" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" />
            </svg>
          </Link>
        </div>
        <img className="store-hero-image" src={heroRightImage} alt="" width="1080" height="1090" fetchPriority="high" />
      </div>
    </section>
  );
}
