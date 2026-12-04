import type { ReactNode } from 'react'
import { tones } from '@/utils/styles'

export function Badge({ children, tone = 1 }: { children: ReactNode; tone?: number }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${tones[tone]}`}
    >
      {children}
    </span>
  )
}

