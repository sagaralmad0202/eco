import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { getProductDetails } from "../../utils/productDetails";
import ProductDetails, { SpecList } from "./ProductDetails";

const linkClass = "font-medium underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4";

const ACCORDION_ITEMS = [
  {
    title: "Shipping & delivery",
    content: (
      <div className="space-y-2 text-[length:var(--type-base)] text-neutral-600 dark:text-neutral-300">
        <p>Shipping charges are shown at checkout before you pay.</p>
        <p>Check your order status in <Link to="/orders" className={linkClass}>My Orders</Link>.</p>
      </div>
    ),
  },
  {
    title: "Returns & exchanges",
    content: (
      <div className="space-y-2 text-[length:var(--type-base)] text-neutral-600 dark:text-neutral-300">
        <p><Link to="/contact" className={linkClass}>Contact us</Link> about returns or exchanges. Include your order number if you’ve already purchased the item.</p>
      </div>
    ),
  },
];

const panelText = "text-[length:var(--type-base)] text-neutral-600 dark:text-neutral-300";

export default function ProductAccordion({ product, selectedColor, selectedVariant }) {
  const id = useId();
  const { description, sections } = getProductDetails(product, selectedColor, selectedVariant);
  const colourOptions = product.colorOptions ?? [];
  const fabric = sections.find(({ key }) => key === "fabric");
  const items = [
    {
      title: "Product details",
      content: (
        <div className={panelText}>
          <ProductDetails
            description={description}
            sections={sections.filter(({ key }) => key !== "fabric")}
            colourOptions={colourOptions}
          />
        </div>
      ),
    },
    {
      // The fabric facts, then the merchant's care instructions or the label.
      title: "Fabric & care",
      content: (
        <div className={`space-y-3 ${panelText}`}>
          {fabric && <SpecList fields={fabric.fields} colourOptions={colourOptions} />}
          {!product.careInstructions?.trim() && <p>Follow the care instructions on the item’s label.</p>}
        </div>
      ),
    },
    ...ACCORDION_ITEMS,
  ];
  // Product details open first: it is what the old section below the photos
  // showed without a click.
  const [openItems, setOpenItems] = useState({
    "Product details": true,
  });

  const toggle = (title) => {
    setOpenItems((prev) => ({
      ...prev,
      [title]: !prev[title],
    }));
  };

  return (
    <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
      {items.map((item, index) => {
        const isOpen = !!openItems[item.title];
        const triggerId = `${id}-trigger-${index}`;
        const panelId = `${id}-panel-${index}`;
        return (
          <div key={item.title} className="py-4">
            <button
              type="button"
              id={triggerId}
              aria-expanded={isOpen}
              aria-controls={panelId}
              onClick={() => toggle(item.title)}
              className="flex min-h-8 w-full items-center justify-between text-left text-[length:var(--type-md)] font-semibold text-neutral-900 hover:text-neutral-600 focus-visible:outline-2 focus-visible:outline-offset-4 dark:text-neutral-100 dark:hover:text-neutral-300"
            >
              <span>{item.title}</span>
              <span className="ml-6 flex items-center">
                <svg
                  className={`size-5 transform transition-transform duration-200 ${
                    isOpen ? "rotate-180" : ""
                  }`}
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path
                    fillRule="evenodd"
                    d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                    clipRule="evenodd"
                  />
                </svg>
              </span>
            </button>
            <div id={panelId} role="region" aria-labelledby={triggerId} hidden={!isOpen} className="mt-3 pr-3 sm:pr-8">
              {item.content}
            </div>
          </div>
        );
      })}
    </div>
  );
}
