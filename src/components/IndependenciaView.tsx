'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { RotateCcw } from 'lucide-react'
import {
  IPCA_ANUAL,
  average,
  computeFire,
  defaultIncluded,
  inflowsFutureValue,
  ipcaMedia,
  monthsForAverage,
  purchasesAverage,
  scheduleFor,
  type FireResult,
  type MonthSpend,
} from '@/lib/independencia-shared'
import { formatBRL, cn } from '@/lib/utils'
import { SaudeFinanceira } from './SaudeFinanceira'

export interface InvestableAsset {
  key: string
  name: string
  group: string // aplicacoes | bens | receber | shared
  value: number
}

interface Props {
  months: MonthSpend[]
  currentIndex: number
  todayISO: string
  assets: InvestableAsset[]
  subscriptionsMonthly: number
  subscriptionsCount: number
  purchaseMonths: { key: string; total: number }[]
  netWorth: number
  liquid: number
}

interface Settings {
  window: number // meses na média (0 = todos)
  share: number // % dos Gastos do Mês que é sua
  withSubscriptions: boolean
  withPurchases: boolean
  manualExpense: string // vazio = usar a média
  monthlyReturn: number
  inflation: number
  extraReal: number
  months: number
  included: Record<string, boolean> // só o que foi mudado à mão
}

const IPCA_MEDIA = Math.round(ipcaMedia() * 100) / 100

const DEFAULTS: Settings = {
  window: 12,
  share: 100,
  withSubscriptions: true,
  withPurchases: true,
  manualExpense: '',
  monthlyReturn: 1,
  inflation: IPCA_MEDIA,
  extraReal: 0,
  months: 36,
  included: {},
}

// Guardado só neste navegador: são premissas de simulação, não dados.
const STORAGE_KEY = 'independencia-financeira-v2'

const GROUP_TITLE: Record<string, string> = {
  aplicacoes: 'Dinheiro e aplicações',
  receber: 'A receber',
  shared: 'Investimentos com a Gabi',
  bens: 'Bens',
}

function pct(v: number, digits = 2) {
  return `${v.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })}%`
}

function brl(v: number) {
  return Number.isFinite(v) ? formatBRL(v) : '—'
}

