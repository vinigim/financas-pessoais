'use client'

import { useEffect, useState, type ReactNode } from 'react'
import {
  INCOME_PER_CAPITA_2025,
  WEALTH_PERCENTILES,
  ageBand,
  aheadText,
  percentileOf,
  scalePoints,
} from '@/lib/saude-shared'
import { formatBRL, cn } from '@/lib/utils'

interface Props {
  /** Patrimônio líquido da aba Patrimônio (só a sua parte). */
  netWorth: number
  /** Dinheiro que dá para usar já: conta, espécie, investimentos (sem FGTS e previdência). */
  liquid: number
  /** Despesa mensal usada no cálculo da independência. */
  expense: number
  /** Parte da meta de independência coberta pelo que já tem (0 a 1). */
  progress: number
}

interface Inputs {
  age: number
  income: string // sua renda mensal bruta
  otherIncome: string // outras rendas da casa
  people: number
}

const DEFAULTS: Inputs = { age: 35, income: '', otherIncome: '', people: 3 }
// Fica só neste navegador, como as outras premissas da aba.
const STORAGE_KEY = 'saude-financeira-v1'

function parseNum(s: string): number {
  const n = Number(s.replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}

function pctText(p: number) {
  return `${Math.round(p)}%`
}

type Tone = 'good' | 'ok' | 'bad'
const TONE: Record<Tone, string> = { good: 'text-emerald-400', ok: 'text-amber-300', bad: 'text-red-400' }

export function SaudeFinanceira({ netWorth, liquid, expense, progress }: Props) {
  const [s, setS] = useState<Inputs>(DEFAULTS)

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) setS({ ...DEFAULTS, ...JSON.parse(raw) })
    } catch {}
  }, [])

  function update(patch: Partial<Inputs>) {
    setS((prev) => {
      const next = { ...prev, ...patch }
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      } catch {}
      return next
    })
  }

  // Patrimônio: todos os adultos e ajustado à faixa de idade.
  const band = ageBand(s.age)
  const wealthAll = percentileOf(netWorth, WEALTH_PERCENTILES)
  const wealthAge = band ? percentileOf(netWorth, scalePoints(WEALTH_PERCENTILES, band.factor)) : null

  // Renda: por pessoa da casa, como o IBGE mede.
  const income = parseNum(s.income) + parseNum(s.otherIncome)
  const perCapita = s.people > 0 ? income / s.people : 0
  const incomeP = income > 0 ? percentileOf(perCapita, INCOME_PER_CAPITA_2025) : null

  // Reserva e taxa de poupança.
  const reserveMonths = expense > 0 ? liquid / expense : 0
  const savingRate = income > 0 ? 1 - expense / income : null

  const checks: { label: string; value: string; note: string; tone: Tone }[] = [
    {
      label: 'Reserva de emergência',
      value: `${reserveMonths.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} meses`,
      note: `${formatBRL(liquid)} em conta, espécie e investimentos. O comum é ter de 6 a 12 meses de despesa.`,
      tone: reserveMonths >= 6 ? 'good' : reserveMonths >= 3 ? 'ok' : 'bad',
    },
    {
      label: 'Caminho da independência',
      value: pctText(progress * 100),
      note: 'da meta coberta pelo que você já tem, no prazo e nas premissas acima.',
      tone: progress >= 0.5 ? 'good' : progress >= 0.2 ? 'ok' : 'bad',
    },
  ]
  if (savingRate !== null) {
    checks.push({
      label: 'Quanto sobra da renda',
      value: pctText(savingRate * 100),
      note: `Renda de ${formatBRL(income)} menos despesa de ${formatBRL(expense)}, antes de impostos se a renda for bruta.`,
      tone: savingRate >= 0.3 ? 'good' : savingRate >= 0.1 ? 'ok' : 'bad',
    })
  }

  return (
    <div className="rounded-xl bg-slate-800 border border-slate-700 p-4 space-y-4">
      <p className="text-xs font-medium text-slate-400 uppercase tracking-wide">Saúde financeira</p>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Field label="Idade">
          <input
            type="number"
            value={s.age}
            onChange={(e) => update({ age: Number(e.target.value) || 0 })}
            className={inputCls}
          />
        </Field>
        <Field label="Sua renda bruta (R$/mês)">
          <input
            inputMode="decimal"
            placeholder="ex: 20000"
            value={s.income}
            onChange={(e) => update({ income: e.target.value })}
            className={inputCls}
          />
        </Field>
        <Field label="Outras rendas da casa">
          <input
            inputMode="decimal"
            placeholder="0"
            value={s.otherIncome}
            onChange={(e) => update({ otherIncome: e.target.value })}
            className={inputCls}
          />
        </Field>
        <Field label="Pessoas na casa">
          <input
            type="number"
            value={s.people}
            onChange={(e) => update({ people: Math.max(1, Number(e.target.value) || 1) })}
            className={inputCls}
          />
        </Field>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Compare
          title="Patrimônio líquido"
          value={formatBRL(netWorth)}
          main={wealthAll ? `Melhor que ${pctText(wealthAll.p)} dos adultos` : 'Abaixo da metade dos adultos'}
          lines={[
            aheadText(wealthAll, 'mais da metade está à frente') + ' no Brasil todo',
            band
              ? `${aheadText(wealthAge, 'mais da metade está à frente')} entre quem tem ${band.label} (estimativa)`
              : 'sem ajuste para essa idade',
          ]}
        />
        <Compare
          title="Renda por pessoa da casa"
          value={income > 0 ? formatBRL(perCapita) : '—'}
          main={
            income <= 0
              ? 'Preencha sua renda acima'
              : incomeP
                ? `Melhor que ${pctText(incomeP.p)} dos brasileiros`
                : 'Abaixo dos 5% de menor renda'
          }
          lines={
            income > 0
              ? [
                  `${aheadText(incomeP, 'quase todos estão à frente')}`,
                  `${formatBRL(income)} ÷ ${s.people} ${s.people === 1 ? 'pessoa' : 'pessoas'}, como o IBGE mede`,
                ]
              : ['O IBGE compara a renda da casa dividida por quem mora nela.']
          }
        />
      </div>

      <div className="divide-y divide-slate-700/50">
        {checks.map((c) => (
          <div key={c.label} className="flex items-start justify-between gap-3 py-2.5">
            <div>
              <p className="text-sm text-slate-300">{c.label}</p>
              <p className="text-xs text-slate-500">{c.note}</p>
            </div>
            <p className={cn('text-lg font-bold tabular-nums shrink-0', TONE[c.tone])}>{c.value}</p>
          </div>
        ))}
      </div>

      <details className="text-xs text-slate-400">
        <summary className="cursor-pointer text-slate-300">De onde vêm as comparações</summary>
        <ul className="list-disc pl-4 space-y-1 mt-2">
          <li>
            Patrimônio: World Inequality Database (WID), estimativa de 2025 para adultos de 20 anos ou mais, com o
            patrimônio do casal dividido entre os dois. Metade dos adultos tem até {formatBRL(WEALTH_PERCENTILES[0][1])};
            os 10% do topo começam em {formatBRL(WEALTH_PERCENTILES[1][1])} e o 1% em{' '}
            {formatBRL(WEALTH_PERCENTILES[3][1])}. É modelo, não censo, e os limites vêm da página
            wealthpercentile.com, que publica os dados do WID.
          </li>
          <li>
            Ajuste pela idade (estimativa): na Receita Federal (Grandes Números do IRPF 2021, ano-calendário 2020), o
            patrimônio líquido médio de quem declara na faixa de {band?.label ?? 'idade'} é{' '}
            {band ? `${Math.round(band.factor * 100)}%` : '—'} do de todos os declarantes. Os limites do WID foram
            multiplicados por esse número. Não existe dado oficial de patrimônio por idade para toda a população.
          </li>
          <li>
            Renda: IBGE, PNAD Contínua, Rendimento de todas as fontes 2025 (publicado em maio de 2026), rendimento
            domiciliar per capita médio de cada faixa da população. Os 10% do topo têm média de R$ 9.117 por pessoa e o
            1% do topo, R$ 24.973. O IBGE não publica esse recorte por idade.
          </li>
          <li>
            Os valores do app são pelo custo, sem valorização. As percentagens são aproximadas, interpolando entre os
            pontos publicados.
          </li>
        </ul>
      </details>
    </div>
  )
}

const inputCls =
  'w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white tabular-nums focus:outline-none focus:border-blue-500'

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-slate-400 mb-1.5 block">{label}</span>
      {children}
    </label>
  )
}

function Compare({ title, value, main, lines }: { title: string; value: string; main: string; lines: string[] }) {
  return (
    <div className="rounded-lg bg-slate-900/60 border border-slate-700 p-3 space-y-1">
      <p className="text-xs text-slate-400">{title}</p>
      <p className="text-xl font-bold text-white tabular-nums">{value}</p>
      <p className="text-sm text-emerald-400">{main}</p>
      {lines.map((l) => (
        <p key={l} className="text-xs text-slate-500">
          {l}
        </p>
      ))}
    </div>
  )
}
