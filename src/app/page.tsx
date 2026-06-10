import { supabase } from '@/lib/supabase'

export const revalidate = 30

async function getKpis() {
  const [productos, movimientos, reservas] = await Promise.all([
    supabase.from('productos').select('*', { count: 'exact', head: true }).eq('activo', true),
    supabase.from('movimientos').select('*', { count: 'exact', head: true }),
    supabase.from('reservas').select('*', { count: 'exact', head: true }).eq('estado', 'ACTIVA'),
  ])
  return {
    productos:   productos.count   ?? 0,
    movimientos: movimientos.count ?? 0,
    reservas:    reservas.count    ?? 0,
  }
}

async function getMovimientosRecientes() {
  const { data } = await supabase
    .from('movimientos')
    .select('id_evento, fecha, tipo_movimiento, referencia, cantidad, ubicacion_origen, ubicacion_destino')
    .order('created_at', { ascending: false })
    .limit(8)
  return data ?? []
}

async function getProductosMuestra() {
  const { data } = await supabase
    .from('productos')
    .select('referencia, descripcion, linea, stock_min, activo')
    .eq('activo', true)
    .limit(5)
  return data ?? []
}

export default async function Dashboard() {
  const [kpis, movimientos, productosMuestra] = await Promise.all([
    getKpis(),
    getMovimientosRecientes(),
    getProductosMuestra(),
  ])

  const kpiCards = [
    { label: 'Productos activos', value: kpis.productos,   color: 'border-amber-500'  },
    { label: 'Movimientos total', value: kpis.movimientos, color: 'border-blue-500'   },
    { label: 'Reservas activas',  value: kpis.reservas,    color: 'border-yellow-500' },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white">Dashboard</h1>
        <p className="text-zinc-400 text-sm">Resumen operativo del sistema</p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-3 gap-4">
        {kpiCards.map(k => (
          <div key={k.label} className={`bg-zinc-950 border-t-2 ${k.color} rounded-xl p-5`}>
            <p className="text-4xl font-bold text-white">{k.value.toLocaleString()}</p>
            <p className="text-sm text-zinc-400 mt-1">{k.label}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-4">
        {/* Movimientos recientes */}
        <div className="bg-zinc-950 rounded-xl border border-zinc-800 p-5">
          <h2 className="text-base font-semibold text-white mb-4">Movimientos recientes</h2>
          {movimientos.length === 0 ? (
            <p className="text-zinc-500 text-sm text-center py-6">Sin movimientos registrados</p>
          ) : (
            <div className="space-y-2">
              {movimientos.map(m => (
                <div key={m.id_evento} className="flex items-center justify-between py-2 border-b border-zinc-800 text-sm">
                  <div>
                    <span className="font-mono text-amber-400">{m.referencia}</span>
                    <span className="ml-2 px-1.5 py-0.5 rounded text-xs bg-blue-500/20 text-blue-400">{m.tipo_movimiento}</span>
                  </div>
                  <span className="text-white font-semibold">{Number(m.cantidad).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Productos recientes */}
        <div className="bg-zinc-950 rounded-xl border border-zinc-800 p-5">
          <h2 className="text-base font-semibold text-white mb-4">Productos en sistema</h2>
          {productosMuestra.length === 0 ? (
            <p className="text-zinc-500 text-sm text-center py-6">Sin productos</p>
          ) : (
            <div className="space-y-2">
              {productosMuestra.map(p => (
                <div key={p.referencia} className="flex items-center justify-between py-2 border-b border-zinc-800 text-sm">
                  <div>
                    <span className="font-mono text-amber-400">{p.referencia}</span>
                    <p className="text-zinc-400 text-xs">{p.descripcion}</p>
                  </div>
                  <span className="text-xs text-zinc-500">{p.linea ?? '—'}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