function parseNum(s: string): number {
  const n = Number(s.replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}

export function IndependenciaView({
  months,
  currentIndex,
  todayISO,
  assets,
  subscriptionsMonthly,
  subscriptionsCount,
  purchaseMonths,
  netWorth,
  liquid,
}: Props) {
  const [s, setS] = useState<Settings>(DEFAULTS)

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) setS({ ...DEFAULTS, ...JSON.parse(raw) })
    } catch {
      // premissas salvas inválidas: fica com o padrão
    }
  }, [])

  function update(patch: Partial<Settings>) {
    setS((prev) => {
      const next = { ...prev, ...patch }
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      } catch {}
      return next
    })
  }

  const used = monthsForAverage(months, currentIndex, s.window)
  const avgHousehold = average(used.map((m) => m.total))
  const avgMine = (avgHousehold * s.share) / 100
  const purchases = purchasesAverage(purchaseMonths, currentIndex, s.window)
  const subsPart = s.withSubscriptions ? subscriptionsMonthly : 0
  const purchasesPart = s.withPurchases ? purchases.average : 0
  const computed = avgMine + subsPart + purchasesPart
  const manual = s.manualExpense.trim() ? parseNum(s.manualExpense) : null
  const expense = manual ?? computed

  const isIncluded = (a: InvestableAsset) => s.included[a.key] ?? defaultIncluded(a.name, a.group)
  // Aplicado hoje rende desde já; o que tem cronograma (a casa) rende a partir de cada entrada.
  const scheduled = assets
    .filter(isIncluded)
    .map((a) => ({ a, sched: scheduleFor(a.name, a.group) }))
    .filter((x) => x.sched !== null)
    .map(({ a, sched }) => ({ a, fv: inflowsFutureValue(sched!, todayISO, s.months, s.monthlyReturn) }))
  const scheduledKeys = new Set(scheduled.map((x) => x.a.key))
  const investedNow = assets
    .filter((a) => isIncluded(a) && !scheduledKeys.has(a.key))
    .reduce((sum, a) => sum + Math.max(0, a.value), 0)
  const incomingNominal = scheduled.reduce((sum, x) => sum + x.fv.nominal, 0)
  const inflowsAtTarget = scheduled.reduce((sum, x) => sum + x.fv.atTarget, 0)
  const current = investedNow + incomingNominal

  const base = {
    expense,
    monthlyReturn: s.monthlyReturn,
    inflation: s.inflation,
    current: investedNow,
    inflowsAtTarget,
    months: s.months,
  }
  const res = computeFire({ ...base, extraReal: s.extraReal })
  // As duas leituras de "ganhar da inflação em 5%", para comparar.
  const readings = [
    { label: 'Só repor a inflação', extra: 0, r: computeFire({ ...base, extraReal: 0 }) },
    { label: 'Repor a inflação + 2% ao ano', extra: 2, r: computeFire({ ...base, extraReal: 2 }) },
    { label: 'Repor a inflação + 5% ao ano', extra: 5, r: computeFire({ ...base, extraReal: 5 }) },
  ]

  const progress = Number.isFinite(res.target) && res.target > 0 ? Math.min(1, res.currentAtTarget / res.target) : 0
  const groups = ['aplicacoes', 'receber', 'shared', 'bens'].filter((g) => assets.some((a) => a.group === g))

  return (
    <div className="space-y-4">
      <Results res={res} investedNow={investedNow} incoming={incomingNominal} months={s.months} progress={progress} />

      <SaudeFinanceira netWorth={netWorth} liquid={liquid} expense={expense} progress={progress} />

      {/* Despesa */}
      <Card title="Despesa mensal">
        <div className="space-y-2 text-sm">
          <ExpenseLine
            label="Gastos do Mês (aba Acerto)"
            detail={
              used.length > 0
                ? `média de ${used.length} ${used.length === 1 ? 'mês fechado' : 'meses fechados'}, ${used[0].label} a ${used[used.length - 1].label}${s.share !== 100 ? ` · ${pct(s.share, 0)} de ${formatBRL(avgHousehold)}` : ''}`
                : 'nenhum mês fechado'
            }
            value={avgMine}
          />
          <ExpenseLine
            label="Assinaturas"
            detail={`${subscriptionsCount} ativas, pelo custo mensal (anual ÷ 12)`}
            value={subscriptionsMonthly}
            checked={s.withSubscriptions}
            onToggle={(v) => update({ withSubscriptions: v })}
          />
          <ExpenseLine
            label="Compras"
            detail={
              purchases.months.length > 0
                ? `média das parcelas de ${purchases.months.length} ${purchases.months.length === 1 ? 'mês fechado' : 'meses fechados'}`
                : 'nenhuma parcela em meses fechados'
            }
            value={purchases.average}
            checked={s.withPurchases}
            onToggle={(v) => update({ withPurchases: v })}
          />
          <p className="text-xs text-slate-500">
            O mês corrente fica fora das médias porque ainda está sendo lançado.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <Field label="Meses na média">
            <select
              value={s.window}
              onChange={(e) => update({ window: Number(e.target.value) })}
              className={inputCls}
            >
              {[3, 6, 12, 24].map((n) => (
                <option key={n} value={n}>
                  Últimos {n}
                </option>
              ))}
              <option value={0}>Todos</option>
            </select>
          </Field>
          <Field label="Sua parte dos Gastos (%)">
            <NumberInput value={s.share} step={5} onChange={(v) => update({ share: v })} />
          </Field>
          <Field label="Ou digite um valor (R$)">
            <input
              inputMode="decimal"
              placeholder="usar a média"
              value={s.manualExpense}
              onChange={(e) => update({ manualExpense: e.target.value })}
              className={inputCls}
            />
          </Field>
        </div>
        <div className="flex items-baseline justify-between text-sm border-t border-slate-700/50 pt-3">
          <span className="text-slate-400">
            {manual !== null ? 'Valor digitado' : 'Despesa mensal usada'}
          </span>
          <span className="text-lg font-bold text-white tabular-nums">{formatBRL(expense)}</span>
        </div>
      </Card>

      {/* Premissas */}
      <Card title="Premissas">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Field label="Rendimento (% ao mês)">
            <NumberInput value={s.monthlyReturn} step={0.05} onChange={(v) => update({ monthlyReturn: v })} />
          </Field>
          <Field label="Inflação (% ao ano)">
            <NumberInput value={s.inflation} step={0.1} onChange={(v) => update({ inflation: v })} />
          </Field>
          <Field label="Ganho real extra (% ao ano)">
            <NumberInput value={s.extraReal} step={0.5} onChange={(v) => update({ extraReal: v })} />
          </Field>
          <Field label="Prazo (meses)">
            <NumberInput value={s.months} step={1} onChange={(v) => update({ months: Math.max(1, Math.round(v)) })} />
          </Field>
        </div>
        <ul className="text-xs text-slate-400 space-y-1 list-disc pl-4">
          <li>
            {pct(s.monthlyReturn)} ao mês = {pct(res.annualReturn)} ao ano, ou {pct(res.realReturn)} acima da inflação.
          </li>
          <li>
            Todo mês {pct(res.reinvestMonthly, 3)} do patrimônio fica aplicado para ele crescer com a inflação
            {s.extraReal > 0 ? ` e mais ${pct(s.extraReal, 1)} ao ano` : ''}; os outros {pct(res.withdrawMonthly, 3)}{' '}
            pagam as despesas.
          </li>
          <li>
            Inflação padrão: média composta do IPCA (IBGE) de {IPCA_ANUAL[0].year} a {IPCA_ANUAL[IPCA_ANUAL.length - 1].year}:{' '}
            {IPCA_ANUAL.map((y) => `${y.year} ${pct(y.pct)}`).join(' · ')} = {pct(IPCA_MEDIA)} ao ano.
          </li>
          <li>As despesas sobem com essa inflação até o fim do prazo; o aporte é o mesmo valor todo mês.</li>
        </ul>
        <button
          type="button"
          onClick={() => update({ ...DEFAULTS, included: s.included })}
          className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200"
        >
          <RotateCcw size={12} /> Voltar às premissas padrão
        </button>
      </Card>

      {/* Duas leituras */}
      <Card title="Quanto ganhar acima da inflação">
        <p className="text-xs text-slate-400">
          Com as premissas acima, três metas de ganho acima da inflação. Toque numa para usar, ou mude o ganho real extra.
        </p>
        <div className="divide-y divide-slate-700/50">
          {readings.map((rd) => (
            <button
              key={rd.extra}
              type="button"
              onClick={() => update({ extraReal: rd.extra })}
              className={cn(
                'w-full text-left py-2.5 flex items-center justify-between gap-3 text-sm',
                s.extraReal === rd.extra ? 'text-white' : 'text-slate-400 hover:text-slate-200'
              )}
            >
              <span>
                {s.extraReal === rd.extra ? '● ' : '○ '}
                {rd.label}
              </span>
              <span className="text-right tabular-nums">
                {brl(rd.r.target)}
                <span className="block text-xs text-slate-500">
                  aporte {brl(rd.r.monthlyContribution)}/mês
                </span>
              </span>
            </button>
          ))}
        </div>
      </Card>

      {/* O que conta */}
      <Card title="O que conta como já investido">
        <p className="text-xs text-slate-400">
          Marque o que pode virar renda. Os valores vêm da aba Patrimônio. O que já está aplicado rende{' '}
          {pct(s.monthlyReturn)} ao mês desde hoje; a venda da casa rende a partir de cada parcela recebida.
        </p>
        {groups.map((g) => (
          <div key={g} className="space-y-1">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide pt-1">{GROUP_TITLE[g] ?? g}</p>
            {assets
              .filter((a) => a.group === g)
              .map((a) => (
                <label key={a.key} className="flex items-center justify-between gap-3 text-sm py-1 cursor-pointer">
                  <span className="flex items-center gap-2 text-slate-300">
                    <input
                      type="checkbox"
                      checked={isIncluded(a)}
                      onChange={(e) => update({ included: { ...s.included, [a.key]: e.target.checked } })}
                      className="accent-blue-500"
                    />
                    <span>
                      {a.name}
                      {scheduleFor(a.name, a.group) && (
                        <span className="block text-xs text-slate-500">
                          entra em parcelas e rende a partir de cada uma
                          {(() => {
                            const fv = inflowsFutureValue(scheduleFor(a.name, a.group)!, todayISO, s.months, s.monthlyReturn)
                            return fv.pending.length
                              ? ` · faltam ${fv.pending.filter((f) => f.amount > 0).length} entradas, ${formatBRL(fv.nominal)} líquido`
                              : ' · nenhuma entrada pendente no prazo'
                          })()}
                        </span>
                      )}
                    </span>
                  </span>
                  <span className={cn('tabular-nums', isIncluded(a) ? 'text-slate-200' : 'text-slate-500')}>
                    {formatBRL(a.value)}
                  </span>
                </label>
              ))}
          </div>
        ))}
        <div className="flex items-baseline justify-between text-sm border-t border-slate-700/50 pt-3">
          <span className="text-slate-400">Total marcado (aplicado + a receber no prazo)</span>
          <span className="text-lg font-bold text-white tabular-nums">{formatBRL(current)}</span>
        </div>
      </Card>
    </div>
  )
}

