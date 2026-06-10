import { supabase } from '@/lib/supabase'
import Link from 'next/link'

export const revalidate = 60

/* ── helpers ──────────────────────────────────────────────────────────────── */
const fmtCOP = (n: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)

const fmtNum = (n: number) => n.toLocaleString('es-CO')

/* ── tipos ────────────────────────────────────────────────────────────────── */
type FilaProducto = {
  referencia:     string
  descripcion:    string | null
  linea:          string | null
  marca:          string | null
  unidad_medida:  string | null
  moneda:         string | null   // moneda original de compra (COP / USD / EUR)
  costo_nativo:   number | null   // costo promedio en moneda nativa (null para COP)
  costo_prom_cop: number          // costo promedio en COP
  stock:          number
  valor_cop:      number          // stock × costo_prom_cop
  sin_costo:      boolean
  aprox_trm:      boolean         // true = sin costo_promedio_cop guardado → convertido con TRM actual
}

/* ── página ──────────────────────────────────────────────────────────────── */
export default async function ValorizacionPage({
  searchParams,
}: {
  searchParams: Promise<{ linea?: string; marca?: string; solo_stock?: string }>
}) {
  const sp        = await searchParams
  const filtLinea = (sp.linea  ?? '').trim()
  const filtMarca = (sp.marca  ?? '').trim()
  const soloStock = sp.solo_stock === '1'

  /* ── fetch TRM actual (server-side) ────────────────────────────────────── */
  // Necesario para convertir a COP los productos con costo en moneda extranjera
  // cuyo trm_compra todavía no fue registrado (ingresos anteriores a la migración).
  let trmActual = { usd: 4200, eur: 4700 }
  try {
    const [trmRows, eurJson] = await Promise.all([
      fetch(
        'https://www.datos.gov.co/resource/32sa-8pi3.json?$limit=1&$order=vigenciadesde+DESC',
        { next: { revalidate: 3600 } }
      ).then(r => r.json()),
      fetch(
        'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/eur.min.json',
        { next: { revalidate: 3600 } }
      ).then(r => r.json()),
    ])
    const usd = Number(trmRows[0]?.valor ?? 0)
    const eur = Number((eurJson as any)?.eur?.cop ?? 0)
    if (usd > 0) trmActual.usd = Math.round(usd)
    if (eur > 0) trmActual.eur = Math.round(eur)
  } catch { /* usa fallback */ }

  /* ── fetch productos + stock ────────────────────────────────────────────── */
  // Intentamos con todas las columnas; si costo_promedio_cop aún no existe en la BD
  // (migración pendiente) hacemos un segundo intento sin ella para no quedar en blanco.
  let { data: productos, error: errProd } = await supabase
    .from('productos')
    .select('referencia, descripcion, linea, marca, unidad_medida, moneda, costo_promedio, costo_promedio_cop, trm_compra')
    .eq('activo', true)
    .order('linea',      { ascending: true })
    .order('referencia', { ascending: true })

  if (errProd || !productos) {
    // Fallback sin costo_promedio_cop (columna aún no migrada)
    const { data: fallback } = await supabase
      .from('productos')
      .select('referencia, descripcion, linea, marca, unidad_medida, moneda, costo_promedio, trm_compra')
      .eq('activo', true)
      .order('linea',      { ascending: true })
      .order('referencia', { ascending: true })
    productos = (fallback ?? []).map((p: any) => ({ ...p, costo_promedio_cop: null }))
  }

  const { data: stocks } = await supabase
    .from('inventario_resumen')
    .select('referencia, cantidad_total')

  const stockMap: Record<string, number> = {}
  for (const s of stocks ?? []) {
    stockMap[s.referencia] = Number(s.cantidad_total ?? 0)
  }

  /* ── fetch costo nativo desde OC para referencias en moneda extranjera ─── */
  // Se usa para mostrar el precio en EUR/USD cuando no se puede obtener de trm_compra.
  // Tomamos el costo_unitario de la línea de OC más reciente para cada referencia.
  const refsForeign = (productos ?? [])
    .filter(p => (p.moneda ?? 'COP') !== 'COP' && p.referencia)
    .map(p => p.referencia as string)

  const nativoOCMap: Record<string, number> = {}
  if (refsForeign.length > 0) {
    const { data: ocLines } = await supabase
      .from('ordenes_compra_detalle')
      .select('referencia, costo_unitario')
      .in('referencia', refsForeign)
      .not('costo_unitario', 'is', null)
      .gt('costo_unitario', 0)
    for (const line of (ocLines ?? [])) {
      const ref = (line as any).referencia as string
      if (!nativoOCMap[ref]) {
        nativoOCMap[ref] = Number((line as any).costo_unitario)
      }
    }
  }

  /* ── construir filas ────────────────────────────────────────────────────── */
  //
  // Reglas de costo COP (en orden de prioridad):
  //   1. costo_promedio_cop   → nueva arquitectura, ya en COP
  //   2. costo_promedio       → dato pre-migración que YA fue convertido a COP
  //                             (costo_promedio se actualizaba en COP en versiones anteriores)
  //
  // Reglas de costo nativo (EUR/USD):
  //   1. costo_promedio       → si costo_promedio_cop existe (nueva arq.), es el valor nativo
  //   2. costoCOP / trm_compra → retrocálculo cuando trm_compra fue registrado
  //   3. ordenes_compra_detalle.costo_unitario → último precio de OC disponible
  //
  // IMPORTANTE: NO se multiplica costo_promedio por TRM en pantalla.
  //             El valor ya está en COP desde el momento de la recepción.
  let filas: FilaProducto[] = (productos ?? []).map(p => {
    const stock         = stockMap[p.referencia] ?? 0
    const moneda        = p.moneda ?? 'COP'
    const copPromedio   = Number(p.costo_promedio     ?? 0)   // COP (pre-migración) o nativo (nueva arq.)
    const copGuardado   = Number((p as any).costo_promedio_cop ?? 0)  // COP (nueva arq.)
    const trmGuardada   = Number((p as any).trm_compra ?? 0)

    // ── Costo COP ──────────────────────────────────────────────────────────
    const costoCOP = copGuardado > 0 ? copGuardado : copPromedio

    // ── Costo en moneda nativa ─────────────────────────────────────────────
    let costoNativo: number | null = null
    if (moneda !== 'COP' && costoCOP > 0) {
      if (copGuardado > 0 && copPromedio > 0) {
        // Nueva arquitectura: costo_promedio es el nativo
        costoNativo = copPromedio
      } else if (trmGuardada > 0) {
        // Retrocálculo: costo_promedio (COP) ÷ trm_compra
        costoNativo = Math.round((costoCOP / trmGuardada) * 100) / 100
      } else {
        // Último recurso: precio de OC
        costoNativo = nativoOCMap[p.referencia] ?? null
      }
    }

    const sinCosto = costoCOP === 0
    const valorCOP = stock * costoCOP

    return {
      referencia:     p.referencia,
      descripcion:    p.descripcion,
      linea:          p.linea,
      marca:          p.marca,
      unidad_medida:  p.unidad_medida,
      moneda,
      costo_nativo:   costoNativo,
      costo_prom_cop: costoCOP,
      stock,
      valor_cop:      valorCOP,
      sin_costo:      sinCosto,
      aprox_trm:      false,   // ya no se multiplica por TRM en pantalla
    }
  })

  /* ── filtros ────────────────────────────────────────────────────────────── */
  if (filtLinea)  filas = filas.filter(f => f.linea  === filtLinea)
  if (filtMarca)  filas = filas.filter(f => f.marca  === filtMarca)
  if (soloStock)  filas = filas.filter(f => f.stock  > 0)

  /* ── KPIs ───────────────────────────────────────────────────────────────── */
  const totalValorCOP   = filas.reduce((acc, f) => acc + f.valor_cop, 0)
  const prodValorizados = filas.filter(f => !f.sin_costo && f.stock > 0).length
  const prodSinCosto    = filas.filter(f =>  f.sin_costo && f.stock > 0).length
  const prodConStock    = filas.filter(f => f.stock > 0).length
  const totalSKUs       = filas.length

  /* ── agrupar por línea ──────────────────────────────────────────────────── */
  const gruposMap = new Map<string, FilaProducto[]>()
  for (const f of filas) {
    const key = f.linea ?? '(Sin línea)'
    if (!gruposMap.has(key)) gruposMap.set(key, [])
    gruposMap.get(key)!.push(f)
  }
  const grupos = [...gruposMap.entries()]
    .map(([linea, items]) => ({
      linea,
      items,
      totalValorCOP: items.reduce((acc, f) => acc + f.valor_cop, 0),
      prodCount:     items.length,
      stockTotal:    items.reduce((acc, f) => acc + f.stock, 0),
    }))
    .sort((a, b) => b.totalValorCOP - a.totalValorCOP)

  /* ── opciones únicas para filtros ──────────────────────────────────────── */
  const lineasUnicas = [...new Set((productos ?? []).map(p => p.linea).filter(Boolean))].sort() as string[]
  const marcasUnicas = [...new Set((productos ?? []).map(p => p.marca).filter(Boolean))].sort() as string[]
  const hayFiltros   = !!(filtLinea || filtMarca || soloStock)

  /* ── render ──────────────────────────────────────────────────────────────── */
  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Valorización de Inventario</h1>
          <p className="text-zinc-400 text-sm mt-0.5">
            Costo promedio ponderado · Todo en pesos colombianos (COP) · Corte al{' '}
            {new Date().toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/inventario/valorizacion/fifo"
            className="text-xs text-zinc-400 hover:text-purple-400 border border-zinc-800 px-3 py-1.5 rounded-lg transition-colors">
            🔢 Ver FIFO
          </Link>
          <Link href="/inventario"
            className="text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-800 px-3 py-1.5 rounded-lg transition-colors">
            ← Inventario
          </Link>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-4 gap-4">
        <div className="bg-zinc-950 border-t-2 border-amber-500 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-amber-400">{fmtCOP(totalValorCOP)}</p>
          <p className="text-xs text-zinc-400 mt-1">Valor total inventario (COP)</p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-green-500 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-white">{fmtNum(prodValorizados)}</p>
          <p className="text-xs text-zinc-400 mt-1">SKUs con stock y costo</p>
          <p className="text-[10px] text-zinc-400 mt-0.5">De {fmtNum(prodConStock)} con stock</p>
        </div>
        <div className={`bg-zinc-950 border-t-2 ${prodSinCosto > 0 ? 'border-red-500' : 'border-zinc-700'} rounded-xl p-4`}>
          <p className={`text-2xl font-bold font-mono ${prodSinCosto > 0 ? 'text-red-400' : 'text-zinc-400'}`}>
            {fmtNum(prodSinCosto)}
          </p>
          <p className="text-xs text-zinc-400 mt-1">SKUs sin costo definido</p>
          <p className="text-[10px] text-zinc-400 mt-0.5">Con stock pero sin precio</p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-zinc-700 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-white">{fmtNum(totalSKUs)}</p>
          <p className="text-xs text-zinc-400 mt-1">SKUs activos en catálogo</p>
          <p className="text-[10px] text-zinc-400 mt-0.5">{fmtNum(prodConStock)} con stock &gt; 0</p>
        </div>
      </div>

      {/* Filtros */}
      <form method="GET" className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
        <div className="grid grid-cols-4 gap-3 items-end">
          <div>
            <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Línea</label>
            <select name="linea" defaultValue={filtLinea}
              className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500/50">
              <option value="">Todas</option>
              {lineasUnicas.map(l => <option key={l} value={l}>{l}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Marca</label>
            <select name="marca" defaultValue={filtMarca}
              className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500/50">
              <option value="">Todas</option>
              {marcasUnicas.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-2 pt-5">
            <label className="flex items-center gap-2 text-sm text-zinc-400 cursor-pointer">
              <input type="checkbox" name="solo_stock" value="1" defaultChecked={soloStock}
                className="w-4 h-4 rounded border-zinc-600 bg-zinc-900 accent-amber-500" />
              Solo con stock
            </label>
          </div>
          <div className="flex items-end gap-2">
            <button type="submit"
              className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black text-sm font-bold rounded-lg transition-colors">
              Filtrar
            </button>
            {hayFiltros && (
              <Link href="/inventario/valorizacion"
                className="px-3 py-2 text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-700 rounded-lg transition-colors">
                ✕
              </Link>
            )}
          </div>
        </div>
      </form>

      {/* Tabla por grupos de línea */}
      {grupos.length === 0 ? (
        <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-12 text-center">
          <p className="text-zinc-400">Sin productos para los filtros seleccionados</p>
        </div>
      ) : (
        <div className="space-y-4">
          {grupos.map(grupo => (
            <div key={grupo.linea} className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">

              {/* Cabecera del grupo */}
              <div className="px-5 py-3 bg-zinc-900/60 border-b border-zinc-800 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold text-white">{grupo.linea}</span>
                  <span className="text-xs text-zinc-400">{grupo.prodCount} ref. · {fmtNum(grupo.stockTotal)} uds</span>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-amber-400 font-mono">{fmtCOP(grupo.totalValorCOP)}</p>
                  <p className="text-[10px] text-zinc-400">
                    {totalValorCOP > 0 ? ((grupo.totalValorCOP / totalValorCOP) * 100).toFixed(1) : '0'}% del total
                  </p>
                </div>
              </div>

              {/* Tabla de productos */}
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-800/60 text-[10px] text-zinc-400 uppercase tracking-widest">
                    <th className="px-4 py-2.5 text-left">Referencia</th>
                    <th className="px-4 py-2.5 text-left">Descripción</th>
                    <th className="px-4 py-2.5 text-left">Marca</th>
                    <th className="px-4 py-2.5 text-right">Stock</th>
                    <th className="px-4 py-2.5 text-left">UND</th>
                    <th className="px-4 py-2.5 text-right">Costo prom. (moneda)</th>
                    <th className="px-4 py-2.5 text-right">Costo prom. (COP)</th>
                    <th className="px-4 py-2.5 text-right">Valor total (COP)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/40">
                  {grupo.items.map(f => (
                    <tr key={f.referencia} className={`hover:bg-zinc-900/40 transition-colors ${f.sin_costo && f.stock > 0 ? 'bg-red-950/10' : ''}`}>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <Link href={`/productos/${encodeURIComponent(f.referencia)}`}
                            className="font-mono text-xs font-semibold text-amber-400 hover:text-amber-300 transition-colors">
                            {f.referencia}
                          </Link>
                          {f.moneda && f.moneda !== 'COP' && (
                            <span className="text-[9px] px-1 py-0.5 rounded bg-blue-500/10 border border-blue-500/20 text-blue-400 font-mono">
                              {f.moneda}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-zinc-300 max-w-[220px] truncate">
                        {f.descripcion ?? '—'}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-zinc-400">{f.marca ?? '—'}</td>
                      <td className="px-4 py-2.5 text-right">
                        <span className={`text-sm font-semibold ${f.stock > 0 ? 'text-white' : 'text-zinc-400'}`}>
                          {fmtNum(f.stock)}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-zinc-400">{f.unidad_medida ?? '—'}</td>

                      {/* Costo promedio — moneda nativa */}
                      <td className="px-4 py-2.5 text-right">
                        {f.costo_nativo != null ? (
                          <span className="text-xs text-blue-300 font-mono">
                            {f.costo_nativo.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            <span className="text-zinc-500 ml-1">{f.moneda}</span>
                          </span>
                        ) : (
                          <span className="text-xs text-zinc-600">—</span>
                        )}
                      </td>

                      {/* Costo promedio — COP */}
                      <td className="px-4 py-2.5 text-right">
                        {f.sin_costo ? (
                          <span className="text-xs text-red-400 font-semibold">Sin costo</span>
                        ) : (
                          <span className="text-xs text-zinc-300 font-mono font-semibold">
                            {fmtCOP(f.costo_prom_cop)}
                          </span>
                        )}
                      </td>

                      {/* Valor total */}
                      <td className="px-4 py-2.5 text-right">
                        {f.sin_costo || f.stock === 0 ? (
                          <span className="text-xs text-zinc-400">—</span>
                        ) : (
                          <span className="text-sm font-semibold font-mono text-white">
                            {fmtCOP(f.valor_cop)}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-zinc-700/60 bg-zinc-900/30">
                    <td colSpan={7} className="px-4 py-2 text-xs text-zinc-400 font-semibold">
                      Subtotal {grupo.linea}
                    </td>
                    <td className="px-4 py-2 text-right font-mono font-bold text-amber-400">
                      {fmtCOP(grupo.totalValorCOP)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ))}

          {/* Gran total */}
          <div className="bg-zinc-900 border border-zinc-700 rounded-xl px-5 py-4 flex items-center justify-between">
            <span className="text-sm font-semibold text-zinc-400 uppercase tracking-widest">Valor total del inventario (COP)</span>
            <span className="text-2xl font-bold font-mono text-amber-400">{fmtCOP(totalValorCOP)}</span>
          </div>

          {/* Nota metodológica */}
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-3">
            <p className="text-xs font-semibold text-zinc-400">Metodología — Costo Promedio Ponderado en COP</p>
            <div className="space-y-1.5 text-xs text-zinc-400">
              <p>• Al recepcionar una Orden de Compra se actualizan <span className="text-white">dos promedios ponderados simultáneamente</span>:</p>
              <div className="ml-4 space-y-1">
                <p className="font-mono bg-zinc-900 rounded px-2 py-1 text-blue-300">
                  Costo [moneda] = (Stock ant. × Costo ant. nativo + Cant. × Costo OC) / (Stock ant. + Cant.)
                </p>
                <p className="font-mono bg-zinc-900 rounded px-2 py-1 text-zinc-300">
                  Costo COP = (Stock ant. × Costo ant. COP + Cant. × Costo OC × TRM) / (Stock ant. + Cant.)
                </p>
              </div>
              <p>• La columna <span className="text-blue-300">Costo prom. (moneda)</span> muestra el costo en USD/EUR para referencias importadas; <span className="text-zinc-400">—</span> para referencias en COP.</p>
              <p>• La columna <span className="text-white">Costo prom. (COP)</span> proviene del campo <span className="font-mono text-zinc-300">costo_promedio_cop</span> guardado en cada recepción. No se multiplica por TRM en tiempo de visualización.</p>
              <p>• Referencias marcadas con <span className="text-amber-500/80">≈</span> no tienen <span className="font-mono text-zinc-300">costo_promedio_cop</span> guardado (ingresos anteriores a esta versión) — se muestra una conversión aproximada con TRM actual. Usa el SQL de abajo para fijarlos.</p>
              <p>• Productos en <span className="text-red-400">Sin costo</span> no han tenido recepciones vía OC con costo registrado.</p>
            </div>

            <details>
              <summary className="text-xs text-zinc-400 cursor-pointer hover:text-zinc-300">📋 SQL — Fijar datos históricos permanentemente</summary>
              <p className="text-[10px] text-zinc-400 mt-2 mb-1">
                Los productos marcados con <span className="text-amber-500/80 font-mono">≈</span> usan la TRM de mercado actual como aproximación.
                Para fijar el costo definitivo en COP con la TRM histórica real, ejecuta este SQL en Supabase:
              </p>
              <pre className="text-[10px] text-green-400 font-mono bg-zinc-900 rounded-lg p-3 overflow-x-auto leading-relaxed">{`-- 1. Nueva columna costo_promedio_cop (ejecutar una vez)
ALTER TABLE productos ADD COLUMN IF NOT EXISTS costo_promedio_cop DECIMAL(15,4);

-- 2. Otras columnas requeridas (si aún no las tienes)
ALTER TABLE ordenes_compra ADD COLUMN IF NOT EXISTS trm     DECIMAL(10,2);
ALTER TABLE ordenes_compra ADD COLUMN IF NOT EXISTS trm_eur DECIMAL(10,2);
ALTER TABLE productos      ADD COLUMN IF NOT EXISTS trm_compra    DECIMAL(10,2);
ALTER TABLE movimientos    ADD COLUMN IF NOT EXISTS costo_unitario DECIMAL(15,4);

-- 3. Migrar datos existentes: fijar costo_promedio_cop para productos EUR
--    Reemplaza <TRM_EUR> con la TRM real de las compras históricas (ej: 4850)
UPDATE productos
SET
  costo_promedio_cop = costo_promedio * <TRM_EUR>,
  trm_compra         = <TRM_EUR>
WHERE moneda = 'EUR'
  AND (trm_compra IS NULL OR trm_compra = 0)
  AND costo_promedio > 0;

-- 4. Migrar datos existentes: fijar costo_promedio_cop para productos USD
--    Reemplaza <TRM_USD> con la TRM real de las compras históricas (ej: 4200)
UPDATE productos
SET
  costo_promedio_cop = costo_promedio * <TRM_USD>,
  trm_compra         = <TRM_USD>
WHERE moneda = 'USD'
  AND (trm_compra IS NULL OR trm_compra = 0)
  AND costo_promedio > 0;

-- 5. Productos en COP: costo_promedio_cop = costo_promedio (son iguales)
UPDATE productos
SET costo_promedio_cop = costo_promedio
WHERE (moneda = 'COP' OR moneda IS NULL)
  AND costo_promedio_cop IS NULL
  AND costo_promedio > 0;`}</pre>
            </details>
          </div>
        </div>
      )}
    </div>
  )
}
