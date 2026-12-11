# Eco fashion storefront and business operations requirements

**Launch objective.** A shopper in India can find a product in the right size and shade, see the total in rupees, place an order and track it through delivery or return. The merchant can publish products, receive stock, fulfil orders, help shoppers, reconcile payments and transfer day-to-day control to a new owner. The website and any released mobile app use the same catalogue, inventory and order records.

**Operating scope.** The first release is a single merchant selling in India in INR, with one fulfilment location and one primary shipping provider or documented manual dispatch process. The merchant can operate the store through an admin portal. A buyer can install the software with their own brand and accounts, or take over an existing store if the sale explicitly includes its assets and operating records. Sections 7–16 describe target capabilities. The existence of a screen, API or database table is not evidence that a workflow is ready.

**Priority.** P0 is required for a public sales launch and an independent owner handover. P1 follows a working launch and is included in a sale only if delivered and demonstrated. P2 depends on an operating need and owner approval. Channels, payment methods and categories are enabled only after their applicable launch checks pass.

**Contents.** [Catalogue and shopper checks](#1-clothing-departments-and-categories) · [Merchant workspace](#7-merchant-setup-and-admin-workspace) · [Fashion merchandising](#8-fashion-merchandising-and-publishing) · [Inventory](#9-suppliers-purchasing-and-inventory) · [Checkout and fulfilment](#10-checkout-orders-and-fulfilment) · [Returns and support](#11-returns-exchanges-and-customer-support) · [Finance and reporting](#12-finance-reconciliation-and-business-reporting) · [Operating requirements](#13-store-trust-reliability-and-daily-operations) · [Owner handover](#14-sale-scope-and-owner-handover) · [Release plan](#15-delivery-plan-and-evidence) · [Acceptance](#16-operating-and-handover-acceptance) · [Engineering showcase](#17-engineering-showcase-and-performance)

**Assortment decision.** The opening departments are Women, Men, Accessories, Footwear, Jewellery and Beauty. Bags belong to Accessories and fragrance belongs to Beauty. Keep sports clothing under Activewear. Keep garment components such as a saree blouse or a dupatta in Indian Wear. Enable Kids and specialist ranges when the merchant has stock, product photos and suitable size charts. Innerwear is deferred for this launch.

## 1. Clothing departments and categories

Use **department → category → product type** for browsing. For example, a shopper can follow **Women → Indian Wear → Kurta Sets** and see a cotton kurta set in every available colour. Give every style one primary product type. A unisex hoodie can appear under Women and Men while sharing one product page and one inventory record. Selecting a parent must include eligible products in all its child categories.

| Department | Category | Product types the merchant can stock |
| --- | --- | --- |
| Women | Tops & Shirts | T-shirts, polos, tank tops, crop tops, blouses, shirts, tunics |
| Women | Jeans & Bottomwear | Jeans, trousers, leggings, jeggings, shorts, skirts, palazzos, culottes |
| Women | Dresses & Sets | Dresses, jumpsuits, playsuits, western co-ord sets |
| Women | Indian Wear | Kurtas and kurtis, kurta sets, suit sets, sarees, saree blouses, lehenga sets, salwars, churidars, dupattas, dress materials |
| Women | Knitwear & Outerwear | Sweaters, cardigans, sweatshirts, hoodies, jackets, coats, blazers |
| Women | Activewear | Sports tops, workout tights, track pants, sports shorts, tracksuits |
| Women | Sleep & Lounge | Nightdresses, pyjama sets, loungewear sets |
| Men | T-shirts & Shirts | Crew-neck and V-neck T-shirts, polos, casual shirts, formal shirts |
| Men | Jeans & Bottomwear | Jeans, chinos, formal trousers, cargos, shorts |
| Men | Indian Wear | Kurtas, kurta-pyjama sets, Nehru jackets, sherwanis, dhotis, mundus, veshtis, lungis |
| Men | Tailoring & Sets | Suits, blazers, waistcoats, co-ord sets |
| Men | Knitwear & Outerwear | Sweaters, cardigans, sweatshirts, hoodies, jackets, coats |
| Men | Activewear | Training tees, jerseys, joggers, track pants, sports shorts, tracksuits |
| Men | Sleep & Lounge | Pyjamas, lounge sets |
| Kids | Baby clothing | Rompers, sleepsuits, jablas, tops, leggings, clothing sets |
| Kids | Girls, Boys and Unisex clothing | T-shirts, shirts, tops, dresses, jeans, trousers, shorts, skirts, dungarees, co-ords, Indian wear, sweaters, jackets, activewear, nightwear |
| Accessories | Bags | Handbags, tote bags, backpacks, sling and crossbody bags, laptop bags, wallets |
| Accessories | Eyewear | Sunglasses, blue-light glasses |
| Accessories | Headwear | Caps, beanies, hats |
| Accessories | Belts, scarves & more | Belts, scarves, stoles, gloves, socks, ties |
| Footwear | Women's shoes | Sneakers, flats, heels, sandals, boots, ethnic footwear |
| Footwear | Men's shoes | Sneakers, formal shoes, loafers, sandals, boots, ethnic footwear |
| Footwear | Sports shoes | Running, training and walking shoes |
| Jewellery | Fashion jewellery | Earrings, necklaces, rings, bracelets, bangles, anklets |
| Jewellery | Ethnic jewellery | Jhumkas, maang tikkas, jewellery sets |
| Jewellery | Watches | Analogue, digital and smart watches |
| Beauty | Skincare | Cleansers, moisturisers, serums, sunscreen |
| Beauty | Makeup | Face, eyes, lips, nails |
| Beauty | Haircare | Shampoo, conditioner, hair oil, styling |
| Beauty | Fragrance | Perfume, eau de toilette, body mist, deodorant |

**Collections.** Offer New Arrivals by first publication date and Sale by an actual price reduction. Festive, Wedding, Office Wear and Maternity can gather qualifying garments from several categories. Show Bestsellers once sales data can support its ranking. Keep plus-size clothing discoverable through the regular size filter as well as any curated collection. Publish menu entries and product counts from the active catalogue.

**Home page collections.** The homepage “Start exploring” section has one tab per department: Women, Men, Accessories, Footwear, Jewellery and Beauty. Its featured collection tiles open these filtered lists:

| Collection tile | Opens |
| --- | --- |
| Accessories | Accessories department, all categories |
| Jeans | Jeans product type in Women and Men → Jeans & Bottomwear |
| Jackets | Jackets product type in Women and Men → Knitwear & Outerwear |
| T-Shirts | T-shirts product type in Women → Tops & Shirts and Men → T-shirts & Shirts |
| Shoes | Footwear department, all categories |
| Coats | Coats product type in Women and Men → Knitwear & Outerwear |

Each tile shows a product image from that collection and its live product count. Hide a tile while its collection has no stock.

## 2. Size options and charts

Use supplier labels and measurements for each **brand, garment type and intended wearer**. The following are proposed size families the store must handle. Populate each product with the sizes the supplier actually sells. Display the original label, the sizing system and a size chart beside the size selector.

| Garment or sizing system | Supported size labels and examples | Measurements to show when applicable |
| --- | --- | --- |
| Adult alpha sizes for tops, dresses, kurtas, jackets, activewear and sets | XXS, XS, S, M, L, XL, 2XL, 3XL, 4XL, 5XL, 6XL, 7XL, 8XL. Allow additional supplier sizes. Map XXL to 2XL when confirmed equivalent. | Chest or bust, waist, hip, shoulder, sleeve and garment length |
| Shirts and tailored garments | Numeric collar or chest sizes as labelled. Examples include collar 38, 39, 40, 42 cm and chest 36, 38, 40, 42, 44 in. Store the measurement type and unit with the size. | Collar, chest, shoulder, sleeve and jacket length |
| Jeans, trousers and shorts | Waist sizes such as 24–50 in, including odd sizes when supplied. Support combinations such as W32/L30 and W32/L32. | Waist, hip, rise and inseam. Allow short, regular and tall lengths when supplied. |
| Brand or regional numeric dress sizes | Preserve labels such as UK 8, UK 10, EU 38 or a brand’s Indian numeric label. Show a conversion only when the brand provides one. | Bust, waist and hip against the brand’s chart |
| Indian wear | Use alpha or labelled bust/chest sizes for kurtas, blouses and stitched sets. Separate stitched, semi-stitched, unstitched and ready-to-wear forms. | Kurta length, bottom waist/length, blouse bust and lehenga waist/length as applicable |
| Footwear | UK/India sizes 3–12 and EU 35–46 as labelled by the brand, including half sizes when supplied. Store the size system with the label. | Foot length in cm and width (regular, wide) when supplied |
| Rings and bangles | Ring sizes such as Indian 6–24 or US 4–12. Bangle sizes such as 2.2, 2.4, 2.6, 2.8. Adjustable pieces use One Size. | Inner diameter or circumference in mm |
| Bags, eyewear, headwear and beauty | One Size, with volume or weight for beauty products, e.g. 50 ml, 100 ml, 30 g | Bag dimensions and capacity, lens width, and product volume or net weight |
| Sarees, dupattas, dhotis and dress materials | Use One Size for fixed-dimension items and a length option if the shopper can choose one. Some ready-to-wear sarees have fitted waist sizes. | Actual dimensions, blouse-piece inclusion and length, or fabric length per component |
| Baby and kids | Examples in months: newborn, 0–3, 3–6, 6–9, 9–12, 12–18, 18–24. Examples in years: 2–3, 3–4, 4–5, 5–6, 6–7, 7–8, 8–9, 9–10, 10–12, 12–14, 14–16. Accept the brand’s actual intervals. | Height in cm, chest and waist. Show weight only when provided by the supplier. |
| Multi-piece sets | One size selector for a fixed set. If the seller fulfils mixed sizes, let the shopper select each component, e.g. M kurta and L trousers. | Separate measurements for every fitted component |

**Size selection.** Identify body measurements and finished garment measurements explicitly. Offer cm and inches, show sizes in measurement order, and retain the original units for supplier data. A missing size is unknown. One Size requires actual dimensions or a supported fit range. For a selected colour, show which sizes can be bought and visibly mark sold-out sizes.

## 3. Colour palette and swatches

Use the family as the filter and the merchant’s shade as the product label. Maintain a controlled list of families with stable IDs. These starting values cover everyday clothing, denim and Indian occasion wear.

| Filter families | Example shade labels and their mapping |
| --- | --- |
| Black, White, Grey | Jet Black → Black. Ivory, Off-white → White. Charcoal, Graphite → Grey. |
| Beige, Brown | Cream, Sand, Ecru → Beige. Camel, Tan, Chocolate → Brown. |
| Blue, Navy, Teal | Sky Blue, Indigo, Denim Blue → Blue. Midnight Navy → Navy. Petrol Teal → Teal. |
| Green, Olive | Mint, Emerald, Sage, Bottle Green → Green. Army Green → Olive. |
| Yellow, Orange | Mustard, Lemon → Yellow. Rust, Tangerine → Orange. |
| Red, Maroon, Pink | Scarlet → Red. Wine, Burgundy → Maroon. Blush, Rose, Fuchsia → Pink. |
| Purple, Peach | Lavender, Lilac, Plum → Purple. Apricot → Peach. |
| Gold, Silver, Metallic, Multicolour | Gold and Silver have their own families. Copper and Bronze → Metallic. Use Multicolour for a garment with several prominent colours. |

Show a named swatch and, where available, a photo of the actual fabric. Let the merchant confirm ambiguous shade mappings. Store the dominant family and optional prominent secondary families for a colourway. A floral print can be Blue with Pink as a secondary family and Floral as its pattern. Gold embroidery alone belongs under Work/Embellishment. Only publish families present in the matching assortment. Give every swatch a text label and an accessible selected state.

## 4. Shopping filters

### Common filters

| Filter | Required behaviour |
| --- | --- |
| Department and product type | Show Women, Men, Accessories, Footwear, Jewellery, Beauty and stocked Kids ranges on mixed listings. Inside a department, show relevant groups and product types with distinct product counts. |
| Size | Offer the size systems applicable to the results. Group alpha size, waist, inseam and kids’ age/height separately. Match an exact size, including its system. |
| Colour | Allow multiple families, show names beside swatches, and use a matching colourway’s image when available. |
| Price in ₹ | Apply to the current selling price of an eligible variant. Support open-ended minimum/maximum and inclusive custom ranges. Suggested shortcuts include under ₹500, ₹500 to under ₹1,000, ₹1,000 to under ₹2,000 and ₹2,000+. Opening Shop must include the full price range. |
| Availability | Offer In stock. For a query such as Black + M + In stock, the black M SKU must be purchasable. Recheck it at add-to-cart. |
| Brand | Show a searchable brand list when the store carries multiple brands. |
| Discount | Offer thresholds such as 10%+, 20%+, 30%+, 40%+ and 50%+. Calculate from the same variant’s validated comparison price and selling price. Use the comparison basis applicable to the claim under Section 13. Exclude missing or invalid comparison prices. |
| Fabric | Cotton, linen, silk, wool, viscose/rayon, modal, polyester, nylon and blends as supplied. Record fibre composition separately from fabric type such as denim, satin, chiffon or georgette. |
| Pattern | Solid, striped, checked, floral, geometric, graphic, polka dot, paisley, abstract, colourblocked, other printed. Allow relevant combinations. |
| Occasion | Everyday, work/formal, party, festive, wedding, sports, lounge or sleep. Allow a garment to carry more than one occasion. |

### Filters that depend on the garment

| Apply to | Additional filters and example values |
| --- | --- |
| T-shirts, shirts, tops and knitwear | Fit (slim, regular, relaxed, oversized), neckline/collar (crew, V, polo, spread, mandarin), sleeves (sleeveless, short, three-quarter, long), length (cropped, regular, longline) |
| Jeans and trousers | Waist and inseam, rise (low, mid, high), leg shape (skinny, straight, tapered, wide, bootcut, flared), stretch, denim wash |
| Dresses, skirts and jumpsuits | Length (mini, knee, midi, maxi), silhouette (A-line, straight, wrap, fit-and-flare), neckline, sleeves and closure where applicable |
| Kurtas and Indian wear sets | Kurta shape (straight, A-line, Anarkali), length, sleeve, neckline, work (printed, embroidered, chikankari, zari, mirror work), set contents (kurta only, with bottoms, with bottoms and dupatta) |
| Sarees, lehengas and dress materials | Fabric, weave or craft as declared by supplier, work, occasion, stitched status, drape type and blouse-piece inclusion. Offer garment-specific choices such as pre-draped saree or semi-stitched lehenga. |
| Jackets, coats and tailoring | Garment type, fit, length, lining, hood, sleeve, closure (zip, button, open front) |
| Activewear | Activity (training, yoga, running), compression/fit, stretch, length and supplier-confirmed features such as moisture wicking |
| Sleepwear and loungewear | Garment type, fabric, sleeve length and set contents. |
| Kids and baby clothing | Age band, height, garment type, sleeve, fabric, pack count and fastening such as snaps or a zip |
| Footwear | Shoe size and system, width, closure (lace-up, slip-on, strap, buckle), heel height, upper material, sole type and activity for sports shoes |
| Bags and accessories | Bag type, size (mini, small, medium, large), material, closure, strap type, laptop fit; lens type and UV protection for eyewear |
| Jewellery and watches | Material (gold-plated, silver, brass, oxidised), stone, finish, ring/bangle size, watch dial size, strap material and display type |
| Beauty | Product type, skin or hair type, concern, finish, shade for makeup, volume or net weight, and ingredient claims confirmed by the supplier |

**Filter interaction.** Combine values within one filter with OR and combine different filters with AND. Size, colour, price, stock and discount must all match the same SKU, even when a style has several variants. Count each style once. Compute counts across all matching products before pagination. Hide irrelevant groups, disable unavailable combinations, expose applied filters as removable chips, and offer Clear all. Preserve selections across pagination, opening a product and browser Back. Mobile web needs a filter drawer with an explicit “Show N products” action. An empty result must offer a way to remove a selection.

**Sorting.** Offer Newest, Price low to high and Price high to low. On search, offer Relevance. Sort the complete matching list before selecting a page. Use the lowest eligible variant price consistently for the card and its price sort. Offer Highest discount, Bestselling or Top rated only when the store can calculate the displayed measure using real data.

## 5. Product entry and migration

| Merchant supplies | Required fields |
| --- | --- |
| Per clothing style | Product name, brand or own label, audience, primary product type, description, garment-specific attributes, fabric and care instructions, size system/chart where applicable, product photos and publication status |
| Per sellable variant | Unique SKU, exact size with system or fixed dimensions, colour family and shade, INR selling price, stock and active status. Record supplier MRP where applicable, maintain selling price history for discount claims, and link images to the correct colourway. |
| Per category | Department, parent, stable URL slug, label, display order, applicable size systems and filters |

1. **Reclassify existing garments.** Map Silk Midi Dress to Women → Dresses & Sets → Dresses, Velvet Skirt to Women → Jeans & Bottomwear → Skirts, Cashmere Sweater to Men → Knitwear & Outerwear → Sweaters, and Linen Blazer to Men → Tailoring & Sets → Blazers. Confirm the intended department for Denim Jacket from supplier data. Keep product URLs and order references for these styles.
2. **Restore accessories, footwear, jewellery and beauty.** Reactivate Bags, Fragrance, Jewellery, Beauty, Footwear and accessory products and categories that were retired. Map each into the department → category → product type table above, add them back to seed/import jobs and stock feeds, and give each the size, shade or volume options it needs. Keep the retired-category notice only for products and categories the merchant actually discontinues. Keep historical order details, invoices and returns accessible.
3. **Replace discovery content.** Audit header/footer links, home tiles and banners, recommended products, Shop, Search, autocomplete, collection pages, product details and mobile/offline sample data. Use an image from each tile's own collection and live counts instead of sample counts. “Sport” should open Activewear and Sports shoes. Each category link must open its corresponding filtered list.
4. **Use one catalogue for browsing and search.** Store structured fields, map existing variants using supplier data and surface ambiguous mappings for merchant review. Audit legacy fixtures and variant-title fallbacks for removal from live discovery once structured mappings are complete. Use consistent IDs, labels and counts on desktop and mobile. Keep the default price range open and sort across the complete result set.

Repository references for implementation include the [catalogue seed](../../apps/backend/prisma/seed.js), [variant model](../../apps/backend/prisma/schema.prisma), [catalogue queries](../../apps/backend/src/services/product.service.js), [web Shop](../../apps/web/src/pages/SaleCollection.jsx), [web search entry](../../apps/web/src/components/layout/Header.jsx) and [native Shop](../../apps/mobile/src/app/shop.tsx).

## 6. Launch acceptance checks

| Shopper or merchant action | Expected result |
| --- | --- |
| Browse Shop, search “perfume”, follow an old bag link, then view an earlier order containing a bag | Perfume appears under Beauty → Fragrance and the bag opens under Accessories → Bags with its stock and price. A product the merchant discontinued cannot be purchased. The earlier order retains its original item details. |
| Open the Shoes tile on the homepage, then the Accessories tab in Start exploring | Shoes opens the Footwear list with shoe-size filters. The Accessories tab shows its categories with live counts and matching images. |
| Open Women → Indian Wear → Kurta Sets from the homepage, then navigate up to Indian Wear | The first list contains kurta sets only. The parent also includes its other stocked product types, and its count equals the distinct matching styles. |
| Filter Black + M + In stock on a style stocked only in Black/S and Blue/M | The style is excluded. Replenishing Black/M makes it eligible. Selecting M never matches an item solely because its shade name contains “m”. |
| Filter Navy + W32/L30 jeans, open a product, then return to the list | The selected colour and both measurements match one purchasable SKU. The listing retains its filters and position. |
| Switch between sarees, jeans and baby clothing | Sarees show blouse details, jeans show waist and inseam, and baby clothing shows supplied age or height ranges. Each chart identifies its units and measurement basis. |
| Browse before setting a price, then set ₹1,500–₹3,000 and sort low to high across two pages | A ₹2,499 garment is initially discoverable. Filtered results respect both bounds, and the price order continues across the page break. |
| Select an unavailable size on a product or revisit a cart after the last unit sells | The shopper sees the unavailable combination clearly, cannot purchase it, and can choose another stocked variant. |
| Publish a new garment and retire another | Shop, Search, collections and their counts reflect the change on desktop and mobile. Checking out records the exact size, shade, price and SKU selected. |

## 7. Merchant setup and admin workspace

**P0 setup checklist.** In staging, the owner enters the trading and legal names, logo, theme, storefront domain, business and returns addresses, support and grievance contacts, store timezone (Asia/Kolkata by default), tax and invoice profile, fulfilment location, payment account, serviceable PIN codes, shipping fees and return policies. Give each connection a status and a test action. Give the owner a storefront preview and a launch checklist with a named reviewer. Keep test orders and provider test credentials out of production reports and live checkout.

**Admin home.** Give the owner a work queue with counts, due times and links to the affected orders or SKUs. Include unfulfilled orders, failed or uncertain payments, late shipments, upcoming return deadlines, refunds awaiting approval, stock shortages, unresolved support cases and unreconciled payouts. Allow search by order number, SKU, shipment tracking number and permitted customer fields. Include saved filters and CSV exports for authorized roles. Common jobs must work through the admin portal or a documented provider dashboard, without editing code or the database.

| Role | Default scope |
| --- | --- |
| Owner | Store settings, team invitations, policies, provider connections, reports and approvals. Require multifactor authentication and recovery instructions. |
| Merchandiser | Products, variants, media, size charts, collections, price changes and catalogue imports. Restrict cost visibility and publishing approval as needed. |
| Fulfilment | Receiving, stock counts, pick and pack, dispatch, delivery exceptions and return inspection. Show the customer and address fields needed for fulfilment. |
| Customer support | Customer and order lookup, tickets, eligible cancellations and return requests. Refund authority must be granted separately. |
| Finance | Invoice and credit note access, refund approvals, settlement reconciliation and financial exports. |
| Technical administrator | Environments, deployment, monitoring, credentials and recovery. Grant business data access only when needed for a support task. |

A small team can assign several roles to one person. Enforce permissions on the server and scope sensitive exports. Require identity verification or approval for bank and payout changes, access changes, inventory write-offs, and refunds above the owner's limit. Log actor, time, affected record, reason and before/after values for consequential changes. Team members use individual accounts. Disabling an account revokes access and active sessions.

## 8. Fashion merchandising and publishing

**Prepare the product.** Use a style record for shared details and a SKU for each sellable combination. Record vendor and vendor style code, barcode where supplied, cost, retail price, tax classification, fabric composition percentages where verified, weave or knit, stretch, opacity, lining, fit, care, model measurements and the model's worn size. Record package dimensions and weight for shipping. Store the source of claims such as fabric composition, craft, origin, care and certification. Product types can require additional fields such as shoe width, jewellery material or cosmetics batch and expiry details. The merchant sees missing fields before publication.

**Photograph each colourway.** For garments, publish front, back and side views on a model, followed by a tight close-up of the same garment worn on the model. The fourth image focuses on useful detail such as neckline, stitching, fabric weave, closures or embroidery. Use approved colour-matched product photos with truthful details, sufficient resolution for zoom, consistent lighting, useful alt text and documented usage rights. Never use generated texture, fit or styling as evidence of a physical product's quality. For footwear, bags, jewellery and beauty, provide the views needed to judge fit, scale, finish and packaging or labels. If a required image is missing, keep that colourway in review and show the missing slot in admin.

**Show what shoppers need.** The product page shows shade, exact size availability, measurement guidance, fabric and care, delivery estimate and return or exchange eligibility. Swatching changes all four photos and the sellable SKU options on web and mobile. Photos use responsive sizes, tap or click to enlarge, and work with a keyboard or touch. A merchant can upload, crop, replace and reorder images from admin. Replacing a photo gives it a fresh asset URL so caches refresh without a storefront deployment.

**Publish and maintain.** Support Draft → In review → Published → Archived, including an optional scheduled publication date. Preview the page on narrow and wide screens. Check unique SKUs, price, stock policy, category, images, measurements, fulfilment data and applicable disclosures. Preview and validate CSV imports by SKU with a row-level error report. Re-running an import cannot create duplicates or overwrite live stock unless an authorized stock adjustment is explicitly included. Keep original product URLs or redirects and preserve order history when a product is retired. Let the merchant manage navigation, homepage features, campaign banners, SEO titles, description, canonical links, sitemap participation and published policy links.

## 9. Suppliers, purchasing and inventory

| Workflow | P0 operator requirement |
| --- | --- |
| Supplier and purchase order | Maintain supplier contacts, SKU references, agreed costs, lead times and purchase terms. Create a purchase order with variants, quantities and expected arrival. Support manual purchase order entry and export. |
| Stock receipt | Receive full or partial quantities against a purchase order. Record who received them and when, unit cost, accepted, damaged and short quantities, and supplier references. Only approved sellable units are added to available stock. |
| Inventory levels | Track physical sellable stock, active reservations, stock committed to confirmed orders, inbound quantity and quarantined or damaged stock. Available to sell equals sellable stock minus reservations and committed units. Use one ledger across web and mobile. |
| Reservations and movement | Reserve stock atomically with an expiry. Convert a paid or accepted COD reservation into a commitment once. Dispatch consumes that commitment and reduces physical stock. Expiry and eligible cancellations release units once. A late payment for an expired reservation is flagged for resolution before dispatch. |
| Stock counts and adjustments | Record cycle counts, transfers to quarantine and approved corrections with location, quantity and reason. Reconcile counts against expected stock. Reviews of chronically short SKUs include the movement history. |
| Returns and exchanges | Record returned items in a separate inspection state. Release to sellable stock after a pass, or record repair, quarantine or disposal. Reserve the replacement SKU before confirming an exchange. |
| Replenishment | Set a reorder point and lead time by SKU, flag low stock, and show remaining stock and units awaiting receipt. Review shortages by size and colour against recent demand. Automated reorder suggestions are P1. |

Cost and stock changes have separate histories. Support barcode scans when the merchant uses labels and provide a manual SKU lookup. Prevent negative availability during concurrent orders, imports, payment replays, cancellations and returns. Where batch tracking applies, let staff quarantine a lot and find affected receipts and shipments for a recall. Backorders and pre-orders are P2 and require an explicit delivery promise and separate allocation flow.

## 10. Checkout, orders and fulfilment

**Checkout.** Validate delivery and pickup eligibility by PIN code before payment. Show the customer the product, exact variant, quantities, delivery estimate, item prices, discounts, shipping or COD fees, applicable taxes and the full INR total. Recheck stock and payable amount on the server. Preserve the cart when payment fails. Gate COD by serviceability and the merchant's price and fraud rules. Prepaid checkout is P0. COD is P0 for any launch that advertises it and can remain disabled until collection and payout reconciliation work. Provide an order confirmation and tracking path even if the customer misses the checkout success screen.

**Payments.** Use the merchant's approved payment account and supported hosted checkout. Retain merchant order ID, provider payment ID, amount, currency and event history. Treat client callbacks as provisional until verified against the provider. Handle signed events, delayed or duplicate callbacks and retries without duplicate charges, orders, stock changes or notifications. Keep a review queue for unresolved payments, mismatches, double payments and payment captured after stock expired. Give the owner a safe way to resolve or refund a mismatch. Separate test and live provider environments. [Razorpay payment operations](https://razorpay.com/docs/payments/payments/dashboard/)

**Order records.** Keep order, payment, shipment, return and refund states separately. For example, an order can be delivered with a partial refund pending. Snapshot SKU, variant, title, price, discount allocation, tax, invoice identity, shipping address and terms needed to support the transaction. Product edits, later prices and policy changes must preserve historical order records. Retain order line quantities to support partial cancellations, fulfilment exceptions and returns.

**Fulfilment desk.** Provide a pick list by order and SKU, quantity and shade verification at packing, a package label and packing slip, and a tracking number such as an airway bill (AWB). Store the courier, pickup deadline, tracking events and proof of delivery where supplied. Support recording a courier label and tracking manually if automation is unavailable. Alert staff to a missed pickup, delayed shipment, failed delivery attempt and return to origin (RTO). Reconcile the carrier's latest status before closing an exception. Record partial shipments when the merchant enables them.

**Customer updates.** Send confirmation, dispatch, delivery exception, cancellation, return and refund updates through approved channels. Keep templates editable with required order details protected. Show delivery and return progress in order details. A failed notification is retried or routed to a support queue and never rolls back a valid payment or order. Marketing messages require a separate permission workflow.

## 11. Returns, exchanges and customer support

**Policy configuration.** Set eligibility, windows measured from delivery, exchange options, pickup zones and refund rules by category. Publish clear exclusions and explain how damaged, defective or wrong items are handled. Enable a return request from order details or through a support agent. Record item, reason, condition, optional evidence, requested resolution, deadline and status. Keep the applicable policy on the order record.

**Return workflow.** Request → eligibility review → pickup or authorized manual return → received → inspected → restock, exchange or refund. Allow a partial return by order line and quantity. Record reason and decision when declining a request. For exchanges, reserve the requested size or colour, show any price difference under the merchant's policy, and give the customer a refund path when a valid replacement cannot be fulfilled. A return-to-origin shipment follows its own receipt and inspection flow.

**Refund workflow.** Calculate the amount from the original transaction and valid prior adjustments, including permitted shipping and discounts. Show any payment already refunded, the remaining refundable amount, and the policy and approval reason. Record provider refund ID and progress. Recognize completion when confirmed by the payment provider or approved COD process. Retry safely and reconcile with finance. Refunds cannot exceed the eligible amount paid. Never request OTPs or card details in support conversations.

**Support workspace.** Link tickets from email, the contact form or a documented support channel to the customer and order. Assign owner, priority, due time and escalation. Include an event timeline, internal notes, customer-visible replies and approved templates. Count unresolved tickets and missed response or resolution deadlines. Provide an owner-managed escalation to the grievance contact. Restrict access to customer photos and sensitive notes.

## 12. Finance, reconciliation and business reporting

**Invoices and tax setup.** Allow the merchant and accountant to configure registered seller identity, GSTIN where applicable, place-of-supply rules, HSN, tax rates, inclusive pricing, invoice numbering and credit-note treatment. Validate the configuration before publishing sales. Issue the applicable document at the approved order stage and make it retrievable from admin and order details. Retain the exact order-line amounts and rounding. Link invoice and credit-note records to the original order and refund. Review the launch setup and any ownership change with the merchant's accountant. [CBIC invoice and credit-note rules](https://cbic-gst.gov.in/gst-invoice-rules.html)

**Reconciliation.** Match order totals to gateway collections, refunds, settlement lines and bank deposits by transaction and batch reference. If COD is enabled, include cash collected, courier deductions and remittances. Account for provider fees and fees' taxes, shipping deductions and chargebacks as applicable. Support provider CSV import and export when an automated feed is unavailable. Produce a dated exception report with amounts, responsible person and status. An order can be correctly marked paid while its bank settlement is still pending. Keep settlement and refund records distinct from sales reporting.

| Report | Owner decision |
| --- | --- |
| Orders, fulfilment and returns | Compare paid or confirmed, shipped, delivered, cancelled, refunded and RTO orders by period, category, SKU, size, colour and PIN code where appropriate. See why an item is returned. |
| Net merchandise sales | Show item sales after discounts and merchandise refunds, with tax and shipping shown separately. Keep order-date and refund-date reporting explicit and allow drill-down. |
| Contribution by SKU or order | Start with net merchandise sales excluding tax, add retained shipping income excluding tax, and subtract cost of goods sold, payment and fulfilment costs, and attributable return or acquisition costs as recorded. Show missing costs and report definitions. |
| Inventory and purchasing | View sellable and quarantined stock, inventory valuation with its cost basis, fast and slow sellers, stock age, size gaps and supplier receipt discrepancies. |
| Trading and marketing | Measure product-view to purchase conversion, average order value, repeat purchase and discount impact from actual events. Expose data coverage and avoid treating payment attempts as sales. |

**Report controls.** Provide CSV export with period, timezone, exclusions, field definitions and matching totals. Limit sensitive finance and customer exports to authorized people and log access. Set daily reconciliation and monthly close routines. Preserve a read-only export for the closing period and assign unresolved items rather than silently balancing them.

## 13. Store trust, reliability and daily operations

**Customer disclosures.** Publish the seller's identity, contact and grievance details, privacy notice, terms, shipping and delivery promise, exchange and return terms, and cost of return shipping where applicable. Document applicable packaging and listing fields for each active product type, including declared origin, manufacturer, packer or importer, net quantity and MRP where required. Before enabling Beauty, verify the supplier's product and labelling documentation, track batch and expiry where applicable, block expired stock, and check carrier eligibility for restricted products such as fragrance. Add category checks before offering claims such as precious-metal purity or certifications. [Consumer Protection rules and amendments](https://consumeraffairs.gov.in/index.php/pages/consumer-protection-acts) · [Legal Metrology rules](https://consumeraffairs.gov.in/index.php/pages/legal-metrology-act) · [CDSCO Cosmetics Rules](https://cdsco.gov.in/opencms/opencms/en/Acts-and-rules/Cosmetics-Rules/)

**Effective-date checks.** The owner records the launch date, applicable requirements and who approved the setup. For the notified rules taking effect on 1 January 2027, plan for the applicable prior-price display, genuine price history at SKU level, sponsored placement disclosure, complaint acknowledgement and recorded copy, National Consumer Helpline convergence, and yearly dark-pattern audit and certificate. Keep legally required prior-price evidence separate from supplier MRP, including the lowest price in the preceding 30 days when the rule applies. Prepare the searchable and sortable country-of-origin filter for imported products for the notified 1 July 2027 effective date, if that assortment is enabled. Verify amendments and the store's obligations at launch and handover. [2026 E-Commerce Amendment Rules](https://consumeraffairs.gov.in/public/upload/files/E%20Commerce%20Amendment%20Rules%202026_1789128659.pdf#page=5) · [2026 Legal Metrology country-of-origin amendment](https://consumeraffairs.gov.in/public/upload/files/2026.4.27%20PCR%202nd%20COO%20from%201.7.2027_1777348681.pdf#page=2)

**Privacy and access.** Maintain a map of customer data, purpose, storage, provider and retention period. Provide a route to privacy requests, account deletion and marketing withdrawal. Handle deletion with the required retention of transaction records, and restrict those retained records to authorized use. Keep credentials in buyer-controlled secret storage and separate production from staging. Use sanitized data in demos and logs. Review permissions, session revocation, admin multifactor authentication, least-privilege exports and provider access before launch. Confirm the applicable scope and dates for India’s phased privacy requirements with the merchant's adviser. [Digital Personal Data Protection Rules, 2025](https://www.meity.gov.in/documents/act-and-policies/digital-personal-data-protection-rules-2025-gDOxUjMtQWa)

**Reliability and recovery.** Give the buyer separate staging and production deployments, repeatable migrations and a way to redeploy a known release. Monitor storefront and API health, checkout errors, payment and courier processing backlogs, missing product media, job failures and backup freshness. Alerts go to a named person with an escalation path. Back up the database and product media to buyer-owned storage. Test a restore into an isolated environment, record elapsed time and the latest recovered record, and document the maximum acceptable outage and data loss. On payment or inventory outages, the owner can pause checkout while existing orders remain visible and queued events can be reconciled.

**Accessibility and performance.** Define supported browsers, devices and app versions. Test checkout, swatches, filters, size charts and photo zoom with keyboard, touch and screen readers, and check contrast and focus. Optimize images for slow mobile connections and lazy load secondary views. Agree on load and performance targets before launch, then measure home, Shop, Product and Checkout on a representative mobile connection. Include a useful fallback for search, payment and network errors. Record results and owners for outstanding defects.

| Cadence | Operating checklist |
| --- | --- |
| Opening and dispatch cutoff | Review new orders, verify uncertain payments, check stock holds and low stock, pick and dispatch due orders, and follow up on carrier exceptions. |
| End of day | Reconcile captures, refunds and received settlements, review courier and COD exceptions if enabled, assign overdue tickets and confirm the dispatch and backup queues are healthy. |
| Weekly | Count selected SKUs, review fit and quality return reasons, plan replenishment by size and colour, refresh collections and inspect unresolved disputes and slow stock. |
| Monthly | Close sales and returns with finance, compare contribution and operating costs, audit team access, review backup and incident evidence, and update support and provider contacts. |

## 14. Sale scope and owner handover

**Choose the sale scope in writing.** A software sale includes the agreed source code or licence, deployment package, transferable design and media assets, setup instructions and a clean demo dataset. The buyer can configure a fresh store using their own identity and providers. A live business transfer additionally identifies included brand rights, domain, stock, commercial contracts and any customer or order records approved for transfer. The parties agree who handles open orders, refunds, chargebacks, balances and retention obligations through the cutover. Provider accounts and customer data move only under the sale terms, applicable requirements and provider approvals.

| Handover item | Required deliverable and proof |
| --- | --- |
| Source and release | Buyer-controlled repository access, release tag, source and migrations, dependency lockfiles, environment variable inventory without secret values, third-party licences, setup instructions and known issues. The buyer builds and deploys the agreed release in staging. |
| Infrastructure and billing | Register with service, account owner, billing owner, recovery contact, renewal dates, recurring charges and limits. Include domain and DNS, web and API hosting, database, cache, media storage, email or SMS, analytics, monitoring and backup storage. Buyer verifies access and recovery with their own accounts. |
| Payments, shipping and communications | List provider agreements and whether each can transfer. Set up buyer-owned credentials, payout account, webhook URLs, sender domains and carrier pickup details, or document a provider-approved transition. Verify the test transaction, label or tracking reference, messages, and the approved live validation and reconciliation. |
| Mobile distribution, if included | Agree who owns Apple and Google developer accounts, app listings, bundle and package IDs, release signing and build jobs, OAuth and deep links, and any push credentials. Verify the buyer can produce and distribute an agreed test build. Check transfer eligibility in the store consoles. |
| Catalogue, brand and media | SKU, price, size chart and inventory exports, product and original photo files, brand assets and verified usage rights for photography, models, fonts and other licensed material. Inventory and contracts are listed only if included in the sale. |
| Business records for a live transfer | Agreed extracts of stock balances, open orders, ticket and return cases, disputes, refunds and pending payouts. Reconcile at a recorded cutoff. Define which legal entity fulfils and accounts for each group of transactions and how historical records remain available. |
| Training and ongoing support | Owner guide with screenshots and task flows, short staff training, issue log with severity, support or warranty terms if agreed, and named escalation contacts. Provide a documented recovery and rollback drill. |

**Cutover sequence.**

1. Inventory assets, providers, data and open obligations. Agree the handover date, responsibilities, buyer access, what requires provider approval and the rollback trigger.
2. Set up the buyer's accounts and deploy staging from the release tag. Rehearse with sample data. Establish the buyer's admin recovery, billing and incident contacts.
3. For a live transfer, record the cutoff, take a verified backup and import only authorized data. Reconcile opening SKU stock and compare order, payment, refund and settlement totals. Use a short pause or a controlled final sync to avoid duplicate orders and lost updates.
4. Switch domain, production integrations and alerts under the cutover plan. Verify checkout, tracking, support routing, payout destination and backup access. If a provider cannot move open payments, document the outgoing account's refund and settlement responsibility until closure.
5. Buyer signs off after the acceptance rehearsal. Rotate secrets, revoke the outgoing team's access according to the agreed support arrangement, and record who controls each account. Keep the signed handover record with the release and the agreed list of outstanding items.

## 15. Delivery plan and evidence

| Priority | Delivery gate | Evidence expected |
| --- | --- | --- |
| P0 · Merchant pilot | Publish a focused set of stocked products, complete the admin role setup, import the opening catalogue and count stock. Enable only categories ready for sale. | Owner publishes a style with a colour change and close-up, locates the exact SKU, receives stock and exports balances using admin. |
| P0 · Public sales | Close the loop from paid checkout to fulfilment, customer updates, returns, refunds, bookkeeping and exception handling. | Staging rehearsal of success and failure paths and an approved low-value production order on each enabled payment flow, with dispatch, refund handling and settlement evidence as applicable. |
| P0 · Owner-ready release | Complete backups and restore, support procedures, account ownership and sale documentation. | Buyer completes the checks in Section 16 using their own accounts and confirms each open obligation has an owner. |
| P1 · Improve trading | Promotions with schedule and redemption limits, curated looks and matching items, verified buyer reviews, back-in-stock alerts, approved marketing opt-ins, search reporting, automatic carrier and settlement sync, and size-level replenishment suggestions. | Demonstrate each included feature, show its operating cost and identify who maintains it. |
| P2 · Expand the business | Multi-warehouse allocation, stores or point of sale, cross-border sales, third-party marketplace, virtual try-on or 3D imagery. | Decide from measured demand, operating cost and supplier readiness. Scope a separate pilot for each enabled capability. |

**Build from the current repository.** The code already contains structured catalogue models and shopper flows for web and mobile, an order and payment model, and a Razorpay webhook inbox. Review existing endpoints before adding new ones. Track owner portal, warehouse workflows, courier integration, returns, financial reports and buyer handover as requirements to demonstrate. For each item, record its priority, accountable owner, status, dependency and evidence link against a release tag. [Repository setup](../../apps/web/README.md) · [Database schema](../../apps/backend/prisma/schema.prisma) · [Existing delivery blueprint](Ecommerce_Machine_Coding_Implementation_Blueprint.md)

**Launch decision record.** Before launch, enter the opening assortment and SKU count, opening stock, pack and dispatch capacity, delivery PIN codes, payment methods, refund rules, monthly provider costs and the people responsible. Agree thresholds for dispatch timeliness, inventory accuracy, checkout errors, unresolved payment or payout exceptions, returns and support response. Keep results from the pilot with the launch approval and record actuals before claiming sales or margins to a buyer.

## 16. Operating and handover acceptance

| Scenario | Passing evidence |
| --- | --- |
| A merchandiser imports and publishes a new shirt with two colours | Each colour selects four matching views, including a tight worn fabric detail. A duplicated or invalid SKU receives a row-level error. The owner replaces an image in admin and both clients pick up its new URL. |
| Two shoppers try to buy the last M/Black shirt | Only one reservation succeeds. Expiry or pre-dispatch cancellation makes one unit available again. A late capture is surfaced for resolution and never allocates an unavailable unit. |
| A payment callback arrives twice and one notification fails | One order, one payment result and one inventory commitment remain. The notification is retried separately. An uncertain payment shows in the review queue. |
| Warehouse fulfils one order and receives another as RTO | Staff verify SKU and quantity, record dispatch and tracking, and see both exceptions and proof of delivery where supplied. The RTO unit becomes sellable only after it passes inspection. |
| A customer returns one item from a discounted multi-item order | The original invoice and discount allocation persist. The correct partial refund, approval, provider reference, stock disposition and applicable credit note appear in the order and reports. |
| Finance reconciles a day with fees, one refund and a payout mismatch | The report ties to order and provider references and the bank deposit. An unmatched amount remains visible, assigned and dated. Run the COD remittance case separately if COD is enabled. |
| A support agent tries to change payout settings or export all customers | The action is denied by the server. Approved refund and export actions leave an audit record. Removing staff access revokes their active session. |
| A shopper makes a delivery complaint and a privacy request in a rehearsal | Each case has an owner, the correct approval and due dates, and recorded acknowledgement and resolution. Required transaction records remain available only to authorized roles. |
| The buyer recovers after a simulated deployment or data failure | A known release and backup are restored to an isolated environment. The buyer verifies products, media, stock and order totals against the snapshot and records recovery time and data loss. |
| The buyer runs the complete owner rehearsal | Using buyer-controlled accounts, the buyer deploys staging, publishes a product, receives stock, ships an order, handles a return, reconciles a payout and edits storefront policies using the guide. For a live transfer, the parties also sign the cutoff and open-obligations register. |

## 17. Engineering showcase and performance

These goals demonstrate engineering depth in the code and its documentation. They sit alongside the launch priorities in Sections 1–16 and do not replace them. Items 4, 6 and 7 of the roadmap carry the most weight.

### 17.1 Technical roadmap

| # | Capability | Requirement |
| --- | --- | --- |
| 1 | Authentication | JWT access tokens with refresh tokens, and customer, seller and admin roles. |
| 2 | Catalogue | Size and colour variants, with server-side filters, sorting and pagination. |
| 3 | Cart and payments | A cart saved in the database, coupons, and Razorpay test payments confirmed by webhooks. |
| 4 ★ | Orders | Order tracking. Database transactions ensure stock is never oversold. |
| 5 | Admin dashboard | Simple sales charts. Section 17.2 expands this. |
| 6 ★ | Performance | Redis caching, database indexes, lazy-loaded images and server-side rendering with Next.js. |
| 7 ★ | Background jobs and media | BullMQ jobs for emails and image resizing, with images in cloud storage. |
| 8 | Code quality | TypeScript, unit and end-to-end tests, and API rate limiting. |
| 9 | Delivery | Docker, AWS deployment and a CI pipeline that runs the tests on every push. |
| 10 | AI feature | One AI feature, such as smart search or similar products, using embeddings. |
| 11 | Documentation | A README with an architecture diagram, measured numbers and a live link. |

★ Highest impact. The web app currently uses React with Vite in JavaScript and deploys to Render, so items 6, 8 and 9 involve a migration.

### 17.2 Admin dashboard depth

- **Access control.** Role-based access so admins, sellers and support staff each see only what they should, aligned with the roles in Section 7. An audit log records who changed what.
- **Sales analytics.** Revenue, top products and conversion, computed with efficient SQL aggregations or a precomputed summary table instead of slow queries on every load.
- **Live updates.** Real-time order updates over WebSockets, and low-stock alerts.
- **Large tables.** Server-side pagination, search and filters, CSV export, and bulk product uploads that run as background jobs.
- **Charts.** Date-range filters, with the heavy numbers cached in Redis.
- **Evidence.** The README records dashboard load times.

### 17.3 Faster Cloudinary image delivery

Product images are stored on Cloudinary but load slowly. Optimise image delivery across the app:

1. **Find every image.** List every place a Cloudinary image URL is built or rendered, including product cards, the product page, cart, category pages and banners.
2. **One URL helper.** Create one helper, for example `getCloudinaryUrl(publicIdOrUrl, { width })`, that inserts `f_auto,q_auto,w_<width>,c_limit` immediately after `/upload/`. Use it everywhere instead of raw URLs.
3. **Right-sized widths.** Match each width to what the spot displays, for example about 400 px for cards, 1000 px for the main product image and 100 px for cart thumbnails.
4. **Responsive images.** In Next.js, use `next/image` with a custom Cloudinary loader, set `sizes` correctly and mark only the main above-the-fold product image as `priority`. Otherwise, use `srcset` and `sizes` with two or three widths.
5. **Lazy loading and stable layout.** Lazy-load every image below the fold. Set `width` and `height`, or an aspect ratio, so the layout does not shift.
6. **Placeholder.** Show a small blurred placeholder for product images, for example `w_20,q_10,e_blur`.
7. **Scope and evidence.** Leave upload logic and stored data unchanged. Deliver the diff, a list of each changed file, and the before-and-after size of a typical product image.
