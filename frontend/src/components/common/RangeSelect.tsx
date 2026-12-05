import { CalendarDays, ChevronDown } from 'lucide-react'
import { rangeOptions } from '@/data/demo'
import { button, muted } from '@/utils/styles'

export function RangeSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className={`${button} relative`}>
      <CalendarDays size={16} className={muted} />
      <select
        aria-label="Date range"
        className="appearance-none bg-transparent pr-5"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {rangeOptions.map((r) => (
          <option key={r}>{r}</option>
        ))}
      </select>
      <ChevronDown size={14} className="pointer-events-none absolute right-3" />
    </label>
  )
}

