'use client'
import { useState, useMemo, useCallback, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { ComprasRow } from '@/app/compras/page'

// ── Estilos por urgencia ───────────────────────────────────────────────────────
const URGENCIA_STYLES: Record<string, { row: string; badge: string }> = {
  VENCIDO:      { row: 'bg-red-950/20 border-l-2 border-l-red-600',       badge: 'bg-red-900/50 text-red-300 border border-red-600/40'       },
  URGENTE:      { row: 'bg-red-950/10 border-l-2 border-l-red-500',       badge: 'bg-red-500/20 text-red-400 border border-red-500/30'       },
  'PRÓXIMO':    { row: 'bg-yellow-950/10 border-l-2 border-l-yellow-500', badge: 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30'},
  'STOCK BAJO': { row: 'bg-orange-950/10 border-l-2 border-l-orange-500', badge: 'bg-orange-500/20 text-orange-400 border border-orange-500/30'},
  NORMAL:       { row: '',                                                  badge: 'bg-zinc-800 text-zinc-400 border border-zinc-700'          },
}

const URGENCIAS = ['Todos', 'VENCIDO', 'URGENTE', 'PRÓXIMO', 'STOCK BAJO', 'NORMAL']

// ── Helpers ───────────────────────────────────────────────────────────────────
function fmtFecha(d: string | null) {
  if (!d) return '—'
  const [y, m, day] = d.split('-')
  return `${day}/${m}/${y}`
}

function diasLabel(fecha: string | null): { txt: string; color: string } {
  if (!fecha) return { txt: '—', color: 'text-zinc-500' }
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
  const dias = Math.floor((new Date(fecha).getTime() - hoy.getTime()) / 86400000)
  if (dias < 0)  return { txt: `Vencida (${Math.abs(dias)}d)`, color: 'text-red-400' }
  if (dias === 0) return { txt: '¡Hoy!',                        color: 'text-red-400 font-bold' }
  if (dias <= 7)  return { txt: `${dias}d`,                     color: 'text-red-400 font-semibold' }
  if (dias <= 30) return { txt: `${dias}d`,                     color: 'text-yellow-400' }
  return              { txt: `${dias}d`,                        color: 'text-zinc-400' }
}

const fmtCOP = (v: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v)

// ── Tipos internos ────────────────────────────────────────────────────────────
type Override = {
  seleccionada?: boolean
  cantidad?:     number
  costo?:        number | null
}

// ── Componente principal ──────────────────────────────────────────────────────
export default function ComprasTabla({ rows }: { rows: ComprasRow[] }) {
  const router = useRouter()

  // Filtros
  const [filtroUrgencia, setFiltroUrgencia] = useState('Todos')
  const [filtroMarca,    setFiltroMarca]    = useState('Todos')
  const [busqueda,       setBusqueda]       = useState('')

  // Overrides por referencia (ediciones del usuario)
  const [overrides, setOverrides] = useState<Record<string, Override>>({})

  // Estado de navegación a nueva OC
  const [confirmando, setConfirmando] = useState<string | null>(null)

  // Estado TRM
  const [trm, setTrm] = useState<{ usd: { rate: number }; eur: { rate: number } } | null>(null)
  useEffect(() => {
    fetch('/api/trm')
      .then(r => r.json())
      .then(setTrm)
      .catch(err => console.error('Error fetcheando TRM:', err))
  }, [])

  // Estado para mostrar/ocultar lista de FSMs por referencia
  const [fsmExpandido, setFsmExpandido] = useState<Set<string>>(new Set())

  // ── Helpers de override ──
  const getSel      = (ref: string) => overrides[ref]?.seleccionada ?? true
  const getCantidad = (ref: string, sug: number)          => overrides[ref]?.cantidad   ?? sug
  const getCosto    = (ref: string, c: number | null)     =>
    overrides[ref]?.costo !== undefined ? overrides[ref].costo : c

  const setOvr = useCallback((ref: string, partial: Partial<Override>) => {
    setOverrides(prev => ({ ...prev, [ref]: { ...prev[ref], ...partial } }))
  }, [])

  // ── Catálogo de marcas ──
  const marcas = useMemo(() => {
    const set = new Set(rows.map(r => r.marca ?? 'Sin proveedor'))
    return ['Todos', ...Array.from(set).sort()]
  }, [rows])

  // ── Filtrado ──
  const filtradas = useMemo(() => rows.filter(r => {
    if (filtroUrgencia !== 'Todos' && r.urgencia !== filtroUrgencia) return false
    if (filtroMarca    !== 'Todos' && (r.marca ?? 'Sin proveedor') !== filtroMarca) return false
    if (busqueda) {
      const q = busqueda.toLowerCase()
      return r.referencia.toLowerCase().includes(q) ||
        (r.descripcion ?? '').toLowerCase().includes(q) ||
        (r.marca ?? '').toLowerCase().includes(q)
    }
    return true
  }), [rows, filtroUrgencia, filtroMarca, busqueda])

  // ── Agrupación por proveedor ──
  const grupos = useMemo(() => {
    const map: Record<string, ComprasRow[]> = {}
    filtradas.forEach(r => {
      const key = r.marca ?? 'Sin proveedor'
      if (!map[key]) map[key] = []
      map[key].push(r)
    })
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b))
  }, [filtradas])

  // ── KPIs globales ──
  const urgentes   = rows.filter(r => r.urgencia === 'VENCIDO' || r.urgencia === 'URGENTE').length
  const proximas   = rows.filter(r => r.urgencia === 'PRÓXIMO').length
  const valorTotal = rows.reduce((s, r) => s + (Number(r.costo_unitario ?? 0) * r.cantidad_sugerida), 0)

  // KPIs por moneda y total COP
  const valorUSD = rows
    .filter(r => r.moneda === 'USD')
    .reduce((s, r) => s + (Number(r.costo_unitario ?? 0) * r.cantidad_sugerida), 0)
  const valorEUR = rows
    .filter(r => r.moneda === 'EUR')
    .reduce((s, r) => s + (Number(r.costo_unitario ?? 0) * r.cantidad_sugerida), 0)
  const valorTotalCOP = rows.reduce((s, r) => {
    const costo = Number(r.costo_unitario ?? 0)
    const cant = r.cantidad_sugerida
    const moneda = r.moneda ?? 'COP'
    if (moneda === 'COP') return s + costo * cant
    if (!trm) return s
    const rate = moneda === 'EUR' ? trm.eur.rate : trm.usd.rate
    return s + (costo * cant * rate)
  }, 0)

  // ── Calcular subtotal de un grupo (líneas seleccionadas) ──
  function subtotalGrupo(refRows: ComprasRow[]): number {
    return refRows.reduce((s, r) => {
      if (!getSel(r.referencia)) return s
      const cant  = getCantidad(r.referencia, r.cantidad_sugerida)
      const costo = getCosto(r.referencia, r.costo_unitario) ?? 0
      return s + cant * costo
    }, 0)
  }

  // ── Seleccionar / deseleccionar todo el grupo ──
  function toggleTodoGrupo(refRows: ComprasRow[], forzar?: boolean) {
    const estadoActual = refRows.every(r => getSel(r.referencia))
    const nuevoEstado  = forzar !== undefined ? forzar : !estadoActual
    setOverrides(prev => {
      const next = { ...prev }
      refRows.forEach(r => { next[r.referencia] = { ...next[r.referencia], seleccionada: nuevoEstado } })
      return next
    })
  }

  // ── Navegar a Nueva OC ──────────────────────────────────────────────────────
  function handleIrANuevaOC(marca: string, refRows: ComprasRow[]) {
    const lineasSel = refRows.filter(r => getSel(r.referencia))
    if (!lineasSel.length) return

    // Recopilar proyectos únicos de todas las líneas seleccionadas
    const proyectosSet = new Set<string>()
    lineasSel.forEach(r => (r.proyectos_nombres ?? []).forEach(p => proyectosSet.add(p)))

    // Fecha compromiso cliente (FSM) = fecha_entrega_min más próxima
    let fechaCompromisoCliente: string | null = null
    lineasSel.forEach(r => {
      if (r.fecha_entrega_min) {
        if (!fechaCompromisoCliente || r.fecha_entrega_min < fechaCompromisoCliente) {
          fechaCompromisoCliente = r.fecha_entrega_min
        }
      }
    })

    // Fecha llegada proveedor = fecha_limite_oc más próxima (fecha_entrega_min - lead_time)
    let fechaLlegadaProveedor: string | null = null
    lineasSel.forEach(r => {
      if (r.fecha_limite_oc) {
        if (!fechaLlegadaProveedor || r.fecha_limite_oc < fechaLlegadaProveedor) {
          fechaLlegadaProveedor = r.fecha_limite_oc
        }
      }
    })

    const draft = {
      proveedor:               marca,
      proyectos_nombres:       [...proyectosSet],
      fecha_compromiso_cliente: fechaCompromisoCliente,
      fecha_entrega_estimada:   fechaLlegadaProveedor ?? fechaCompromisoCliente,
      lineas: lineasSel.map(r => ({
        referencia:     r.referencia,
        descripcion:    r.descripcion ?? '',
        unidad_medida:  r.unidad_medida ?? '',
        cantidad:       getCantidad(r.referencia, r.cantidad_sugerida),
        costo_unitario: getCosto(r.referencia, r.costo_unitario) ?? null,
        moneda:         r.moneda ?? 'COP',
        fsm_numeros:    r.fsm_numeros,
      })),
    }

    sessionStorage.setItem('nueva_oc_draft', JSON.stringify(draft))
    router.push(`/compras/nueva-oc?proveedor=${encodeURIComponent(marca)}`)
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-5">

      {/* ── KPIs ──────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {[
          { label: 'Total a comprar',             value: rows.length,                        color: 'text-white' },
          { label: 'Urgentes / Vencidas',         value: urgentes,                           color: urgentes > 0 ? 'text-red-400' : 'text-green-400' },
          { label: 'Próximas (30 días)',          value: proximas,                           color: proximas > 0 ? 'text-yellow-400' : 'text-zinc-400' },
          { label: 'Valor estimado OC USD',       value: valorUSD > 0 ? `${valorUSD.toLocaleString('es-CO', { maximumFractionDigits: 0 })} USD` : '—', color: 'text-blue-400' },
          { label: 'Valor estimado OC EUR',       value: valorEUR > 0 ? `${valorEUR.toLocaleString('es-CO', { maximumFractionDigits: 0 })} EUR` : '—', color: 'text-purple-400' },
          { label: 'Valor estimado OC Total COP', value: valorTotalCOP > 0 ? fmtCOP(valorTotalCOP) : '—', color: 'text-green-400' },
        ].map(k => (
          <div key={k.label} className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
            <p className={`text-lg font-bold ${k.color}`}>{k.value}</p>
            <p className="text-zinc-500 text-[11px] mt-1 leading-tight">{k.label}</p>
          </div>
        ))}
      </div>

      {/* ── Filtros ───────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap gap-3 items-center">
        <input
          value={busqueda}
          onChange={e => setBusqueda(e.target.value)}
          placeholder="Buscar referencia o descripción..."
          className="bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500 w-64"
        />
        <select value={filtroMarca} onChange={e => setFiltroMarca(e.target.value)}
          className="bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500">
          {marcas.map(m => <option key={m} value={m}>{m === 'Todos' ? 'Todos los proveedores' : m}</option>)}
        </select>
        <div className="flex gap-1 flex-wrap">
          {URGENCIAS.map(u => (
            <button key={u} onClick={() => setFiltroUrgencia(u)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                filtroUrgencia === u
                  ? 'bg-amber-500 text-black'
                  : 'bg-zinc-900 border border-zinc-700 text-zinc-400 hover:text-white'
              }`}>
              {u}
            </button>
          ))}
        </div>
        <span className="text-zinc-600 text-xs ml-auto">{filtradas.length} referencia(s)</span>
      </div>

      {/* ── Indicador modo compra ─────────────────────────────────────────── */}
      <div className="flex items-center gap-2 bg-blue-500/10 border border-blue-500/25 rounded-lg px-4 py-2.5">
        <span className="text-blue-400 text-sm">💡</span>
        <p className="text-blue-300 text-xs">
          <strong>Modo compra activo:</strong> selecciona las referencias, ajusta cantidades y costos unitarios, luego presiona <strong>Generar OC</strong> por proveedor.
        </p>
      </div>

      {/* ── Tabla agrupada por proveedor ──────────────────────────────────── */}
      {grupos.length === 0 ? (
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl py-16 text-center">
          <p className="text-zinc-500 text-lg">✅ Sin referencias pendientes de compra</p>
          <p className="text-zinc-600 text-sm mt-1">Todo el inventario cubre la demanda activa</p>
        </div>
      ) : (
        <div className="space-y-4">
          {grupos.map(([marca, refRows]) => {
            const lineasSel   = refRows.filter(r => getSel(r.referencia))
            const todasSel    = lineasSel.length === refRows.length
            const algunaSel   = lineasSel.length > 0
            const subtotal    = subtotalGrupo(refRows)
            const tieneAlerta = refRows.some(r => r.urgencia === 'VENCIDO' || r.urgencia === 'URGENTE')
            const enConfirm   = confirmando === marca

            return (
              <div key={marca} className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">

                {/* ── Cabecera del grupo ───────────────────────────────────── */}
                <div className="px-5 py-3 bg-zinc-900/60 border-b border-zinc-800 flex items-center justify-between gap-4 flex-wrap">
                  <div className="flex items-center gap-3">
                    {/* Checkbox seleccionar todo el grupo */}
                    <input
                      type="checkbox"
                      checked={todasSel}
                      ref={el => { if (el) el.indeterminate = algunaSel && !todasSel }}
                      onChange={() => toggleTodoGrupo(refRows)}
                      className="w-4 h-4 accent-amber-500 cursor-pointer"
                      title="Seleccionar / deseleccionar todo el grupo"
                    />
                    <span className="text-white font-semibold">{marca}</span>
                    <span className="bg-zinc-800 text-zinc-400 text-xs px-2 py-0.5 rounded-full">
                      {refRows.length} ref.
                    </span>
                    <span className="text-zinc-500 text-xs">
                      {lineasSel.length} seleccionada(s)
                    </span>
                    {tieneAlerta && (
                      <span className="bg-red-500/20 text-red-400 text-xs px-2 py-0.5 rounded-full border border-red-500/30">
                        ⚠ Requiere atención
                      </span>
                    )}

                    {/* Totales EUR y COP */}
                    {subtotal > 0 && (
                      <div className="flex items-center gap-4">
                        {(() => {
                          let totalEUR = 0
                          let totalCOP = 0

                          refRows.forEach(r => {
                            if (!getSel(r.referencia)) return
                            const cant = r.cantidad_sugerida
                            const costo = r.costo_unitario ?? 0
                            const moneda = r.moneda ?? 'COP'

                            if (moneda === 'COP') {
                              totalCOP += cant * costo
                            } else if (moneda === 'EUR') {
                              totalEUR += cant * costo
                              if (trm) {
                                totalCOP += cant * costo * trm.eur.rate
                              }
                            } else if (moneda === 'USD') {
                              totalEUR += cant * costo
                              if (trm) {
                                totalCOP += cant * costo * trm.usd.rate
                              }
                            }
                          })

                          return (
                            <>
                              {totalEUR > 0 && (
                                <span className="text-sm text-white">EUR: {totalEUR.toLocaleString('es-CO', { maximumFractionDigits: 2 })}</span>
                              )}
                              {totalCOP > 0 && (
                                <span className="text-sm text-green-400 font-semibold">Total COP: {fmtCOP(totalCOP)}</span>
                              )}
                            </>
                          )
                        })()}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-4">

                    {/* Botón Generar OC */}
                    {enConfirm ? (
                      /* Confirmación inline */
                      <div className="flex items-center gap-2">
                        <span className="text-zinc-400 text-xs">¿Preparar OC con {lineasSel.length} ref.?</span>
                        <button
                          onClick={() => handleIrANuevaOC(marca, refRows)}
                          className="bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs px-3 py-1.5 rounded-lg transition-colors"
                        >
                          Sí, continuar
                        </button>
                        <button
                          onClick={() => setConfirmando(null)}
                          className="bg-zinc-700 hover:bg-zinc-600 text-zinc-300 text-xs px-3 py-1.5 rounded-lg transition-colors"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmando(marca)}
                        disabled={!algunaSel}
                        className={`flex items-center gap-2 font-semibold text-sm px-4 py-2 rounded-lg transition-colors ${
                          algunaSel
                            ? 'bg-amber-500 hover:bg-amber-400 text-black'
                            : 'bg-zinc-800 text-zinc-600 cursor-not-allowed'
                        }`}
                      >
                        📋 Generar OC
                      </button>
                    )}
                  </div>
                </div>

                {/* ── Tabla de referencias ─────────────────────────────────── */}
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-white uppercase border-b border-zinc-800 bg-zinc-900/30">
                        <th className="px-3 py-2 w-8">
                          {/* cabecera checkbox */}
                        </th>
                        <th className="text-left px-3 py-2">Referencia</th>
                        <th className="text-left px-3 py-2">Descripción</th>
                        <th className="text-center px-3 py-2">Stock Disponible</th>
                        <th className="text-center px-3 py-2">Stock seguridad</th>
                        <th className="text-center px-3 py-2">Mín. inventario</th>
                        <th className="text-center px-3 py-2">Backorder</th>
                        <th className="text-center px-3 py-2">Cant. Planeada a Comprar</th>
                        <th className="text-center px-3 py-2">Subtotal</th>
                        <th className="text-center px-3 py-2">TRM</th>
                        <th className="text-center px-3 py-2">Total COP</th>
                        <th className="text-center px-3 py-2">Lead</th>
                        <th className="text-center px-3 py-2">Límite OC</th>
                        <th className="text-center px-3 py-2">Urgencia</th>
                        <th className="text-center px-3 py-2">FSMs</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/60">
                      {refRows.map(r => {
                        const sel     = getSel(r.referencia)
                        const cant    = r.cantidad_sugerida
                        const costo   = r.costo_unitario
                        const sub     = (costo ?? 0) * cant
                        const style   = URGENCIA_STYLES[r.urgencia] ?? URGENCIA_STYLES.NORMAL
                        const dl      = diasLabel(r.fecha_limite_oc)

                        return (
                          <tr key={r.referencia}
                            className={`transition-colors ${style.row} ${
                              sel ? 'hover:bg-zinc-900/40' : 'opacity-40 hover:opacity-60'
                            }`}>

                            {/* Checkbox */}
                            <td className="px-3 py-2.5 text-center">
                              <input
                                type="checkbox"
                                checked={sel}
                                onChange={e => setOvr(r.referencia, { seleccionada: e.target.checked })}
                                className="w-4 h-4 accent-amber-500 cursor-pointer"
                              />
                            </td>

                            {/* Referencia */}
                            <td className="px-3 py-2.5 text-amber-400 font-medium whitespace-nowrap">
                              {r.referencia}
                            </td>

                            {/* Descripción */}
                            <td className="px-3 py-2.5 text-zinc-300 max-w-[160px] truncate" title={r.descripcion ?? ''}>
                              {r.descripcion ?? '—'}
                            </td>

                            {/* Stock disponible */}
                            <td className="px-3 py-2.5 text-center font-semibold text-white">
                              {r.stock_disponible.toLocaleString()}
                            </td>

                            {/* Stock de seguridad */}
                            <td className="px-3 py-2.5 text-center text-white">
                              {r.stock_seguridad ? r.stock_seguridad.toLocaleString() : '—'}
                            </td>

                            {/* Mínimo de inventario */}
                            <td className="px-3 py-2.5 text-center text-white">
                              {r.stock_min !== null ? r.stock_min.toLocaleString() : '—'}
                            </td>

                            {/* Backorder (Brecha/Faltantes FSM) */}
                            <td className="px-3 py-2.5 text-center text-white font-bold">
                              {r.brecha > 0 ? r.brecha.toLocaleString() : '—'}
                            </td>

                            {/* Cantidad Planeada (sugerida, fija) */}
                            <td className="px-3 py-2.5 text-center">
                              <span className="font-semibold text-red-400">{r.cantidad_sugerida.toLocaleString()}</span>
                            </td>


                            {/* Subtotal calculado */}
                            <td className="px-3 py-2.5 text-center font-semibold">
                              {sub > 0
                                ? <span className="text-white">{fmtCOP(sub)}</span>
                                : <span className="text-zinc-600">—</span>
                              }
                            </td>

                            {/* TRM: muestra la tasa según la moneda del producto */}
                            <td className="px-3 py-2.5 text-center text-white">
                              {(() => {
                                const moneda = r.moneda ?? 'COP'
                                if (moneda === 'COP' || !trm) return <span className="text-zinc-600">—</span>
                                const rate = moneda === 'EUR' ? trm.eur.rate : trm.usd.rate
                                return (
                                  <span title={`1 ${moneda} = ${rate.toLocaleString('es-CO')} COP`}>
                                    {rate.toLocaleString('es-CO', { maximumFractionDigits: 0 })}
                                    <span className="text-zinc-600 ml-1">{moneda}</span>
                                  </span>
                                )
                              })()}
                            </td>

                            {/* Total COP = subtotal (moneda extranjera) × TRM */}
                            <td className="px-3 py-2.5 text-center font-semibold">
                              {(() => {
                                const moneda = r.moneda ?? 'COP'
                                if (moneda === 'COP') return <span className="text-white">{sub > 0 ? fmtCOP(sub) : '—'}</span>
                                if (!trm || sub === 0) return <span className="text-zinc-600">—</span>
                                const rate = moneda === 'EUR' ? trm.eur.rate : trm.usd.rate
                                return <span className="text-green-400">{fmtCOP(sub * rate)}</span>
                              })()}
                            </td>

                            {/* Lead time */}
                            <td className="px-3 py-2.5 text-center text-white">
                              {r.lead_time_dias ? `${r.lead_time_dias}d` : '—'}
                            </td>

                            {/* Fecha límite OC */}
                            <td className="px-3 py-2.5 text-center">
                              <p className="text-zinc-300">{fmtFecha(r.fecha_limite_oc)}</p>
                              <p className={`${dl.color}`}>{dl.txt}</p>
                            </td>

                            {/* Urgencia */}
                            <td className="px-3 py-2.5 text-center">
                              <span className={`px-2 py-0.5 rounded font-medium ${style.badge}`}>
                                {r.urgencia}
                              </span>
                            </td>

                            {/* FSMs */}
                            <td className="px-3 py-2.5 text-center">
                              {r.fsm_count > 0 ? (
                                <div className="inline-flex flex-col items-center gap-1">
                                  <button
                                    onClick={() => {
                                      setFsmExpandido(prev => {
                                        const next = new Set(prev)
                                        next.has(r.referencia) ? next.delete(r.referencia) : next.add(r.referencia)
                                        return next
                                      })
                                    }}
                                    className="bg-amber-500/20 text-amber-400 px-2 py-0.5 rounded-full font-semibold border border-amber-500/30 hover:bg-amber-500/30 transition-colors cursor-pointer">
                                    {r.fsm_count} FSM{r.fsm_count > 1 ? 's' : ''}
                                  </button>
                                  {fsmExpandido.has(r.referencia) && (
                                    <div className="text-zinc-400 max-w-[140px] flex flex-wrap gap-1 justify-center mt-1">
                                      {r.fsm_numeros.map((fsm, idx) => (
                                        <Link
                                          key={fsm}
                                          href={`/ventas/pedidos/${r.fsm_ids[idx]}?from=/compras`}
                                          className="bg-zinc-800 px-1.5 py-0.5 rounded whitespace-nowrap border border-zinc-700 text-amber-400 hover:bg-amber-500/20 hover:border-amber-500/50 transition-colors">
                                          {fsm}
                                        </Link>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              ) : '—'}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>

                    {/* Footer del grupo */}
                    {subtotal > 0 && (
                      <tfoot>
                        <tr className="border-t border-zinc-700 bg-zinc-900/40">
                          <td colSpan={20} className="px-3 py-2 text-xs text-zinc-500 font-medium">
                            Total seleccionado — {lineasSel.length} de {refRows.length} ref.
                          </td>
                          <td colSpan={4} />
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>

              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
