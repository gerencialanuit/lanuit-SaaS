'use client'
import { useState, useMemo, Fragment } from 'react'
import Link from 'next/link'
import LlenadoFSMTabla, { type LineaLlenado } from '@/components/LlenadoFSMTabla'

// ── Tipos ─────────────────────────────────────────────────────────────────────
type Pedido = {
  id: string
  numero_fsm: string
  nombre_proyecto: string
  numero_cotizacion: string | null
  cotizacion_id: string | null
  comercial_solicita: string
  fecha_solicitud: string | null
  fecha_planeada_entrega: string | null
  estado: string
  estado_abastecimiento: string | null
  refs: number
  subtotal: number
  cliente_nombre: string
  estado_oc: string | null
  oc_count: number
  estado_despacho: string | null
  despacho_count: number
}

type Props = {
  pedidos:      Pedido[]
  total:        number
  pendientes:   number
  enProceso:    number
  completados:  number
  lineasLlenado?: LineaLlenado[]
}

// ── Constantes ────────────────────────────────────────────────────────────────
const ESTADO_STYLES: Record<string, string> = {
  'Pendiente':   'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30',
  'En proceso':  'bg-blue-500/20 text-blue-400 border border-blue-500/30',
  'Completado':  'bg-green-500/20 text-green-400 border border-green-500/30',
  'Cancelado':   'bg-red-500/20 text-red-400 border border-red-500/30',
}

// Estado abastecimiento — resultado de la revisión por el área de abastecimiento
const ESTADO_ABAST_STYLES: Record<string, string> = {
  'Pendiente Aprobación': 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30',
  'Aprobado':             'bg-green-500/20 text-green-400 border border-green-500/30',
  'Rechazado':            'bg-red-500/20 text-red-400 border border-red-500/30',
}

const ESTADO_OC_STYLES: Record<string, string> = {
  'Borrador':   'bg-zinc-700/50 text-zinc-400 border border-zinc-600',
  'Enviada':    'bg-blue-500/20 text-blue-400 border border-blue-500/30',
  'Confirmada': 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30',
  'Recibida':   'bg-green-500/20 text-green-400 border border-green-500/30',
}

const ESTADO_DESP_STYLES: Record<string, string> = {
  'Preparando': 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30',
  'Despachado': 'bg-blue-500/20 text-blue-400 border border-blue-500/30',
  'Entregado':  'bg-green-500/20 text-green-400 border border-green-500/30',
}

const fmtCOP = (v: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v)

const fmtFecha = (iso: string | null) => {
  if (!iso) return '—'
  const [y, m, d] = iso.split('T')[0].split('-')
  return `${d}/${m}/${y}`
}

