import type { ReactNode } from 'react'
import { muted } from '@/utils/styles'

export function Heading({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-base font-bold">{title}</h2>
        {description && <p className={`mt-1 ${muted}`}>{description}</p>}
      </div>
      {children}
    </div>
  )
}

