// Tipos e cálculos do financiamento, usados no servidor e nos componentes cliente.
// Não importar nada de db.ts aqui.

export const PEOPLE = ['vi', 'gabi'] as const
export type Person = (typeof PEOPLE)[number]

export const PERSON_LABEL: Record<Person, string> = {
  vi: 'Vi',
  gabi: 'Gabi',
}

export function isPerson(v: unknown): v is Person {
  return typeof v === 'string' && (PEOPLE as readonly string[]).includes(v)
}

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
  paidBy: Person | null
}

/** Despesa avulsa do investimento (entrada, acessórios), já paga por alguém. */
export interface FinancingExpense {
  id: number
  description: string
  amount: number
  paidBy: Person
}

export interface InvestmentSplit {
  total: number
  share: number // metade de cada um
  paid: Record<Person, number>
  remaining: Record<Person, number> // quanto falta cada um desembolsar para chegar na metade
  /** Diferença entre o que cada um já pagou: positivo = Vi pagou mais. Metade disso acerta. */
  gap: number
}

/** Divide o investimento total meio a meio e soma o que cada um já pagou. */
export function investmentSplit(installments: Installment[], expenses: FinancingExpense[]): InvestmentSplit {
  const total =
    installments.reduce((s, i) => s + i.amount, 0) + expenses.reduce((s, e) => s + e.amount, 0)
  const paid: Record<Person, number> = { vi: 0, gabi: 0 }
  for (const i of installments) if (i.paid && i.paidBy) paid[i.paidBy] += i.amount
  for (const e of expenses) paid[e.paidBy] += e.amount
  const share = total / 2
  return {
    total,
    share,
    paid,
    remaining: { vi: Math.max(0, share - paid.vi), gabi: Math.max(0, share - paid.gabi) },
    gap: paid.vi - paid.gabi,
  }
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
