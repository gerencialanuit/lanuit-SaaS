'use client'
import { useState, useMemo } from 'react'
import Link from 'next/link'

// ── Tipos ─────────────────────────────────────────────────────────────────────
export type LineaLlenado = {
  fsm_id:                string
  numero_fsm:            string
  nombre_proyecto:       string
  cliente_nombre:        string
  cotizacion_id:         string | null
  numero_cotizacion:     string | null
  comercial_solicita:    string
  fecha_solicitud:       string | null
  fecha_planeada_entrega: string | null
  numero_linea:          number        // consecutivo por FSM
  lineal:                string | null
  referencia:            string
  descripcion:           string | null
  marca:                 string | null
  unidad_medida:         string
  cantidad:              number
  precio_unitario:       number
  subtotal_linea:        number
  estado_linea:          string
  cantidad_reservada:    number
  cantidad_por_comprar:  number
  pct_llenado:           number        // 0–100
}

// ── Constantes visuales ───────────────────────────────────────────────────────
const ESTADO_CONFIG: Record<string, { label: string; badge: string; bar: string }> = {
  RESERVADO:        { label: 'Reservado',    badge: 'bg-green-500/15 text-green-400 border border-green-500/30',   bar: 'bg-green-500' },
  PARCIAL:          { label: 'Parcial',       badge: 'bg-amber-500/15 text-amber-400 border border-amber-500/30',   bar: 'bg-amber-500' },
  PENDIENTE_COMPRA: { label: 'Pte. Compra',  badge: 'bg-red-500/15 text-red-400 border border-red-500/30',         bar: 'bg-red-500'   },
  PENDIENTE:        { label: 'Pendiente',     badge: 'bg-zinc-700 text-zinc-400 border border-zinc-600',            bar: 'bg-zinc-600'  },
}

const fmtCOP = (v: number) =>
  v === 0 ? '—' : new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v)

const fmtFecha = (iso: string | null) => {
  if (!iso) return '—'
  const [y, m, d] = iso.split('T')[0].split('-')
  return `${d}/${m}/${y}`
}

