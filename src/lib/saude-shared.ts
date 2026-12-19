// Comparação com os brasileiros para a seção "Saúde financeira".
// Funções puras e dados públicos, usados no cliente. Não importar db.ts aqui.

/**
 * Patrimônio líquido por adulto (20+ anos, patrimônio do casal dividido entre os
 * dois), limites de percentil. World Inequality Database (WID), estimativa para
 * 2025, como publicada em wealthpercentile.com/countries/brazil. É modelo, não
 * censo: o WID combina IR, pesquisas e contas nacionais.
 */
export const WEALTH_PERCENTILES: [number, number][] = [
  [50, 60_200],
  [90, 479_000],
  [95, 853_000],
  [99, 2_470_000],
  [99.9, 14_000_000],
]

/**
 * Rendimento médio domiciliar per capita por faixa da população, 2025.
 * IBGE, PNAD Contínua — Rendimento de todas as fontes 2025 (maio/2026).
 * Cada ponto é a média da faixa, posto no meio dela (ex.: 80–90% → 85).
 */
export const INCOME_PER_CAPITA_2025: [number, number][] = [
  [5, 268],
  [15, 568],
  [25, 791],
  [35, 1_027],
  [45, 1_311],
  [55, 1_560],
  [65, 1_913],
  [75, 2_494],
  [85, 3_590],
  [92.5, 5_519],
  [97, 9_648],
  [99.5, 24_973],
]

/**
 * Declarantes do IR por faixa de idade: número, bens e direitos e dívidas (R$ bi).
 * Receita Federal, Grandes Números IRPF 2021 (ano-calendário 2020), Tabela 4.
 * Usado só para ajustar a comparação à idade: quanto o patrimônio líquido médio
 * da faixa é do patrimônio líquido médio de todos os declarantes.
 */
const IRPF_BY_AGE: { min: number; max: number; label: string; people: number; assets: number; debts: number }[] = [
  { min: 19, max: 30, label: '19 a 30 anos', people: 3_773_396, assets: 333.72, debts: 54.31 },
  { min: 31, max: 40, label: '31 a 40 anos', people: 7_888_410, assets: 1_468.26, debts: 192.13 },
  { min: 41, max: 50, label: '41 a 50 anos', people: 6_986_842, assets: 2_190.3, debts: 211.99 },
  { min: 51, max: 60, label: '51 a 60 anos', people: 6_048_305, assets: 2_596.96, debts: 179.32 },
  { min: 61, max: 70, label: '61 a 70 anos', people: 4_268_914, assets: 2_497.38, debts: 128.49 },
  { min: 71, max: 80, label: '71 a 80 anos', people: 1_768_955, assets: 1_394.39, debts: 56.38 },
  { min: 81, max: 200, label: 'acima de 80 anos', people: 798_649, assets: 639.29, debts: 17.99 },
]
const IRPF_TOTAL = { people: 31_634_843, assets: 11_134.52, debts: 841.69 }

export function ageBand(age: number) {
  const band = IRPF_BY_AGE.find((b) => age >= b.min && age <= b.max)
  if (!band) return null
  const bandNet = ((band.assets - band.debts) * 1e9) / band.people
  const allNet = ((IRPF_TOTAL.assets - IRPF_TOTAL.debts) * 1e9) / IRPF_TOTAL.people
  return { label: band.label, factor: bandNet / allNet, bandNet, allNet }
}

/**
 * Percentil aproximado de um valor numa lista de pontos (percentil, valor),
 * interpolando em escala log. null abaixo do primeiro ponto; acima do último
 * devolve o último percentil (o valor está "pelo menos" ali).
 */
export function percentileOf(value: number, points: [number, number][]): { p: number; atLeast: boolean } | null {
  if (!(value > 0) || value < points[0][1]) return null
  for (let i = 1; i < points.length; i++) {
    const [p0, v0] = points[i - 1]
    const [p1, v1] = points[i]
    if (value <= v1) {
      const t = (Math.log(value) - Math.log(v0)) / (Math.log(v1) - Math.log(v0))
      return { p: p0 + t * (p1 - p0), atLeast: false }
    }
  }
  return { p: points[points.length - 1][0], atLeast: true }
}

export function scalePoints(points: [number, number][], factor: number): [number, number][] {
  return points.map(([p, v]) => [p, v * factor])
}

/** Quantos % estão à frente, arredondado para leitura. */
export function aheadText(r: { p: number; atLeast: boolean } | null, below: string): string {
  if (!r) return below
  const ahead = 100 - r.p
  const fmt = ahead < 1 ? ahead.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : Math.round(ahead).toString()
  return r.atLeast ? `menos de ${fmt}% estão à frente` : `cerca de ${fmt}% estão à frente`
}
