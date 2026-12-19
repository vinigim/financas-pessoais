'use client'

import { CalendarClock, TriangleAlert } from 'lucide-react'
import {
  PEOPLE,
  PERSON_LABEL,
  investmentSplit,
  monthLabelOf,
  type Financing,
  type FinancingExpense,
  type Installment,
  type Person,
} from '@/lib/financing-shared'
import { formatBRL, cn } from '@/lib/utils'
import { InstallmentRow } from './FinancingView'

interface Props {
  financing: Financing
  installments: Installment[]
  expenses: FinancingExpense[] // pagamentos já feitos antes das parcelas
  today: string
}

const PERSON_COLOR: Record<Person, string> = { vi: 'bg-blue-500', gabi: 'bg-fuchsia-500' }
const PERSON_TEXT: Record<Person, string> = { vi: 'text-blue-400', gabi: 'text-fuchsia-400' }

export function TerrenoView({ financing, installments, expenses, today }: Props) {
  const split = investmentSplit(installments, expenses)
  const paidTotal = split.paid.vi + split.paid.gabi
  const openList = installments.filter((i) => !i.paid)
  const openTotal = openList.reduce((s, i) => s + i.amount, 0)
  const pct = split.total > 0 ? (paidTotal / split.total) * 100 : 0
  const paidCount = installments.length - openList.length

  // A data guardada é o último dia do mês: só fica em atraso depois que o mês acaba.
  const overdue = openList.filter((i) => i.dueDate < today)
  const next = openList.find((i) => i.dueDate >= today) ?? null
  const amounts = [...new Set(installments.map((i) => i.amount))]
  const first = installments[0]
  const last = installments.at(-1)

  return (
    <div className="space-y-4">
      {/* Valor total e metade de cada um */}
      <div className="rounded-xl bg-slate-800 border border-slate-700 p-4 space-y-1">
        <p className="text-xs font-medium text-slate-400 uppercase tracking-wide">Valor do terreno</p>
        <p className="text-2xl font-bold text-white tabular-nums">{formatBRL(split.total)}</p>
        <p className="text-xs text-slate-500">
          Metade de cada um: <span className="text-slate-300 tabular-nums">{formatBRL(split.share)}</span>
        </p>
      </div>

      {/* Pago x falta */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-slate-800 border border-slate-700 p-4">
          <p className="text-xs font-medium text-slate-400 uppercase tracking-wide mb-2">Já pago</p>
          <p className="text-2xl font-bold text-emerald-400 tabular-nums">{formatBRL(paidTotal)}</p>
          <p className="text-xs text-slate-500 mt-1">
            {expenses.length} {expenses.length === 1 ? 'pagamento' : 'pagamentos'} + {paidCount} de {installments.length} parcelas
          </p>
        </div>
        <div className="rounded-xl bg-slate-800 border border-slate-700 p-4">
          <p className="text-xs font-medium text-slate-400 uppercase tracking-wide mb-2">Falta quitar</p>
          <p className="text-2xl font-bold text-amber-400 tabular-nums">{formatBRL(openTotal)}</p>
          <p className="text-xs text-slate-500 mt-1">
            {openList.length} {openList.length === 1 ? 'parcela' : 'parcelas'}
            {openList.length > 0 && last ? ` · até ${monthLabelOf(last.dueDate)}` : ''}
          </p>
        </div>
      </div>

      <div className="rounded-xl bg-slate-800 border border-slate-700 p-4 space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span className="uppercase tracking-wide font-medium">
            {installments.length} parcelas de{' '}
            {amounts.length === 1 ? formatBRL(amounts[0]) : amounts.map(formatBRL).join(' / ')}
            {first && last ? ` · ${monthLabelOf(first.dueDate)} a ${monthLabelOf(last.dueDate)}` : ''}
          </span>
          <span className="tabular-nums">{Math.round(pct)}% quitado</span>
        </div>
        <div className="h-2.5 rounded-full bg-slate-700 overflow-hidden">
          <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
        </div>
      </div>

      {/* Quanto cada um já pôs */}
      <div className="grid grid-cols-2 gap-3">
        {PEOPLE.map((p) => {
          const pctPerson = split.share > 0 ? Math.min(100, (split.paid[p] / split.share) * 100) : 0
          return (
            <div key={p} className="rounded-xl bg-slate-800 border border-slate-700 p-4 space-y-2">
              <p className="text-xs font-medium text-slate-400 uppercase tracking-wide">{PERSON_LABEL[p]} já desembolsou</p>
              <p className={cn('text-xl sm:text-2xl font-bold tabular-nums', PERSON_TEXT[p])}>{formatBRL(split.paid[p])}</p>
              <div className="h-1.5 rounded-full bg-slate-700 overflow-hidden">
                <div className={cn('h-full', PERSON_COLOR[p])} style={{ width: `${pctPerson}%` }} />
              </div>
              <p className="text-xs text-slate-500">
                {split.remaining[p] > 0
                  ? `faltam ${formatBRL(split.remaining[p])} para a metade`
                  : 'já completou a metade'}
              </p>
            </div>
          )
        })}
      </div>

      {Math.abs(split.gap) >= 0.01 && (
        <p className="text-sm text-slate-400 px-1">
          Até agora {split.gap > 0 ? 'o Vi' : 'a Gabi'} pagou {formatBRL(Math.abs(split.gap))} a mais. Para ficar meio a meio
          hoje, {split.gap > 0 ? 'a Gabi' : 'o Vi'} acertaria{' '}
          <span className="text-slate-200 tabular-nums">{formatBRL(Math.abs(split.gap) / 2)}</span>.
        </p>
      )}

      {/* Como fechar meio a meio com as parcelas que faltam */}
      {openList.length > 0 && (
        <div className="rounded-xl bg-slate-800 border border-slate-700 p-4 space-y-2">
          <p className="text-xs font-medium text-slate-400 uppercase tracking-wide">Para terminar meio a meio</p>
          <div className="space-y-1">
            {PEOPLE.map((p) => (
              <div key={p} className="flex items-center justify-between text-sm">
                <span className={PERSON_TEXT[p]}>{PERSON_LABEL[p]}</span>
                <span className="text-slate-200 tabular-nums">
                  {formatBRL(split.remaining[p])}
                  <span className="text-xs text-slate-500">
                    {' '}· {formatBRL(split.remaining[p] / openList.length)} por mês
                  </span>
                </span>
              </div>
            ))}
          </div>
          {Math.abs(split.gap) >= 0.01 && (
          <p className="text-xs text-slate-500">
            Se cada um pagar metade de cada parcela ({formatBRL(openTotal / openList.length / 2)} por mês), a diferença de hoje
            continua e o acerto acima resolve.
          </p>
          )}
        </div>
      )}

      {overdue.length > 0 && (
        <div className="rounded-xl bg-red-500/5 border border-red-500/30 p-4 space-y-1">
          <p className="flex items-center gap-2 text-xs font-medium text-red-300 uppercase tracking-wide">
            <TriangleAlert size={13} /> Em aberto de meses passados
          </p>
          <p className="text-sm text-slate-200">
            {overdue.map((i) => monthLabelOf(i.dueDate)).join(', ')}:{' '}
            {formatBRL(overdue.reduce((s, i) => s + i.amount, 0))}
          </p>
        </div>
      )}

      {next && (
        <div className="rounded-xl bg-amber-500/5 border border-amber-500/20 p-4 space-y-1">
          <p className="flex items-center gap-2 text-xs font-medium text-amber-300 uppercase tracking-wide">
            <CalendarClock size={13} /> Próxima parcela
          </p>
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-200">{monthLabelOf(next.dueDate)}</span>
            <span className="tabular-nums text-slate-100 font-semibold">{formatBRL(next.amount)}</span>
          </div>
        </div>
      )}

      {openList.length === 0 && (
        <div className="rounded-xl bg-emerald-500/5 border border-emerald-500/30 p-4 text-sm text-emerald-300">
          Terreno quitado.
        </div>
      )}

      {/* Pagamentos já feitos */}
      {expenses.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wide mb-2">Pagamentos já feitos</h2>
          <div className="rounded-xl bg-slate-800 border border-slate-700 divide-y divide-slate-700/50 overflow-hidden">
            {expenses.map((e) => (
              <div key={e.id} className="flex items-center gap-3 px-4 py-2.5">
                <span className={cn('w-1.5 self-stretch rounded-full shrink-0', PERSON_COLOR[e.paidBy])} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-slate-100 truncate">{e.description}</p>
                  <p className="text-xs text-slate-500">pago por {PERSON_LABEL[e.paidBy]}</p>
                </div>
                <span className="text-sm tabular-nums text-slate-100 shrink-0">{formatBRL(e.amount)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Parcelas por mês */}
      <div>
        <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wide mb-2">Parcelas</h2>
        <div className="rounded-xl bg-slate-800 border border-slate-700 divide-y divide-slate-700/50 overflow-hidden px-4 py-1.5">
          {installments.map((i) => (
            <InstallmentRow
              key={i.id}
              inst={i}
              financing={financing}
              today={today}
              label={`Parcela de ${monthLabelOf(i.dueDate)}`}
              monthOnly
            />
          ))}
        </div>
      </div>
    </div>
  )
}