// ── Componente ────────────────────────────────────────────────────────────────
export default function PedidosTabla({ pedidos, total, pendientes, enProceso, completados, lineasLlenado }: Props) {
  const [tab,      setTab]      = useState<'listado' | 'comercial' | 'cliente' | 'llenado'>('listado')
  const [busqueda, setBusqueda] = useState('')
  const [filtroEstado, setFiltroEstado] = useState<string>('todos')

  // expandidos para vistas agrupadas
  const [expandedGrupo, setExpandedGrupo] = useState<Record<string, boolean>>({})

  // ── Filtrado ──
  const filtrados = useMemo(() => {
    let f = pedidos
    if (busqueda.trim()) {
      const q = busqueda.toLowerCase()
      f = f.filter(p =>
        p.numero_fsm.toLowerCase().includes(q) ||
        p.nombre_proyecto.toLowerCase().includes(q) ||
        p.comercial_solicita?.toLowerCase().includes(q) ||
        p.cliente_nombre?.toLowerCase().includes(q) ||
        (p.numero_cotizacion ?? '').toLowerCase().includes(q) ||
        (p.cotizacion_id ?? '').toLowerCase().includes(q)
      )
    }
    if (filtroEstado !== 'todos') f = f.filter(p => p.estado === filtroEstado)
    return f
  }, [pedidos, busqueda, filtroEstado])

  // ── KPIs de los filtrados ──
  const subtotalTotal = useMemo(() => filtrados.reduce((s, p) => s + p.subtotal, 0), [filtrados])

  // ── Agrupación por comercial ──
  const porComercial = useMemo(() => {
    const mapa: Record<string, { nombre: string; pedidos: Pedido[]; subtotal: number; estados: Record<string, number> }> = {}
    filtrados.forEach(p => {
      const k = p.comercial_solicita?.trim() || 'Sin asignar'
      if (!mapa[k]) mapa[k] = { nombre: k, pedidos: [], subtotal: 0, estados: {} }
      mapa[k].pedidos.push(p)
      mapa[k].subtotal += p.subtotal
      mapa[k].estados[p.estado] = (mapa[k].estados[p.estado] ?? 0) + 1
    })
    return Object.values(mapa).sort((a, b) => b.subtotal - a.subtotal)
  }, [filtrados])

  // ── Agrupación por cliente ──
  const porCliente = useMemo(() => {
    const mapa: Record<string, { nombre: string; pedidos: Pedido[]; subtotal: number; estados: Record<string, number> }> = {}
    filtrados.forEach(p => {
      const k = p.cliente_nombre?.trim() || 'Sin cliente'
      if (!mapa[k]) mapa[k] = { nombre: k, pedidos: [], subtotal: 0, estados: {} }
      mapa[k].pedidos.push(p)
      mapa[k].subtotal += p.subtotal
      mapa[k].estados[p.estado] = (mapa[k].estados[p.estado] ?? 0) + 1
    })
    return Object.values(mapa).sort((a, b) => b.subtotal - a.subtotal)
  }, [filtrados])

  const toggleGrupo = (key: string) => setExpandedGrupo(p => ({ ...p, [key]: !p[key] }))

  // ── Render fila de pedido (reutilizable) ──
  function FilaPedido({ p, small = false }: { p: Pedido; small?: boolean }) {
    const sz = small ? 'text-[11px]' : 'text-xs'
    return (
      <tr className={`hover:bg-zinc-900/50 transition-colors border-b border-zinc-800/40 ${small ? 'bg-zinc-900/20' : ''}`}>
        <td className={`px-4 py-2.5 ${small ? 'pl-10' : ''}`}>
          <Link href={`/ventas/pedidos/${p.id}`}
            className={`font-mono text-amber-400 hover:text-amber-300 font-semibold ${sz}`}>
            {p.numero_fsm}
          </Link>
        </td>
        <td className={`px-4 py-2.5 text-zinc-300 ${sz} max-w-[180px] truncate`}>{p.nombre_proyecto}</td>
        {!small && <td className={`px-4 py-2.5 text-zinc-400 ${sz}`}>{p.cliente_nombre}</td>}
        {!small && (
          <td className={`px-4 py-2.5 font-mono ${sz}`}>
            {p.cotizacion_id
              ? <Link href={`/ventas/cotizaciones/${p.cotizacion_id}`}
                  className="text-amber-400/80 hover:text-amber-300 hover:underline underline-offset-2 transition-colors">
                  {p.numero_cotizacion ?? p.cotizacion_id}
                </Link>
              : <span className="text-zinc-600">—</span>}
          </td>
        )}
        {!small && <td className={`px-4 py-2.5 text-zinc-400 ${sz}`}>{p.comercial_solicita}</td>}
        <td className={`px-4 py-2.5 text-zinc-400 ${sz}`}>{fmtFecha(p.fecha_solicitud)}</td>
        <td className={`px-4 py-2.5 text-zinc-400 ${sz}`}>{fmtFecha(p.fecha_planeada_entrega)}</td>
        <td className="px-4 py-2.5 text-center">
          <span className="bg-zinc-800 text-zinc-300 px-2 py-0.5 rounded-full text-xs font-semibold">{p.refs}</span>
        </td>
        <td className={`px-4 py-2.5 text-right font-mono ${sz} font-semibold`}>
          {p.subtotal > 0
            ? <span className="text-white">{fmtCOP(p.subtotal)}</span>
            : <span className="text-zinc-600">—</span>}
        </td>
        <td className="px-4 py-2.5 text-center">
          {p.estado_abastecimiento ? (
            <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${ESTADO_ABAST_STYLES[p.estado_abastecimiento] ?? 'bg-zinc-800 text-zinc-400 border-zinc-700'}`}>
              {p.estado_abastecimiento}
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded-full text-xs font-medium border bg-zinc-800 text-zinc-500 border-zinc-700">
              Sin revisar
            </span>
          )}
        </td>
        {/* Estado OC */}
        {!small && (
          <td className="px-4 py-2.5 text-center">
            {p.estado_oc ? (
              <div className="flex flex-col items-center gap-0.5">
                <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${ESTADO_OC_STYLES[p.estado_oc] ?? 'bg-zinc-800 text-zinc-400 border-zinc-700'}`}>
                  {p.estado_oc}
                </span>
                {p.oc_count > 1 && (
                  <span className="text-[10px] text-zinc-600">{p.oc_count} OCs</span>
                )}
              </div>
            ) : (
              <span className="text-zinc-700 text-xs">—</span>
            )}
          </td>
        )}
        {/* Estado Despacho */}
        {!small && (
          <td className="px-4 py-2.5 text-center">
            {p.estado_despacho ? (
              <div className="flex flex-col items-center gap-0.5">
                <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${ESTADO_DESP_STYLES[p.estado_despacho] ?? 'bg-zinc-800 text-zinc-400 border-zinc-700'}`}>
                  {p.estado_despacho}
                </span>
                {p.despacho_count > 1 && (
                  <span className="text-[10px] text-zinc-600">{p.despacho_count} despachos</span>
                )}
              </div>
            ) : (
              <span className="text-zinc-700 text-xs">—</span>
            )}
          </td>
        )}
      </tr>
    )
  }

  // ── Render tabla de grupo (comercial o cliente) ──
  function TablaGrupo({ grupos }: { grupos: { nombre: string; pedidos: Pedido[]; subtotal: number; estados: Record<string, number> }[] }) {
    return (
      <div className="space-y-3">
        {grupos.length === 0 && (
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-10 text-center">
            <p className="text-zinc-500 text-sm">Sin registros con los filtros seleccionados</p>
          </div>
        )}
        {grupos.map(g => {
          const key = g.nombre
          const exp = expandedGrupo[key]
          return (
            <div key={key} className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
              {/* Header del grupo */}
              <button onClick={() => toggleGrupo(key)}
                className="w-full px-5 py-3 bg-zinc-900/50 border-b border-zinc-800 flex items-center justify-between gap-4 hover:bg-zinc-900/80 transition-colors text-left">
                <div className="flex items-center gap-3">
                  <span className="text-zinc-500 font-mono text-xs">{exp ? '▼' : '▶'}</span>
                  <div className="w-8 h-8 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 text-sm font-bold shrink-0">
                    {g.nombre.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-white font-semibold text-sm">{g.nombre}</p>
                    <p className="text-zinc-500 text-xs">{g.pedidos.length} FSM</p>
                  </div>
                </div>
                <div className="flex items-center gap-6">
                  {/* Badges de estado */}
                  <div className="flex items-center gap-2">
                    {Object.entries(g.estados).map(([est, cnt]) => (
                      <span key={est} className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${ESTADO_STYLES[est] ?? 'bg-zinc-800 text-zinc-400 border-zinc-700'}`}>
                        {cnt} {est}
                      </span>
                    ))}
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-zinc-500 uppercase tracking-wider">Subtotal</p>
                    <p className={`font-mono font-bold text-sm ${g.subtotal > 0 ? 'text-amber-400' : 'text-zinc-500'}`}>
                      {g.subtotal > 0 ? fmtCOP(g.subtotal) : '—'}
                    </p>
                  </div>
                </div>
              </button>

              {/* Tabla interna */}
              {exp && (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-zinc-500 text-[10px] uppercase tracking-wider border-b border-zinc-800 bg-zinc-900/30">
                        <th className="text-left px-4 py-2 font-medium">FSM</th>
                        <th className="text-left px-4 py-2 font-medium">Proyecto</th>
                        <th className="text-left px-4 py-2 font-medium">F. Solicitud</th>
                        <th className="text-left px-4 py-2 font-medium">F. Entrega</th>
                        <th className="text-center px-4 py-2 font-medium">Refs</th>
                        <th className="text-right px-4 py-2 font-medium">Subtotal</th>
                        <th className="text-center px-4 py-2 font-medium">Estado Abast.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.pedidos.map(p => <FilaPedido key={p.id} p={p} small />)}
                    </tbody>
                    {g.subtotal > 0 && (
                      <tfoot>
                        <tr className="border-t border-zinc-700 bg-zinc-900/40">
                          <td colSpan={5} className="px-4 py-2 text-xs text-zinc-500 font-medium">Total {g.nombre}</td>
                          <td className="px-4 py-2 text-right font-mono font-bold text-amber-400 text-sm">{fmtCOP(g.subtotal)}</td>
                          <td />
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              )}
            </div>
          )
        })}
      </div>
    )
  }

  return (
    <div className="space-y-5">

      {/* ── Header ── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Solicitudes de Material (FSM)</h1>
          <p className="text-zinc-400 text-sm">Gestión y seguimiento de formatos de solicitud comercial</p>
        </div>
        <Link href="/ventas/pedidos/nuevo"
          className="bg-amber-500 hover:bg-amber-400 text-gray-900 font-semibold px-4 py-2 rounded-lg text-sm transition-colors">
          + Nuevo FSM
        </Link>
      </div>

      {/* ── KPIs ── */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: 'Total FSM',     value: total,       color: 'text-white',       fmt: false },
          { label: 'Pendientes',    value: pendientes,  color: 'text-yellow-400',  fmt: false },
          { label: 'En proceso',    value: enProceso,   color: 'text-blue-400',    fmt: false },
          { label: 'Completados',   value: completados, color: 'text-green-400',   fmt: false },
          { label: 'Subtotal total',value: subtotalTotal, color: 'text-amber-400', fmt: true  },
        ].map(c => (
          <div key={c.label} className="bg-zinc-950 rounded-xl border border-zinc-800 p-4 text-center">
            <p className={`text-2xl font-bold font-mono ${c.color}`}>
              {c.fmt ? fmtCOP(c.value) : c.value}
            </p>
            <p className="text-xs text-zinc-500 mt-1 uppercase tracking-wider">{c.label}</p>
          </div>
        ))}
      </div>

      {/* ── Tabs ── */}
      <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-800 rounded-xl p-1 w-fit flex-wrap">
        {([
          { key: 'listado',    label: '📋 Listado'              },
          { key: 'comercial',  label: '🧑‍💼 Por comercial'       },
          { key: 'cliente',    label: '👥 Por cliente'           },
          { key: 'llenado',    label: '📦 Estado Llenado FSM'   },
        ] as const).map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              tab === t.key ? 'bg-amber-500 text-black' : 'text-zinc-400 hover:text-white'
            }`}>
            {t.label}
          </button>
        ))}
      </div>

      {/* ── Filtros (compartidos) ── */}
      <div className="flex items-center gap-3 flex-wrap">
        <input
          type="text"
          value={busqueda}
          onChange={e => setBusqueda(e.target.value)}
          placeholder="Buscar FSM, proyecto, comercial, cliente, cotización..."
          className="flex-1 min-w-[260px] bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500"
        />
        <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-700 rounded-lg p-0.5">
          {(['todos', 'Pendiente', 'En proceso', 'Completado', 'Cancelado'] as const).map(f => (
            <button key={f} onClick={() => setFiltroEstado(f)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                filtroEstado === f ? 'bg-amber-500 text-black' : 'text-zinc-400 hover:text-white'
              }`}>
              {f === 'todos' ? 'Todos' : f}
            </button>
          ))}
        </div>
      </div>

      {/* ══ TAB: LISTADO ══════════════════════════════════════════════════════ */}
      {tab === 'listado' && (
        <div className="bg-zinc-950 rounded-xl border border-zinc-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-zinc-500 text-xs uppercase tracking-wider border-b border-zinc-800 bg-zinc-900/60">
                  <th className="text-left px-4 py-3 font-medium">FSM</th>
                  <th className="text-left px-4 py-3 font-medium">Proyecto</th>
                  <th className="text-left px-4 py-3 font-medium">Cliente</th>
                  <th className="text-left px-4 py-3 font-medium">Cotización</th>
                  <th className="text-left px-4 py-3 font-medium">Comercial</th>
                  <th className="text-left px-4 py-3 font-medium">F. Solicitud</th>
                  <th className="text-left px-4 py-3 font-medium">F. Entrega</th>
                  <th className="text-center px-4 py-3 font-medium">Refs</th>
                  <th className="text-right px-4 py-3 font-medium">Subtotal</th>
                  <th className="text-center px-4 py-3 font-medium">Aprobación Abastecimiento</th>
                  <th className="text-center px-4 py-3 font-medium">Estado OC</th>
                  <th className="text-center px-4 py-3 font-medium">Despacho</th>
                </tr>
              </thead>
              <tbody>
                {filtrados.map(p => <FilaPedido key={p.id} p={p} />)}
                {filtrados.length === 0 && (
                  <tr>
                    <td colSpan={12} className="px-4 py-16 text-center text-zinc-500 text-sm">
                      Sin FSM con los filtros seleccionados.{' '}
                      <Link href="/ventas/pedidos/nuevo" className="text-amber-400 hover:underline">Crear el primero →</Link>
                    </td>
                  </tr>
                )}
              </tbody>
              {filtrados.length > 0 && subtotalTotal > 0 && (
                <tfoot>
                  <tr className="border-t border-zinc-700 bg-zinc-900/60">
                    <td colSpan={8} className="px-4 py-2.5 text-xs text-zinc-500 font-medium">
                      Total — {filtrados.length} FSM
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-amber-400">{fmtCOP(subtotalTotal)}</td>
                    <td /><td /><td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}

      {/* ══ TAB: POR COMERCIAL ════════════════════════════════════════════════ */}
      {tab === 'comercial' && <TablaGrupo grupos={porComercial} />}

      {/* ══ TAB: POR CLIENTE ══════════════════════════════════════════════════ */}
      {tab === 'cliente' && <TablaGrupo grupos={porCliente} />}

      {/* ══ TAB: ESTADO LLENADO FSM ═══════════════════════════════════════════ */}
      {tab === 'llenado' && <LlenadoFSMTabla lineas={lineasLlenado ?? []} />}

    </div>
  )
}
