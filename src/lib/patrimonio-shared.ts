// Tipos e cálculos do patrimônio, usados no servidor e nos componentes cliente.
// Não importar nada de db.ts aqui.

import { investmentSplit, type FinancingExpense, type Installment } from './financing-shared'

export const ASSET_GROUPS = ['aplicacoes', 'bens', 'receber', 'dividas'] as const
export type AssetGroup = (typeof ASSET_GROUPS)[number]

export const GROUP_LABEL: Record<AssetGroup, string> = {
  aplicacoes: 'Dinheiro e aplicações',
  bens: 'Bens',
  receber: 'A receber',
  dividas: 'Dívidas',
}

export function isAssetGroup(v: unknown): v is AssetGroup {
  return typeof v === 'string' && (ASSET_GROUPS as readonly string[]).includes(v)
}

/** Item cadastrado à mão (FGTS, carro, empréstimo a receber, uma dívida...). */
export interface NetWorthItem {
  id: number
  name: string
  group: AssetGroup
  value: number // valor do bem inteiro
  ownership: number // % que é seu (100 = inteiro, 50 = metade)
  notes: string | null
}

/** Quanto do item é seu: valor × participação. */
export function itemShare(i: Pick<NetWorthItem, 'value' | 'ownership'>): number {
  return Math.round(i.value * i.ownership) / 100
}

/** Sua parte num investimento dividido meio a meio com a Gabi (laser, terreno). */
export interface SharedInvestmentEquity {
  slug: string
  name: string
  href: string
  /** Metade do investimento total, pelo custo. */
  half: number
  /** Metade das parcelas que ainda faltam pagar. */
  debtHalf: number
  /** Acerto com a Gabi: positivo = ela te deve; negativo = você deve a ela. */
  settlement: number
  net: number
}

export function sharedEquity(
  slug: string,
  name: string,
  href: string,
  installments: Installment[],
  expenses: FinancingExpense[]
): SharedInvestmentEquity {
  const split = investmentSplit(installments, expenses)
  const open = installments.filter((i) => !i.paid).reduce((s, i) => s + i.amount, 0)
  const half = split.share
  const debtHalf = open / 2
  const settlement = split.gap / 2
  return { slug, name, href, half, debtHalf, settlement, net: half - debtHalf + settlement }
}

export interface NetWorthTotals {
  byGroup: Record<AssetGroup, number>
  shared: number
  assets: number // tudo que soma (aplicações, bens, a receber, laser, terreno)
  debts: number
  net: number
}

export function netWorthTotals(items: NetWorthItem[], shared: SharedInvestmentEquity[]): NetWorthTotals {
  const byGroup: Record<AssetGroup, number> = { aplicacoes: 0, bens: 0, receber: 0, dividas: 0 }
  for (const i of items) byGroup[i.group] += itemShare(i)
  const sharedTotal = shared.reduce((s, e) => s + e.net, 0)
  const assets = byGroup.aplicacoes + byGroup.bens + byGroup.receber + sharedTotal
  return { byGroup, shared: sharedTotal, assets, debts: byGroup.dividas, net: assets - byGroup.dividas }
}
