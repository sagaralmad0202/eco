// Editorial copy for the original catalogue. Use it in place of the seed copy,
// while allowing a merchant's updated description to take precedence.
const seededCopy = {
  "silk-midi-dress": {
    original: "Elegant silk midi dress featuring an asymmetrical neckline and side slit.",
    description: "A silk midi dress with an asymmetric neckline and a side slit. The neckline and slit give the dress two distinct details, so simple shoes and understated jewellery work well with it. Compare the front and side photos for a better sense of the neckline and hem.",
    attributes: { hemDetail: "Side slit" },
  },
  "denim-jacket": {
    original: "Classic washed indigo denim jacket with chest flap pockets and brass buttons.",
    description: "A washed indigo denim jacket with brass buttons and flap pockets at the chest. Wear it open over a T-shirt, or button it up for a more defined front. The washed finish works with dark trousers or lighter denim.",
    attributes: { finish: "Washed denim", pockets: "Chest flap pockets", closure: "Brass buttons" },
  },
  "cashmere-sweater": {
    original: "Ultra-soft 100% Mongolian cashmere crewneck sweater with ribbed cuffs.",
    description: "A crew-neck sweater made from 100% Mongolian cashmere, with ribbed cuffs. Wear it with chinos or a skirt, or layer it over a collared shirt with the collar showing above the crew neckline. Check the care label before washing or pressing.",
    attributes: { cuff: "Ribbed cuffs" },
  },
  "linen-blazer": {
    original: "Lightweight breathable linen blazer tailored for summer sophistication.",
    description: "A lightweight linen blazer suited to warmer days. Wear it over a collared shirt with tailored trousers, or use it as a light outer layer over a plain T-shirt and jeans. Use the photos to see how it sits at the shoulders and through the body.",
  },
  "velvet-skirt": {
    original: "Luxe high-waisted velvet midi skirt in rich jewel tones.",
    description: "A high-waisted velvet skirt in a midi length. A tucked-in shirt or fitted top keeps the waistline visible. Pair it with a smooth knit to bring out the contrast in texture, and use the product photos to see where the hem sits.",
  },
  "ivory-cotton-crew-neck-t-shirt": {
    original: "An ivory cotton T-shirt with short sleeves and a classic crew neckline.",
    description: "A cotton T-shirt with a round crew neckline and short sleeves. Wear it on its own with jeans, or use it as a base layer under an open shirt or jacket. The selected colour is shown in the front, back, side and fabric detail photos.",
  },
  "navy-cotton-pique-polo": {
    original: "A short-sleeve navy polo in textured cotton piqué with a button placket.",
    description: "A short-sleeved polo in textured cotton piqué with a collar and button placket. Fasten the placket for a tidier neckline, or leave a button open for a more relaxed look. Pair it with chinos or jeans. The fabric close-up shows the piqué texture and the placket.",
    attributes: { texture: "Piqué", closure: "Button placket" },
  },
  "sage-ribbed-tank-top": {
    original: "A sleeveless sage-green tank with fine vertical ribbing.",
    description: "A sleeveless tank with fine vertical ribs. Wear it with high-rise jeans or under an open shirt when you want another layer. Use the side and back photos to see the shape from different angles, and the fourth photo for a closer look at the ribbed texture.",
    attributes: { texture: "Fine vertical ribbing" },
  },
  "terracotta-boxy-crop-top": {
    original: "A terracotta crew-neck top with short sleeves, a boxy fit and a cropped hem.",
    description: "A short-sleeved crew-neck top with a boxy cut and cropped hem. The shorter length works with high-rise jeans or a high-waisted skirt. Check the side view to see how the boxy shape sits on the model, and the fabric detail for a closer view of the neckline.",
    attributes: { fit: "Boxy" },
  },
  "plum-tie-neck-blouse": {
    original: "A plum blouse with long sleeves and a soft tie at the neckline.",
    description: "A long-sleeved blouse with a soft tie at the neckline. Wear the tie in a bow as shown, or leave it loose for a different look. Pair the blouse with a plain skirt or tailored trousers so the neckline stands out. The fourth photo gives a closer view of the tie and fabric.",
  },
  "sky-blue-cotton-shirt": {
    original: "A sky-blue cotton shirt with long sleeves, a collar and a button front.",
    description: "A long-sleeved cotton shirt with a pointed collar and button front. Wear it tucked into tailored trousers, or leave it open over a tank with straight-leg jeans. The back and side photos show the shape when worn, and the fabric close-up shows the collar, button placket and stitching.",
    attributes: { collar: "Point collar", closure: "Button front" },
  },
  "mustard-cotton-tunic": {
    original: "A longline mustard cotton tunic with three-quarter sleeves.",
    description: "A longline cotton tunic with three-quarter sleeves. Pair the longer cut with straight-leg trousers or jeans. The front, back and side photos show the length on the model, and the fourth photo gives a closer look at the neckline and stitching in the selected colour.",
  },
};

