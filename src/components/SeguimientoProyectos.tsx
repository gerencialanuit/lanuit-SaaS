'use client'
import { useState, useMemo } from 'react'
import Link from 'next/link'

type Fila = {
  id:                string
  numero_cotizacion: string
  nombre_proyecto:   string
  comercial:         string
  cliente:           string
  estado:            string
  fecha_solicitud:   string | null
  fecha_vigencia:    string | null
  total:             number
  visitas:           number
  fsm:               string | null
}

const ESTADO_STYLE: Record<string, string> = {
  'Borrador': 'bg-zinc-700/60 text-zinc-300 border-zinc-600',
  'Enviada':  'bg-blue-500/20 text-blue-400 border-blue-500/30',
  'Aprobada': 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
}

const ESTADOS = ['Todos', 'Borrador', 'Enviada', 'Aprobada']

function fmtCOP(n: number) {
  return '$ ' + Math.round(n).toLocaleString('es-CO')
}

function fmtFecha(s: string | null) {
  if (!s) return '—'
  const [y, m, d] = s.split('-')
  return `${d}/${m}/${y}`
}

function diasRestantes(vigencia: string | null): number | null {
  if (!vigencia) return null
  const hoy  = new Date(); hoy.setHours(0, 0, 0, 0)
  const vig  = new Date(vigencia + 'T00:00:00')
  return Math.ceil((vig.getTime() - hoy.getTime()) / 86_400_000)
}

function VigenciaBadge({ fecha }: { fecha: string | null }) {
  const dias = diasRestantes(fecha)
  if (dias === null) return <span className="text-zinc-600">—</span>
  if (dias < 0)
    return <span className="text-red-400 text-xs font-medium">Vencida hace {Math.abs(dias)}d</span>
  if (dias === 0)
    return <span className="text-orange-400 text-xs font-semibold animate-pulse">Vence hoy</span>
  if (dias <= 7)
    return <span className="text-orange-400 text-xs font-medium">En {dias}d · {fmtFecha(fecha)}</span>
  if (dias <= 30)
    return <span className="text-yellow-400 text-xs">En {dias}d · {fmtFecha(fecha)}</span>
  return <span className="text-zinc-400 text-xs">{fmtFecha(fecha)}</span>
}

