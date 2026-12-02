# Eco fashion storefront requirements

**Launch objective.** A shopper in India can browse a department, find a garment, pair of shoes, accessory, jewellery piece or beauty product in their size, shade and preferred colour, see its price in rupees, and add that exact combination to the cart. This document specifies the target catalogue for the website and the catalogue rules shared with Eco’s mobile app.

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
| Discount | Offer thresholds such as 10%+, 20%+, 30%+, 40%+ and 50%+. Calculate from the same variant’s valid MRP and selling price. Exclude missing or invalid comparison prices. |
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
| Per sellable variant | Unique SKU, exact size with system or fixed dimensions, colour family and shade, INR selling price, stock and active status. Supply MRP for discount claims and link images to the correct colourway. |
| Per category | Department, parent, stable URL slug, label, display order, applicable size systems and filters |

1. **Reclassify existing garments.** Map Silk Midi Dress to Women → Dresses & Sets → Dresses, Velvet Skirt to Women → Jeans & Bottomwear → Skirts, Cashmere Sweater to Men → Knitwear & Outerwear → Sweaters, and Linen Blazer to Men → Tailoring & Sets → Blazers. Confirm the intended department for Denim Jacket from supplier data. Keep product URLs and order references for these styles.
2. **Restore accessories, footwear, jewellery and beauty.** Reactivate Bags, Fragrance, Jewellery, Beauty, Footwear and accessory products and categories that were retired. Map each into the department → category → product type table above, add them back to seed/import jobs and stock feeds, and give each the size, shade or volume options it needs. Keep the retired-category notice only for products and categories the merchant actually discontinues. Keep historical order details, invoices and returns accessible.
3. **Replace discovery content.** Audit header/footer links, home tiles and banners, recommended products, Shop, Search, autocomplete, collection pages, product details and mobile/offline sample data. Use an image from each tile's own collection and live counts instead of sample counts. “Sport” should open Activewear and Sports shoes. Each category link must open its corresponding filtered list.
4. **Use one catalogue for browsing and search.** Eco currently seeds six categories, uses a separate web search fixture, and matches sizes and colours against variant-title text. Store structured fields, map existing variants using supplier data and surface ambiguous mappings for merchant review. Use consistent IDs, labels and counts on desktop and mobile. The existing ₹1,000 default ceiling and page-local price sorting need to be replaced.

Repository references for implementation: [catalogue seed](eccommerce/backend/prisma/seed.js), [variant model](eccommerce/backend/prisma/schema.prisma), [catalogue queries](eccommerce/backend/src/services/product.service.js), [web Shop](eccommerce/src/pages/SaleCollection.jsx), [web Search](eccommerce/src/pages/SearchPage.jsx), [native Shop](eccommerce/eco-mobile/src/app/shop.tsx).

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
