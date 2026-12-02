// Garment attributes the merchant enters, in the order a shopper scans them.
const ATTRIBUTE_LABELS = {
  fit: "Fit",
  neckline: "Neckline",
  collar: "Collar",
  sleeve: "Sleeve",
  sleeveLength: "Sleeve length",
  length: "Length",
  rise: "Rise",
  closure: "Closure",
  waistband: "Waistband",
  pockets: "Pockets",
  lining: "Lining",
  stretch: "Stretch",
  sheer: "Sheer",
  gsm: "Fabric weight",
};

const capitalise = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function attributeLabel(key) {
  return ATTRIBUTE_LABELS[key] ?? capitalise(key.replace(/([A-Z])/g, " $1").toLowerCase());
}

function attributeValue(key, value) {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.map((v) => capitalise(String(v).replace(/-/g, " "))).join(", ");
  if (key === "gsm") return `${value} GSM`;
  return capitalise(String(value).replace(/-/g, " "));
}

function Spec({ label, value }) {
  return (
    <div className="rounded-xl border border-neutral-200/80 bg-neutral-50/50 p-4 dark:border-neutral-800 dark:bg-neutral-800/30">
      <dt className="text-xs font-medium uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
        {label}
      </dt>
      <dd className="mt-1 font-semibold text-neutral-900 dark:text-neutral-100">{value}</dd>
    </div>
  );
}

/** Description and specifications, from what the merchant actually entered. */
export default function ProductDetails({ product }) {
  const specs = [];
  if (product?.fabric) specs.push({ label: "Fabric", value: capitalise(product.fabric) });
  if (product?.fibreComposition) specs.push({ label: "Composition", value: product.fibreComposition });
  for (const [key, value] of Object.entries(product?.attributes ?? {})) {
    if (value === null || value === "" || (Array.isArray(value) && !value.length)) continue;
    specs.push({ label: attributeLabel(key), value: attributeValue(key, value) });
  }
  if (product?.patterns?.length) specs.push({ label: "Pattern", value: attributeValue("pattern", product.patterns) });
  if (product?.occasions?.length) specs.push({ label: "Occasion", value: attributeValue("occasion", product.occasions) });
  if (product?.category) specs.push({ label: "Category", value: product.category });

  const sku = product?.variants?.[0]?.sku;
  if (sku) specs.push({ label: "Item reference", value: sku.replace(/-[^-]+$/, "") });

  return (
    <div>
      <h2 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
        Product details
      </h2>
      {product?.description && (
        <div className="mt-4 max-w-4xl text-base leading-relaxed text-neutral-600 dark:text-neutral-300">
          <p>{product.description}</p>
        </div>
      )}

      {specs.length > 0 && (
        <dl className="mt-8 grid max-w-4xl grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4">
          {specs.map((spec) => (
            <Spec key={spec.label} label={spec.label} value={spec.value} />
          ))}
        </dl>
      )}
    </div>
  );
}
