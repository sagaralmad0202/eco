import { Link } from "react-router-dom";

// Keep in step with the backend's PRIVACY_NOTICE_VERSION: bump both whenever this
// text changes, so each consent record points at the wording the shopper saw.
// Have the text reviewed by a lawyer before launch.
const PRIVACY_NOTICE_VERSION = "2026-11-29";
const PRIVACY_EMAIL = import.meta.env.VITE_PRIVACY_EMAIL || "privacy@example.com";

const POPPINS = { fontFamily: '"Poppins", "Poppins Fallback", sans-serif', letterSpacing: "normal" };

const SECTIONS = [
  {
    title: "What we collect",
    body: [
      "Your name, email address and password, plus your phone number, date of birth and photo if you add them.",
      "Delivery addresses, the orders you place, and the status of your payments.",
      "Your bag, wishlist and reviews, and any message you send us.",
      "Card and UPI details are entered with Razorpay, our payment partner. eco never sees or stores them.",
    ],
  },
  {
    title: "Why we use it",
    body: [
      "To run your account, deliver your orders and send you updates about them.",
      "To keep the store safe from fraud and abuse, and to meet tax and accounting law.",
      "To send you offers by email, SMS or WhatsApp, only if you say yes. You can change this at any time.",
    ],
  },
  {
    title: "Who receives it",
    body: [
      "Razorpay, to take payments; delivery partners, to bring your order; email and SMS providers, to send messages; and the companies that host our servers.",
      "Each one receives only what it needs for that job. We never sell your data.",
    ],
  },
  {
    title: "How long we keep it",
    body: [
      "For as long as your account is open.",
      "If you delete your account, we erase your profile, addresses, bag, wishlist, reviews and messages. Past orders and payments are kept, without your phone number and no longer linked to you, for as long as tax and payment-dispute rules require.",
    ],
  },
  {
    title: "Your rights",
    body: [
      "Get a copy of your data, turn offers on or off, or delete your account: open Account in the eco app, or write to us and we will do it for you.",
      "Correct your details: edit them in your account.",
      `Ask a question or complain: write to ${PRIVACY_EMAIL}. If we cannot resolve it, you can complain to the Data Protection Board of India.`,
    ],
  },
  {
    title: "Age",
    body: ["eco is for people aged 18 or older. We do not knowingly create accounts for children."],
  },
];

/** Public, so shoppers can read it before they sign up. */
export default function Privacy() {
  return (
    <div className="nc-PagePrivacy relative">
      <div className="container mb-24 lg:mb-32">
        <header className="mx-auto mb-14 max-w-2xl text-center sm:mb-16">
          <h1
            className="mb-0 mt-20 text-3xl leading-[1.15] font-semibold text-neutral-900 md:text-5xl md:leading-[1.15] dark:text-neutral-100"
            style={POPPINS}
          >
            Privacy Notice
          </h1>
          <p className="mt-4 text-sm text-neutral-700 sm:text-base dark:text-neutral-300" style={POPPINS}>
            What eco collects, why, and the choices you have under India&apos;s Digital Personal Data
            Protection Act, 2023.
          </p>
        </header>

        <div className="mx-auto max-w-2xl space-y-10" style={POPPINS}>
          {SECTIONS.map((section) => (
            <section key={section.title} aria-labelledby={`privacy-${section.title}`}>
              <h2
                id={`privacy-${section.title}`}
                className="text-lg font-semibold text-neutral-900 dark:text-neutral-100"
              >
                {section.title}
              </h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-[15px] leading-7 text-neutral-700 marker:text-neutral-400 dark:text-neutral-300">
                {section.body.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>
          ))}

          <p className="border-t border-neutral-200 pt-6 text-sm text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
            Version {PRIVACY_NOTICE_VERSION}.{" "}
            <Link to="/signup" className="underline underline-offset-2 hover:text-neutral-900 dark:hover:text-white">
              Back to sign up
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
