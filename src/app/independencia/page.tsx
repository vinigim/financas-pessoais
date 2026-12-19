import { getAllMonthBlocks } from '@/lib/data'
import { listNetWorthItems, listSharedInvestments } from '@/lib/patrimonio'
import { itemShare, netWorthTotals } from '@/lib/patrimonio-shared'
import { monthIndex } from '@/lib/independencia-shared'
import { listSubscriptions } from '@/lib/subscriptions'
import { listPurchases } from '@/lib/purchases'
import { monthlyCost } from '@/lib/subscription-shared'
import { entriesByMonth, sumEntries } from '@/lib/purchase-shared'
import { IndependenciaView, type InvestableAsset } from '@/components/IndependenciaView'

export const dynamic = 'force-dynamic'

export default async function IndependenciaPage() {
  const [blocks, items, shared, subscriptions, purchases] = await Promise.all([
    getAllMonthBlocks(),
    listNetWorthItems(),
    listSharedInvestments(),
    listSubscriptions(),
    listPurchases(),
  ])

  // Assinaturas ativas, pelo custo mensal (anual / 12 etc.).
  const active = subscriptions.filter((x) => x.active)
  const subscriptionsMonthly = active.reduce((sum, x) => sum + monthlyCost(x), 0)

  // Compras pelas parcelas que caem em cada mês.
  const purchaseMonths = Array.from(entriesByMonth(purchases).entries()).map(([key, entries]) => ({
    key,
    total: sumEntries(entries),
  }))

  const months = blocks.map((b) => ({ label: b.monthLabel, total: b.totalDescontos, index: monthIndex(b.monthLabel) }))

  // Mês corrente no fuso de São Paulo: ele ainda está sendo lançado e fica fora da média.
  const todayISO = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
  const [y, m] = todayISO.split('-').map(Number)
  const currentIndex = y * 12 + (m - 1)

  const assets: InvestableAsset[] = [
    ...items
      .filter((i) => i.group !== 'dividas')
      .map((i) => ({ key: `item-${i.id}`, name: i.name, group: i.group as string, value: itemShare(i) })),
    ...shared.map((s) => ({ key: `shared-${s.slug}`, name: `${s.name} (sua parte)`, group: 'shared', value: s.net })),
  ]

  // Saúde financeira: patrimônio líquido (como na aba Patrimônio) e dinheiro que dá
  // para usar já (aplicações sem FGTS e previdência).
  const netWorth = netWorthTotals(items, shared).net
  const liquid = items
    .filter((i) => i.group === 'aplicacoes' && !/fgts|previd/i.test(i.name))
    .reduce((sum, i) => sum + itemShare(i), 0)

  return (
    <main className="max-w-3xl mx-auto px-4 py-8 space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-white">Independência financeira</h1>
        <p className="text-sm text-slate-400 mt-1">
          Quanto você precisa ter aplicado para o rendimento pagar as despesas e ainda repor a inflação.
        </p>
      </div>
      <IndependenciaView
        months={months}
        currentIndex={currentIndex}
        todayISO={todayISO}
        assets={assets}
        subscriptionsMonthly={subscriptionsMonthly}
        subscriptionsCount={active.length}
        purchaseMonths={purchaseMonths}
        netWorth={netWorth}
        liquid={liquid}
      />
    </main>
  )
}
