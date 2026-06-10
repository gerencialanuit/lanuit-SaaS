import Link from 'next/link'
import { supabase } from '@/lib/supabase'

export const revalidate = 30

export default async function BodegaHubPage() {
  // Últimos 6 movimientos
  const { data: movs } = await supabase
    .from('movimientos')
    .select('id_evento, fecha, tipo_movimiento, referencia, cantidad')
    .order('fecha', { ascending: false })
    .limit(6)

  // Alertas de stock bajo
  const { data: alertas } = await supabase
    .from('inventario_resumen')
    .select('referencia, cantidad_disponible')
    .lt('cantidad_disponible', 5)
    .gt('cantidad_disponible', -1)
    .limit(5)

  const hoy = new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="flex flex-col min-h-screen max-w-lg mx-auto">

      {/* ── Header ── */}
      <div className="px-5 pt-safe-top pt-8 pb-5 bg-black border-b border-zinc-900">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-zinc-900 border-2 border-amber-500 rounded-lg flex items-center justify-center font-black text-amber-500 text-xs">LX</div>
              <p className="font-black text-white text-lg tracking-tight">Lunix Bodega</p>
            </div>
            <p className="text-zinc-500 text-xs mt-0.5 capitalize">{hoy}</p>
          </div>
          <Link href="/" className="text-[10px] text-zinc-600 hover:text-zinc-400 border border-zinc-800 px-2 py-1 rounded-lg">
            ← Sistema
          </Link>
        </div>
      </div>

      {/* ── Contenido ── */}
      <div className="flex-1 px-4 py-5 space-y-5">

        {/* Alertas */}
        {(alertas ?? []).length > 0 && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-2xl p-4">
            <p className="text-red-400 text-xs font-bold mb-2">⚠ Stock crítico</p>
            <div className="space-y-1">
              {(alertas ?? []).map((a: any) => (
                <div key={a.referencia} className="flex items-center justify-between">
                  <span className="font-mono text-xs text-zinc-300">{a.referencia}</span>
                  <span className="font-mono text-xs text-red-400 font-bold">{Number(a.cantidad_disponible).toLocaleString('es-CO')} uds</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Acciones rápidas */}
        <div>
          <p className="text-[10px] text-zinc-500 uppercase tracking-widest mb-3">Acciones rápidas</p>
          <div className="grid grid-cols-2 gap-3">
            <Link href="/bodega/stock"
              className="bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-2xl p-5 flex flex-col items-center gap-3 transition-colors active:scale-95">
              <span className="text-3xl">🔍</span>
              <div className="text-center">
                <p className="text-sm font-bold text-white">Consultar stock</p>
                <p className="text-[10px] text-zinc-500 mt-0.5">Buscar por referencia o escanear</p>
              </div>
            </Link>
            <Link href="/bodega/movimiento"
              className="bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-2xl p-5 flex flex-col items-center gap-3 transition-colors active:scale-95">
              <span className="text-3xl">📦</span>
              <div className="text-center">
                <p className="text-sm font-bold text-white">Movimiento rápido</p>
                <p className="text-[10px] text-zinc-500 mt-0.5">Entrada o salida de mercancía</p>
              </div>
            </Link>
            <Link href="/inventario/conteos"
              className="bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-2xl p-5 flex flex-col items-center gap-3 transition-colors active:scale-95">
              <span className="text-3xl">🔢</span>
              <div className="text-center">
                <p className="text-sm font-bold text-white">Conteo físico</p>
                <p className="text-[10px] text-zinc-500 mt-0.5">Iniciar o continuar conteo</p>
              </div>
            </Link>
            <Link href="/inventario/lotes"
              className="bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-2xl p-5 flex flex-col items-center gap-3 transition-colors active:scale-95">
              <span className="text-3xl">🏷️</span>
              <div className="text-center">
                <p className="text-sm font-bold text-white">Gestión de lotes</p>
                <p className="text-[10px] text-zinc-500 mt-0.5">Ver lotes y vencimientos</p>
              </div>
            </Link>
          </div>
        </div>

        {/* Últimos movimientos */}
        <div>
          <p className="text-[10px] text-zinc-500 uppercase tracking-widest mb-3">Últimos movimientos</p>
          {(movs ?? []).length === 0 ? (
            <p className="text-zinc-600 text-xs text-center py-4">Sin movimientos recientes</p>
          ) : (
            <div className="space-y-2">
              {(movs ?? []).map((m: any) => (
                <div key={m.id_evento} className="bg-zinc-900 rounded-xl px-4 py-3 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${
                      m.tipo_movimiento === 'ENTRADA' ? 'bg-green-400' :
                      m.tipo_movimiento === 'SALIDA'  ? 'bg-red-400'   : 'bg-amber-400'
                    }`} />
                    <div>
                      <p className="font-mono text-sm text-white font-semibold">{m.referencia}</p>
                      <p className="text-[10px] text-zinc-500">{m.fecha} · {m.tipo_movimiento}</p>
                    </div>
                  </div>
                  <span className={`font-mono text-sm font-bold tabular-nums ${
                    m.tipo_movimiento === 'ENTRADA' ? 'text-green-400' :
                    m.tipo_movimiento === 'SALIDA'  ? 'text-red-400'   : 'text-amber-400'
                  }`}>
                    {m.tipo_movimiento === 'ENTRADA' ? '+' : m.tipo_movimiento === 'SALIDA' ? '−' : '↔'}
                    {Number(m.cantidad).toLocaleString('es-CO')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>

      {/* ── Bottom nav ── */}
      <div className="border-t border-zinc-900 bg-black px-4 py-3 pb-safe-bottom">
        <div className="grid grid-cols-4 gap-1">
          {[
            { href: '/bodega',           icon: '🏠', label: 'Inicio' },
            { href: '/bodega/stock',     icon: '🔍', label: 'Stock' },
            { href: '/bodega/movimiento',icon: '📦', label: 'Mover' },
            { href: '/inventario',       icon: '📊', label: 'Sistema' },
          ].map(item => (
            <Link key={item.href} href={item.href}
              className="flex flex-col items-center gap-1 py-2 rounded-xl hover:bg-zinc-900 transition-colors active:scale-95">
              <span className="text-xl">{item.icon}</span>
              <span className="text-[9px] text-zinc-500">{item.label}</span>
            </Link>
          ))}
        </div>
      </div>

    </div>
  )
}
