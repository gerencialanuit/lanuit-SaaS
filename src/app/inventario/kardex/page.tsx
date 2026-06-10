import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import KardexFiltros from '@/components/KardexFiltros'

export const revalidate = 0   // siempre fresco — datos en tiempo real

/* ── helpers ──────────────────────────────────────────────────────────────── */
const fmtFecha = (iso: string | null) => {
  if (!iso) return '—'
  const d = new Date(iso)
  return d.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })
}

const fmtHora = (iso: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  // fecha puede ser solo DATE o TIMESTAMPTZ
  if (iso.length <= 10) return ''
  return d.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })
}

const fmtNum = (n: number) => n.toLocaleString('es-CO')

/* ── colores por tipo de movimiento ──────────────────────────────────────── */
const TIPO_STYLES: Record<string, { badge: string; signo: 1 | -1 | 0 }> = {
  'ENTRADA':           { badge: 'bg-green-500/20 text-green-400 border-green-500/30',  signo:  1 },
  'SALIDA':            { badge: 'bg-red-500/20    text-red-400    border-red-500/30',   signo: -1 },
  'TRASLADO':          { badge: 'bg-blue-500/20   text-blue-400   border-blue-500/30',  signo:  0 },
  'AJUSTE':            { badge: 'bg-amber-500/20  text-amber-400  border-amber-500/30', signo:  1 },
  'AJUSTE_POSITIVO':   { badge: 'bg-green-500/20 text-green-400 border-green-500/30',   signo:  1 },
  'AJUSTE_NEGATIVO':   { badge: 'bg-red-500/20   text-red-400   border-red-500/30',     signo: -1 },
  'IMPORTACION':       { badge: 'bg-purple-500/20 text-purple-400 border-purple-500/30',signo:  1 },
  'RECEPCION':         { badge: 'bg-green-500/20 text-green-400 border-green-500/30',   signo:  1 },
}

function getSigno(tipo: string): 1 | -1 | 0 {
  const upper = tipo?.toUpperCase() ?? ''
  if (TIPO_STYLES[upper]) return TIPO_STYLES[upper].signo
  if (upper.includes('ENTRADA') || upper.includes('RECEP') || upper.includes('IMPORT')) return 1
  if (upper.includes('SALIDA'))  return -1
  if (upper.includes('TRASLADO')) return 0
  return 1   // default positivo
}

function getBadge(tipo: string): string {
  const upper = tipo?.toUpperCase() ?? ''
  return TIPO_STYLES[upper]?.badge ?? 'bg-zinc-800 text-zinc-400 border-zinc-700'
}

