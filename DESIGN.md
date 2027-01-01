# eco design guidelines

> How eco looks, behaves and speaks on the web storefront, the mobile app and the merchant workspace.
> **User experience comes first.** A screen that looks polished but makes shopping slower, riskier or more confusing is not finished.

| | |
|---|---|
| **Version** | 1.0, 4 December 2026 |
| **Owner** | Sagar |
| **Covers** | Web storefront and admin: `apps/web/` (React 19, Tailwind 4, Headless UI). Mobile app: `apps/mobile/` (Expo 57, Ant Design React Native 5.4, Reanimated) |
| **Status** | Active. Every UI change is reviewed against the [review checklist](#14-review-checklist). |

### Where to look

| You need | Read |
|---|---|
| The rules, and the reasons for them | **This file** |
| Which Ant Design component to use, its props, mobile screen templates | [`apps/mobile/DESIGN.md`](apps/mobile/DESIGN.md) |
| How to use tokens in mobile code (`useAppTheme`, `Text` variants) | [`apps/mobile/DESIGN_SYSTEM.md`](apps/mobile/DESIGN_SYSTEM.md) |
| Exact token values | [`apps/mobile/src/theme/`](apps/mobile/src/theme/) is the source of truth. If a value here differs from the code, the code wins. Correct this file in the same PR. |
| Catalogue, filter, legal and launch requirements | [`requirement.md`](docs/product/requirement.md) |

**Rule strength.** **MUST** blocks a merge. **SHOULD** is the default, and any deviation needs a written reason in the PR. **MAY** is optional.

## Contents

0. [The twelve rules](#0-the-twelve-rules)
1. [Who we design for](#1-who-we-design-for)
2. [Principles](#2-principles)
3. [UX laws and heuristics, applied](#3-ux-laws-and-heuristics-applied)
4. [Information architecture and navigation](#4-information-architecture-and-navigation)
5. [Key journeys](#5-key-journeys)
6. [Visual foundations](#6-visual-foundations)
7. [Interaction patterns](#7-interaction-patterns)
8. [Components](#8-components)
9. [Content and UX writing](#9-content-and-ux-writing)
10. [Accessibility](#10-accessibility)
11. [Performance is UX](#11-performance-is-ux)
12. [Platforms, responsive layout and dark mode](#12-platforms-responsive-layout-and-dark-mode)
13. [Honest design: no dark patterns](#13-honest-design-no-dark-patterns)
14. [Review checklist](#14-review-checklist)
15. [Known gaps](#15-known-gaps)
16. [Governance](#16-governance)
- [Appendix A. Web token mapping (Tailwind 4)](#appendix-a-web-token-mapping-tailwind-4)
- [Appendix B. References](#appendix-b-references)

---

## 0. The twelve rules

These rules override everything else in this file except accessibility and the law.

1. **Never gate shopping.** Home, Shop, Search, product pages and the bag work for signed-out shoppers. Ask for sign-in only when it's needed (checkout, saving to the wishlist, viewing orders), then return the shopper to exactly where they were.
2. **No surprises in price, size, delivery or returns.** The card, the product page and the bag show the same price. Every charge is visible before the payment step. The product page shows the delivery date and whether the item can be returned.
3. **One primary action per view.** Only the primary action is a filled ink button. Every other action uses a lower level.
4. **Answer every tap within 100 ms.** Show the pressed state at once. Show progress if the result takes longer than about 400 ms, then the result or a clear error. The screen never freezes.
5. **Never lose the shopper's work.** Filters, scroll position, the selected size and colour, form input and the bag survive Back, refresh, errors, sign-in and app restarts.
6. **Errors explain and fix.** Say what happened and what to do next, beside the place it happened, with no blame and no codes.
7. **Design every state.** A screen isn't done until its default, hover, focus, pressed, selected, disabled, loading, empty, error, success and offline states are designed.
8. **Tokens only.** Colour, type, spacing, radius, elevation and motion come from tokens, chosen by role. Components contain no hex values and no one-off sizes.
9. **Accessible by default (WCAG 2.2 AA).** Text needs 4.5:1 contrast and control edges and focus rings need 3:1. Touch targets are at least 44 pt. Every screen has visible focus, real labels, screen-reader names and reduced-motion support.
10. **Honest by design.** No fake urgency, pre-added items, hidden fees, shaming copy or nagging ([§13](#13-honest-design-no-dark-patterns)).
11. **Product first, interface second.** Photography and type carry the brand. The interface stays warm, neutral and quiet, and colour marks meaning (sale, status, focus), never decoration.
12. **One eco everywhere.** Web and app share words, flows, tokens and policies, and each follows its own platform's conventions.

---

## 1. Who we design for

**Launch goal** ([requirement.md](docs/product/requirement.md)): a shopper in India finds a product in the right size and shade, sees the total in rupees, places the order and tracks it through delivery or return. The merchant publishes products, receives stock, fulfils orders, helps shoppers and reconciles payments. The web and the app share one catalogue, one inventory and one order history.

### 1.1 Shoppers (primary users)

| Their job | What gets in the way | What we design |
|---|---|---|
| Find something worth buying | Too many products, vague categories, searches that return nothing | Department → category → product type, forgiving search, filters that keep their state |
| Choose the right size and shade | Not knowing how it will fit or what the colour really looks like | A size guide next to the sizes, cm and inches, the model's height and size, true-colour photos for every colourway, named swatches |
| Decide to buy | An unclear total, delivery date or return policy | The price including taxes, a delivery date for the shopper's PIN code and the return window, all on the product page |
| Pay | Long forms, failed payments | Saved addresses, city and state filled in from the PIN code, UPI first, retrying without losing the bag |
| Follow the order | Not knowing where it is, difficult returns | A tracking timeline, updates sent before the shopper has to ask, and returns that are as easy as buying |

**Design assumptions to check with analytics and usability tests**
- Most shoppers use phones, often mid-range Android phones on patchy mobile data. They shop one-handed, in short sessions that get interrupted.
- The interface is in English (India), with Indian names, addresses that include landmarks, 6-digit PIN codes and prices in ₹.
- Digital confidence varies. Plain language and visible trust signals (total, delivery, returns, seller details) matter more than clever interactions.

### 1.2 Merchant team (secondary users)

The owner and the catalogue, inventory, fulfilment, support and finance roles ([requirement.md §7](docs/product/requirement.md#7-merchant-setup-and-admin-workspace)) use the admin workspace on desktop computers. They work through many records and repeat the same tasks, so they need dense screens, keyboard speed, bulk actions, clear status and an audit trail ([§5.13](#513-merchant-workspace-admin)).

---

## 2. Principles

| Principle | What it means | Ask yourself |
|---|---|---|
| **Clear** | Every screen answers three questions: where am I, what can I do here, and what happens next? | Could a first-time shopper say what this screen is for within five seconds? |
| **Certain** | Price, size, stock, delivery and returns never surprise the shopper, and the same thing always looks and works the same way. | Do we show anything about cost or commitment later than we could? |
| **Natural** | We use patterns shoppers already know from other stores and from their phone, so there's nothing new to learn. | Would this work the way a shopper expects without an explanation? |
| **Focused** | Every element earns its place: one primary action, and content before decoration. | What would happen if we removed this? |
| **Honest** | The shopper's interest comes first, with no manipulation even when it would lift a metric. | Would we be comfortable explaining this design to the shopper's face? |
| **Inclusive** | It works on low-end phones, on slow networks, with a screen reader, at 200% text size and one-handed. | Who can't use this, and what would fix it? |

**When principles conflict:** never give up Inclusive or Honest. After that, prefer clarity over brevity, consistency over novelty, and the shopper's goal over a short-term business metric. ([apps/mobile/DESIGN.md §2](apps/mobile/DESIGN.md) maps these to Ant Design's values. The value it calls "Growing" is covered by [§16](#16-governance).)

---

## 3. UX laws and heuristics, applied

### 3.1 Nielsen's usability heuristics

| Heuristic | In eco |
|---|---|
| Show the system's status | The bag count updates at once. "Added to bag" confirms each add. Checkout shows progress and orders show a timeline. Listings say "Showing 48 of 248". |
| Match the real world | Use the shopper's words: bag, size guide, PIN code, MRP, "Inclusive of all taxes". List sizes in measurement order. |
| User control and freedom | Undo after removing from the bag, change the size from the bag, Back never loses filters, and an order can be cancelled until it ships. |
| Consistency and standards | One component for each job ([§8](#8-components)), the same labels on web and app, and the platform's own back and gesture behaviour. |
| Error prevention | A size is required before adding, and the shopper gets a prompt instead of a dead button. Serviceability is checked by PIN code before payment, and there's a review step before paying. |
| Recognition rather than recall | Show recently viewed items, recent searches, saved addresses, the last payment method used and chips for applied filters. |
| Flexibility and efficiency | Quick add on desktop, keyboard shortcuts and bulk actions in admin, and autofill everywhere. |
| Minimalist design | Each banner has one message, each product card has one badge, and colour is used only for meaning. |
| Recovering from errors | Every error says what happened and how to fix it, and keeps what the shopper entered ([§7.9](#79-errors-and-offline)). |
| Help in context | The size guide and delivery and returns information appear where they're needed. Help and Contact are in the same place on every screen. |

### 3.2 Laws of UX

| Law | What it says | eco rule |
|---|---|---|
| Jakob's law | People expect a site to work like the other sites they use | Put the bag at the top right on web and use bottom tabs in the app. Filters go on the left on desktop and in a sheet on phones. On a desktop product page, the gallery is on the left and the buy box on the right. |
| Hick's law | More choices mean slower decisions | Use 7 or fewer top-level navigation items. Show the 5 most-used values in each filter, then "Show all". Keep one primary action. |
| Fitts's law | Big, nearby targets are faster to hit | Make the primary action full width on phones and touch targets 44 pt or larger. Pin Add to bag and Checkout within thumb reach. Keep destructive actions away from primary ones. |
| Doherty threshold | Responses under about 400 ms keep people in flow | Update the wishlist and quantities optimistically, prefetch when the shopper shows intent, and show skeletons instead of blank screens ([§7.2](#72-response-times)). |
| Chunking (Miller) | People take in information a few pieces at a time | Group digits (+91 98765 43210), split forms into short sections and group the rows of the order summary. |
| Tesler's law | Some complexity can't be removed, so the system should carry it | Fill in city and state from the PIN code, detect the card type and remember the address and payment method. |
| Peak–end rule | People judge an experience by its best or worst moment and by its end | Make the moments of adding to the bag, placing the order, delivery and refund clear and calm ([§5](#5-key-journeys)). |
| Von Restorff effect | The item that's different is the one people remember | Only the primary action and the sale price stand out. If everything is bold, nothing stands out. |
| Goal-gradient effect | People push harder as a goal gets closer | Name the checkout steps. Show messages like "₹250 more for free delivery" only when they're true. |
| Postel's law | Accept input in any reasonable form | Accept phone numbers with +91, spaces or dashes, PIN codes with spaces and emails in any case, then normalise them without comment. |
| Gestalt: proximity, similarity, common region | Things that are close, alike or enclosed read as a group | Spacing within a group is smaller than spacing between groups ([§6.3](#63-spacing)). Things that look the same behave the same, and cards hold related information together. |
| Aesthetic–usability effect | Attractive designs feel easier to use, which can hide real problems | Polish builds trust, but usability has to be shown with real tasks, not screenshots. |

---

## 4. Information architecture and navigation

### 4.1 Catalogue structure

Browsing follows **department → category → product type** ([requirement.md §1](docs/product/requirement.md#1-clothing-departments-and-categories)), for example **Women › Indian Wear › Kurta Sets**. The opening departments are Women, Men, Accessories, Footwear, Jewellery and Beauty, with Kids added when it has stock. A parent category includes every product in its children. Each style has one primary product type and can appear in more than one department (a unisex hoodie under both Women and Men) with a single product page.

### 4.2 Global navigation

| | Web | App |
|---|---|---|
| **Primary** | Header: logo (Home), departments (mega menu on desktop, drawer on phones), search, account, wishlist, and the bag with its count | Bottom tabs: Home, Shop, Bag, Wishlist and Profile |
| **Search** | Always visible: a search field on desktop, and on phones an icon that opens full-screen search | The Shop tab, plus a search field at the top of Home |
| **Secondary** | Footer: Help, Contact, Delivery, Returns and exchanges, Privacy, Terms, seller details and grievance officer | Profile: orders, addresses, settings, help and legal pages |
| **Task flows** | Checkout and sign-in use a minimal header with the logo, a secure-checkout cue and Help, and no mega menu | The tab bar is hidden during checkout, sign-in and other task screens |

### 4.3 Rules

- **MUST** Give every screen a title that matches the link or button that opened it.
- **MUST** Make Back return to the previous state: the same scroll position, filters, tab and selection. On web, keep any state that matters in the URL (`/shop?department=women&colour=blue&size=m&sort=new&page=2`, `/products/cotton-kurta-set?colour=indigo`) so that Back, refresh and sharing all work.
- **MUST** Make every product, filtered listing and order linkable, with a URL on web and a deep link in the app.
- **MUST** Leave no dead ends. Every empty, error and 404 state offers a next step: search, categories or Home.
- **SHOULD** Make every product reachable in three taps from Home (Home → category → product).
- **SHOULD** Show breadcrumbs on desktop listing and product pages.
- **SHOULD** Use tabs for destinations, never for actions. Keep tab labels visible and show the bag count as a badge.
- **MUST** Always show the shopper's current location: `aria-current="page"` and the selected tab.

---

## 5. Key journeys

Each journey lists what it **must** do. Section references point to [requirement.md](docs/product/requirement.md).

### 5.1 Home

- Home's job is to get shoppers to relevant products fast: search, departments, the current campaign, new arrivals and bestsellers.
- A hero banner carries one message and one action. Carousels never move on their own. If you use one, give it visible controls and show the position ("2 of 4").
- Category tiles use an image from their own collection and show live product counts (requirement §5).
- Returning shoppers can pick up where they left off: recently viewed items, items back in stock in their size and an unfinished bag. Show these quietly, once, and never in a pop-up.

### 5.2 Search

- Search is one tap away from every browsing screen.
- Show suggestions after 2 characters, debounced by about 200 ms: matching searches, categories, and products with thumbnails. Emphasise the matched text.
- Tolerate typos, plurals and synonyms (kurti and kurta, tee and t-shirt, sneakers and sports shoes).
- An empty search field shows recent searches, each removable, and popular searches.
- Results use the listing page ([§5.3](#53-listing-and-filters)) with the search in its title: *Results for "linen shirt" (124)*.
- **No search ends at zero results with nothing to do.** Say what was searched for, suggest a correction, offer to remove filters and show popular categories.

### 5.3 Listing and filters

This covers Shop, collections and search results. The required behaviour comes from requirement §4:
- Values within one filter combine with OR, and different filters combine with AND.
- Size, colour, price, stock and discount must all match the same SKU.
- Counts are calculated before pagination.
- Irrelevant filter groups are hidden and unavailable combinations are disabled.
- Applied filters appear as removable chips with **Clear all**.
- Selections persist across pagination, opening a product and going Back.
- Mobile web uses a filter drawer with an explicit **Show N products** button.
- An empty result offers a way to remove a selection.

Design rules:
- **Desktop (1024 px and wider):** a sticky filter column (256 px) on the left, with the result count and Sort above the grid on the right. Filters apply instantly, and the count updates and is announced to screen readers.
- **Phones:** a sticky bar with **Filter (n)** and **Sort**. Filters open in a full-height sheet. Changes there are held until the shopper taps **Show 124 products**, which shows a live count, and **Clear all** is a secondary action. Sort opens a short sheet.
- Filter values show counts: "Blue (24)". Colours show a swatch **and** a name. Sizes appear in measurement order. Price has a slider **and** minimum and maximum inputs, so it doesn't depend on dragging.
- Long lists of values show the 5 most used, then **Show all (18)**. Very long lists such as colours and brands also get a search box.
- **Pagination:** use a **Load more** button that shows progress ("Showing 48 of 248"), or numbered pages. Don't use endless infinite scroll: it hides the footer and loses the shopper's place. Back restores the scroll position.
- The grid has 2 columns on phones, 3 on tablets and small laptops, and 4 from 1280 px ([§6.4](#64-layout-and-grid)). Product cards follow [§8.2](#82-product-card).

### 5.4 Product page

This is the most important page. On a phone, the first screen shows, in this order: the gallery, name, price block, rating summary, colour, size with **Size guide**, delivery check, and **Add to bag** with the wishlist heart.

**Gallery**
- Each colourway has its own photos: front, back, side, and a close-up of the garment worn, showing fabric or detail (requirement §8). Choosing a colour changes all of them.
- On phones, the gallery is a full-width swipe with a position counter ("1/5"). On desktop, it has thumbnails and a main image. Tapping or clicking zooms in, pinching zooms on touch screens, arrow keys work, and the zoomed view has a visible close button.
- Images are 3:4 portrait, colour-accurate and sharp enough to zoom to 2×.

**Colour and size**
- Name the selected colour: *Colour: Indigo*. Swatches follow [§8.3](#83-swatches-and-size-chips).
- Sizes are chips in measurement order. Sold-out sizes stay visible, struck through, and are announced as sold out (requirement §2). Show "Only 2 left" only when it's true.
- **Don't disable Add to bag when no size is chosen.** When it's pressed without a size, scroll to the sizes, highlight them, show "Select a size" and move focus there.
- The size guide opens in a sheet or dialog without leaving the page. It has a cm/in switch, clearly labelled body and garment measurements (requirement §2), how to measure, and lines like "Model is 5′8″ and wears S" where that information exists.

**Price, delivery and returns**
- The price block follows [§8.4](#84-price-block) and includes "Inclusive of all taxes".
- **Delivery check by PIN code:** show "Delivery by Tue, 9 Dec", "Cash on delivery available" and the delivery fee or "Free delivery". Remember the PIN code.
- **Returns:** show whether the item can be returned or exchanged and the window, for example "Easy returns within 7 days of delivery". This always comes from store settings and is never hard-coded (gap [G6](#15-known-gaps)).

**Adding to the bag**
- On phones, when the main button scrolls out of view, a sticky bar shows the price and **Add to bag** ([§8.5](#85-sticky-action-bar)).
- After adding, confirm without leaving the page. The button reads "Added to bag" for about 1.5 s, the bag count updates, and a mini-bag drawer (web) or a toast with **View bag** (app) appears. Don't redirect to the bag.
- The wishlist heart sits next to the primary button ([§5.10](#510-wishlist)).

**Details and trust**
- The accordion runs in this order: Size and fit, Fabric and care, Description, Delivery and returns, and Seller and product information, which holds the legal disclosures (requirement §13). Size and fit is open by default.
- **Reviews:** show the average, the spread of ratings, fit feedback ("Runs small"), photos, and sorting and filtering. Never invent reviews or hide them selectively.
- Further down: Complete the look, Similar items and Recently viewed.

### 5.5 Bag

- **Each line** shows the image, name, colour, size, unit price, a quantity stepper ([§8.6](#86-quantity-stepper)), the line total, **Remove** and **Move to wishlist**.
- **Removing** an item shows a toast with **Undo** for 5 s. Don't ask for confirmation, because removing is reversible.
- **Size and colour** can be changed from the bag, in a sheet.
- **Stock problems** appear on the line and say what changed: "Only 1 left, so we've updated the quantity."
- **The order summary** has the same rows in the same order on every surface: Listing price and Special price (one Price when nothing is reduced), Total fees (the delivery fee or Free, and the COD fee only when cash on delivery is chosen), Other discount (the offer or coupon), **Total amount**, and below it "Inclusive of all taxes". Every sum opens to what it is made of; the taxes name the GST on each product and on delivery.
- **Free delivery:** show progress only when it's real: "Add ₹250 more for free delivery."
- **On phones**, a sticky bar shows the total and **Checkout**.
- **An empty bag** shows "Your bag is empty", one line of text and **Start shopping**, plus wishlist items if the shopper has any.
- **Persistence:** the bag carries across sessions and devices once the shopper is signed in. A signed-out bag merges into the account at sign-in, and we say so: "We've added 2 items from your earlier visit."

### 5.6 Sign-in at the right moment

- Ask shoppers to sign in only when they need to: at checkout, when saving to the wishlist, and for orders and the account. Keep the trigger in context: after sign-in, finish what the shopper started (save the item, continue to checkout) and return them to the same place.
- Offer the fastest method first (Google), then email. **SHOULD** support guest checkout with an OTP-verified mobile number or email once the backend allows it.
- If a session expires in the middle of a task, sign the shopper back in on the spot without losing the bag or the form.
- Forms follow [§7.4](#74-forms): a show/hide password button, pasting allowed, support for password managers and OTP autofill, password rules shown before typing, and no puzzles (WCAG 3.3.8).

### 5.7 Checkout

- Use at most three named steps, **Address → Delivery → Payment**, shown in a progress stepper ([§8.8](#88-progress-checkout-stepper-and-order-timeline)). Completed steps can be edited.
- The order summary stays visible at every step: in a side column on desktop, and in a collapsible bar showing the total on phones.
- **Address fields (India), in this order:**
  - Full name
  - Mobile number, with +91 shown as a fixed prefix
  - PIN code, which fills in City and State (both still editable)
  - Flat, house or building
  - Area or street
  - Landmark (optional)
  - Address type: Home or Work
  - Make this my default

  The PIN code comes early so it can fill in the fields after it. Field attributes are listed in [§7.4](#74-forms).
- Saved addresses appear as selectable cards with the default already chosen. **Add new address** opens the form in place.
- Check serviceability as soon as the PIN code is known. If we can't deliver there, say so before payment and offer another address.
- **Delivery step:** an estimated date for each shipment, the delivery fee and whether cash on delivery is available.
- Nothing interrupts checkout: no account creation, newsletter sign-up or app-install prompts. Every opt-in checkbox starts unticked.
- **Coupons:** use a "Have a coupon?" link that expands. An empty coupon field sends shoppers away to hunt for codes.

### 5.8 Payment

- Payment runs through Razorpay. List methods in the order Indian shoppers use most: UPI (opening the UPI app on phones, a QR code on desktop), then cards, net banking, wallets, and cash on delivery when it's enabled. Show any COD fee before the shopper chooses it. Remember the last method used.
- The pay button states the amount: **Pay ₹2,499**, or **Place order** for cash on delivery. Once it's pressed, show progress and block a second submission.
- **Payment pending:** show "Confirming your payment…" and make paying twice impossible. Check the status until it resolves, then show the result. If it takes a while, tell the shopper it's safe to wait and that the order screen will update.
- **Payment failed:** keep the bag and the order details and say what happened. Reassure the shopper about their money in line with the actual payment status. Let them retry or choose another method. Never send them back to an empty bag.

### 5.9 Order confirmation and tracking

- **Confirmation:** show the order number with a copy button, the items, the delivery estimate, the address, the payment method, the total, and where updates will be sent. Keep it calm: no confetti.
- **Tracking:** show a timeline (Ordered, Packed, Shipped, Out for delivery, Delivered) with dates, the current step emphasised, and the courier with a tracking link. For exceptions (delayed, failed delivery attempt, returned to sender), explain what happens next and what the shopper can do.
- **Order list:** newest first, with a status badge ([§8.7](#87-status-badges)), item thumbnails and the delivery date. Web adds search and filters.

### 5.10 Wishlist

- The heart appears on product cards and on the product page and fills when the item is saved. The app adds a spring pop and a selection haptic.
- If the shopper is signed out, ask them to sign in, then save the item automatically and bring them back.
- The wishlist shows the current price, price drops and stock in the shopper's size. **Move to bag** asks for a size if none is chosen.

### 5.11 Returns and exchanges

The workflow is defined in requirement §11. Design rules:
- Start from order details, with **Return or exchange** for each item and its eligibility and deadline ("Return by 14 Dec").
- **Steps:**
  1. Choose the items and quantities.
  2. Give a reason, from a list plus an optional comment.
  3. Choose pickup or sending it back yourself.
  4. See the refund method and when to expect it.
  5. Confirm.
- Exchanges offer only the sizes and colours that are actually available, and show any price difference before the shopper confirms.
- Progress uses the same timeline as tracking. When a refund is issued, state the amount, the method and the date.

### 5.12 Account and privacy

- The account holds orders, addresses, the wishlist, payment preferences, notification settings and privacy.
- Privacy requests, opting out of marketing and deleting the account are easy to find (requirement §13). Deleting an account explains what is kept (transaction records the law requires) and what is removed, and needs a deliberate confirmation.

### 5.13 Merchant workspace (admin)

> **Look of the admin.** `apps/admin` follows its own Figma file, the [Dealport admin kit](https://www.figma.com/design/Mwdz5B18iRKxvYjIutjl8m/), not the shop's tokens: Lato, a green action colour, violet links, mint table headers and 8 px corners. Its values are in `apps/admin/src/index.css`. Where that file and this document differ on colour, type, radius, size or table alignment, the admin's file wins. The rules here for words, motion, accessibility and states still apply. White on the kit's green is 3:1, so that text is always bold.

- Design for desktop first (1280 px and wider), but keep it usable at 1024 px. Use compact density: 40 px table rows and 36 px controls.
- **Tables** have a sticky header, sorting, filters, saved views, column choice, bulk actions, row selection, pagination with the total count, right-aligned numbers and status badges.
- **Imports** validate each row and point to the problem: "Row 14: this SKU already exists." (requirement §16)
- **Consequential actions** such as refunds, stock write-offs, and bank and access changes show their effect, ask for a reason and go through the approvals requirement §7 sets. Each one is logged with who did it, when, and the before and after values.
- Drafts save automatically. A preview shows a product exactly as shoppers will see it on web and in the app.
- The image manager shows the required photo slots for each colourway and marks the missing ones (requirement §8).
- Every action can be done with the keyboard, and frequent actions have shortcuts.

---

## 6. Visual foundations

All values come from `apps/mobile/src/theme`. The web must use the same values (gap [G4](#15-known-gaps), [Appendix A](#appendix-a-web-token-mapping-tailwind-4)).

### 6.1 Colour

**Character.** Warm stone neutrals, an editorial sand and a quiet sage "eco" accent, with ink `#111111` on white and on the canvas colour `#F8F7F4`. Neutrals do almost all the work, ink is the action colour, and colour appears only where it means something.

**Palette.** `palette.ts` holds seven ramps: stone (neutrals), sand (editorial), sage (accent), red, amber, green and blue. They're generated in OKLCH so each step has the same perceived lightness in every hue: step 600 is about 5.5:1 on white and step 700 about 7.3:1. Components never use the ramps directly, only the roles below.

**Colour roles**

| Role | Use | Light | Dark |
|---|---|---|---|
| `background.default` | Browsing pages: home, shop, product | `#FFFFFF` | `#110F0D` |
| `background.canvas` | Grouped pages behind cards: bag, checkout, account, orders | `#F8F7F4` | `#0D0C0A` |
| `surface.default` | Cards, list groups | `#FFFFFF` | `#1B1917` |
| `surface.raised` | Sheets, menus, dialogs (with elevation) | `#FFFFFF` | `#23211F` |
| `surface.muted` | Chips, image placeholders, tonal fills | `#F1EFEA` | `#22201E` |
| `surface.sand` | Editorial and campaign panels | `#F7F0EA` | `#2C2520` |
| `surface.sage` | Eco accent tint | `#ECF1E8` | `#21261C` |
| `text.primary` | Headings, body, prices | `#111111` | `#F5F2EE` |
| `text.secondary` | Supporting text | `#585653` | `#C1BDB8` |
| `text.tertiary` | Metadata, captions, placeholders (still passes AA) | `#696764` | `#9B9893` |
| `text.disabled` | Disabled labels (exempt from contrast rules) | `#ACABA6` | `#5A5854` |
| `text.accent` | Eyebrows, eco highlights | `#5C6F48` | `#A1B28F` |
| `border.subtle` | Hairline dividers | `#EFEDE8` | `#242320` |
| `border.default` | Card outlines (decorative only) | `#E6E4DF` | `#2F2D2B` |
| `border.strong` | Stronger dividers | `#D3D1CD` | `#464542` |
| `border.control` | Field outlines, checkbox and radio boxes (3:1 or more) | `#878682` | `#85827D` |
| `border.focus` | Focus rings, focused fields | `#111111` | `#F5F2EE` |
| `action.primary` / `action.onPrimary` | Primary button fill / its label | `#111111` / `#FFFFFF` | `#F5F2EE` / `#111111` |
| `action.primaryPressed` | Pressed primary button | `#2C2B29` | `#D6D4D0` |
| `action.secondary` / `action.onSecondary` | Tonal button fill / its label | `#F1EFEA` / `#111111` | `#272523` / `#F5F2EE` |
| `accent.default` | Eco accent, used sparingly | `#5C6F48` | `#A1B28F` |
| `status.success.text` | Success messages and icons | `#027B4C` | `#62C18E` |
| `status.warning.text` | Warnings | `#8D5C09` | `#FAC788` |
| `status.danger.text` | Errors, destructive actions | `#C01323` | `#FD8079` |
| `status.info.text` | Information | `#1166C0` | `#6DADFF` |
| `commerce.salePrice` | Sale price, discount | `#C01323` | `#FD8079` |
| `commerce.rating` | Star shapes only, never text | `#C68207` | `#FAC788` |
| `commerce.wishlist` | Filled heart | `#E64343` | `#FD8079` |
| `overlay.scrim` | Behind dialogs and sheets | `rgba(17,17,17,0.48)` | `rgba(0,0,0,0.6)` |
| `overlay.onImage` | Veil under text on photos | `rgba(17,17,17,0.45)` | `rgba(0,0,0,0.5)` |

Each status colour also has `surface`, `border`, `solid` and `onSolid` variants. All of them, and the `skeleton.*` and `selection` roles, are in `colors.ts`.

**Checked contrast** (WCAG 2.2 formula, 4 Dec 2026)

| Pair | Ratio | Needs |
|---|---|---|
| `text.primary` on white | 18.9:1 | 4.5:1 |
| `text.secondary` on white / on canvas | 7.3:1 / 6.8:1 | 4.5:1 |
| `text.tertiary` on white / on `surface.muted` | 5.6:1 / 4.9:1 | 4.5:1 |
| `text.accent` on white / on `surface.sage` | 5.5:1 / 4.8:1 | 4.5:1 |
| `commerce.salePrice` on white | 6.3:1 | 4.5:1 |
| Status text on its own tint (success, warning, info, danger) | 5.0, 5.4, 5.3 and 5.8:1 | 4.5:1 |
| `icon.tertiary` on white | 3.6:1 | 3:1 |
| `commerce.rating` on white | 3.2:1 | 3:1 (graphics only) |
| `border.control` on white / on canvas | 3.6:1 / 3.4:1 | 3:1 |
| Dark: `text.tertiary` on canvas / on `surface.muted` | 6.8:1 / 5.6:1 | 4.5:1 |
| Dark: `border.control` on surface / on raised | 4.6:1 / 4.2:1 | 3:1 |
| `border.default` on white | 1.3:1 | Decorative only, never the only edge of a control |

**Rules**
- **MUST** Use roles, never hex values. The exceptions are product swatch colours (which are data), third-party marks and the wordmark.
- **MUST NOT** Use colour as the only signal. A status has text and an icon, a sale shows "% off", an error has an icon and a message, and a selected swatch has a ring and the colour's name.
- **Ink** is for actions and primary text.
- **Sage** is for eyebrows, eco badges and small highlights. Never use it for buttons, links or prices.
- **Red** is for sale prices, sale badges, the wishlist heart, errors and destructive actions. Never use it as decoration.
- `commerce.rating` (3.2:1) colours star shapes only. The rating number uses `text.primary` or `text.secondary`.
- Field outlines and checkbox and radio boxes use `border.control`. `border.default` is decorative and must never be the only visible edge of a control (WCAG 1.4.11).
- Text over photos sits on `overlay.onImage` or a solid surface. Check its contrast against the lightest part of the image.
- Never recolour third-party marks (Google, UPI apps, card networks).
- Browsing pages (home, shop, product) use `background.default` so photography has room to breathe. Grouped and task pages (bag, checkout, account, orders) use `background.canvas` with white cards.

### 6.2 Typography

**Poppins** is used on both web and app. There are three working weights:
- Regular 400 for reading
- Medium 500 for labels
- SemiBold 600 for titles, buttons and prices

Bold 700 is kept for the wordmark and rare emphasis. Each weight is a separate font file, so never let the browser or OS fake a bold. In the app, use `Text` or `font()`; on web, load only the weights you use.

| Role | Size / line height | Weight | Letter spacing | Use |
|---|---|---|---|---|
| `displayLarge` | 34 / 42 | SemiBold | −0.8 | Campaign heroes |
| `display` | 28 / 36 | SemiBold | −0.5 | Task screen titles (sign-in) |
| `headline` | 24 / 32 | SemiBold | −0.35 | Page titles |
| `titleLarge` | 20 / 28 | SemiBold | −0.25 | Section titles |
| `title` | 18 / 25 | SemiBold | −0.2 | Card and sheet titles |
| `titleSmall` | 16 / 22 | SemiBold | −0.1 | Group headings |
| `bodyLarge` | 16 / 24 | Regular | 0 | Long reading, list labels |
| `body` | 14 / 20 | Regular | 0 | Default interface text |
| `bodySmall` | 13 / 19 | Regular | 0 | Secondary lines in rows and cards |
| `labelLarge` | 16 / 22 | SemiBold | 0 | Prominent labels |
| `label` | 14 / 20 | Medium | 0 | Field labels, inline links |
| `labelSmall` | 12 / 16 | Medium | 0.1 | Chip labels |
| `caption` | 12 / 17 | Regular | 0.1 | Helper text, error text, timestamps |
| `micro` | 11 / 15 | Medium | 0.2 | Tab bar labels |
| `overline` | 11 / 16 | SemiBold, capitals | 1.1 | Eyebrows |
| `badge` | 11 / 14 | SemiBold, capitals | 0.5 | Image tags (New, Sale) |
| `count` | 11 / 14 | SemiBold | 0 | Counts on badges |
| `priceLarge` | 24 / 30 | SemiBold | −0.3 | Product page price |
| `price` | 16 / 22 | SemiBold | −0.1 | Card and bag prices |
| `priceSmall` | 14 / 20 | SemiBold | 0 | Dense lists, order summary |

**Web:** use the same roles in px. From 1024 px, the display roles step up: `displayLarge` to 48/56, `display` to 36/44 and `headline` to 28/36. Use `clamp()` to move between the two sizes.

**Rules**
- **Sizes:** interface text is at least 14 px. Long reading (descriptions, policies) uses `bodyLarge` 16/24. Text inside fields is 16 px, which stops iOS Safari zooming in when a field is focused.
- **Line length:** paragraphs run 45–75 characters per line (`max-width: 65ch`).
- **Case:** use sentence case everywhere. Capitals appear only through `overline` and `badge`.
- **Hierarchy:** build it with size, weight and colour together, with no more than three levels in one card.
- **Truncation:** product names take up to 2 lines on cards, then an ellipsis, and appear in full on the product page. Never truncate prices, sizes, errors or legal text.
- **Numbers:** Poppins figures have different widths, so right-align numeric columns (order summary, admin tables).
- **Scaling:** text follows system settings. Web works at 200% text size without losing anything (WCAG 1.4.4). The app limits scaling for each role (`maxFontScale`), and that limit is never switched off except on the wordmark.

### 6.3 Spacing

The scale goes up in 4-point steps (`tokens.ts`):

| Token | `2xs` | `xs` | `sm` | `md` | `lg` | `xl` | `2xl` | `3xl` | `4xl` | `5xl` | `6xl` |
|---|---|---|---|---|---|---|---|---|---|---|---|
| px / pt | 2 | 4 | 8 | 12 | 16 | 20 | 24 | 32 | 40 | 48 | 64 |

`layout.sectionGap` (28) separates sections in the app (home, shop). It's the only named value outside the scale.

- **Spacing ladder:** space within a group is smaller than space between groups, which is smaller than space between sections.
  - App task screens: 8 (label to field), 20 (field to field), 28 (block to block).
  - Web: 8, 24, then 48 on phones or 64 on desktop between page sections.
- The padding inside a container is at least as large as the gap between its children.
- Space children with layout gaps (`gap`, `rowGap`), not with margins on the children.
- Never use one gap for everything, and never invent a value outside the scale.

### 6.4 Layout and grid

**Web**

| Width | Page margin | Columns / gap | Product grid | Navigation |
|---|---|---|---|---|
| Under 640 px | 16 | 4 / 12 | 2 columns, gap 12 | Menu drawer, search icon |
| 640–1023 px | 24 | 8 / 16 | 3 columns, gap 16 | Menu drawer, filters in a sheet |
| 1024–1279 px | 32 | 12 / 24 | Filter column + 3 columns | Mega menu |
| 1280 px and wider | 32, content up to 1440 | 12 / 24 | Filter column + 4 columns | Mega menu |

- **Page widths:** reading pages (policies, help) are at most 720 px wide, and forms at most 480 px.
- **Desktop splits:** on the product page, the gallery takes 7 columns and the buy box 5. In checkout, the form takes 7 columns and the summary 5. The buy box and the summary stay in view as the page scrolls.

**App** (`layout` tokens): page margin 16 on browsing screens and 24 on task screens. Content is centred, up to 720 wide on tablets and 420 for forms. The header is 52 high, the product grid gap is 12 and the minimum touch target is 44.

- **Safe areas:** respect them. Sticky bottom bars add the bottom inset: `env(safe-area-inset-bottom)` on web, `SafeAreaView` or insets in the app.
- **Thumb zone:** on phones, primary actions sit at the bottom of the screen, full width.

### 6.5 Shape

| Token | Radius | Use |
|---|---|---|
| `shape.button`, `shape.chip`, `shape.badge` | Capsule (999) | eco `Button`, chips, badges |
| `shape.input` | 14 | Fields and form buttons |
| `shape.card` | 20 | Content cards |
| `shape.cardImage` | 16 | Images inside cards |
| `shape.tile` | 16 | Compact grid tiles, Ant Design `radius_md` |
| `shape.thumbnail` | 12 | Bag and order thumbnails |
| `shape.dialog` | 24 | Dialogs |
| `shape.sheet` | 28 | Bottom sheets, hero illustrations |

- Nested corners follow the outer corner: inner radius = outer radius − padding, never less than 4.
- Use one shape family per section. Don't mix capsule buttons with 14 pt form buttons in the same form (an open decision, gap [G10](#15-known-gaps)).
- Web currently uses 4, 8, 12, 16 and 24. Add 14, 20 and 28 ([Appendix A](#appendix-a-web-token-mapping-tailwind-4)).

### 6.6 Elevation and layers

Each shadow has two layers, a tight contact shadow and a soft ambient one, in ink at low opacity (`elevation.ts`):

| Level | Light mode shadow | Use |
|---|---|---|
| `xs` | 0 1 2 at 5% | Cards, at most (cards also get a 1 px `border.default`) |
| `sm` | 0 1 2 at 4% + 0 2 8 at 5% | Hover lift on product cards (web) |
| `md` | 0 2 4 at 4% + 0 8 24 at 8% | Dropdowns, popovers |
| `lg` | 0 4 8 at 5% + 0 16 40 at 12% | Sheets, drawers, menus |
| `xl` | 0 8 16 at 6% + 0 24 64 at 16% | Dialogs |
| `bar` | 0 −1 0 at 4% + 0 −6 20 at 6% | Sticky bottom bars (the shadow falls upwards) |

- Elevation means "this floats above the page". Use it for overlays and sticky bars, not decoration.
- In dark mode, depth comes from lighter surfaces (`surface.raised`), and shadows are darker and do less.
- Stacking order (z-index): base 0, raised 10, sticky 100, overlay 900, modal 1000, toast 1999.

### 6.7 Iconography

- **App:** Ionicons in eco components and Ant Design's outline icons inside Ant Design components. Never mix the two in one component.
- **Admin:** `@ant-design/icons`: outlined for the interface, filled for the chosen menu item.
- **Web:** Heroicons v2. Use outline icons (24 px, 1.5 px stroke) for the interface and solid icons for selected states. Use the 20 px set in dense layouts.
- Icons are outlined at rest and filled when selected (tab icons, a saved heart).
- **Sizes:** 16 inline, 18 for field icons, 20 for actions, 22 for the app tab bar and toolbars, 24 for the web header.
- **Labels:** pair icons with text for navigation and for any action that isn't universally recognised. These may be icon-only: search, bag, wishlist, close, back, menu, share and more. Each still needs an accessible name, for example "Bag, 3 items".
- **Colour:** `icon.primary` for actions, `icon.secondary` for secondary actions, `icon.tertiary` for decorative and field icons, and `status.*.text` for status icons.
- **Touch target:** at least 44, even when the icon is 20.

### 6.8 Imagery

- **Product photos** are 3:4 portrait for cards, the gallery and thumbnails, all cropped from the same master image.
  - Keep framing consistent within a category, with a warm neutral backdrop and consistent, colour-accurate lighting.
  - Shoot at least twice the largest display size (about 2000 px on the long edge) so photos can be zoomed.
- **Every colourway** has front, back and side views and a close-up of the garment worn (requirement §8). If one is missing, the colourway stays in review.
- **Never use generated images** as evidence of a real product's fabric, fit or styling (requirement §8).
- **Editorial images** are cropped for each breakpoint with `<picture>`: 16:9 on desktop and 4:5 on phones. Put copy on a scrim or a `surface.sand` panel, never baked into the image, so it stays translatable, accessible and sharp.
- **Placeholders** hold the final aspect ratio in `skeleton.base`. Images fade in when loaded (`FadeImage` in the app) and never pop in or shift the layout.
- **Alt text** follows "{Product}, {colour}, {view}": "Cotton kurta set, indigo, back view". Decorative images get `alt=""`.
- **Formats:** AVIF or WebP, with responsive `srcset` and `sizes`. Lazy-load images below the fold. The largest image on first load (LCP) loads eagerly with `fetchpriority="high"`.
- **Illustrations** (sign-in, empty states) share one style and the warm palette. Never mix illustrations and photos in one component.

### 6.9 Motion

**Durations:** instant 90, fast 160, normal 240, slow 360, slower 520 (ms).

**Easing curves:**
- Standard: `cubic-bezier(0.2, 0, 0, 1)`
- Enter: `cubic-bezier(0.05, 0.7, 0.1, 1)`
- Exit: `cubic-bezier(0.3, 0, 0.8, 0.15)`

**Springs (app):**
- `press` and `release`, for touch
- `snappy`, for selection indicators
- `gentle`, for sheets
- `bouncy`, kept for delight moments

**Press scale:** subtle 0.985, card 0.975, button 0.965, chip 0.94, icon 0.88. **List stagger:** 40 ms per item, capped at 160 ms in total.

- **Every animation needs a job:**
  - Feedback (it responded)
  - Orientation (where it came from or went)
  - Continuity (it's the same thing)
  - Delight at a peak moment (wishlist, add to bag, order placed)

  If it has none of these, remove it.
- Anything a shopper waits for finishes within 360 ms. Exits are faster than entrances.
- Animate only `transform` and `opacity`, never size or position in the layout, so motion stays smooth on low-end Android.
- **Reduced motion:** replace movement with a fade or nothing, using `prefers-reduced-motion` on web and `ReduceMotion.System` in the app.
- No carousels that move on their own and no parallax on product images. Loops are only for decoration (the hero drift) and live status (the order-progress pulse).
- Hover transitions on web use 160 ms with the standard curve.

### 6.10 Haptics (app)

| Moment | Call |
|---|---|
| Toggle, selection, showing or hiding the password | `haptics.selection()` |
| Pressing a primary action | `haptics.light()` |
| Task done: signed in, added to bag, order placed | `haptics.success()` |
| Validation or request failed | `haptics.error()` |
| About to do something destructive | `haptics.warning()` |

Not on every tap, not while scrolling, and never twice for the same event.

---

## 7. Interaction patterns

### 7.1 States

**Controls**

| State | Looks like | Rules |
|---|---|---|
| Default | Token colours at rest | |
| Hover (web, pointer devices only) | The surface shifts one step (`surface.muted` or `overlay.pressed`) and the cursor becomes a pointer | Wrap in `@media (hover: hover)`. Hover is never the only way to reveal content or actions. |
| Focus visible | A 2 px `border.focus` outline with a 2 px offset. Fields change their border instead ([§7.4](#74-forms)). | Keyboard focus only (`:focus-visible`). Never use `outline: none` without a replacement. |
| Pressed | `action.primaryPressed`, or a press scale (`pressScale.*`) | Appears within 100 ms |
| Selected | Ink border or fill, plus a check mark or label | Exposed through `aria-selected`, `aria-checked`, `aria-pressed` or `accessibilityState` |
| Disabled | `action.primaryDisabled` fill and `text.disabled` label | Avoid disabling. If something can't be used, say why beside it. Use `aria-disabled` when it must stay focusable. |
| Loading | A spinner replaces the icon, the label changes ("Placing order…") and the width stays fixed | Set `aria-busy` and ignore repeat presses |
| Error | `status.danger.solid` border plus a message | Link the message with `aria-describedby` |
| Success | A brief confirmation ("Added to bag", a check mark), then back to default | Never leave a success state stuck on screen |

**Screens and sections**

| State | Rule |
|---|---|
| First load | A skeleton shaped like the content ([§7.7](#77-loading)) |
| Refreshing | Keep the current content and show a small indicator. The app uses pull to refresh. |
| Empty | [§7.8](#78-empty-states) |
| Partly loaded | Show what loaded and offer a retry on the part that failed |
| Error | [§7.9](#79-errors-and-offline) |
| Offline | [§7.9](#79-errors-and-offline) |

### 7.2 Response times

| Wait | The shopper feels | eco rule |
|---|---|---|
| Up to 100 ms | Instant | Pressed and selected states, toggles, switching tabs, saving to the wishlist (optimistic) |
| Up to about 400 ms | Still in flow | No loader. Keep the current content on screen. |
| 400 ms to 1 s | A noticeable delay | Show progress where things change: a spinner in the button, a skeleton in the section |
| 1–10 s | Waiting | Skeletons for content, a progress message for tasks ("Confirming payment…") |
| Over 10 s | Uncertain | Explain what's happening and show progress if it's known. Let the shopper leave safely and tell them how they'll hear the result. |

- Show a loader only once a wait passes about 300 ms. Once it appears, keep it for at least 500 ms so it doesn't flicker.
- **Optimistic updates:** saving to the wishlist, changing quantities and applying filters show the result immediately. If the server disagrees, roll back and explain.

### 7.3 Choosing the right feedback

Use the quietest component that does the job.

| Situation | Use | Web | App |
|---|---|---|---|
| A field is wrong | An error under the field | Inline message | `Form.Item` error |
| Something finished (saved, added, ordered) | Success toast | `react-hot-toast` | `Toast.success` |
| A short-lived failure on a screen that otherwise works | Error toast | `react-hot-toast` | `Toast.fail` |
| A section can't load or save | A banner inside that section, with Retry | Inline banner | Inline banner |
| A notice that stays (offline, policy change) | A page banner | Banner | `NoticeBar` |
| A decision with consequences | A dialog | Headless UI `Dialog` | `Modal.alert` |
| Choosing one of a few options | A menu or action sheet | Headless UI `Menu` or `Listbox` | `ActionSheet` |
| A sub-task done in context | A sheet or drawer | `Dialog` styled as a drawer | A bottom sheet |

**Toasts**
- **Admin:** call `notify.success`, `notify.warning` or `notify.error` (`apps/admin/src/lib/notify.js`) with a short title and, if needed, one sentence. They appear top right, above open dialogs.
- **Content:** one sentence ending with a full stop. Show only one toast at a time.
- **Timing:** 2–3 s, or 5 s when the toast has an action (**Undo**, **View bag**). Pause while it's hovered or focused.
- **Announcements:** toasts are announced politely to screen readers (`aria-live="polite"`).
- **Never use a toast** for a form error, or as the only place important information appears.

### 7.4 Forms

**Layout and labels**
- Use a single column. Labels sit above fields and stay visible. A placeholder is never the label.
- Mark optional fields "(optional)". Every unmarked field is required, so don't add asterisks.
- Put fields side by side only when they're short and belong together (City and State).
- **Spacing:** 8 from label to field, 4 from field to helper or error text, 20 from field to field, 28 between groups.
- **Fields in shopper forms** are 52 high with a 14 radius, a 16 px font and 16 px horizontal padding. At rest the outline is a 1 px `border.control`. On focus it turns `border.focus`: 1.5 pt wide in the app, and a 2 px ring on web ([Appendix A](#appendix-a-web-token-mapping-tailwind-4)). On error it turns `status.danger.solid` at the same width.
- **Admin fields** are 36 high.

**Input types and autofill**

| Field | Web attributes | App |
|---|---|---|
| Full name | `autocomplete="name"` | [apps/mobile/DESIGN.md §6.2](apps/mobile/DESIGN.md) |
| Email | `type="email"` `autocomplete="email"` `autocapitalize="off"` `spellcheck="false"` | same table |
| Mobile number | `type="tel"` `autocomplete="tel-national"`, with a fixed "+91" prefix | same table |
| PIN code | `inputmode="numeric"` `autocomplete="postal-code"` `maxlength="6"` | same table |
| City / State | `autocomplete="address-level2"` / `address-level1`, filled in from the PIN code and editable | |
| Flat, house, building | `autocomplete="address-line1"` | |
| Area, street | `autocomplete="address-line2"` | |
| Current password | `type="password"` `autocomplete="current-password"` | same table |
| New password | `type="password"` `autocomplete="new-password"` | same table |
| One-time code | `inputmode="numeric"` `autocomplete="one-time-code"` | same table |

**Validation: punish late, reward early**
- Check a field for the first time when the form is submitted, or, on long forms such as the address form, when the shopper leaves the field. Once a field shows an error, check it again as the shopper types and clear the error as soon as the value is valid.
- If a submitted form has errors, move focus to the first invalid field. Long web forms also show an error summary at the top that links to each field. The app calls `haptics.error()`.
- Show server errors on the field they belong to: "This email already has an account. Sign in instead?"
- Accept any reasonable format and normalise it quietly ([§3.2](#32-laws-of-ux), Postel's law).

**Never**
- Disable the submit button to signal that a form is incomplete. Explain what's missing instead. The only exception is while the form is submitting, to stop double submission.
- Clear what the shopper entered because of an error, a network problem or navigation.
- Ask twice for something we already know: "Billing address same as delivery" starts ticked, and saved data is reused (WCAG 3.3.7).
- Add a "confirm email" field.
- Block pasting.

**Passwords and one-time codes**
- **Passwords:** show the rules before the shopper types, check them live, and provide a show/hide button.
- **One-time codes:** use a single field that accepts pasting and autofill and submits itself when complete. Show a resend timer: "Resend code in 0:30".

### 7.5 Actions and buttons

| Level | Looks like | Use | Per view |
|---|---|---|---|
| Primary | Ink fill (`action.primary`), white label | The one main action | 1 |
| Secondary | Tonal (`action.secondary`) or outline | Alternatives: Add to wishlist, Continue shopping | 2–3 |
| Tertiary | Text only | Low-emphasis actions: Edit, View all | Any |
| Destructive | Danger fill (`status.danger.solid`) or danger text | Delete account, Cancel order | Always with a confirmation or Undo |

- **Labels** are a verb plus an object, ideally three words or fewer: "Add to bag", "Place order", "Pay ₹2,499". While working, the label shows progress ("Placing order…"). When finished, it confirms ("Added to bag") for about 1.5 s.
- **Heights:** 34, 44 and 52 on both platforms. Shopper task screens use 52 and admin uses 36. On touch screens, extend the touch target to at least 44.
- **Widths:** on phones, the primary action in a task flow is full width. On desktop, buttons fit their label, at least 120 px wide. The exceptions are the product buy box and the checkout summary, where the primary action fills the column.
- **Order:** in dialogs, Cancel comes first and the confirming action last. On wide screens they sit side by side with the confirming action on the right. On phones, stack them with the confirming action at the bottom.
- **Undo or confirm:** prefer Undo for anything reversible (removing from the bag). Ask for confirmation only for actions that can't be undone or that have consequences (cancelling an order, deleting the account).
- **Never** put two primary buttons side by side, use "Yes" and "No" as labels, use an icon-only primary button or a ghost-style primary button.

### 7.6 Overlays

| Overlay | Use for | Rules |
|---|---|---|
| Dialog | Short decisions with consequences | The title is a question, the body states the consequence and the buttons are verbs. Up to 480 px wide. |
| Bottom sheet (app and mobile web) | Sub-tasks: size guide, sort, filters, changing the size in the bag, choosing an address | A grab handle, a title and a close button. Swiping down or pressing system Back closes it. Content scrolls inside it. The primary action is pinned to the bottom. |
| Side drawer (web) | The mini bag after adding, the menu on phones, filters on tablets | The bag opens from the right and the menu and filters from the left. 400 px wide, or full screen under 640 px. |
| Popover or menu | Sort, the account menu | Anchored to its trigger. Arrow keys move through it (Headless UI). |
| Tooltip | Hints for icon buttons on desktop | Never holds essential information. Not used on touch screens. |
| Full screen | Search on phones, zoomed gallery images | A clear close button, and Back closes it |

- **Focus:** move focus into the overlay and keep it there until it closes, then return focus to the control that opened it. Esc (web) and system Back (Android) close the topmost overlay first.
- **Page behind:** lock its scrolling. Tapping the scrim closes overlays that don't hold the shopper's input.
- **Stacking:** never stack one overlay on another. If a sub-task needs its own sub-task, it needs its own screen.

### 7.7 Loading

- **Skeletons match the final layout** in size and position, so nothing jumps when content arrives. Cards stay solid while only the placeholder shapes pulse. With reduced motion turned on, they stay still.
- **When to show them:** show the skeleton on first load only. When the shopper comes back to a screen, keep the old content while it refreshes. Headers, Back and navigation stay usable while the body loads.
- **Spinners** are for small, local work only (a button's loading state, a quantity updating). Never put a bare spinner on an empty page.

### 7.8 Empty states

| Kind | Example | Pattern |
|---|---|---|
| Nothing yet | "No orders yet" | One line explaining why, plus one primary action ("Start shopping") |
| No results | A search or filters with nothing to show | Say what was searched or filtered, offer to remove filters (as chips), and suggest spellings or related categories |
| Cleared | The bag after removing everything | Confirm the state and offer a way back (wishlist, recently viewed) |

### 7.9 Errors and offline

| Scope | Pattern | Example |
|---|---|---|
| Field | An icon and message under the field in `status.danger.text`, with a danger outline on the field | "Enter a 6-digit PIN code." |
| Section | A banner inside the card, with Retry | "Couldn't load delivery options. Try again." |
| Page | A full-page state with Retry and a way out (Home, Help) | "This page didn't load." |
| System | A banner that stays | "You're offline. Showing items you've already loaded." |
| Short-lived | A toast | "Couldn't update the quantity. Try again." |

- **Error message formula:** what happened, then what to do. When money or data is involved, add a reassurance. Keep error codes out of the message. If support might need a reference, show it in small text.
- **Unknown URLs** show a helpful 404 page with search and categories. Never redirect them to sign-in (gap [G1](#15-known-gaps)).
- **Offline:** content already loaded stays readable. Actions that need the network say so, or queue up (the wishlist) and run when the connection returns.

### 7.10 Gestures

- **Alternatives:** every gesture has a visible alternative. Swipe to delete in the bag also has a **Remove** button, and the gallery swipe also has buttons (WCAG 2.5.1 and 2.5.7).
- **System gestures:** don't override them (iOS edge swipe back, Android back).
- **Zoom and long press:** pinch zooms product images. A long press is never the only way to do something.
- **Pull to refresh** is only for lists (orders, wishlist).

---

## 8. Components

Mobile implementations are described in [apps/mobile/DESIGN.md §6](apps/mobile/DESIGN.md) and [DESIGN_SYSTEM.md](apps/mobile/DESIGN_SYSTEM.md). On web, use Headless UI for behaviour and style it with tokens.

### 8.1 Component rules

| Component | Must | Never |
|---|---|---|
| Button | Follow the hierarchy in [§7.5](#75-actions-and-buttons) and have all states. Loading keeps the width. | Two primaries side by side; vague labels ("Submit", "OK") |
| Icon button | A touch target of 44 or more, an accessible name and an optional count badge | An icon-only button without a name, or with an unfamiliar icon |
| Text field | A visible label, a `border.control` outline, helper and error text linked to the field, and the right keyboard and autofill | A placeholder used as the label; font size under 16 px |
| Select | A native select on mobile web, a Headless UI `Listbox` on desktop and an action sheet or sheet in the app | Custom selects that ignore the keyboard |
| Checkbox, radio | A 20 px box (`border.control`), a 44 touch target, and a label you can tap | Pre-ticked opt-ins; a radio group with nothing selected and no reason given |
| Switch | Settings that apply immediately | Using it in a form that has a Save button |
| Chip | Filters, sizes and categories, 34 high with extra hit area. Removable chips have a × with the name "Remove filter: Blue". | Chips used as primary actions |
| Tabs | Switching views of the same thing (account sections), with the selection shown by an indicator plus weight | Tabs that trigger actions |
| Accordion | Product details and FAQs. The whole header row is the button, with the state exposed (`aria-expanded`). | Hiding the decision-making information (size and fit) by default |
| Breadcrumbs | On desktop listing and product pages. The last item is the current page and isn't a link. | Replacing the page title |
| Carousel | Swipe on touch, arrow buttons on desktop and a visible position | Moving on its own; dots as the only control |
| Pagination | **Load more** with "Showing 48 of 248", or numbered pages. Scroll position comes back on Back. | Endless infinite scroll |
| Toast | One sentence and at most one action ([§7.3](#73-choosing-the-right-feedback)) | Form errors; stacked toasts |
| Dialog and sheet | The rules in [§7.6](#76-overlays) | Stacking; dialogs that open on page load |
| Banner (notice) | A tint from `status.*.surface`, an icon, the message and an optional action | Several banners stacked at the top of the page |
| Skeleton | The rules in [§7.7](#77-loading) | Spinners on empty pages |
| Rating | Stars plus the number and count, with the name "Rated 4.3 out of 5 from 128 reviews" | Stars without a count; ratings shown when there are no reviews |
| Badge | One per product card, using the `badge` style. The badge must be true (New, Sale, Low stock). | Several badges; fake scarcity |
| Table (admin) | A sticky header, right-aligned numbers, a sort indicator, row actions and bulk actions | Truncated numbers; hover-only actions |
| Search field | A search icon, a clear (×) button, suggestions you can reach with the keyboard, and Enter to submit | Opening search results in a new tab |

### 8.2 Product card

```text
┌──────────────────────┐
│                  (♡) │  wishlist: 44 target on overlay.glass
│     image 3:4        │
│ [SALE]               │  one badge at most
└──────────────────────┘
Cotton kurta set with     name: body, 2 lines at most
dupatta
₹1,299  ₹2,499  48% off   price block (§8.4)
● ● ● +3                  colours (optional)
★ 4.3 (128)               rating (only when there are reviews)
```

- **One link:** the whole card is a single link to the product page, which is also a single stop when tabbing. The heart is a separate button.
- **Equal heights:** cards in a grid line up. Reserve two lines for the name, and never truncate the price.
- **Hover:** on desktop, hovering may show the second image or a **Quick add** button. These are extras: every action must also work without hover. Quick add asks for a size and never adds a default one silently.

### 8.3 Swatches and size chips

**Colour swatches**
- **Size:** a 32 px circle inside a 44 touch target, with a 1 px `border.default` ring so pale colours show on white.
- **Selected:** a 2 px ink ring with a 2 px gap, and the colour name shown beside the swatches ("Colour: Indigo").
- **Prints and multicolour:** use a cropped fabric image instead of a flat colour.
- **Sold out:** a diagonal line, with "sold out" in the swatch's accessible name.
- **In filters**, swatches always have a text label: "Blue (24)" (requirement §3).

**Size chips**
- **Size:** at least 44 × 44, in measurement order.
- **Unselected:** a `border.control` outline with a `text.primary` label.
- **Selected:** ink fill with a white label.
- **Sold out:** a `text.disabled` label with strikethrough. It stays focusable (`aria-disabled="true"`) so screen-reader users hear "M, sold out".
- **Low stock:** "Only 2 left" appears under the chips, and only when it's true.

### 8.4 Price block

```text
₹1,299   MRP ₹2,499   48% off
Inclusive of all taxes
```

- **Selling price:** `priceLarge` on the product page and `price` on cards, in `text.primary`. When discounted, it uses `commerce.salePrice`.
- **MRP:** struck through, in `text.tertiary`, with the "MRP" label.
- **Discount:** written as "{n}% off" in `commerce.salePrice`.
- **Screen readers** don't announce strikethrough, so add hidden text: "Sale price ₹1,299, original price ₹2,499, 48% off". In the app, set it as the group's `accessibilityLabel`.
- **Variant prices:** when a style's price varies by variant, show "From ₹1,299" until a variant is chosen.
- **Legal rules:** reference prices and discount claims follow requirement §13. From 1 Jan 2027, displayed prior prices need SKU-level price history.

### 8.5 Sticky action bar

- **Where:** on phones, on the product page (price plus **Add to bag**) once the main button has scrolled out of view, and on the bag and checkout (total plus the primary action).
- **Look:** `surface.default` with `elevation.bar`, 16 padding plus the bottom safe area.
- **Never cover:** the focused field or an error message. On web, add matching `scroll-padding-bottom`.

### 8.6 Quantity stepper

- **Layout:** − / value / +, with each button a 44 target.
- **Limits:** at 1, − is disabled, and removing is a separate **Remove** action. At the stock limit, + is disabled with the reason beside it ("Only 3 in stock").
- **Updates:** changes are optimistic. The number animates (`RollingText` in the app) and is announced ("Quantity 2").

### 8.7 Status badges

| Order status | Tone |
|---|---|
| Payment pending | warning |
| Confirmed, packed, shipped, out for delivery | info |
| Delivered | success |
| Delivery problem, returned to sender | warning |
| Payment failed | danger |
| Cancelled | neutral |
| Return requested, return in progress | info |
| Refunded | success |

A badge always has a text label and uses `status.*.surface` with `status.*.text`. It never relies on colour alone. The app uses `StatusBadge`, never Ant Design's `Tag`.

### 8.8 Progress: checkout stepper and order timeline

- **Checkout stepper:** three named steps at most. Completed steps show a check and can be clicked or tapped to edit. The current step is marked with `aria-current="step"`.
- **Order timeline:** each step has a date. The current step is emphasised (it pulses gently in the app, but not with reduced motion on). Future steps are muted, and exceptions are explained on the timeline itself.

---

## 9. Content and UX writing

### 9.1 Voice and tone

eco sounds like a knowledgeable friend in a good store: **warm, clear and never pushy.**

| Moment | Tone | Example |
|---|---|---|
| Browsing | Inviting, brief | "New in: linen for the heat" |
| Deciding | Factual, specific | "Relaxed fit. Model is 5′8″ and wears S." |
| Paying | Calm, precise | "Pay ₹2,499" |
| Problems | Calm, accountable, helpful | "Payment didn't go through. Try again or choose another method." |
| Success | Warm, brief | "Order placed. We'll send updates to 98765 43210." |

### 9.2 Rules

- **Case:** sentence case everywhere, including buttons, titles and menus.
- **Buttons** start with a verb and name the thing: "Add to bag", not "Submit". Progress labels use the ellipsis character: "Signing in…".
- **Punctuation:** no exclamation marks, and no "successfully" ("Address saved.", not "Address added successfully!").
- **No blame, jargon or codes:** "That email address doesn't look right", not "Invalid input (ERR_422)".
- **Key words first:** put them at the start ("Free delivery on orders over ₹999"). Use "you" and "your". Contractions are fine.
- **Numbers** are written as numerals. Nouns are correctly singular or plural ("1 item", "3 items").
- **Links** describe where they go: "View size guide", not "Click here".
- **Repeated controls** get accessible names that include their item: "Remove Cotton kurta set from bag".
- **Policies:** never hard-code a policy claim (delivery threshold, return window). Read it from store settings so every surface says the same thing.

### 9.3 Words we use

| Use | Don't use |
|---|---|
| bag, Add to bag | cart, basket, Add to cart |
| wishlist | favourites, saved items |
| Sign in, Sign out, Create account | Log in, Login, Register |
| PIN code | pincode, zip code, postal code |
| mobile number | phone no., contact no. |
| delivery, delivery fee | shipping, shipping charges (in shopper-facing text) |
| return, exchange, refund (each with its own meaning) | return for exchange |
| MRP, Inclusive of all taxes | list price, incl. GST |
| Size guide | size chart (as a link label) |
| colour | color |
| order number | order ID |

### 9.4 Formats

| Item | Format | Example |
|---|---|---|
| Price | ₹ with Indian digit grouping and no space. Show paise only when they aren't zero. | ₹1,24,999 or ₹1,299.50 |
| Discount | "{n}% off" | 48% off |
| Price range | "From" plus the lowest price | From ₹1,299 |
| Delivery estimate | Day, date, month | Tue, 9 Dec |
| Dates in records | Date, month, year | 4 Dec 2026 |
| Time | 12-hour, India time (Asia/Kolkata) | 4:30 pm |
| Mobile number | +91, then 5 + 5 digits | +91 98765 43210 |
| PIN code | 6 digits | 560001 |
| Measurements | Number, space, unit | 96 cm, 37.8 in |
| Counts | Numeral plus the singular or plural noun | 1 item, 3 items |

Format prices with **one** shared helper on each platform, built on `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })`. Use 0 decimal places for whole rupees and 2 otherwise. Never use `toFixed()` on its own for displayed prices (gap [G7](#15-known-gaps)).

### 9.5 Message patterns

| Moment | Pattern | Example |
|---|---|---|
| Added | Result, plus an action | "Added to bag." **View bag** |
| Removed | Result, plus Undo | "Removed from bag." **Undo** |
| Field error | What to do | "Enter a 10-digit mobile number." |
| Size missing | What to do | "Select a size." |
| Can't deliver | The fact, plus an option | "We don't deliver to 799105 yet. Try another PIN code." |
| Payment failed | What happened, reassurance that matches the payment status, the next step | "Payment didn't go through. If money left your account, it will be refunded automatically. Try again or choose another method." |
| Network error | What happened, what to do | "Couldn't connect. Check your connection and try again." |
| Empty bag | Title, one line, an action | "Your bag is empty." Items you add will appear here. **Start shopping** |
| Confirming something destructive | A question, the consequence, verb buttons | "Cancel this order?" You'll be refunded to your original payment method. **Keep order** / **Cancel order** |

---

## 10. Accessibility

**Target: WCAG 2.2 Level AA on web and app. MUST, with no exceptions.** Requirement §13 asks for checkout, swatches, filters, size charts and photo zoom to be tested with a keyboard, touch and screen readers.

| Requirement | eco rule | WCAG |
|---|---|---|
| Text contrast | 4.5:1 for normal text. 3:1 for large text (24 px and up, or bold at 18.66 px and up). | 1.4.3 |
| Non-text contrast | 3:1 for control edges, focus indicators, meaningful icons and selected states | 1.4.11 |
| Not by colour alone | Every colour cue has text, an icon or a shape as well | 1.4.1 |
| Resize and reflow | Text works at 200%. Content reflows at 320 px without sideways scrolling (data tables are the exception). | 1.4.4, 1.4.10 |
| Text spacing | Layouts survive spacing overrides set by the user | 1.4.12 |
| Images | Alt text following [§6.8](#68-imagery). Decorative images get `alt=""`. | 1.1.1 |
| Structure | One `h1` and headings in order. Landmarks: `header`, `nav`, `main`, `footer`. Lists are real lists. | 1.3.1 |
| Keyboard | Everything works with the keyboard, in a logical order, with no traps, and there's a "Skip to content" link | 2.1.1, 2.1.2, 2.4.1, 2.4.3 |
| Focus visible | A 2 px `border.focus` ring with a 2 px offset | 2.4.7 |
| Focus not hidden | Sticky headers and bottom bars never cover the focused element (`scroll-padding-top` and `scroll-padding-bottom`) | 2.4.11 |
| Target size | 24 × 24 is the WCAG minimum. eco's standard is 44 (48 dp on Android where the layout allows). | 2.5.8 |
| Dragging | Every drag has a tap or click alternative (the price slider has inputs, carousels have buttons) | 2.5.7 |
| Moving content | Nothing moves on its own for more than 5 s without a pause control. Reduced motion is respected. | 2.2.2 |
| Time limits | Sessions, one-time codes and payment windows warn the shopper and let them extend or try again | 2.2.1 |
| Page titles | Unique and specific: "Cotton kurta set, indigo · eco" | 2.4.2 |
| Language | `lang="en-IN"` | 3.1.1 |
| Predictable | Changing a filter updates results in place and announces the count, but never moves focus away. Navigation and Help stay in the same place everywhere. | 3.2.2, 3.2.3, 3.2.6 |
| Errors | Errors are identified, suggest a fix and are linked to their field. There's a review step before payment. | 3.3.1, 3.3.3, 3.3.4 |
| Redundant entry | Never ask for the same information twice in one process | 3.3.7 |
| Accessible sign-in | Pasting is allowed, password managers and OTP autofill work, and there are no puzzles | 3.3.8 |
| Name, role, value | Native elements first (`<button>`, `<a href>`, `<input>`). ARIA only when there's no native equivalent. | 4.1.2 |
| Status messages | Toasts, result counts and the bag count are announced through live regions | 4.1.3 |

**App specifics**
- **Accessibility props:** every control sets `accessibilityRole`, `accessibilityLabel`, `accessibilityState` (`selected`, `disabled`, `checked`, `expanded`) and, where it's useful, `accessibilityHint`.
- **Grouping:** a product card is one focusable element whose label sums it up: "Cotton kurta set, ₹1,299, 48% off, 4.3 stars".
- **Announcements:** announce changes that happen without moving focus with `AccessibilityInfo.announceForAccessibility`.
- **Settings:** respect the system font size (`maxFontScale` for each role), Reduce Motion and Bold Text.

**How we test**
- Each PR runs axe or Lighthouse checks on the web pages it touches.
- Every UI change gets a keyboard-only pass.
- Each release tests the key flows (product page, filters, bag, checkout, orders) with VoiceOver on iOS and with TalkBack on Android.
- Check 200% zoom on web, the largest text size in the app, reduced motion, and light and dark mode.

---

## 11. Performance is UX

A slow store feels broken. These targets apply to Home, Shop, the product page and Checkout, measured on a representative mid-range Android phone on mobile data (requirement §13).

| Metric | Target | Source |
|---|---|---|
| Largest Contentful Paint (LCP) | 2.5 s or less at the 75th percentile | Google's "good" threshold for Core Web Vitals |
| Interaction to Next Paint (INP) | 200 ms or less at the 75th percentile | Core Web Vitals |
| Cumulative Layout Shift (CLS) | 0.1 or less at the 75th percentile | Core Web Vitals |
| Visual response to a tap | 100 ms or less | eco rule ([§7.2](#72-response-times)) |
| App cold start to a usable Home screen | 2 s or less on a mid-range Android phone | eco target, to confirm before launch |
| JavaScript for each storefront route on first load | 200 KB or less, gzipped | eco target, to confirm before launch |
| Hero or LCP image / product card image | 200 KB or less / 60 KB or less at 2× | eco target, to confirm before launch |

- **Reserve space** for every image and embed (`aspect-ratio`, fixed skeletons), so content never shifts as it loads.
- **Fonts:** preload Poppins 400 and 600, use `font-display: swap`, and size-match the "Poppins Fallback" font so the swap doesn't move text.
- **Banners** for cookies, promotions or offline status must not push content down after the page has loaded.
- **Prefetch** product pages and their data when the shopper shows intent (hovering or pressing on a card) but not on every scroll, to save mobile data.
- **Rendering:** the app renders long lists virtually. Web splits code by route and lazy-loads anything below the fold.
- **Response:** debounce search (about 200 ms), cache API responses, update optimistically, and never block the main thread when a shopper taps.

---

## 12. Platforms, responsive layout and dark mode

**Web**
- **Hover** only adds to the experience. Hover styles go inside `@media (hover: hover)`, and every hover-only reveal has a way to work without hovering.
- **Semantics:** links are `<a href>`, so opening in a new tab works. Actions are `<button>`. Use the pointer cursor only on things you can click.
- **URLs** hold the state that matters (filters, sort, page, selected colour) ([§4.3](#43-rules)), and scroll position is restored.
- **No horizontal scrolling at 320 px.** Order confirmations and invoices print cleanly.
- **Phones:** text inside fields is 16 px or larger, full-height sheets use `100dvh`, and sticky bars respect the safe area.

**iOS (Human Interface Guidelines)**
- Touch targets are 44 pt or larger, and swiping from the edge goes back.
- Sheets have detents and a grab handle.
- Screens work with VoiceOver and Dynamic Type, and give haptic feedback where it means something ([§6.10](#610-haptics-app)).

**Android (Material 3)**
- System and predictive Back close the topmost sheet, drawer or dialog before leaving the screen.
- Touch targets are 48 dp where the layout allows, extended with `hitSlop` where it doesn't.
- Screens work with TalkBack and the system font size.
- Edge-to-edge layout respects the insets, and the system bar colours follow the light or dark scheme.

**Tablets and large screens (app):** content is centred, up to 720 wide (420 for forms).

**Dark mode**
- Follow the system setting by default, and let shoppers choose System, Light or Dark on both platforms. The app has `ThemeSwitcher`. The web needs the same control.
- Dark mode is a separate palette, not an inversion:
  - The canvas is deep (`#0D0C0A`) and surfaces get lighter as they rise (`#1B1917`, then `#23211F`).
  - Text is never pure white (`#F5F2EE`).
  - Status and accent colours move to lighter steps so they keep their contrast.
- Shadows do less in dark mode, and surface steps and borders do more.
- Product photos are never inverted or dimmed.
- **MUST** Check every screen in both schemes before merging.

**Language readiness:** the launch language is English (India). Strings live outside the code and no text is baked into images. Layouts allow labels about 40% longer, for future Indian-language translations.

---

## 13. Honest design: no dark patterns

India's Central Consumer Protection Authority notified the *Guidelines for Prevention and Regulation of Dark Patterns, 2023* on 30 November 2023. They name 13 specific patterns and apply to platforms, sellers and advertisers. The 2026 amendments in requirement §13 add, from 1 January 2027, rules on displaying prior prices, labelling sponsored placements and a yearly dark-pattern audit. **eco's own rule is stricter than the law: if a design pushes shoppers against their own interest, we don't ship it.**

| Pattern | What it looks like in a store | eco rule |
|---|---|---|
| False urgency | Fake countdowns, invented "only 2 left", "20 people are viewing this" | Show stock and deadlines only when they're real and backed by data. Countdowns only for real sale end times. |
| Basket sneaking | Items, donations or insurance added without asking | Never add anything the shopper didn't choose. Necessary fees shown at the time of purchase are fine. |
| Confirm shaming | "No thanks, I don't like saving money" | Neutral decline labels: "Not now". |
| Forced action | Signing up, installing the app or sharing data as a condition | Browsing never needs an account (gap [G1](#15-known-gaps)). Never require app installs or data we don't need. |
| Subscription trap | Easy to join, hard to cancel | If memberships or subscriptions are ever added, cancelling is as easy as joining. |
| Interface interference | Hiding "Remove" or "Cancel", or styling the honest choice to look disabled | Choices of equal weight get equal visual weight. Destructive and cancel options are visible. |
| Bait and switch | A different price or product at checkout from what was advertised | The price on the card matches the product page and the bag. Out-of-stock items are labelled before the shopper taps. |
| Drip pricing | Fees revealed only at the end | Delivery and COD fees appear on the product page and in the bag. The total never rises unexpectedly at payment. |
| Disguised advertisement | Ads that look like recommendations | Sponsored placements are labelled "Sponsored". |
| Nagging | Repeated pop-ups for notifications, app install or the newsletter | Ask once per session at most, and respect "Not now" for at least 30 days. |
| Trick question | Double negatives in opt-ins | Opt-ins start unticked and use plain words: "Email me offers and new arrivals". |
| SaaS billing, rogue malware | Hidden recurring charges, malicious downloads | Not part of the storefront, and never allowed. |

---

## 14. Review checklist

Paste this into the PR description for any UI change.

**Experience**
- [ ] The screen has one clear purpose and one primary action.
- [ ] Browsing, search and product pages work without signing in.
- [ ] Price, delivery fee and return terms match everywhere they appear.
- [ ] Back, refresh and sign-in keep filters, scroll position, selections and input.
- [ ] No dead ends: empty, error and 404 states offer a next step.

**States**
- [ ] Loading (a skeleton that matches the layout), empty, error with retry, success and offline are designed.
- [ ] Controls have hover (web), focus-visible, pressed, disabled and loading states.
- [ ] Tested with real-world content: a 60-character product name, ₹1,24,999, 0 and 99+ items, a sold-out size, a long address, a slow network and airplane mode.

**Visual**
- [ ] Tokens only: no hex values, no spacing off the scale, no raw font sizes.
- [ ] A squint test shows the primary action and the price standing out, with nothing else competing.
- [ ] Spacing follows the ladder: within a group < between groups < between sections.
- [ ] Checked in light and dark mode.
- [ ] Checked at 360, 768 and 1280 px (web), or on small and large phones (app).

**Content**
- [ ] Sentence case, buttons that start with a verb, no exclamation marks.
- [ ] Words from [§9.3](#93-words-we-use) and formats from [§9.4](#94-formats).
- [ ] Errors say what happened and how to fix it.

**Accessibility**
- [ ] Contrast: 4.5:1 for text, 3:1 for control edges and focus.
- [ ] Keyboard (web): everything can be reached and used, focus is visible, the order is logical, and sticky bars never hide focus.
- [ ] Screen reader: names, roles, states and announcements checked.
- [ ] Touch targets are 44 or larger, and every drag or swipe has a tap alternative.
- [ ] Checked at 200% text size and with reduced motion.

**Performance**
- [ ] Images have fixed aspect ratios, responsive sizes, and lazy loading below the fold.
- [ ] Nothing shifts when content, fonts or banners load.
- [ ] Taps respond within 100 ms.

**Honesty**
- [ ] No fake urgency or scarcity, pre-ticked boxes, hidden fees, shaming copy or repeated prompts ([§13](#13-honest-design-no-dark-patterns)).
- [ ] Sponsored placements are labelled.

---

## 15. Known gaps

Audit of the code on 4 December 2026, updated the same day after the first round of fixes. P0 issues hurt shoppers or break a MUST rule, so fix them before launch. P1 issues should be fixed before showing the product to a client. P2 issues are clean-up.

| ID | Priority | Gap | Evidence | Fix |
|---|---|---|---|---|
| G1 | Fixed 4 Dec | **The web store required sign-in before anyone could browse.** | Home, Shop, product pages, the bag and Contact were wrapped in `ProtectedRoute`, and unknown URLs went to `/login`. | Done. Browsing is public. Checkout, the account, orders, the wishlist and admin still need sign-in, and the shopper returns to the same page afterwards, Google sign-in included (`utils/authRedirect.js`, `?next=`). Unknown URLs show `pages/NotFound.jsx`. A guest who taps the wishlist heart is asked to sign in. |
| G2 | Fixed 4 Dec | **Web text failed contrast.** | `--text-muted` was 3.45:1 on white (3.67:1 dark), `text-neutral-400` (2.54:1) was used for shopper-facing text and icons, and the bag badge was white on sky blue (2.77:1). | Done. A new `text-fg-tertiary` token (5.6:1 on white, 6.2:1 in dark mode) replaces 37 shopper-facing uses. The other 13 are decorative or disabled and exempt, and the dark-themed admin Redis monitor was already readable. `--text-muted` passes in both modes. The bag badge is ink, and screen readers hear its count. |
| G3 | Fixed 4 Dec | **Field outlines were below 3:1 on both platforms.** | Resting outlines used `border.default` (1.27:1) in the app and faint greys on web. | Done. `border.control` is in `colors.ts` (light `#878682`, dark `#85827D`) and every app field uses it. On web, 40 inputs, selects, text areas and checkboxes use `border-line-control`. |
| G4 | P1 | **Web tokens don't match the shared palette.** | The web uses cool Tailwind greys instead of warm stone. The sky-blue primary (`#0ea5e9`) and slider thumb (`#38bdf8`) are off-palette. Focus colours are mixed: `focus:ring-blue-500` 49 times, `focus:outline-blue-500` 51 times, plus emerald and orange. Hard-coded hex values are common (`#111827` appears 47 times). | Port the roles to Tailwind 4 `@theme` variables ([Appendix A](#appendix-a-web-token-mapping-tailwind-4)). Use one focus ring (`border.focus`) and replace hex values with role classes. Started 4 Dec: `fg-tertiary` and `line-control` are live. |
| G5 | P1 | **Words and tone are mixed on web.** | "Add to bag" appears 15 times, but so do "Shopping Cart", "Your cart is empty" and "Added to cart!". Checkout labels the field "Postal code". Toasts say "Account created successfully!" | Follow [§9.3](#93-words-we-use): use bag and PIN code, with no exclamation marks and no "successfully". Code names such as `cart` can stay. |
| G6 | Fixed 4 Dec | **Policy promises conflicted.** | Free shipping over ₹50, ₹100 or ₹999 and returns within 7 or 30 days, depending on the screen. None of it was set in the backend. | Done. Each platform has one wording (`utils/storePolicy.js`, `constants/store-policy.ts`) that matches the web product page. The shipping and taxes popup shows the server's amounts. No screen promises a return window until the store has a returns setting. |
| G7 | P1 | **Prices are formatted in different ways.** | `toFixed(2)` without Indian digit grouping in `cartToast.jsx` and `Account.jsx`, a local `formatPrice` in `OrderDetail.jsx`, and `₹85.00` in the app's docs. | One `formatPrice()` helper on each platform, following [§9.4](#94-formats). |
| G8 | P2 | **Product image ratios vary.** | Web uses `aspect-[3/4]` 11 times, alongside 4/3, 8/5, 11/12 and square. The app uses 1:1, 3:4 and 2:3. | Use 3:4 for all product imagery and keep other ratios for editorial images ([§6.8](#68-imagery)). |
| G9 | P2 | **The mobile docs have drifted from the code.** | `DESIGN_SYSTEM.md` lists `labelLarge` as 15/20 and `badge` as 10/14, but the code has 16/22 and 11/14, plus `count`. | Update `DESIGN_SYSTEM.md` from `typography.ts`. |
| G10 | P2 | **The app has two button shapes.** | The eco `Button` is a capsule, while Ant Design form buttons have a 14 radius ([apps/mobile/DESIGN.md §12](apps/mobile/DESIGN.md)). | Pick one shape for form actions and record the decision here. |
| G11 | P2 | **The Figma export uses the old palette.** | `docs/design/figma-mobile-screens/design-system.css` uses a cool brand colour (`#111827`) and `#22c55e` green. | Regenerate it from the tokens before the next Figma export. |
| G12 | Fixed 4 Dec | **The bag showed a different total from checkout.** | `Cart.jsx` added its own ₹5 and 10% tax, while the server charged `SHIPPING_FLAT_FEE` and 18% GST. | Done. The bag shows the server's quote, including any automatic offer, and totals shown during a change use the last quote's rates. Since January 2027 prices include GST, so nothing is added to them (`apps/backend/src/utils/checkoutTotals.js`). |
| G13 | Fixed 4 Dec | **Dark mode hid text on many buttons.** | An unlayered `.text-white` rule in `index.css` beat every `dark:text-*` class (45 elements), and the bag page used fixed dark inline colours. | Done. The override is gone and the bag page uses the theme's text variables. |
| G14 | P1 | **The footer still has template placeholder links.** | Links such as Release Notes, Upgrade Guide and API Reference come from a UI template. | Replace them with Help, Contact, Shipping, Returns, Privacy, Terms and seller details ([§4.2](#42-global-navigation)). |
| G15 | P1 | **A failed sign-in sends people to sign-up.** | `Login.jsx` redirects every login error to `/signup` after 1.5 s, including a mistyped password. | Show the error on the form and keep the shopper on the sign-in page. |

---

## 16. Governance

- **Source of truth.** `palette.ts` feeds `colors.ts` and `tokens.ts`, which feed the app theme and the Ant Design theme (`antd.ts`). Web CSS variables mirror the same values ([Appendix A](#appendix-a-web-token-mapping-tailwind-4)). **SHOULD:** generate both platforms from one token file (for example, JSON run through Style Dictionary) so they can't drift apart.
- **Changing a token or rule.** The PR includes before and after screenshots in light and dark mode, contrast results and accessibility notes. Update this file and the changelog, and update the app's design-system screen (Profile → Design system).
- **New components.** Check [§8](#8-components) first. If the component really is new, document its purpose, parts, states, accessibility, and do's and don'ts here, then add it to the design-system gallery.
- **Exceptions.** Allowed only with a reason, an owner and a review date, recorded in [§15](#15-known-gaps).
- **Measure what matters:**
  - Searches with zero results
  - Clicks from listing to product
  - Add-to-bag rate from the product page
  - Bag to checkout, and checkout completion
  - Payment success rate
  - Return rate by reason (size, fit, colour)
  - Core Web Vitals and crash-free sessions in the app
  - Open accessibility defects
- **Research.** Usability-test each major flow with five shoppers before launch and after big changes. Review the funnels every month, and run the yearly dark-pattern self-audit (requirement §13).

### Changelog

| Version | Date | Change |
|---|---|---|
| 1.0 | 4 Dec 2026 | First product-wide version: principles, journeys, foundations, interaction, components, content, accessibility, performance, honest design, review checklist and an audit of web and app gaps. |
| 1.1 | 4 Dec 2026 | Fixed G1, G2, G3 and G6, plus two problems found while fixing them (G12, G13). Added G14 and G15. `border.control` is now a real token. |

---

## Appendix A. Web token mapping (Tailwind 4)

This is the plan for gap G4. Two of these roles are already live in `apps/web/src/index.css`: `--color-fg-tertiary` and `--color-line-control`. Add the rest there, in place of the current `:root` colour variables. Tailwind 4 turns each variable into utilities (`bg-canvas`, `text-fg-secondary`, `border-line-control`, `rounded-card`, `shadow-float`, `ease-standard`). Because those utilities read the variables, overriding a variable under `.dark` switches the whole scheme.

```css
@import "tailwindcss";
@custom-variant dark (&:where(.dark, .dark *));

@theme {
  --font-sans: "Poppins", "Poppins Fallback", ui-sans-serif, system-ui, sans-serif;

  /* Colour roles (light). Same values as apps/mobile/src/theme/colors.ts */
  --color-page: #FFFFFF;              /* background.default */
  --color-canvas: #F8F7F4;            /* background.canvas */
  --color-surface: #FFFFFF;           /* surface.default */
  --color-surface-raised: #FFFFFF;    /* surface.raised */
  --color-surface-muted: #F1EFEA;     /* surface.muted */
  --color-surface-sand: #F7F0EA;      /* surface.sand */
  --color-fg: #111111;                /* text.primary */
  --color-fg-secondary: #585653;      /* text.secondary */
  --color-fg-tertiary: #696764;       /* text.tertiary */
  --color-fg-disabled: #ACABA6;       /* text.disabled */
  --color-fg-accent: #5C6F48;         /* text.accent */
  --color-line-subtle: #EFEDE8;       /* border.subtle */
  --color-line: #E6E4DF;              /* border.default (decorative) */
  --color-line-strong: #D3D1CD;       /* border.strong */
  --color-line-control: #878682;      /* border.control (new, 3:1 or more) */
  --color-focus: #111111;             /* border.focus */
  --color-action: #111111;            /* action.primary */
  --color-action-pressed: #2C2B29;    /* action.primaryPressed */
  --color-on-action: #FFFFFF;         /* action.onPrimary */
  --color-action-secondary: #F1EFEA;  /* action.secondary */
  --color-sale: #C01323;              /* commerce.salePrice */
  --color-success: #027B4C;           /* status.success.text */
  --color-warning: #8D5C09;           /* status.warning.text */
  --color-danger: #C01323;            /* status.danger.text */
  --color-info: #1166C0;              /* status.info.text */

  /* Shape */
  --radius-thumb: 12px;
  --radius-input: 14px;
  --radius-tile: 16px;
  --radius-card: 20px;
  --radius-dialog: 24px;
  --radius-sheet: 28px;

  /* Elevation */
  --shadow-card: 0 1px 2px rgb(17 17 17 / 0.05);
  --shadow-hover: 0 1px 2px rgb(17 17 17 / 0.04), 0 2px 8px rgb(17 17 17 / 0.05);
  --shadow-popover: 0 2px 4px rgb(17 17 17 / 0.04), 0 8px 24px rgb(17 17 17 / 0.08);
  --shadow-float: 0 4px 8px rgb(17 17 17 / 0.05), 0 16px 40px rgb(17 17 17 / 0.12);
  --shadow-dialog: 0 8px 16px rgb(17 17 17 / 0.06), 0 24px 64px rgb(17 17 17 / 0.16);

  /* Motion */
  --ease-standard: cubic-bezier(0.2, 0, 0, 1);
  --ease-enter: cubic-bezier(0.05, 0.7, 0.1, 1);
  --ease-exit: cubic-bezier(0.3, 0, 0.8, 0.15);
}

.dark {
  --color-page: #110F0D;
  --color-canvas: #0D0C0A;
  --color-surface: #1B1917;
  --color-surface-raised: #23211F;
  --color-surface-muted: #22201E;
  --color-surface-sand: #2C2520;
  --color-fg: #F5F2EE;
  --color-fg-secondary: #C1BDB8;
  --color-fg-tertiary: #9B9893;
  --color-fg-disabled: #5A5854;
  --color-fg-accent: #A1B28F;
  --color-line-subtle: #242320;
  --color-line: #2F2D2B;
  --color-line-strong: #464542;
  --color-line-control: #85827D;
  --color-focus: #F5F2EE;
  --color-action: #F5F2EE;
  --color-action-pressed: #D6D4D0;
  --color-on-action: #111111;
  --color-action-secondary: #272523;
  --color-sale: #FD8079;
  --color-success: #62C18E;
  --color-warning: #FAC788;
  --color-danger: #FD8079;
  --color-info: #6DADFF;
}

/* One focus style for every interactive element */
:where(a, button, summary, [tabindex]):focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}
/* Fields: the border turns ink, plus a 1 px ring (2 px in total, no layout shift).
   The transparent outline keeps a visible focus in Windows high-contrast mode. */
:where(input, select, textarea):focus-visible {
  outline: 2px solid transparent;
  border-color: var(--color-focus);
  box-shadow: 0 0 0 1px var(--color-focus);
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

Example: a primary button is `bg-action text-on-action hover:bg-action-pressed rounded-full h-[52px] px-6 font-semibold transition-colors duration-160 ease-standard`. A field is `h-[52px] rounded-input border border-line-control bg-surface px-4 text-base text-fg placeholder:text-fg-tertiary`. The focus styles above apply to both automatically.

---

## Appendix B. References

**Standards and research**
- W3C, *Web Content Accessibility Guidelines (WCAG) 2.2*: https://www.w3.org/TR/WCAG22/
- W3C, *Understanding SC 1.4.11 Non-text Contrast*: https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast
- Google, *Web Vitals*: https://web.dev/vitals/
- Central Consumer Protection Authority (India), *Guidelines for Prevention and Regulation of Dark Patterns, 2023* (summary): https://en.vikaspedia.in/viewcontent/social-welfare/social-awareness/consumer-education/the-guidelines-for-prevention-and-regulation-of-dark-patterns-2023
- Nielsen Norman Group, *10 Usability Heuristics for User Interface Design*: https://www.nngroup.com/articles/ten-usability-heuristics/
- Jon Yablonski, *Laws of UX*: https://lawsofux.com/
- Apple, *Human Interface Guidelines*: https://developer.apple.com/design/human-interface-guidelines/
- Google, *Material Design 3*: https://m3.material.io/
- Baymard Institute, e-commerce UX research: https://baymard.com/research

**In this repository**
- [requirement.md](docs/product/requirement.md): catalogue, sizes, colours, filters, merchandising, legal and launch checks
- [apps/mobile/DESIGN.md](apps/mobile/DESIGN.md): Ant Design on mobile, screen templates
- [apps/mobile/DESIGN_SYSTEM.md](apps/mobile/DESIGN_SYSTEM.md): mobile token API and components
- [apps/mobile/src/theme/](apps/mobile/src/theme/): token source code
