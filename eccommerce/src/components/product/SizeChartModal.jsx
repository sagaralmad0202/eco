import { useEffect } from "react";
import { createPortal } from "react-dom";

/**
 * The garment's own size chart, as the merchant entered it. Callers only open
 * this when the product has a chart; there is no generic fallback table,
 * because generic measurements are wrong for most garments.
 */
export default function SizeChartModal({ isOpen, onClose, chart }) {
  // Close on ESC key and lock body scroll
  useEffect(() => {
    if (!isOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || !chart) return null;

  const basis = chart.basis === "body" ? "Body measurements" : "Garment measurements";
  const unit = chart.unit === "in" ? "inches" : "cm";

  return createPortal(
    <div className="fixed inset-0 z-[9999] overflow-y-auto">
      {/* Backdrop with light 25% transparency matching Ciseco */}
      <div
        className="fixed inset-0 bg-zinc-950/25 dark:bg-black/40 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Dialog Container - centered on screen */}
      <div className="fixed inset-0 z-[10000] w-screen overflow-y-auto pt-6 sm:pt-0">
        <div className="grid min-h-full grid-rows-[1fr_auto] justify-items-center sm:grid-rows-[1fr_auto_3fr] p-4 sm:p-6">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="size-chart-title"
            className="sm:max-w-4xl row-start-2 w-full min-w-0 rounded-t-3xl bg-white p-6 sm:p-8 shadow-2xl ring-1 ring-zinc-950/10 sm:mb-auto sm:rounded-2xl dark:bg-zinc-900 dark:ring-white/10 transition-all text-left"
            style={{ fontFamily: 'Poppins, "Poppins Fallback", sans-serif' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header: Title and Description */}
            <div>
              <h2
                id="size-chart-title"
                className="text-lg sm:text-xl font-semibold text-balance text-zinc-950 dark:text-white"
              >
                Size Chart
              </h2>
              <p className="mt-2 text-pretty text-sm text-zinc-500 dark:text-zinc-400">
                {basis}, in {unit}. If you are between sizes, we recommend sizing up.
              </p>
            </div>

            {/* Size Chart Table */}
            <div className="mt-6 overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-neutral-100 dark:border-neutral-800 text-sm font-medium text-neutral-500 dark:text-neutral-400">
                    <th scope="col" className="pb-4 pr-4 font-medium">Size</th>
                    {chart.columns.map((column) => (
                      <th key={column} scope="col" className="pb-4 pr-4 font-medium">{column}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800 text-sm">
                  {chart.rows.map((row) => (
                    <tr key={row.size}>
                      <th scope="row" className="py-4 pr-4 text-left font-semibold text-neutral-900 dark:text-neutral-100">
                        {row.size}
                      </th>
                      {chart.columns.map((column, i) => (
                        <td key={column} className="py-4 pr-4 tabular-nums text-neutral-600 dark:text-neutral-400">
                          {row.values[i] ?? "—"}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Footer with Close Button */}
            <div className="mt-8 flex flex-col-reverse items-center justify-end gap-3 *:w-full sm:flex-row sm:*:w-auto">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex cursor-pointer items-center justify-center rounded-full bg-neutral-900 px-8 py-2.5 sm:py-3 text-sm font-medium text-white hover:bg-neutral-800 transition-colors dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-100 focus:outline-none"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
