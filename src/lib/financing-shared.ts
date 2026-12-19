// Tipos e cálculos do financiamento, usados no servidor e nos componentes cliente.
// Não importar nada de db.ts aqui.

export interface Financing {
  id: number
  slug: string
  name: string
  creditor: string
  payer: string
  reference: string | null
  lateFee: number
  dailyInterest: number
}

export interface Installment {
  id: number
  seq: number
  docNumber: string
  dueDate: string // 'YYYY-MM-DD'
  amount: number
  paid: boolean
  paidAt: string | null // 'YYYY-MM-DD'
}

/** Hoje no fuso de São Paulo, 'YYYY-MM-DD' (o servidor da Vercel roda em UTC). */
export function todaySaoPaulo(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
}

/** Dias entre duas datas 'YYYY-MM-DD' (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)
}

/** Multa + juros de um boleto em aberto, se já passou do vencimento. */
export function lateCharge(
  inst: Pick<Installment, 'dueDate' | 'paid'>,
  f: Pick<Financing, 'lateFee' | 'dailyInterest'>,
  today: string
): number {
  if (inst.paid) return 0
  const late = daysBetween(inst.dueDate, today)
  if (late <= 0) return 0
  return f.lateFee + f.dailyInterest * late
}

export function formatDate(date: string): string {
  const [y, m, d] = date.split('-')
  return `${d}/${m}/${y}`
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

export function monthLabelOf(date: string): string {
  const [y, m] = date.split('-')
  return `${MONTHS[Number(m) - 1]}/${y}`
}