const construction = [
  ["fit", "Fit"],
  ["neckline", "Neckline"],
  ["collar", "Collar"],
  ["sleeveLength", "Sleeve length", ["sleeve"]],
  ["length", "Length"],
  ["hemDetail", "Hem detail"],
  // Baby clothing files its fastening (snaps, zip, ties) under `fastening`.
  ["closure", "Fastening", ["fastening"]],
  ["rise", "Rise"],
  ["legShape", "Leg shape"],
  ["silhouette", "Silhouette"],
  ["kurtaShape", "Kurta shape"],
  ["work", "Work"],
  ["stitching", "Stitching"],
  ["drape", "Drape"],
  ["blousePiece", "Blouse piece"],
  ["waistband", "Waistband"],
  ["pockets", "Pockets"],
  ["cuff", "Cuffs"],
  ["lining", "Lining"],
  ["hood", "Hood"],
  ["stretch", "Stretch"],
  ["activity", "Activity"],
  ["features", "Features"],
  ["sheer", "Sheer"],
  ["setContents", "Set includes"],
  ["packCount", "Items in pack"],
  ["embellishment", "Embellishment"],
  ["heelHeight", "Heel height"],
  ["modelHeight", "Model height"],
  ["modelSize", "Model wears"],
];

// Bags (requirement.md §2: One Size, with dimensions and capacity shown).
const sizeAndCapacity = [
  ["bagSize", "Bag size"],
  ["dimensions", "Dimensions"],
  ["capacity", "Capacity"],
  ["laptopFit", "Laptop fit"],
];

const bagConstruction = [
  ["bagType", "Bag type"],
  ["closure", "Fastening"],
  ["strapType", "Straps & handles"],
  ["compartments", "Compartments"],
  ["hardware", "Hardware"],
];

// Eyewear (requirement §4: One Size, with lens width and frame measurements).
const frameSize = [
  ["lensWidth", "Lens width"],
  ["bridgeWidth", "Bridge width"],
  ["templeLength", "Temple length"],
];

const eyewearConstruction = [
  ["lensType", "Lens type"],
  ["uvProtection", "UV protection"],
  ["frameShape", "Frame shape"],
  ["frameMaterial", "Frame material"],
  ["hinges", "Hinges"],
];

const manufacturer = [
  ["manufacturerName", "Manufacturer", ["manufacturer"]],
  ["manufacturerAddress", "Manufacturer address"],
  ["importerName", "Importer", ["importer"]],
  ["importerAddress", "Importer address"],
  ["packerName", "Packer", ["packer"]],
  ["packerAddress", "Packer address"],
  ["countryOfOrigin", "Country of origin"],
];

const displayValues = {
  sleeveLength: { long: "Long sleeves", short: "Short sleeves", "three-quarter": "Three-quarter sleeves" },
  neckline: { crew: "Crew neck", polo: "Polo collar", "tie-neck": "Tie neck", "v-neck": "V-neck" },
  closure: {
    button: "Button fastening",
    zip: "Zip fastening",
    "twist-lock": "Twist-lock",
    "fold-over": "Fold-over",
    "pull-on": "Pull-on",
    "tie-up": "Tie-up",
  },
  silhouette: { "a-line": "A-line" },
  lensType: { "blue-light-filter": "Blue-light filter" },
  uvProtection: { uv400: "UV400 (blocks UVA and UVB)" },
};

function field(label, value, extra) {
  return { label, value, ...extra };
}

