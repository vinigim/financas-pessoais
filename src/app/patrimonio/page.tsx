import { listNetWorthItems, listSharedInvestments } from '@/lib/patrimonio'
import { PatrimonioView } from '@/components/PatrimonioView'

export const dynamic = 'force-dynamic'

export default async function PatrimonioPage() {
  const [items, shared] = await Promise.all([listNetWorthItems(), listSharedInvestments()])
  return (
    <main className="max-w-3xl mx-auto px-4 py-8 space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-white">Patrimônio</h1>
        <p className="text-sm text-slate-400 mt-1">
          Tudo o que é seu, menos o que você deve. Valores pelo custo, sem depreciação nem valorização.
        </p>
      </div>
      <PatrimonioView items={items} shared={shared} />
    </main>
  )
}
