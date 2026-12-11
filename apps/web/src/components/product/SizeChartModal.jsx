import { useId, useState } from "react";
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from "@headlessui/react";
import {
  CHILD_MEASUREMENT_GUIDE,
  GARMENT_MEASUREMENT_GUIDE,
  SIZE_MEASUREMENT_GUIDE,
} from "../../utils/defaultSizeChart";

/**
 * Shows a merchant-entered chart when available, otherwise the general apparel
 * guide. The dialog includes unit conversion and instructions for measuring.
 */
function displayValue(value, column, fromUnit, toUnit) {
  if (value == null || toUnit === fromUnit) return value ?? "—";
  const isMeasurement = /(bust|chest|sleeve|shoulder|length|waist|hip|inseam|neck|rise|outseam|hem|height)/i.test(column);
  if (!isMeasurement) return value;
  const convert = (n) => (fromUnit === "in" ? n * 2.54 : n / 2.54).toFixed(1);
  const numericValue = typeof value === "number"
    ? value
    : typeof value === "string" && /^\d+(\.\d+)?$/.test(value.trim())
      ? Number(value)
      : null;
  if (numericValue != null) return convert(numericValue);
  // A range such as a baby's height, "56–62": convert both ends.
  const range = typeof value === "string" && /^(\d+(?:\.\d+)?)\s*[–-]\s*(\d+(?:\.\d+)?)$/.exec(value.trim());
  return range ? `${convert(Number(range[1]))}–${convert(Number(range[2]))}` : value;
}

export default function SizeChartModal({ isOpen, onClose, chart, productName, isGeneric = false }) {
  const guideTitleId = useId();
  const sourceUnit = chart?.unit === "cm" ? "cm" : "in";
  const [unit, setUnit] = useState(sourceUnit);
  // Each chart opens in its own unit. Adjusting during render (not in an effect)
  // avoids an extra render when a different chart arrives.
  const [chartUnit, setChartUnit] = useState(sourceUnit);
  if (chartUnit !== sourceUnit) {
    setChartUnit(sourceUnit);
    setUnit(sourceUnit);
  }

  if (!chart) return null;

  const basis = chart.basis === "body" ? "Body measurements" : "Garment measurements";
  const unitLabel = unit === "in" ? "inches" : "centimetres";
  // Baby and kids charts measure height and weight, not an adult's chest.
  const measurementGuide = chart.columns.some((column) => /height/i.test(column))
    ? CHILD_MEASUREMENT_GUIDE
    : chart.basis === "garment"
      ? GARMENT_MEASUREMENT_GUIDE
      : SIZE_MEASUREMENT_GUIDE;

  return (
    <Dialog open={isOpen} onClose={onClose} className="relative z-[9999]">
      <DialogBackdrop className="fixed inset-0 bg-zinc-950/25 dark:bg-black/40" />

      {/* Centred on larger screens, a bottom sheet on phones. Compact enough to fit
          the window without scrolling; the panel scrolls only on a screen too short
          for the whole chart, so nothing is ever cut off. */}
      <div className="fixed inset-0 z-[10000] flex items-end justify-center sm:items-center sm:p-4">
        <DialogPanel className="max-h-[calc(100dvh-1rem)] w-full min-w-0 overflow-y-auto overscroll-contain rounded-t-3xl bg-white p-5 text-left shadow-2xl ring-1 ring-zinc-950/10 sm:max-h-[calc(100dvh-2rem)] sm:max-w-3xl sm:rounded-2xl dark:bg-zinc-900 dark:ring-white/10">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <DialogTitle className="text-[length:var(--type-lg)] leading-7 font-semibold text-zinc-950 dark:text-white">
                Size chart
              </DialogTitle>
              {productName && (
                <p className="truncate text-[length:var(--type-base)] leading-5 font-medium text-zinc-700 dark:text-zinc-300">
                  {productName}
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <div role="group" aria-label="Measurement units" className="inline-flex rounded-full bg-neutral-100 p-0.5 dark:bg-neutral-800">
                {[{ value: "in", label: "Inches" }, { value: "cm", label: "cm" }].map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={unit === option.value}
                    onClick={() => setUnit(option.value)}
                    className={`h-8 cursor-pointer rounded-full px-3 text-[length:var(--type-sm)] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:focus-visible:outline-white ${
                      unit === option.value
                        ? "bg-white text-neutral-900 shadow-sm dark:bg-neutral-700 dark:text-white"
                        : "text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close size chart"
                className="grid size-10 cursor-pointer place-items-center rounded-full text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-white dark:focus-visible:outline-white"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" className="size-5">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
          </div>

          <p className="mt-1 text-[length:var(--type-sm)] leading-5 text-fg-tertiary">
            {basis} in {unitLabel}.{isGeneric && " General fit guide: the fit can vary by style."}
          </p>

          {/* Size chart table */}
          <div className="mt-3 overflow-x-auto rounded-xl border border-neutral-200 dark:border-neutral-700" tabIndex={0} role="region" aria-label={`Size chart measurements in ${unitLabel}`}>
            <table className="w-full text-left text-[length:var(--type-base)] leading-5">
              <thead>
                <tr className="bg-neutral-50 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200">
                  <th scope="col" className="whitespace-nowrap border-b border-neutral-200 px-3 py-1.5 font-semibold dark:border-neutral-700">Size</th>
                  {chart.columns.map((column) => (
                    <th key={column} scope="col" className="whitespace-nowrap border-b border-l border-neutral-200 px-3 py-1.5 font-semibold dark:border-neutral-700">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-700">
                {chart.rows.map((row) => (
                  <tr key={row.size}>
                    <th scope="row" className="whitespace-nowrap px-3 py-1.5 text-left font-semibold text-neutral-900 dark:text-neutral-100">
                      {row.size}
                    </th>
                    {chart.columns.map((column, i) => (
                      <td key={column} className="whitespace-nowrap border-l border-neutral-200 px-3 py-1.5 tabular-nums text-neutral-700 dark:border-neutral-700 dark:text-neutral-300">
                        {displayValue(row.values[i], column, sourceUnit, unit)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* How to measure: plain text, one line per measurement */}
          <section className="mt-4" aria-labelledby={guideTitleId}>
            <h3 id={guideTitleId} className="text-[length:var(--type-base)] leading-5 font-semibold text-zinc-950 dark:text-white">
              Measurement guidelines
            </h3>
            <ul className="mt-1 space-y-0.5 text-[length:var(--type-sm)] leading-5 text-neutral-600 dark:text-neutral-300">
              {measurementGuide.map(({ label, description }) => (
                <li key={label}>
                  <span className="font-semibold text-neutral-900 dark:text-neutral-100">{label}:</span> {description}
                </li>
              ))}
            </ul>
          </section>
        </DialogPanel>
      </div>
    </Dialog>
  );
}
