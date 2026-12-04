export const risks = ['Low', 'Medium', 'High', 'Critical']
export const riskColors = ['#129988', '#69a1ed', '#eab65c', '#dd777a']
export const riskShares = [48, 32, 15, 5]
export const money = (value: number) => `₹${value.toLocaleString('en-IN')}`
export const relative = (days: number) => {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
}
export const cases = [
  ['Rohan Sharma', '1042', 45000, 18, 'High', 'Priya Shah', 'Today, 3:30 PM', 'Follow-up', 'Mumbai', 82],
  ['Neha Patil', '1088', 22500, 7, 'Medium', 'Rahul Verma', 'Tomorrow', 'Promise to Pay', 'Pune', 57],
  ['Amit Kulkarni', '1120', 78000, 42, 'Critical', 'Sneha Rao', 'Today, 1:00 PM', 'Escalated', 'Nagpur', 96],
  ['Sana Khan', '1156', 15000, 5, 'Low', 'Arjun Mehta', relative(4), 'Contacted', 'Mumbai', 24],
  ['Vikram Desai', '1172', 38400, 13, 'Medium', 'Priya Shah', relative(2), 'Follow-up', 'Surat', 62],
  ['Ananya Iyer', '1191', 12800, 4, 'Low', 'Rahul Verma', relative(3), 'Contacted', 'Bengaluru', 22],
  ['Dev Malhotra', '1212', 53200, 22, 'High', 'Sneha Rao', relative(1), 'Promise to Pay', 'Delhi', 84],
  ['Meera Joshi', '1235', 19500, 8, 'Medium', 'Arjun Mehta', relative(5), 'Follow-up', 'Pune', 51],
].map(([name, id, amount, dpd, risk, agent, next, status, city, score]) => ({
  name: String(name), id: `LN-2026-${id}`, amount: Number(amount), dpd: Number(dpd), risk: String(risk), agent: String(agent),
  next: String(next), status: String(status), city: String(city), score: Number(score),
  email: `${String(name).toLowerCase().replace(' ', '.')}@example.com`,
}))
export type Case = typeof cases[number]
export const activity = [
  ['Sample payment of ₹12,500 logged', 'Rohan Sharma · 12 min ago'],
  ['High-risk case assigned to Priya Shah', 'Agent allocation · 38 min ago'],
  ['Borrower requested a callback', 'Neha Patil · 1 hour ago'],
  ['AI recommendation generated', 'LN-2026-1120 · 2 hours ago'],
  ['Overdue follow-up alert raised', 'Compliance · 3 hours ago'],
]
export const recommendation = "Offer a flexible repayment discussion and schedule a callback during the borrower's preferred time."
