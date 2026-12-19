// Cálculos da aba Independência financeira. Funções puras, usadas no cliente.
// Não importar nada de db.ts aqui.

/** IPCA anual (jan–dez) do IBGE, últimos 5 anos fechados. */
export const IPCA_ANUAL: { year: number; pct: number }[] = [
  { year: 2021, pct: 10.06 },
  { year: 2022, pct: 5.79 },
  { year: 2023, pct: 4.62 },
  { year: 2024, pct: 4.83 },
  { year: 2025, pct: 4.26 },
]

/** Média anual composta (geométrica) do IPCA dos 5 anos, em %. */
export function ipcaMedia(): number {
  const prod = IPCA_ANUAL.reduce((p, y) => p * (1 + y.pct / 100), 1)
  return (Math.pow(prod, 1 / IPCA_ANUAL.length) - 1) * 100
}

const PT_MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/** "Dezembro 2026" → 2026*12 + 11. null se não reconhecer. */
export function monthIndex(label: string): number | null {
  const m = label.trim().toLowerCase().match(/^([a-zçã]+)\s*(?:de\s*)?\/?\s*(\d{4})$/)
  if (!m) return null
  const mi = PT_MONTHS.indexOf(m[1].replace('marco', 'março'))
  if (mi < 0) return null
  return Number(m[2]) * 12 + mi
}

export interface MonthSpend {
  label: string
  total: number
  index: number | null
}

/**
 * Meses fechados usados na média: tira o mês corrente (e os futuros), que ainda
 * estão sendo lançados, e fica com os últimos `window` (0 = todos).
 */
export function monthsForAverage(months: MonthSpend[], currentIndex: number, window: number): MonthSpend[] {
  const closed = months.filter((m) => m.index === null || m.index < currentIndex)
  return window > 0 ? closed.slice(-window) : closed
}

export function average(values: number[]): number {
  return values.length ? values.reduce((s, v) => s + v, 0) / values.length : 0
}

export interface FireInput {
  /** Despesa mensal de hoje, em R$. */
  expense: number
  /** Rendimento mensal das aplicações, em % (1 = 1% a.m.). */
  monthlyReturn: number
  /** Inflação anual, em %. */
  inflation: number
  /** Ganho real extra que fica reinvestido todo ano, em % (0 = só repor a inflação). */
  extraReal: number
  /** Quanto já tem investido hoje. */
  current: number
  /** Valor, no fim do prazo, de entradas futuras (ex.: parcelas da casa) já com o rendimento. */
  inflowsAtTarget?: number
  /** Prazo em meses. */
  months: number
}

export interface FireResult {
  /** Rendimento ao ano equivalente. */
  annualReturn: number
  /** Juro real ao ano (rendimento acima da inflação). */
  realReturn: number
  /** Parte do rendimento mensal que precisa ficar reinvestida, em % a.m. */
  reinvestMonthly: number
  /** Parte do rendimento mensal que sobra para gastar, em % a.m. */
  withdrawMonthly: number
  /** Despesa mensal corrigida pela inflação até o fim do prazo. */
  expenseAtTarget: number
  /** Quanto precisa ter investido no fim do prazo (em reais da época). */
  target: number
  /** O mesmo valor em reais de hoje. */
  targetToday: number
  /** Quanto o que já tem (e o que vai entrar) vira no fim do prazo, só rendendo. */
  currentAtTarget: number
  /** Aporte mensal fixo, no fim de cada mês, para chegar lá. 0 se já chega sem aportar. */
  monthlyContribution: number
  /** Total aportado no prazo. */
  totalContributed: number
  /** false quando o rendimento não cobre a inflação + ganho extra: não existe meta. */
  feasible: boolean
}

export function computeFire(inp: FireInput): FireResult {
  const r = inp.monthlyReturn / 100
  const i = inp.inflation / 100
  const g = inp.extraReal / 100
  const annualReturn = Math.pow(1 + r, 12) - 1
  const realReturn = (1 + annualReturn) / (1 + i) - 1
  // Para o patrimônio crescer junto com a inflação (e o ganho extra), essa parte
  // do rendimento de cada mês fica aplicada; o resto paga as despesas.
  const reinvest = Math.pow((1 + i) * (1 + g), 1 / 12) - 1
  const withdraw = r - reinvest
  const years = inp.months / 12
  const expenseAtTarget = inp.expense * Math.pow(1 + i, years)
  const feasible = withdraw > 0
  const target = feasible ? expenseAtTarget / withdraw : Infinity
  const targetToday = feasible ? inp.expense / withdraw : Infinity
  const growth = Math.pow(1 + r, inp.months)
  const currentAtTarget = inp.current * growth + (inp.inflowsAtTarget ?? 0)
  const annuity = r > 0 ? (growth - 1) / r : inp.months
  const gap = target - currentAtTarget
  const monthlyContribution = feasible ? Math.max(0, gap / annuity) : Infinity
  return {
    annualReturn: annualReturn * 100,
    realReturn: realReturn * 100,
    reinvestMonthly: reinvest * 100,
    withdrawMonthly: withdraw * 100,
    expenseAtTarget,
    target,
    targetToday,
    currentAtTarget,
    monthlyContribution,
    totalContributed: monthlyContribution * inp.months,
    feasible,
  }
}

