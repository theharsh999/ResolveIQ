export const money = (value: number): string => `₹${value.toLocaleString('en-IN')}`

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

