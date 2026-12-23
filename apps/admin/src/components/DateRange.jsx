import { today } from '../lib/format'
import { presets } from '../lib/periods'
import { FilterTabs } from './ui'

/** Ready-made periods, or any two dates. `range` is { from, to }. */
export function DateRange({ range, onChange }) {
  const now = today()
  const options = presets(now)
  const chosen = options.find((o) => o.from === range.from && o.to === range.to)
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <FilterTabs
        label="Period"
        tabs={options}
        value={chosen?.id}
        onChange={(id) => {
          const { from, to } = options.find((o) => o.id === id)
          onChange({ from, to })
        }}
      />
      <label className="flex items-center gap-2 text-[13px] text-fg-secondary">
        From
        <input
          type="date"
          className="field w-38"
          max={range.to}
          value={range.from}
          onChange={(e) => e.target.value && onChange({ ...range, from: e.target.value })}
        />
      </label>
      <label className="flex items-center gap-2 text-[13px] text-fg-secondary">
        To
        <input
          type="date"
          className="field w-38"
          min={range.from}
          max={now}
          value={range.to}
          onChange={(e) => e.target.value && onChange({ ...range, to: e.target.value })}
        />
      </label>
    </div>
  )
}