function Results({
  res,
  investedNow,
  incoming,
  months,
  progress,
}: {
  res: FireResult
  investedNow: number
  incoming: number
  months: number
  progress: number
}) {
  if (!res.feasible) {
    return (
      <div className="rounded-xl bg-red-950/40 border border-red-800 p-4 text-sm text-red-200">
        Com essas premissas o rendimento não chega a repor a inflação e o ganho extra, então nenhum valor investido
        paga as despesas para sempre. Aumente o rendimento ou diminua o ganho real extra.
      </div>
    )
  }
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Stat label={`Precisa ter em ${months} meses`} value={formatBRL(res.target)} tone="text-white">
          {formatBRL(res.targetToday)} em valores de hoje · despesa de {formatBRL(res.expenseAtTarget)}/mês na época
        </Stat>
        <Stat label="Já tem aplicado" value={formatBRL(investedNow)} tone="text-emerald-400">
          {incoming > 0 ? `+ ${formatBRL(incoming)} a receber · ` : ''}vira {formatBRL(res.currentAtTarget)} em {months}{' '}
          meses só rendendo
        </Stat>
        <Stat label="Investir por mês" value={formatBRL(res.monthlyContribution)} tone="text-blue-400">
          {res.monthlyContribution > 0
            ? `${formatBRL(res.totalContributed)} no total em ${months} meses`
            : 'o que você já tem chega lá sozinho'}
        </Stat>
      </div>
      <div className="rounded-xl bg-slate-800 border border-slate-700 p-4 space-y-2">
        <div className="flex justify-between text-xs text-slate-400">
          <span>Parte da meta coberta pelo que já tem</span>
          <span className="tabular-nums">{Math.round(progress * 100)}%</span>
        </div>
        <div className="h-2.5 rounded-full bg-slate-700 overflow-hidden">
          <div className="h-full bg-emerald-500" style={{ width: `${progress * 100}%` }} />
        </div>
      </div>
    </div>
  )
}

