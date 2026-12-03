import { useId } from "react";
import { swatchColor, swatchStyle } from "../../utils/productAdapter";

/** Colour names, each with its swatch when the merchant has set the shade. */
function ColourList({ names, options }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
      {names.map((name) => {
        const option = options.find((o) => o.name === name);
        const hasSwatch = Boolean(option?.hex || option?.family === "multicolour");
        return (
          <li key={name} className="inline-flex items-center gap-2">
            {hasSwatch && (
              <span
                aria-hidden="true"
                className="size-3 shrink-0 rounded-full ring-1 ring-neutral-900/15 dark:ring-white/25"
                style={swatchStyle(swatchColor(option))}
              />
            )}
            {name}
          </li>
        );
      })}
    </ul>
  );
}

/** Label/value rows ("Brand   Eco") with a hairline between each. */
export function SpecList({ fields, colourOptions = [], labelledBy }) {
  return (
    <dl
      aria-labelledby={labelledBy}
      className="divide-y divide-neutral-200 border-t border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800"
    >
      {fields.map(({ label, value, colours }) => (
        <div
          key={label}
          className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-4 py-2.5 sm:grid-cols-[10.5rem_minmax(0,1fr)] sm:gap-x-6"
        >
          <dt className="text-neutral-500 dark:text-neutral-400">{label}</dt>
          <dd className="min-w-0 whitespace-pre-line break-words font-medium text-neutral-900 dark:text-neutral-100">
            {colours?.length ? <ColourList names={colours} options={colourOptions} /> : value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** The "Product details" dropdown: the description, then each spec group. */
export default function ProductDetails({ description, sections, colourOptions }) {
  const id = useId();
  return (
    <div className="space-y-6">
      {description && <p className="whitespace-pre-line text-pretty leading-relaxed">{description}</p>}
      {sections.map(({ key, title, fields }) => (
        <div key={key}>
          <p id={`${id}-${key}`} className="mb-2 text-[length:var(--type-sm)] font-semibold text-neutral-900 dark:text-neutral-100">
            {title}
          </p>
          <SpecList fields={fields} colourOptions={colourOptions} labelledBy={`${id}-${key}`} />
        </div>
      ))}
    </div>
  );
}