// ── Componente ────────────────────────────────────────────────────────────────
export default function LlenadoFSMTabla({ lineas }: { lineas: LineaLlenado[] }) {
  const [busqueda,      setBusqueda]      = useState('')
  const [filtroEstado,  setFiltroEstado]  = useState<string>('todos')
  const [filtroFSM,     setFiltroFSM]     = useState<string>('')

  // ── Filtrado ──
  const filtradas = useMemo(() => {
    let f = lineas
    if (busqueda.trim()) {
      const q = busqueda.toLowerCase()
      f = f.filter(l =>
        l.numero_fsm.toLowerCase().includes(q) ||
        l.referencia.toLowerCase().includes(q) ||
        (l.descripcion ?? '').toLowerCase().includes(q) ||
        l.nombre_proyecto.toLowerCase().includes(q) ||
        l.cliente_nombre.toLowerCase().includes(q) ||
        l.comercial_solicita.toLowerCase().includes(q) ||
        (l.numero_cotizacion ?? '').toLowerCase().includes(q)
      )
    }
    if (filtroEstado !== 'todos') f = f.filter(l => l.estado_linea === filtroEstado)
    if (filtroFSM) f = f.filter(l => l.fsm_id === filtroFSM)
    return f
  }, [lineas, busqueda, filtroEstado, filtroFSM])

  // ── KPIs ──
  const kpis = useMemo(() => {
    const total          = filtradas.length
    const reservadas     = filtradas.filter(l => l.estado_linea === 'RESERVADO').length
    const parciales      = filtradas.filter(l => l.estado_linea === 'PARCIAL').length
    const pteCompra      = filtradas.filter(l => l.estado_linea === 'PENDIENTE_COMPRA' || l.estado_linea === 'PENDIENTE').length
    const subtotalTotal  = filtradas.reduce((s, l) => s + l.subtotal_linea, 0)
    const pctGlobalLlenado = total > 0
      ? Math.round(filtradas.reduce((s, l) => s + l.pct_llenado, 0) / total)
      : 0
    return { total, reservadas, parciales, pteCompra, subtotalTotal, pctGlobalLlenado }
  }, [filtradas])

  // Lista de FSMs únicos para filtro rápido
  const fsmUnicos = useMemo(() => {
    const mapa = new Map<string, string>()
    lineas.forEach(l => mapa.set(l.fsm_id, l.numero_fsm))
    return [...mapa.entries()].sort((a, b) => a[1].localeCompare(b[1]))
  }, [lineas])

  const FILTROS_ESTADO = [
    { key: 'todos',           label: 'Todos' },
    { key: 'RESERVADO',       label: 'Reservado' },
    { key: 'PARCIAL',         label: 'Parcial' },
    { key: 'PENDIENTE_COMPRA',label: 'Pte. Compra' },
    { key: 'PENDIENTE',       label: 'Sin procesar' },
  ]

  return (
    <div className="space-y-4">

      {/* ── KPIs ── */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-center">
          <p className="text-xl font-bold font-mono text-white">{kpis.total}</p>
          <p className="text-zinc-500 text-[10px] uppercase mt-0.5">Total líneas</p>
        </div>
        <div className="bg-zinc-950 border border-green-500/20 rounded-xl p-3 text-center">
          <p className="text-xl font-bold font-mono text-green-400">{kpis.reservadas}</p>
          <p className="text-zinc-500 text-[10px] uppercase mt-0.5">Reservadas</p>
        </div>
        <div className="bg-zinc-950 border border-amber-500/20 rounded-xl p-3 text-center">
          <p className="text-xl font-bold font-mono text-amber-400">{kpis.parciales}</p>
          <p className="text-zinc-500 text-[10px] uppercase mt-0.5">Parciales</p>
        </div>
        <div className="bg-zinc-950 border border-red-500/20 rounded-xl p-3 text-center">
          <p className="text-xl font-bold font-mono text-red-400">{kpis.pteCompra}</p>
          <p className="text-zinc-500 text-[10px] uppercase mt-0.5">Pte. Compra</p>
        </div>
        <div className="bg-zinc-950 border border-zinc-700 rounded-xl p-3 text-center">
          <p className="text-xl font-bold font-mono text-blue-300">{kpis.pctGlobalLlenado}%</p>
          <p className="text-zinc-500 text-[10px] uppercase mt-0.5">Llenado global</p>
        </div>
        <div className="bg-zinc-950 border border-zinc-700 rounded-xl p-3 text-center">
          <p className="text-sm font-bold font-mono text-white">{fmtCOP(kpis.subtotalTotal)}</p>
          <p className="text-zinc-500 text-[10px] uppercase mt-0.5">Subtotal FSM</p>
        </div>
      </div>

      {/* ── Filtros ── */}
      <div className="flex flex-wrap gap-3 items-center">
        {/* Búsqueda */}
        <input
          type="text"
          value={busqueda}
          onChange={e => setBusqueda(e.target.value)}
          placeholder="Buscar FSM, referencia, proyecto, cliente, comercial..."
          className="flex-1 min-w-[260px] bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500"
        />
        {/* Filtro por FSM */}
        <select
          value={filtroFSM}
          onChange={e => setFiltroFSM(e.target.value)}
          className="bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500">
          <option value="">Todos los FSM</option>
          {fsmUnicos.map(([id, num]) => (
            <option key={id} value={id}>{num}</option>
          ))}
        </select>
        {/* Filtro por estado llenado */}
        <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-700 rounded-lg p-0.5">
          {FILTROS_ESTADO.map(f => (
            <button key={f.key} onClick={() => setFiltroEstado(f.key)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                filtroEstado === f.key
                  ? 'bg-amber-500 text-black'
                  : 'text-zinc-400 hover:text-white'
              }`}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Tabla ── */}
      <div className="bg-zinc-950 rounded-xl border border-zinc-800 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-zinc-700 bg-zinc-900/60 text-white text-xs uppercase tracking-wider">
              <th className="text-left px-4 py-3 font-semibold">FSM</th>
              <th className="text-left px-4 py-3 font-semibold">Proyecto</th>
              <th className="text-left px-4 py-3 font-semibold">Cliente</th>
              <th className="text-left px-4 py-3 font-semibold">Cotización</th>
              <th className="text-left px-4 py-3 font-semibold">Comercial</th>
              <th className="text-center px-4 py-3 font-semibold">F. Solicitud</th>
              <th className="text-center px-4 py-3 font-semibold">F. Entrega</th>
              <th className="text-center px-4 py-3 font-semibold w-10">#</th>
              <th className="text-left px-4 py-3 font-semibold">Referencia</th>
              <th className="text-left px-4 py-3 font-semibold">Descripción</th>
              <th className="text-center px-4 py-3 font-semibold">Cant.</th>
              <th className="text-right px-4 py-3 font-semibold">Subtotal Línea</th>
              <th className="text-center px-4 py-3 font-semibold min-w-[150px]">Estado Llenado FSM</th>
              <th className="text-center px-4 py-3 font-semibold w-28">% Llenado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/60">
            {filtradas.length === 0 && (
              <tr>
                <td colSpan={14} className="px-4 py-12 text-center text-zinc-600">
                  Sin líneas con los filtros seleccionados
                </td>
              </tr>
            )}
            {filtradas.map((l, idx) => {
              const cfg = ESTADO_CONFIG[l.estado_linea] ?? ESTADO_CONFIG.PENDIENTE
              const pct = Math.min(l.pct_llenado, 100)
              // Separador visual entre FSMs distintos
              const prevFSM = idx > 0 ? filtradas[idx - 1].fsm_id : null
              const esPrimeraDeFSM = l.fsm_id !== prevFSM

              return (
                <tr key={`${l.fsm_id}-${l.numero_linea}`}
                  className={`hover:bg-zinc-900/40 transition-colors ${esPrimeraDeFSM && idx > 0 ? 'border-t-2 border-zinc-700' : ''}`}>

                  {/* FSM */}
                  <td className="px-4 py-2.5">
                    <Link href={`/ventas/pedidos/${l.fsm_id}`}
                      className="font-mono text-amber-400 hover:text-amber-300 font-semibold text-xs hover:underline underline-offset-2 transition-colors">
                      {l.numero_fsm}
                    </Link>
                  </td>

                  {/* Proyecto */}
                  <td className="px-4 py-2.5 text-white text-xs max-w-[160px] truncate" title={l.nombre_proyecto}>
                    {l.nombre_proyecto}
                  </td>

                  {/* Cliente */}
                  <td className="px-4 py-2.5 text-zinc-300 text-xs max-w-[140px] truncate" title={l.cliente_nombre}>
                    {l.cliente_nombre}
                  </td>

                  {/* Cotización */}
                  <td className="px-4 py-2.5">
                    {l.cotizacion_id
                      ? <Link href={`/ventas/cotizaciones/${l.cotizacion_id}`}
                          className="font-mono text-amber-400/80 hover:text-amber-300 text-xs hover:underline transition-colors">
                          {l.numero_cotizacion ?? '—'}
                        </Link>
                      : <span className="text-zinc-600 text-xs">—</span>}
                  </td>

                  {/* Comercial */}
                  <td className="px-4 py-2.5 text-white text-xs">{l.comercial_solicita || '—'}</td>

                  {/* Fechas */}
                  <td className="px-4 py-2.5 text-zinc-400 text-xs text-center">{fmtFecha(l.fecha_solicitud)}</td>
                  <td className="px-4 py-2.5 text-xs text-center">
                    {l.fecha_planeada_entrega
                      ? <span className="text-blue-300">{fmtFecha(l.fecha_planeada_entrega)}</span>
                      : <span className="text-zinc-600">—</span>}
                  </td>

                  {/* Número de línea */}
                  <td className="px-4 py-2.5 text-center">
                    <span className="text-zinc-500 text-xs font-mono">{l.numero_linea}</span>
                  </td>

                  {/* Referencia */}
                  <td className="px-4 py-2.5">
                    <Link href={`/productos/${encodeURIComponent(l.referencia)}`}
                      className="font-mono text-xs text-zinc-200 hover:text-amber-400 transition-colors">
                      {l.referencia}
                    </Link>
                    {l.lineal && (
                      <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/20 text-[9px] font-bold">
                        {l.lineal}
                      </span>
                    )}
                  </td>

                  {/* Descripción */}
                  <td className="px-4 py-2.5 text-zinc-400 text-xs max-w-[180px] truncate" title={l.descripcion ?? ''}>
                    {l.descripcion ?? '—'}
                  </td>

                  {/* Cantidad */}
                  <td className="px-4 py-2.5 text-center text-white text-xs font-semibold font-mono">
                    {l.cantidad} {l.unidad_medida}
                  </td>

                  {/* Subtotal línea */}
                  <td className="px-4 py-2.5 text-right font-mono text-xs text-white font-semibold">
                    {fmtCOP(l.subtotal_linea)}
                  </td>

                  {/* Estado llenado FSM */}
                  <td className="px-4 py-2.5 text-center">
                    <div className="flex flex-col items-center gap-1">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${cfg.badge}`}>
                        {cfg.label}
                      </span>
                      {l.estado_linea === 'PARCIAL' && (
                        <span className="text-[9px] text-zinc-500">
                          {l.cantidad_reservada} res. / {l.cantidad_por_comprar} comprar
                        </span>
                      )}
                    </div>
                  </td>

                  {/* % Llenado */}
                  <td className="px-4 py-2.5">
                    <div className="flex flex-col items-center gap-1">
                      <span className={`text-xs font-bold font-mono ${
                        pct === 100 ? 'text-green-400' : pct >= 50 ? 'text-amber-400' : 'text-red-400'
                      }`}>
                        {pct}%
                      </span>
                      <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden min-w-[60px]">
                        <div
                          className={`h-full rounded-full transition-all ${cfg.bar}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </td>

                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Contador de resultados */}
      {filtradas.length > 0 && (
        <p className="text-xs text-zinc-600 text-right">
          {filtradas.length} línea{filtradas.length !== 1 ? 's' : ''} mostradas
        </p>
      )}
    </div>
  )
}