function formatValue(key, value) {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.map((item) => formatValue(key, item)).filter(Boolean).join(", ");
  if (typeof value !== "string" && typeof value !== "number") return "";
  const text = String(value).trim();
  if (!text) return "";
  if (key === "gsm" && /^\d+(\.\d+)?$/.test(text)) return `${text} g/m²`;
  // Slug values ("three-quarter") read as words; prose ("Gold-tone hinges") keeps its hyphens.
  const slug = !/\s/.test(text);
  const formatted =
    displayValues[key]?.[text.toLowerCase()] ?? (slug ? text.replace(/(?<=[a-z])-(?=[a-z])/gi, " ") : text);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function attributeFields(attributes, definitions) {
  return definitions.map(([key, label, aliases = []]) => {
    const value = [key, ...aliases].map((name) => formatValue(key, attributes[name])).find(Boolean);
    return field(label, value);
  });
}

function clean(fields) {
  return fields.flatMap((entry) => {
    const { value } = entry;
    if (typeof value === "number") return [entry];
    if (typeof value === "string" && value.trim()) return [{ ...entry, value: value.trim() }];
    return [];
  });
}

export function getProductDetails(product, selectedColor, selectedVariant) {
  const seed = Object.hasOwn(seededCopy, product.slug) ? seededCopy[product.slug] : undefined;
  const catalogueDescription = product.description?.trim();
  const useEditorialCopy = seed && (!catalogueDescription || catalogueDescription === seed.original);
  const description = useEditorialCopy ? seed.description : catalogueDescription;
  const attributes = { ...(useEditorialCopy ? seed.attributes : {}), ...product.attributes };

  const variants = (product.variants ?? []).filter((v) => v.isActive !== false);
  const colourways = (product.colorOptions ?? []).map(({ name }) => name).filter(Boolean);
  const colour = selectedColor || (colourways.length === 1 ? colourways[0] : null);
  const matchingVariants = variants.filter((variant) => !colour || variant.colorName === colour);
  const sizes = [...new Set(
    matchingVariants
      .filter((variant) => variant.size)
      .sort((a, b) => (a.sizeSort ?? 0) - (b.sizeSort ?? 0))
      .map((variant) => variant.size),
  )];
  const otherColours = colourways.filter((shade) => shade !== colour);
  const about = clean([
    field("Brand", product.brand),
    field("Product type", product.category),
    field("Colour", colour, { colours: [colour] }),
    field("Style code", attributes.styleCode),
    field("Item code (SKU)", selectedVariant?.sku),
    field(colour ? "Other colours" : "Colours", otherColours.join(", "), { colours: otherColours }),
    field(colour ? "Sizes in this colour" : "Sizes", sizes.join(", ")),
    field("Pattern", formatValue("pattern", product.patterns)),
    field("Occasion", formatValue("occasion", product.occasions)),
    field("Pack quantity", attributes.packQuantity),
    field("Net quantity", attributes.netQuantity),
  ]);
  const isBag = attributes.bagType != null;
  const isEyewear = attributes.lensType != null || attributes.frameShape != null;
  const lead = isBag ? bagConstruction : isEyewear ? eyewearConstruction : [];
  const design = [...lead, ...construction.filter(([key]) => !lead.some(([leadKey]) => leadKey === key))];
  const capacity = clean(attributeFields(attributes, isEyewear ? frameSize : sizeAndCapacity));
  const fit = clean(attributeFields(attributes, design));
  const material = clean([
    field("Material", formatValue("material", attributes.material)),
    field("Fabric", formatValue("fabric", product.fabric)),
    field(isEyewear ? "Materials" : "Fibre composition", product.fibreComposition?.trim()),
    field("Texture", formatValue("texture", attributes.texture)),
    field("Finish", formatValue("finish", attributes.finish)),
    field("Fabric weight", formatValue("gsm", attributes.gsm)),
    field("Care instructions", product.careInstructions?.trim()),
  ]);
  const maker = clean(attributeFields(attributes, manufacturer));

  return {
    description,
    sections: [
      { key: "general", title: "General", fields: about },
      { key: "size", title: isEyewear ? "Frame size" : "Size & capacity", fields: capacity },
      {
        key: "fit",
        title: isEyewear ? "Lenses & frame" : isBag ? "Design & construction" : "Fit & construction",
        fields: fit,
      },
      { key: "fabric", title: isBag || isEyewear ? "Material & care" : "Fabric & care", fields: material },
      { key: "maker", title: "Manufacturer information", fields: maker },
    ].filter(({ fields }) => fields.length > 0),
  };
}
