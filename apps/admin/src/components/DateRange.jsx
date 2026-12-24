import { today } from '../lib/format'
import { presets } from '../lib/periods'
import { DateFilter } from './DateInput'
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
      <DateFilter
        label="From"
        className=""
        max={range.to}
        range={range}
        required
        value={range.from}
        onChange={(from) => from && onChange({ ...range, from })}
      />
      <DateFilter
        label="To"
        className=""
        min={range.from}
        max={now}
        range={range}
        required
        value={range.to}
        onChange={(to) => to && onChange({ ...range, to })}
      />
    </div>
  )
}
