import { supabase } from '@/lib/supabase'
import Link from 'next/link'

export const revalidate = 60

/* ── helpers ──────────────────────────────────────────────────────────────── */
const fmtCOP  = (n: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
const fmtNum  = (n: number) => n.toLocaleString('es-CO')
const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })

/* ── tipos ────────────────────────────────────────────────────────────────── */
type Capa = {
  fecha:     string
  cantidad:  number
  costo_cop: number    // costo en COP (los movimientos ya almacenan el valor en COP)
  context:   string | null
}

type ProductoFIFO = {
  referencia:     string
  descripcion:    string | null
  linea:          string | null
  marca:          string | null
  moneda:         string | null   // moneda original de compra (informativo)
  unidad_medida:  string | null
  stock_actual:   number
  capas:          Capa[]
  valor_fifo_cop: number
  valor_prom_cop: number
  diferencia_cop: number
}

/* ── calcular capas FIFO ─────────────────────────────────────────────────── */
// Los costos en movimientos RECEPCION/ENTRADA/IMPORTACION se almacenan en COP.
// El costoFallback es costo_promedio del producto, también en COP.
function calcularFIFO(
  entradas: { fecha: string; cantidad: number; costo_cop: number | null; context: string | null }[],
  stockActual: number,
  costoFallbackCOP: number,
): Capa[] {
  if (stockActual <= 0) return []

  const ordenadas = [...entradas].sort((a, b) =>
    new Date(a.fecha).getTime() - new Date(b.fecha).getTime()
  )

  const invertidas = [...ordenadas].reverse()
  const capas: Capa[] = []
  let restante = stockActual

  for (const e of invertidas) {
    if (restante <= 0) break
    capas.push({
      fecha:     e.fecha,
      cantidad:  Math.min(e.cantidad, restante),
      costo_cop: e.costo_cop ?? costoFallbackCOP,
      context:   e.context,
    })
    restante -= Math.min(e.cantidad, restante)
  }

  return capas.sort((a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime())
}

/* ── página ──────────────────────────────────────────────────────────────── */
export default async function ValorizacionFifoPage({
  searchParams,
}: {
  searchParams: Promise<{ linea?: string; ref?: string }>
}) {
  const sp        = await searchParams
  const filtLinea = (sp.linea ?? '').trim()
  const filtRef   = (sp.ref   ?? '').trim().toUpperCase()

  /* ── fetch datos base ───────────────────────────────────────────────────── */
  // Preferimos costo_promedio_cop (nueva arq.); si la columna no existe aún
  // en la BD, caemos a costo_promedio que en todos los productos actuales
  // ya está almacenado en COP.
  let prodQ = supabase
    .from('productos')
    .select('referencia, descripcion, linea, marca, unidad_medida, moneda, costo_promedio, costo_promedio_cop')
    .eq('activo', true)
    .order('linea')
    .order('referencia')
  if (filtLinea) prodQ = prodQ.eq('linea',      filtLinea)
  if (filtRef)   prodQ = prodQ.eq('referencia', filtRef)

  let { data: productos, error: errProds } = await prodQ
  if (errProds || !productos) {
    // fallback sin costo_promedio_cop
    let prodQ2 = supabase
      .from('productos')
      .select('referencia, descripcion, linea, marca, unidad_medida, moneda, costo_promedio')
      .eq('activo', true)
      .order('linea')
      .order('referencia')
    if (filtLinea) prodQ2 = prodQ2.eq('linea',      filtLinea)
    if (filtRef)   prodQ2 = prodQ2.eq('referencia', filtRef)
    const { data: fb } = await prodQ2
    productos = (fb ?? []).map((p: any) => ({ ...p, costo_promedio_cop: null }))
  }

  // Stock actual
  const { data: stocks } = await supabase
    .from('inventario_resumen')
    .select('referencia, cantidad_total')
  const stockMap: Record<string, number> = {}
  for (const s of stocks ?? []) stockMap[s.referencia] = Number(s.cantidad_total ?? 0)

  // Movimientos de entrada (ENTRADA, RECEPCION, IMPORTACION) con costo
  const { data: movEntradas } = await supabase
    .from('movimientos')
    .select('referencia, fecha, tipo_movimiento, cantidad, costo_unitario, context, created_at')
    .in('tipo_movimiento', ['ENTRADA', 'RECEPCION', 'IMPORTACION'])
    .order('created_at', { ascending: true })

  // Agrupar entradas por referencia
  const entradasMap: Record<string, typeof movEntradas> = {}
  for (const m of movEntradas ?? []) {
    if (!entradasMap[m.referencia]) entradasMap[m.referencia] = []
    entradasMap[m.referencia]!.push(m)
  }

  /* ── calcular FIFO por producto ─────────────────────────────────────────── */
  // Todos los costos están en COP:
  // - costo_promedio del producto: siempre en COP (calculado al recepcionar via OC)
  // - costo_unitario de movimientos: en COP (guardado al momento de la recepción)
  const resultados: ProductoFIFO[] = []

  for (const p of productos ?? []) {
    const stock        = stockMap[p.referencia] ?? 0
    const entradas     = entradasMap[p.referencia] ?? []
    // costo_promedio_cop tiene prioridad (nueva arquitectura);
    // costo_promedio es el fallback ya en COP para datos pre-migración.
    const costoPromCOP = Number((p as any).costo_promedio_cop ?? 0) || Number(p.costo_promedio ?? 0)

    const capas = calcularFIFO(
      entradas.map(e => ({
        fecha:     (e as any).fecha ?? (e as any).created_at,
        cantidad:  Number((e as any).cantidad),
        costo_cop: (e as any).costo_unitario != null ? Number((e as any).costo_unitario) : null,
        context:   (e as any).context,
      })),
      stock,
      costoPromCOP,
    )

    const valorFifoCOP = capas.reduce((acc, c) => acc + c.cantidad * c.costo_cop, 0)
    const valorPromCOP = stock * costoPromCOP

    if (stock > 0 || capas.length > 0) {
      resultados.push({
        referencia:     p.referencia,
        descripcion:    p.descripcion,
        linea:          p.linea,
        marca:          p.marca,
        moneda:         p.moneda,
        unidad_medida:  p.unidad_medida,
        stock_actual:   stock,
        capas,
        valor_fifo_cop: valorFifoCOP,
        valor_prom_cop: valorPromCOP,
        diferencia_cop: valorFifoCOP - valorPromCOP,
      })
    }
  }

  /* ── KPIs globales ──────────────────────────────────────────────────────── */
  const totalFIFO    = resultados.reduce((acc, r) => acc + r.valor_fifo_cop, 0)
  const totalProm    = resultados.reduce((acc, r) => acc + r.valor_prom_cop, 0)
  const diferencia   = totalFIFO - totalProm
  const prodConCapas = resultados.filter(r => r.capas.some(c => c.costo_cop > 0)).length
  const totalProds   = resultados.length

  /* ── líneas para filtro ─────────────────────────────────────────────────── */
  const { data: todasLineas } = await supabase
    .from('productos')
    .select('linea')
    .eq('activo', true)
    .not('linea', 'is', null)
  const lineasUnicas = [...new Set((todasLineas ?? []).map(p => p.linea))].sort() as string[]

  /* ── render ──────────────────────────────────────────────────────────────── */
  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Valorización FIFO</h1>
          <p className="text-zinc-400 text-sm mt-0.5">
            First In, First Out — El inventario remanente se valúa con los costos de los lotes más recientes
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/inventario/valorizacion"
            className="text-xs text-zinc-400 hover:text-amber-400 border border-zinc-800 px-3 py-1.5 rounded-lg transition-colors">
            ⚖️ Ver Promedio Ponderado
          </Link>
          <Link href="/inventario"
            className="text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-800 px-3 py-1.5 rounded-lg transition-colors">
            ← Inventario
          </Link>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-4 gap-4">
        <div className="bg-zinc-950 border-t-2 border-purple-500 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-purple-400">{fmtCOP(totalFIFO)}</p>
          <p className="text-xs text-zinc-400 mt-1">Valor FIFO total (COP)</p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-amber-500 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-amber-400">{fmtCOP(totalProm)}</p>
          <p className="text-xs text-zinc-400 mt-1">Valor Promedio Ponderado</p>
        </div>
        <div className={`bg-zinc-950 border-t-2 ${diferencia >= 0 ? 'border-green-500' : 'border-red-500'} rounded-xl p-4`}>
          <p className={`text-2xl font-bold font-mono ${diferencia >= 0 ? 'text-green-400' : 'text-red-400'}`}>
            {diferencia >= 0 ? '+' : ''}{fmtCOP(diferencia)}
          </p>
          <p className="text-xs text-zinc-400 mt-1">Diferencia FIFO vs Promedio</p>
          <p className="text-[10px] text-zinc-400 mt-0.5">
            {totalProm > 0 ? `${((diferencia / totalProm) * 100).toFixed(1)}%` : '—'}
          </p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-zinc-700 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-white">{prodConCapas} / {totalProds}</p>
          <p className="text-xs text-zinc-400 mt-1">SKUs con capas de costo FIFO</p>
          <p className="text-[10px] text-zinc-400 mt-0.5">Resto usa costo fallback</p>
        </div>
      </div>

      {/* Filtros */}
      <form method="GET" className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
        <div className="grid grid-cols-3 gap-3 items-end">
          <div>
            <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Referencia específica</label>
            <input name="ref" defaultValue={filtRef} placeholder="Ej: T24000"
              className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white font-mono uppercase placeholder-zinc-600 focus:outline-none focus:border-amber-500/50" />
          </div>
          <div>
            <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Línea</label>
            <select name="linea" defaultValue={filtLinea}
              className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500/50">
              <option value="">Todas</option>
              {lineasUnicas.map(l => <option key={l} value={l}>{l}</option>)}
            </select>
          </div>
          <div className="flex items-end gap-2">
            <button type="submit"
              className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black text-sm font-bold rounded-lg transition-colors">
              Filtrar
            </button>
            {(filtLinea || filtRef) && (
              <Link href="/inventario/valorizacion/fifo"
                className="px-3 py-2 text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-700 rounded-lg transition-colors">
                ✕ Limpiar
              </Link>
            )}
          </div>
        </div>
      </form>

      {/* Tabla FIFO */}
      {resultados.length === 0 ? (
        <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-12 text-center">
          <p className="text-zinc-400">Sin productos con stock para los filtros seleccionados</p>
        </div>
      ) : (
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">
              Capas de inventario FIFO
              <span className="ml-2 text-xs text-zinc-400 font-normal">{resultados.length} SKUs con stock</span>
            </h2>
            <span className="text-xs text-zinc-400">
              Columna <span className="text-purple-400 font-semibold">Lotes FIFO</span> muestra los costos por batch
            </span>
          </div>

          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-800 text-[10px] text-zinc-400 uppercase tracking-widest">
                <th className="px-4 py-3 text-left">Referencia</th>
                <th className="px-4 py-3 text-left">Descripción</th>
                <th className="px-4 py-3 text-right">Stock</th>
                <th className="px-4 py-3 text-left">Lotes FIFO (más antiguos → más nuevos)</th>
                <th className="px-4 py-3 text-right text-purple-400">Valor FIFO</th>
                <th className="px-4 py-3 text-right text-amber-400">Valor Prom.</th>
                <th className="px-4 py-3 text-right">Δ Diferencia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/50">
              {resultados.map(r => (
                <tr key={r.referencia} className="hover:bg-zinc-900/30 transition-colors align-top">
                  <td className="px-4 py-3">
                    <Link href={`/inventario/kardex?ref=${encodeURIComponent(r.referencia)}`}
                      className="font-mono text-xs font-semibold text-amber-400 hover:text-amber-300">
                      {r.referencia}
                    </Link>
                    <p className="text-[10px] text-zinc-400 mt-0.5">{r.linea ?? '—'}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-zinc-300 max-w-[160px]">
                    <p className="truncate">{r.descripcion ?? '—'}</p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      {r.moneda && r.moneda !== 'COP' && (
                        <span className="text-[9px] px-1 py-0.5 rounded bg-blue-500/10 border border-blue-500/20 text-blue-400 font-mono">
                          {r.moneda}
                        </span>
                      )}
                      <span className="text-[10px] text-zinc-400">{r.unidad_medida ?? '—'}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span className="font-semibold text-white">{fmtNum(r.stock_actual)}</span>
                  </td>
                  {/* Lotes FIFO */}
                  <td className="px-4 py-3">
                    {r.capas.length === 0 ? (
                      <span className="text-xs text-zinc-400">Sin entradas registradas</span>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {r.capas.map((c, i) => (
                          <div key={i}
                            className="px-2 py-1 rounded-lg bg-zinc-800 border border-zinc-700 text-[10px] whitespace-nowrap"
                            title={c.context ?? ''}>
                            <span className="text-zinc-400">{fmtDate(c.fecha)}</span>
                            <span className="text-white font-semibold ml-1">{fmtNum(c.cantidad)}</span>
                            <span className="text-zinc-400 mx-0.5">×</span>
                            <span className="text-purple-400 font-mono">
                              {c.costo_cop > 0
                                ? new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(c.costo_cop)
                                : <span className="text-zinc-400">Sin costo</span>
                              }
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-purple-400">
                    {fmtCOP(r.valor_fifo_cop)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-zinc-400">
                    {fmtCOP(r.valor_prom_cop)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-sm font-semibold">
                    <span className={Math.abs(r.diferencia_cop) < 100 ? 'text-zinc-400' : r.diferencia_cop > 0 ? 'text-green-400' : 'text-red-400'}>
                      {r.diferencia_cop >= 0 ? '+' : ''}{fmtCOP(r.diferencia_cop)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
            {/* Gran total */}
            <tfoot>
              <tr className="border-t-2 border-zinc-700 bg-zinc-900/50">
                <td colSpan={4} className="px-4 py-3 text-xs text-zinc-400 font-semibold uppercase tracking-widest">
                  Total
                </td>
                <td className="px-4 py-3 text-right font-mono font-bold text-purple-400">{fmtCOP(totalFIFO)}</td>
                <td className="px-4 py-3 text-right font-mono font-bold text-amber-400">{fmtCOP(totalProm)}</td>
                <td className={`px-4 py-3 text-right font-mono font-bold ${diferencia >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                  {diferencia >= 0 ? '+' : ''}{fmtCOP(diferencia)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {/* Nota metodológica + SQL */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5 space-y-4">
        <p className="text-xs font-semibold text-zinc-400">Metodología — FIFO (First In, First Out) · Todo en COP</p>
        <div className="space-y-1.5 text-xs text-zinc-400">
          <p>• <span className="text-white">FIFO</span>: las primeras unidades que entran son las primeras en consumirse. El inventario remanente se valúa con los costos de los lotes <span className="text-white">más recientes</span>.</p>
          <p>• Cada movimiento de recepción almacena el costo <span className="text-white">ya en COP</span>: <code className="bg-zinc-900 px-1 rounded">Costo COP = Costo OC (USD/EUR) × TRM de esa OC</code>. Así, diferentes recepciones de la misma referencia tienen costos distintos según la TRM del día.</p>
          <p>• Las referencias con badge <span className="text-blue-400 font-mono bg-blue-500/10 border border-blue-500/20 px-1 rounded text-[9px]">USD</span> / <span className="text-blue-400 font-mono bg-blue-500/10 border border-blue-500/20 px-1 rounded text-[9px]">EUR</span> son productos importados; el costo ya refleja la TRM de cada OC.</p>
          <p>• Movimientos sin costo registrado usan el <span className="text-white">costo_promedio COP</span> del producto como aproximación.</p>
        </div>

        <div className="bg-zinc-900 rounded-lg p-4 border border-zinc-700">
          <p className="text-xs font-semibold text-amber-400 mb-2">📋 SQL Migrations requeridas</p>
          <pre className="text-[10px] text-green-400 font-mono overflow-x-auto leading-relaxed">{`-- 1. Costo unitario en movimientos (para FIFO exacto por lote)
ALTER TABLE movimientos
  ADD COLUMN IF NOT EXISTS costo_unitario DECIMAL(15,4);

-- 2. Doble costo en productos: nativo + COP
ALTER TABLE productos
  ADD COLUMN IF NOT EXISTS costo_promedio_cop DECIMAL(15,4);
ALTER TABLE productos
  ADD COLUMN IF NOT EXISTS trm_compra DECIMAL(10,2);

-- 3. TRM en OC (USD y EUR)
ALTER TABLE ordenes_compra
  ADD COLUMN IF NOT EXISTS trm     DECIMAL(10,2);
ALTER TABLE ordenes_compra
  ADD COLUMN IF NOT EXISTS trm_eur DECIMAL(10,2);

-- 4. Migrar costo_promedio_cop para datos existentes
--    (costo_promedio ya está en COP para productos con historial)
UPDATE productos SET costo_promedio_cop = costo_promedio
WHERE costo_promedio_cop IS NULL AND costo_promedio > 0;

-- 5. Índice para consultas FIFO
CREATE INDEX IF NOT EXISTS idx_movimientos_fifo
  ON movimientos(referencia, tipo_movimiento, created_at)
  WHERE tipo_movimiento IN ('ENTRADA','RECEPCION','IMPORTACION');`}
          </pre>
        </div>
      </div>
    </div>
  )
}