export default function SeguimientoProyectos({ filas }: { filas: Fila[] }) {
  const [busqueda,      setBusqueda]      = useState('')
  const [filtroEstado,  setFiltroEstado]  = useState('Todos')
  const [filtroComercial, setFiltroComercial] = useState('Todos')
  const [orden,         setOrden]         = useState<'vigencia' | 'valor' | 'fecha'>('vigencia')

  // Comerciales únicos
  const comerciales = useMemo(() =>
    ['Todos', ...new Set(filas.map(f => f.comercial).filter(c => c !== '—').sort())],
    [filas]
  )

  // Filtrar y ordenar
  const filtradas = useMemo(() => {
    let r = filas.filter(f => {
      const txt = busqueda.toLowerCase()
      const matchTxt = !txt ||
        f.nombre_proyecto.toLowerCase().includes(txt) ||
        f.cliente.toLowerCase().includes(txt) ||
        f.numero_cotizacion.toLowerCase().includes(txt)
      const matchEst = filtroEstado === 'Todos' || f.estado === filtroEstado
      const matchCom = filtroComercial === 'Todos' || f.comercial === filtroComercial
      return matchTxt && matchEst && matchCom
    })
    if (orden === 'vigencia') r = r.sort((a, b) => {
      const da = diasRestantes(a.fecha_vigencia) ?? 9999
      const db = diasRestantes(b.fecha_vigencia) ?? 9999
      return da - db
    })
    if (orden === 'valor')   r = r.sort((a, b) => b.total - a.total)
    if (orden === 'fecha')   r = r.sort((a, b) =>
      (b.fecha_solicitud ?? '').localeCompare(a.fecha_solicitud ?? ''))
    return r
  }, [filas, busqueda, filtroEstado, filtroComercial, orden])

  // Stats
  const totalValor   = filas.reduce((s, f) => s + f.total, 0)
  const porEstado    = ESTADOS.slice(1).map(e => ({ e, n: filas.filter(f => f.estado === e).length }))
  const vencenPronto = filas.filter(f => { const d = diasRestantes(f.fecha_vigencia); return d !== null && d >= 0 && d <= 7 }).length

  const ColBtn = ({ col, label }: { col: typeof orden; label: string }) => (
    <button onClick={() => setOrden(col)}
      className={`text-xs px-2 py-0.5 rounded transition-colors ${orden === col ? 'bg-amber-500/20 text-amber-400' : 'text-zinc-500 hover:text-zinc-300'}`}>
      {label} {orden === col ? '↓' : ''}
    </button>
  )

  return (
    <div className="space-y-6">

      {/* ── Encabezado ── */}
      <div>
        <h1 className="text-2xl font-bold text-white">Seguimiento de Proyectos</h1>
        <p className="text-zinc-500 text-sm mt-0.5">Proyectos con cotización activa — {filas.length} en curso</p>
      </div>

      {/* ── Stats ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
          <p className="text-xs text-zinc-500 mb-1">Total proyectos abiertos</p>
          <p className="text-2xl font-bold text-white">{filas.length}</p>
        </div>
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
          <p className="text-xs text-zinc-500 mb-1">Valor total en juego</p>
          <p className="text-xl font-bold text-amber-400">{fmtCOP(totalValor)}</p>
        </div>
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
          <p className="text-xs text-zinc-500 mb-2">Por estado</p>
          <div className="flex flex-wrap gap-2">
            {porEstado.map(({ e, n }) => (
              <span key={e} className={`text-xs px-2 py-0.5 rounded-full border ${ESTADO_STYLE[e] ?? ''}`}>
                {e} · {n}
              </span>
            ))}
          </div>
        </div>
        <div className={`border rounded-xl p-4 ${vencenPronto > 0 ? 'bg-orange-500/5 border-orange-500/30' : 'bg-zinc-950 border-zinc-800'}`}>
          <p className="text-xs text-zinc-500 mb-1">Vencen en 7 días</p>
          <p className={`text-2xl font-bold ${vencenPronto > 0 ? 'text-orange-400' : 'text-white'}`}>{vencenPronto}</p>
        </div>
      </div>

      {/* ── Filtros ── */}
      <div className="flex flex-wrap gap-3 items-center">
        <input
          value={busqueda} onChange={e => setBusqueda(e.target.value)}
          placeholder="Buscar proyecto, cliente o cotización…"
          className="flex-1 min-w-56 bg-zinc-900 border border-zinc-700 rounded-lg px-4 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500"
        />
        {/* Estado */}
        <div className="flex gap-1 bg-zinc-900/60 p-1 rounded-xl border border-zinc-800">
          {ESTADOS.map(e => (
            <button key={e} onClick={() => setFiltroEstado(e)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                filtroEstado === e ? 'bg-amber-500 text-black' : 'text-zinc-400 hover:text-white'
              }`}>
              {e}
            </button>
          ))}
        </div>
        {/* Comercial */}
        <select value={filtroComercial} onChange={e => setFiltroComercial(e.target.value)}
          className="bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500">
          {comerciales.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        {/* Orden */}
        <div className="flex items-center gap-1 text-xs text-zinc-600">
          <span>Ordenar:</span>
          <ColBtn col="vigencia" label="Vigencia" />
          <ColBtn col="valor"    label="Valor" />
          <ColBtn col="fecha"    label="Reciente" />
        </div>
      </div>

      {/* ── Tabla ── */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-zinc-500 text-xs uppercase border-b border-zinc-800 bg-zinc-900/40">
              <th className="text-left px-5 py-3">Proyecto</th>
              <th className="text-left px-5 py-3">Cliente</th>
              <th className="text-left px-5 py-3">Comercial</th>
              <th className="text-left px-5 py-3">Cotización</th>
              <th className="text-right px-5 py-3">Valor</th>
              <th className="text-center px-5 py-3">Estado</th>
              <th className="text-center px-5 py-3">Vigencia</th>
              <th className="text-center px-5 py-3">FSM</th>
              <th className="text-center px-5 py-3">Visitas</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/60">
            {filtradas.map(f => {
              const dias = diasRestantes(f.fecha_vigencia)
              const rowAlert = dias !== null && dias < 0
              return (
                <tr key={f.id} className={`hover:bg-zinc-900/40 transition-colors ${rowAlert ? 'bg-red-500/3' : ''}`}>

                  {/* Proyecto */}
                  <td className="px-5 py-3">
                    <Link href={`/ventas/cotizaciones/${f.id}`}
                      className="text-white font-medium hover:text-amber-400 transition-colors line-clamp-1">
                      {f.nombre_proyecto}
                    </Link>
                  </td>

                  {/* Cliente */}
                  <td className="px-5 py-3 text-zinc-300">{f.cliente}</td>

                  {/* Comercial */}
                  <td className="px-5 py-3 text-zinc-400 text-xs">{f.comercial}</td>

                  {/* Cotización */}
                  <td className="px-5 py-3">
                    <Link href={`/ventas/cotizaciones/${f.id}`}
                      className="text-amber-400 hover:text-amber-300 font-mono text-xs transition-colors">
                      {f.numero_cotizacion}
                    </Link>
                    {f.fecha_solicitud && (
                      <p className="text-zinc-600 text-[10px] mt-0.5">{fmtFecha(f.fecha_solicitud)}</p>
                    )}
                  </td>

                  {/* Valor */}
                  <td className="px-5 py-3 text-right">
                    <span className="text-white font-semibold">{fmtCOP(f.total)}</span>
                  </td>

                  {/* Estado */}
                  <td className="px-5 py-3 text-center">
                    <span className={`text-xs px-2.5 py-1 rounded-full border ${ESTADO_STYLE[f.estado] ?? 'bg-zinc-800 text-zinc-400 border-zinc-700'}`}>
                      {f.estado}
                    </span>
                  </td>

                  {/* Vigencia */}
                  <td className="px-5 py-3 text-center">
                    <VigenciaBadge fecha={f.fecha_vigencia} />
                  </td>

                  {/* FSM */}
                  <td className="px-5 py-3 text-center">
                    {f.fsm
                      ? <span className="text-xs font-mono text-purple-400">{f.fsm}</span>
                      : <span className="text-zinc-700 text-xs">—</span>
                    }
                  </td>

                  {/* Visitas */}
                  <td className="px-5 py-3 text-center">
                    {f.visitas > 0
                      ? <span className="text-xs px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-400">{f.visitas}</span>
                      : <span className="text-zinc-700 text-xs">—</span>
                    }
                  </td>

                </tr>
              )
            })}
            {filtradas.length === 0 && (
              <tr>
                <td colSpan={9} className="px-5 py-16 text-center text-zinc-600">
                  No hay proyectos con cotizaciones abiertas
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {/* Footer con totales filtrados */}
        {filtradas.length > 0 && (
          <div className="px-5 py-3 border-t border-zinc-800 bg-zinc-900/30 flex items-center justify-between text-xs text-zinc-500">
            <span>{filtradas.length} proyecto{filtradas.length !== 1 ? 's' : ''} mostrado{filtradas.length !== 1 ? 's' : ''}</span>
            <span>Total filtrado: <span className="text-amber-400 font-semibold">{fmtCOP(filtradas.reduce((s, f) => s + f.total, 0))}</span></span>
          </div>
        )}
      </div>

    </div>
  )
}
