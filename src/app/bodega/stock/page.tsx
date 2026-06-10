import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import BodegaScanner from '@/components/BodegaScanner'

export const revalidate = 0

const fmtNum = (v: number) => v.toLocaleString('es-CO', { maximumFractionDigits: 2 })

export default async function BodegaStockPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string }>
}) {
  const sp  = await searchParams
  const ref = (sp.ref ?? '').trim().toUpperCase()

  let resultado: any = null
  let lotes: any[]   = []
  let kardex: any[]  = []

  if (ref) {
    // Stock del resumen
    const { data: inv } = await supabase
      .from('inventario_resumen')
      .select('referencia, cantidad_total, cantidad_disponible, cantidad_reservada')
      .eq('referencia', ref)
      .maybeSingle()

    // Info del producto
    const { data: prod } = await supabase
      .from('productos')
      .select('referencia, descripcion, marca, unidad_medida, stock_min, costo_promedio_cop')
      .eq('referencia', ref)
      .maybeSingle()

    if (inv || prod) {
      resultado = { ...prod, ...inv }
    }

    // Últimos 5 movimientos
    const { data: movs } = await supabase
      .from('movimientos')
      .select('id_evento, fecha, tipo_movimiento, cantidad, context')
      .eq('referencia', ref)
      .order('fecha', { ascending: false })
      .limit(5)
    kardex = movs ?? []

    // Lotes activos
    const { data: lotesData } = await supabase
      .from('lotes')
      .select('numero_lote, cantidad_actual, fecha_vencimiento, estado, ubicacion')
      .eq('referencia', ref)
      .eq('estado', 'Activo')
      .order('fecha_vencimiento', { ascending: true })
      .limit(10)
    lotes = lotesData ?? []
  }

  const stockTotal  = resultado ? Number(resultado.cantidad_total ?? 0) : 0
  const disponible  = resultado ? Number(resultado.cantidad_disponible ?? 0) : 0
  const bajo        = resultado?.stock_min && disponible <= Number(resultado.stock_min)

  return (
    <div className="flex flex-col min-h-screen max-w-lg mx-auto">

      {/* Header */}
      <div className="px-5 pt-8 pb-4 bg-black border-b border-zinc-900 flex items-center gap-3">
        <Link href="/bodega" className="text-zinc-500 hover:text-zinc-300 transition-colors">←</Link>
        <h1 className="text-base font-bold text-white">Consultar stock</h1>
      </div>

      <div className="flex-1 px-4 py-5 space-y-5">

        {/* Scanner + búsqueda */}
        <BodegaScanner initialRef={ref} />

        {/* Resultados */}
        {ref && !resultado && (
          <div className="bg-zinc-900 rounded-2xl p-8 text-center">
            <p className="text-4xl mb-2">❓</p>
            <p className="text-zinc-400 text-sm">Referencia <span className="font-mono text-amber-400">{ref}</span> no encontrada</p>
          </div>
        )}

        {resultado && (
          <div className="space-y-4">

            {/* Info del producto */}
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-xl font-black text-amber-400">{resultado.referencia}</p>
                  <p className="text-sm text-zinc-300 mt-0.5">{resultado.descripcion ?? '—'}</p>
                  {resultado.marca && <p className="text-xs text-zinc-500 mt-0.5">{resultado.marca}</p>}
                </div>
                <span className={`shrink-0 text-xs font-bold px-2.5 py-1 rounded-full border ${
                  bajo ? 'bg-red-500/20 border-red-500/30 text-red-400' : 'bg-green-500/20 border-green-500/30 text-green-400'
                }`}>
                  {bajo ? '⚠ Bajo mínimo' : '✓ OK'}
                </span>
              </div>

              {/* Stock */}
              <div className="grid grid-cols-3 gap-3 mt-4">
                <div className="bg-zinc-800 rounded-xl p-3 text-center">
                  <p className="text-lg font-black font-mono text-white">{fmtNum(stockTotal)}</p>
                  <p className="text-[10px] text-zinc-500 mt-0.5">Total</p>
                </div>
                <div className="bg-zinc-800 rounded-xl p-3 text-center">
                  <p className={`text-lg font-black font-mono ${disponible <= 0 ? 'text-red-400' : 'text-green-400'}`}>
                    {fmtNum(disponible)}
                  </p>
                  <p className="text-[10px] text-zinc-500 mt-0.5">Disponible</p>
                </div>
                <div className="bg-zinc-800 rounded-xl p-3 text-center">
                  <p className="text-lg font-black font-mono text-amber-400">
                    {fmtNum(stockTotal - disponible)}
                  </p>
                  <p className="text-[10px] text-zinc-500 mt-0.5">Reservado</p>
                </div>
              </div>

              {resultado.stock_min && (
                <div className="mt-3">
                  <div className="flex justify-between text-[10px] text-zinc-500 mb-1">
                    <span>Mínimo: {fmtNum(Number(resultado.stock_min))}</span>
                    <span>{Math.min(100, Math.round((disponible / Number(resultado.stock_min)) * 100))}% del mínimo</span>
                  </div>
                  <div className="h-1.5 bg-zinc-700 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${bajo ? 'bg-red-500' : 'bg-green-500'}`}
                      style={{ width: `${Math.min(100, Math.round((disponible / Number(resultado.stock_min)) * 100))}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Lotes */}
            {lotes.length > 0 && (
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
                <p className="text-xs font-semibold text-zinc-300 mb-3">Lotes activos ({lotes.length})</p>
                <div className="space-y-2">
                  {lotes.map((l: any) => {
                    const vence = l.fecha_vencimiento ? new Date(l.fecha_vencimiento) : null
                    const dias  = vence ? Math.floor((vence.getTime() - Date.now()) / (1000 * 60 * 60 * 24)) : null
                    return (
                      <div key={l.numero_lote} className="flex items-center justify-between bg-zinc-800 rounded-lg px-3 py-2">
                        <div>
                          <p className="font-mono text-xs text-amber-400 font-bold">{l.numero_lote}</p>
                          {l.ubicacion && <p className="text-[10px] text-zinc-500">{l.ubicacion}</p>}
                        </div>
                        <div className="text-right">
                          <p className="font-mono text-sm text-white font-bold">{fmtNum(Number(l.cantidad_actual))}</p>
                          {dias !== null && (
                            <p className={`text-[10px] ${dias < 0 ? 'text-red-400' : dias < 30 ? 'text-amber-400' : 'text-zinc-500'}`}>
                              {dias < 0 ? `Vencido ${Math.abs(dias)}d` : `Vence en ${dias}d`}
                            </p>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Últimos movimientos */}
            {kardex.length > 0 && (
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
                <p className="text-xs font-semibold text-zinc-300 mb-3">Últimos movimientos</p>
                <div className="space-y-2">
                  {kardex.map((m: any) => (
                    <div key={m.id_evento} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className={`w-1.5 h-1.5 rounded-full ${
                          m.tipo_movimiento === 'ENTRADA' ? 'bg-green-400' : 'bg-red-400'
                        }`} />
                        <div>
                          <p className="text-xs text-zinc-300">{m.tipo_movimiento}</p>
                          <p className="text-[10px] text-zinc-600">{m.fecha}</p>
                        </div>
                      </div>
                      <span className={`font-mono text-sm font-bold ${
                        m.tipo_movimiento === 'ENTRADA' ? 'text-green-400' : 'text-red-400'
                      }`}>
                        {m.tipo_movimiento === 'ENTRADA' ? '+' : '−'}{fmtNum(Number(m.cantidad))}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

          </div>
        )}

      </div>

      {/* Bottom nav */}
      <div className="border-t border-zinc-900 bg-black px-4 py-3">
        <div className="grid grid-cols-4 gap-1">
          {[
            { href: '/bodega',            icon: '🏠', label: 'Inicio' },
            { href: '/bodega/stock',      icon: '🔍', label: 'Stock' },
            { href: '/bodega/movimiento', icon: '📦', label: 'Mover' },
            { href: '/inventario',        icon: '📊', label: 'Sistema' },
          ].map(item => (
            <Link key={item.href} href={item.href}
              className="flex flex-col items-center gap-1 py-2 rounded-xl hover:bg-zinc-900 transition-colors">
              <span className="text-xl">{item.icon}</span>
              <span className="text-[9px] text-zinc-500">{item.label}</span>
            </Link>
          ))}
        </div>
      </div>

    </div>
  )
}
