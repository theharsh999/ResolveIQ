export const money = (value: number): string => `₹${value.toLocaleString('en-IN')}`

export const formatCompactINR = (value: number | null | undefined): string => {
  const num = Number(value ?? 0)
  if (!Number.isFinite(num) || num <= 0) return '₹0'
  if (num >= 10_000_000) return `₹${(num / 10_000_000).toFixed(2)} Cr`
  if (num >= 100_000) return `₹${(num / 100_000).toFixed(2)} L`
  return `₹${Math.round(num).toLocaleString('en-IN')}`
}

export const formatRelativeTimestamp = (iso: string | null | undefined): string => {
  if (!iso) return 'Unknown time'
  const ms = new Date(iso).getTime()
  if (!Number.isFinite(ms)) return 'Unknown time'
  const diffMin = Math.max(0, Math.floor((Date.now() - ms) / 60_000))
  if (diffMin < 1) return 'Just now'
  if (diffMin < 60) return `${diffMin} min ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr} hr ago`
  return new Date(ms).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
}

export const relative = (days: number): string => {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
}

export const initials = (str: string): string =>
  str
    .split(' ')
    .map((part) => part[0] ?? '')
    .join('')