/** Ponto de partida de quais itens do patrimônio contam como dinheiro investível. */
export function defaultIncluded(name: string, group: string): boolean {
  if (/fgts/i.test(name)) return false // preso até aposentadoria/compra de imóvel, rende pouco
  if (group === 'aplicacoes') return true
  if (group === 'receber' && /casa/i.test(name)) return true // entra em parcelas até nov/2027
  return false
}

/** Uma entrada (ou saída, se negativa) com data, em ISO (aaaa-mm-dd). */
export interface Inflow {
  date: string
  amount: number
  label: string
}

/**
 * Cronograma da venda da casa (contrato de 25/05/2026), só do Vi: 11 mensais de
 * R$ 25.000 no dia 28 (jan a nov/2027), a semestral de R$ 70.000 em 28/05/2027 e
 * R$ 15.000 de comissão da imobiliária que sai na última parcela.
 */
export const CASA_SCHEDULE: Inflow[] = [
  ...Array.from({ length: 11 }, (_, k) => ({
    date: `2027-${String(k + 1).padStart(2, '0')}-28`,
    amount: 25000,
    label: 'Parcela mensal',
  })),
  { date: '2027-05-28', amount: 70000, label: 'Parcela semestral' },
  { date: '2027-11-28', amount: -15000, label: 'Comissão da imobiliária' },
]

const DAY = 86400000
const MONTH_DAYS = 365.25 / 12

/** Data ISO + n meses (mesmo dia). */
export function addMonthsISO(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1 + n, d))
  return t.toISOString().slice(0, 10)
}

/**
 * Entradas que ainda vão acontecer até o fim do prazo e quanto elas valem lá,
 * cada uma rendendo `monthlyReturn`% ao mês desde o dia em que entra.
 */
export function inflowsFutureValue(schedule: Inflow[], todayISO: string, months: number, monthlyReturn: number) {
  const end = addMonthsISO(todayISO, months)
  const r = monthlyReturn / 100
  const pending = schedule
    .filter((f) => f.date > todayISO && f.date <= end)
    .sort((a, b) => a.date.localeCompare(b.date))
  const nominal = pending.reduce((s, f) => s + f.amount, 0)
  const endT = Date.parse(end)
  const atTarget = pending.reduce((s, f) => {
    const m = (endT - Date.parse(f.date)) / DAY / MONTH_DAYS
    return s + f.amount * Math.pow(1 + r, m)
  }, 0)
  return { pending, nominal, atTarget, last: pending.length ? pending[pending.length - 1].date : null }
}

/** Itens do patrimônio que entram por cronograma em vez de estarem aplicados hoje. */
export function scheduleFor(name: string, group: string): Inflow[] | null {
  if (group === 'receber' && /casa/i.test(name)) return CASA_SCHEDULE
  return null
}

/** 'YYYY-MM' → índice de mês (ano*12 + mês-1). */
export function keyIndex(key: string): number {
  const [y, m] = key.split('-').map(Number)
  return y * 12 + (m - 1)
}

export function indexKey(index: number): string {
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
}

/**
 * Média mensal das parcelas de compras nos meses fechados da janela. Começa no
 * primeiro mês com parcela, para os meses de antes do controle não puxarem a
 * média para baixo.
 */
export function purchasesAverage(byMonth: { key: string; total: number }[], currentIndex: number, window: number) {
  const totals = new Map(byMonth.map((m) => [keyIndex(m.key), m.total]))
  const first = Math.min(...Array.from(totals.keys()))
  const last = currentIndex - 1
  if (!Number.isFinite(first) || first > last) return { average: 0, months: [] as string[] }
  const start = window > 0 ? Math.max(first, last - window + 1) : first
  const idx = Array.from({ length: last - start + 1 }, (_, k) => start + k)
  return { average: average(idx.map((i) => totals.get(i) ?? 0)), months: idx.map(indexKey) }
}