/* ── página ──────────────────────────────────────────────────────────────── */
export default async function KardexPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string; desde?: string; hasta?: string; tipo?: string }>
}) {
  const sp    = await searchParams
  const ref   = (sp.ref   ?? '').trim().toUpperCase()
  const desde = sp.desde  ?? ''
  const hasta = sp.hasta  ?? ''
  const tipo  = sp.tipo   ?? ''

  /* ── fetch producto ──────────────────────────────────────────────────── */
  let producto: any = null
  let stockActual   = 0

  if (ref) {
    const { data: p } = await supabase
      .from('productos')
      .select('referencia, descripcion, unidad_medida, linea, marca')
      .eq('referencia', ref)
      .maybeSingle()
    producto = p

    const { data: inv } = await supabase
      .from('inventario_resumen')
      .select('cantidad_total, cantidad_reservada, cantidad_disponible')
      .eq('referencia', ref)
      .maybeSingle()
    stockActual = inv?.cantidad_total ?? 0
  }

  /* ── fetch movimientos ───────────────────────────────────────────────── */
  let movimientos: any[] = []

  if (ref) {
    let q = supabase
      .from('movimientos')
      .select('id_evento, fecha, tipo_movimiento, cantidad, ubicacion_origen, ubicacion_destino, context, usuario, created_at')
      .eq('referencia', ref)
      .order('created_at', { ascending: true })   // orden cronológico para calcular saldo

    if (desde) q = q.gte('fecha', desde)
    if (hasta) q = q.lte('fecha', hasta)
    if (tipo)  q = q.eq('tipo_movimiento', tipo)

    const { data } = await q
    movimientos = data ?? []
  }

  /* ── calcular saldo acumulado ────────────────────────────────────────── */
  let saldoAcum = 0
  const movConSaldo = movimientos.map(m => {
    const signo   = getSigno(m.tipo_movimiento)
    const impacto = signo * Number(m.cantidad)
    saldoAcum    += impacto
    return { ...m, signo, impacto, saldo: saldoAcum }
  }).reverse()  // mostrar más reciente primero

  /* ── KPIs del período ────────────────────────────────────────────────── */
  const totalEntradas = movimientos
    .filter(m => getSigno(m.tipo_movimiento) === 1)
    .reduce((acc, m) => acc + Number(m.cantidad), 0)
  const totalSalidas  = movimientos
    .filter(m => getSigno(m.tipo_movimiento) === -1)
    .reduce((acc, m) => acc + Number(m.cantidad), 0)
  const totalMovs     = movimientos.length

  /* ── tipos únicos para el filtro ─────────────────────────────────────── */
  const tiposUnicos = ref
    ? [...new Set(movimientos.map(m => m.tipo_movimiento))].sort()
    : []

  /* ── render ──────────────────────────────────────────────────────────── */
  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Kardex</h1>
          <p className="text-zinc-400 text-sm mt-0.5">Historial detallado de movimientos por producto con saldo acumulado</p>
        </div>
        <Link href="/inventario"
          className="text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-800 px-3 py-1.5 rounded-lg transition-colors">
          ← Inventario
        </Link>
      </div>

      {/* ── Filtros ─────────────────────────────────────────────────────── */}
      <KardexFiltros
        defaultRef={ref}
        defaultDesde={desde}
        defaultHasta={hasta}
        defaultTipo={tipo}
        tiposUnicos={tiposUnicos}
      />

      {/* ── Sin producto seleccionado ────────────────────────────────────── */}
      {!ref && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-16 text-center">
          <p className="text-3xl mb-3">📋</p>
          <p className="text-zinc-400 font-semibold">Ingresa una referencia para consultar su Kardex</p>
          <p className="text-zinc-400 text-sm mt-1">Verás el historial completo de entradas, salidas y saldo acumulado</p>
        </div>
      )}

      {/* ── Producto no encontrado ───────────────────────────────────────── */}
      {ref && !producto && (
        <div className="bg-zinc-950 border border-red-500/20 rounded-2xl p-10 text-center">
          <p className="text-red-400 font-semibold">Referencia <span className="font-mono">{ref}</span> no encontrada en el Maestro</p>
          <p className="text-zinc-400 text-sm mt-1">Verifica que la referencia exista y esté activa</p>
        </div>
      )}

      {/* ── Resultados ──────────────────────────────────────────────────── */}
      {ref && producto && (
        <>
          {/* Ficha del producto */}
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl px-5 py-4 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div>
                <p className="font-mono text-lg font-bold text-amber-400">{producto.referencia}</p>
                <p className="text-zinc-300 text-sm mt-0.5">{producto.descripcion ?? '—'}</p>
                <p className="text-zinc-400 text-xs mt-0.5">
                  {[producto.linea, producto.marca].filter(Boolean).join(' · ')}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-6 text-right">
              <div>
                <p className="text-xs text-zinc-400">Stock total</p>
                <p className={`text-2xl font-bold ${stockActual > 0 ? 'text-white' : 'text-red-400'}`}>
                  {fmtNum(stockActual)}
                </p>
                <p className="text-xs text-zinc-400">{producto.unidad_medida ?? 'UND'}</p>
              </div>
              <Link
                href={`/productos/${encodeURIComponent(ref)}`}
                className="text-xs text-zinc-400 hover:text-amber-400 border border-zinc-800 px-3 py-1.5 rounded-lg transition-colors"
              >
                Ver ficha →
              </Link>
            </div>
          </div>

          {/* KPIs del período */}
          <div className="grid grid-cols-4 gap-4">
            {[
              { label: 'Movimientos',   value: fmtNum(totalMovs),      color: 'border-zinc-700',   text: 'text-white'       },
              { label: 'Total entradas',value: `+${fmtNum(totalEntradas)}`, color: 'border-green-500', text: 'text-green-400' },
              { label: 'Total salidas', value: `-${fmtNum(totalSalidas)}`,  color: 'border-red-500',   text: 'text-red-400'   },
              { label: 'Balance neto',  value: `${totalEntradas - totalSalidas >= 0 ? '+' : ''}${fmtNum(totalEntradas - totalSalidas)}`,
                color: totalEntradas - totalSalidas >= 0 ? 'border-green-500' : 'border-red-500',
                text:  totalEntradas - totalSalidas >= 0 ? 'text-green-400'   : 'text-red-400'    },
            ].map(k => (
              <div key={k.label} className={`bg-zinc-950 border-t-2 ${k.color} rounded-xl p-4`}>
                <p className={`text-2xl font-bold font-mono ${k.text}`}>{k.value}</p>
                <p className="text-xs text-zinc-400 mt-1">{k.label}</p>
                {(desde || hasta) && (
                  <p className="text-[10px] text-zinc-400 mt-0.5">
                    {desde && hasta ? `${desde} → ${hasta}` : desde ? `desde ${desde}` : `hasta ${hasta}`}
                  </p>
                )}
              </div>
            ))}
          </div>

          {/* Tabla Kardex */}
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-800">
              <h2 className="text-sm font-semibold text-white">
                Kardex — <span className="font-mono text-amber-400">{ref}</span>
                <span className="ml-2 text-xs text-zinc-400 font-normal">{totalMovs} movimiento{totalMovs !== 1 ? 's' : ''}</span>
              </h2>
            </div>

            {movConSaldo.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-zinc-400 text-sm">Sin movimientos para los filtros seleccionados</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-zinc-800 text-[10px] text-zinc-400 uppercase tracking-widest">
                      <th className="px-4 py-3 text-left">Fecha</th>
                      <th className="px-4 py-3 text-left">Hora</th>
                      <th className="px-4 py-3 text-left">Tipo</th>
                      <th className="px-4 py-3 text-left">Contexto</th>
                      <th className="px-4 py-3 text-left">Ubicación</th>
                      <th className="px-4 py-3 text-right text-green-500">Entrada</th>
                      <th className="px-4 py-3 text-right text-red-500">Salida</th>
                      <th className="px-4 py-3 text-right">Saldo</th>
                      <th className="px-4 py-3 text-left text-zinc-400">Usuario</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/50">
                    {movConSaldo.map((m, i) => (
                      <tr key={m.id_evento ?? i} className="hover:bg-zinc-900/40 transition-colors">
                        {/* Fecha */}
                        <td className="px-4 py-2.5 text-xs text-zinc-400 whitespace-nowrap">
                          {fmtFecha(m.fecha)}
                        </td>
                        {/* Hora */}
                        <td className="px-4 py-2.5 text-xs text-zinc-400 whitespace-nowrap">
                          {fmtHora(m.created_at ?? m.fecha)}
                        </td>
                        {/* Tipo badge */}
                        <td className="px-4 py-2.5">
                          <span className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold whitespace-nowrap ${getBadge(m.tipo_movimiento)}`}>
                            {m.tipo_movimiento}
                          </span>
                        </td>
                        {/* Contexto */}
                        <td className="px-4 py-2.5 text-xs text-zinc-400 max-w-[180px] truncate">
                          {m.context ?? '—'}
                        </td>
                        {/* Ubicación */}
                        <td className="px-4 py-2.5 text-xs text-zinc-400">
                          {m.signo === 0
                            ? <span>{m.ubicacion_origen ?? '—'} → {m.ubicacion_destino ?? '—'}</span>
                            : m.signo === 1
                              ? (m.ubicacion_destino ?? m.ubicacion_origen ?? '—')
                              : (m.ubicacion_origen ?? '—')
                          }
                        </td>
                        {/* Entrada */}
                        <td className="px-4 py-2.5 text-right font-mono text-sm font-semibold">
                          {m.signo === 1
                            ? <span className="text-green-400">+{fmtNum(Number(m.cantidad))}</span>
                            : <span className="text-zinc-700">—</span>
                          }
                        </td>
                        {/* Salida */}
                        <td className="px-4 py-2.5 text-right font-mono text-sm font-semibold">
                          {m.signo === -1
                            ? <span className="text-red-400">-{fmtNum(Number(m.cantidad))}</span>
                            : m.signo === 0
                              ? <span className="text-blue-400 text-xs">traslado</span>
                              : <span className="text-zinc-700">—</span>
                          }
                        </td>
                        {/* Saldo acumulado */}
                        <td className="px-4 py-2.5 text-right font-mono text-sm font-bold">
                          <span className={m.saldo > 0 ? 'text-white' : m.saldo < 0 ? 'text-red-400' : 'text-zinc-400'}>
                            {fmtNum(m.saldo)}
                          </span>
                        </td>
                        {/* Usuario */}
                        <td className="px-4 py-2.5 text-xs text-zinc-400">
                          {m.usuario ?? '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  {/* Pie con saldo final */}
                  <tfoot>
                    <tr className="border-t-2 border-zinc-700 bg-zinc-900/50">
                      <td colSpan={5} className="px-4 py-3 text-xs text-zinc-400 font-semibold uppercase tracking-widest">
                        Totales del período
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-green-400">
                        +{fmtNum(totalEntradas)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-red-400">
                        -{fmtNum(totalSalidas)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-white">
                        {fmtNum(movConSaldo[0]?.saldo ?? 0)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