const inputCls =
  'w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white tabular-nums focus:outline-none focus:border-blue-500'

function ExpenseLine({
  label,
  detail,
  value,
  checked,
  onToggle,
}: {
  label: string
  detail: string
  value: number
  checked?: boolean
  onToggle?: (v: boolean) => void
}) {
  const on = checked ?? true
  return (
    <label className={cn('flex items-start justify-between gap-3', onToggle && 'cursor-pointer')}>
      <span className="flex items-start gap-2">
        {onToggle && (
          <input
            type="checkbox"
            checked={on}
            onChange={(e) => onToggle(e.target.checked)}
            className="accent-blue-500 mt-1"
          />
        )}
        <span>
          <span className="text-slate-300">{label}</span>
          <span className="block text-xs text-slate-500">{detail}</span>
        </span>
      </span>
      <span className={cn('tabular-nums', on ? 'text-slate-200' : 'text-slate-500 line-through')}>
        {formatBRL(value)}
      </span>
    </label>
  )
}

function NumberInput({ value, step, onChange }: { value: number; step: number; onChange: (v: number) => void }) {
  return (
    <input
      type="number"
      inputMode="decimal"
      step={step}
      value={Number.isFinite(value) ? value : 0}
      onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))}
      className={inputCls}
    />
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-slate-400 mb-1.5 block">{label}</span>
      {children}
    </label>
  )
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl bg-slate-800 border border-slate-700 p-4 space-y-3">
      <p className="text-xs font-medium text-slate-400 uppercase tracking-wide">{title}</p>
      {children}
    </div>
  )
}

function Stat({ label, value, tone, children }: { label: string; value: string; tone: string; children: ReactNode }) {
  return (
    <div className="rounded-xl bg-slate-800 border border-slate-700 p-4">
      <p className="text-xs font-medium text-slate-400 uppercase tracking-wide mb-2">{label}</p>
      <p className={cn('text-2xl font-bold tabular-nums', tone)}>{value}</p>
      <p className="text-xs text-slate-500 mt-1">{children}</p>
    </div>
  )
}
