'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import RegistroRecepcionModal, { type LineaOCModal } from './RegistroRecepcionModal'
import { actualizarRecepcionLinea, agregarLineaOC } from '@/app/actions'

type LineaOC = {
  id: string
  referencia: string
  descripcion: string | null
  unidad_medida: string | null
  cantidad_solicitada: number
  cantidad_recibida: number
  costo_unitario: number | null
  moneda: string | null
  subtotal: number | null
  fsm_numeros: string[] | null
  estado_linea_oc: string
}

type Props = {
  lineas: LineaOC[]
  ocId: string
}

const ESTADO_LINEA: Record<string, { badge: string; label: string; dot: string }> = {
  'Pendiente':  { badge: 'bg-zinc-800 text-zinc-400 border border-zinc-700',           dot: 'bg-zinc-500',   label: 'Pendiente' },
  'Parcial':    { badge: 'bg-amber-500/10 text-amber-400 border border-amber-500/25',  dot: 'bg-amber-400',  label: 'Parcial' },
  'Completada': { badge: 'bg-green-500/10 text-green-400 border border-green-500/25',  dot: 'bg-green-400',  label: 'Completada' },
  'Cancelada':  { badge: 'bg-red-500/10 text-red-400 border border-red-500/25',        dot: 'bg-red-400',    label: 'Cancelada' },
}

const fmtCOP = (v: number | null) =>
  v != null ? new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v) : '—'

const fmtNum = (v: number) =>
  new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 }).format(v)

const INP = 'w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-white text-sm placeholder-zinc-600 focus:outline-none focus:border-amber-500'

export default function LineasOCTabla({ lineas, ocId }: Props) {
  const router = useRouter()
  const [modalAbierto,      setModalAbierto]      = useState(false)
  const [lineaSeleccionada, setLineaSeleccionada] = useState<LineaOCModal | null>(null)
  const [lineasLocales,     setLineasLocales]     = useState(lineas)
  const [cargando,          setCargando]          = useState<string | null>(null)

  const [agregando,   setAgregando]   = useState(false)
  const [nuevaLinea,  setNuevaLinea]  = useState({ referencia: '', descripcion: '', cantidad_solicitada: '', costo_unitario: '', moneda: 'EUR' })
  const [errAgregar,  setErrAgregar]  = useState('')
  const [loadAgregar, setLoadAgregar] = useState(false)

  const handleAbrirModal = (linea: LineaOC) => {
    setLineaSeleccionada({ id: linea.id, referencia: linea.referencia, descripcion: linea.descripcion, cantidad_solicitada: linea.cantidad_solicitada, cantidad_recibida: linea.cantidad_recibida })
    setModalAbierto(true)
  }

  const handleConfirmarRecepcion = async (cantidadRecibida: number, estadoLinea: string) => {
    if (!lineaSeleccionada) return
    setCargando(lineaSeleccionada.id)
    try {
      await actualizarRecepcionLinea({ linea_id: lineaSeleccionada.id, cantidad_recibida: cantidadRecibida, estado_linea_oc: estadoLinea as any })
      setLineasLocales(prev => prev.map(l => l.id === lineaSeleccionada.id ? { ...l, cantidad_recibida: cantidadRecibida, estado_linea_oc: estadoLinea } : l))
      setModalAbierto(false)
      setLineaSeleccionada(null)
    } finally {
      setCargando(null)
    }
  }

  const handleAgregarLinea = async () => {
    setErrAgregar('')
    if (!nuevaLinea.referencia.trim()) { setErrAgregar('Referencia requerida'); return }
    const cant = parseFloat(nuevaLinea.cantidad_solicitada)
    if (!cant || cant <= 0) { setErrAgregar('Cantidad inválida'); return }
    setLoadAgregar(true)
    try {
      await agregarLineaOC({ orden_compra_id: ocId, referencia: nuevaLinea.referencia.trim().toUpperCase(), descripcion: nuevaLinea.descripcion.trim() || null, cantidad_solicitada: cant, costo_unitario: nuevaLinea.costo_unitario ? parseFloat(nuevaLinea.costo_unitario) : null, moneda: nuevaLinea.moneda })
      setAgregando(false)
      setNuevaLinea({ referencia: '', descripcion: '', cantidad_solicitada: '', costo_unitario: '', moneda: 'EUR' })
      router.refresh()
    } catch (err: any) {
      setErrAgregar(err.message ?? 'Error al agregar')
    } finally {
      setLoadAgregar(false)
    }
  }

  const totalSolicitado = lineasLocales.reduce((s, l) => s + l.cantidad_solicitada, 0)
  const totalRecibido   = lineasLocales.reduce((s, l) => s + l.cantidad_recibida, 0)
  const pctGlobal       = totalSolicitado > 0 ? (totalRecibido / totalSolicitado) * 100 : 0

  return (
    <>
      {/* ── BANNER DE PROGRESO ─────────────────────────────────── */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-6">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-0.5">Solicitado</p>
              <p className="text-xl font-bold text-white">{fmtNum(totalSolicitado)}</p>
            </div>
            <div className="w-px h-8 bg-zinc-800" />
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-0.5">Recibido</p>
              <p className={`text-xl font-bold ${pctGlobal >= 100 ? 'text-green-400' : pctGlobal > 0 ? 'text-amber-400' : 'text-zinc-400'}`}>
                {fmtNum(totalRecibido)}
              </p>
            </div>
            <div className="w-px h-8 bg-zinc-800" />
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-0.5">Pendiente</p>
              <p className={`text-xl font-bold ${totalSolicitado - totalRecibido > 0 ? 'text-red-400' : 'text-zinc-600'}`}>
                {fmtNum(Math.max(0, totalSolicitado - totalRecibido))}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className={`text-3xl font-black tabular-nums ${pctGlobal >= 100 ? 'text-green-400' : pctGlobal >= 50 ? 'text-amber-400' : 'text-red-400'}`}>
              {pctGlobal.toFixed(0)}%
            </p>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">completitud</p>
          </div>
        </div>
        {/* Barra de progreso */}
        <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${pctGlobal >= 100 ? 'bg-green-500' : pctGlobal >= 50 ? 'bg-amber-500' : 'bg-red-500'}`}
            style={{ width: `${Math.min(pctGlobal, 100)}%` }}
          />
        </div>
        <div className="flex justify-between mt-1">
          <span className="text-[10px] text-zinc-400">0</span>
          <span className="text-[10px] text-zinc-400">{fmtNum(totalSolicitado)}</span>
        </div>
      </div>

      {/* ── TABLA DE LÍNEAS ───────────────────────────────────── */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden">

        {/* Cabecera de sección */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800">
          <div className="flex items-center gap-2.5">
            <span className="text-zinc-400">📦</span>
            <h2 className="text-sm font-bold text-white">Líneas de la orden</h2>
            <span className="ml-1 px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 text-xs font-semibold">
              {lineasLocales.length}
            </span>
          </div>
          <button
            onClick={() => setAgregando(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 hover:border-amber-500/40 text-zinc-400 hover:text-amber-400 text-xs font-semibold transition-colors">
            <span className="text-sm">+</span> Agregar línea
          </button>
        </div>

        {lineasLocales.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <p className="text-4xl mb-3">📭</p>
            <p className="text-zinc-500 text-sm font-medium">Sin líneas en esta orden</p>
            <p className="text-zinc-700 text-xs mt-1">Agrega la primera referencia con el botón de arriba</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs font-semibold uppercase tracking-wider text-white border-b border-zinc-800/80 bg-zinc-900/40">
                  <th className="text-left px-5 py-3">Referencia</th>
                  <th className="text-left px-4 py-3">Descripción</th>
                  <th className="text-center px-4 py-3">Solicitada</th>
                  <th className="text-center px-4 py-3">Recibida</th>
                  <th className="text-center px-4 py-3">Falta</th>
                  <th className="text-center px-4 py-3 w-28">Progreso</th>
                  <th className="text-center px-4 py-3">Estado</th>
                  <th className="text-center px-4 py-3">Costo unit.</th>
                  <th className="text-center px-4 py-3">Subtotal</th>
                  <th className="text-left px-4 py-3">FSMs</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/50">
                {lineasLocales.map(linea => {
                  const pct    = linea.cantidad_solicitada > 0 ? (linea.cantidad_recibida / linea.cantidad_solicitada) * 100 : 0
                  const falta  = linea.cantidad_solicitada - linea.cantidad_recibida
                  const cfg    = ESTADO_LINEA[linea.estado_linea_oc] ?? ESTADO_LINEA['Pendiente']

                  return (
                    <tr key={linea.id} className="group hover:bg-zinc-900/50 transition-colors">
                      {/* Referencia */}
                      <td className="px-5 py-3.5">
                        <span className="font-mono text-sm font-bold text-amber-400 tracking-tight">
                          {linea.referencia}
                        </span>
                      </td>
                      {/* Descripción */}
                      <td className="px-4 py-3.5 text-white max-w-[180px]">
                        <span className="truncate block" title={linea.descripcion ?? ''}>
                          {linea.descripcion ?? <span className="text-zinc-500">—</span>}
                        </span>
                      </td>
                      {/* Solicitada */}
                      <td className="px-4 py-3.5 text-center font-semibold text-white tabular-nums">
                        {fmtNum(linea.cantidad_solicitada)}
                      </td>
                      {/* Recibida */}
                      <td className="px-4 py-3.5 text-center font-bold tabular-nums text-amber-400">
                        {fmtNum(linea.cantidad_recibida)}
                      </td>
                      {/* Falta */}
                      <td className={`px-4 py-3.5 text-center font-bold tabular-nums ${falta > 0 ? 'text-red-400' : 'text-zinc-500'}`}>
                        {falta > 0 ? fmtNum(falta) : '—'}
                      </td>
                      {/* Progreso */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 bg-zinc-800 rounded-full overflow-hidden min-w-[48px]">
                            <div
                              className={`h-full rounded-full transition-all ${pct >= 100 ? 'bg-green-500' : pct >= 50 ? 'bg-amber-500' : 'bg-red-500'}`}
                              style={{ width: `${Math.min(pct, 100)}%` }}
                            />
                          </div>
                          <span className={`text-[10px] font-bold tabular-nums w-7 text-right ${pct >= 100 ? 'text-green-400' : pct >= 50 ? 'text-amber-400' : 'text-red-400'}`}>
                            {pct.toFixed(0)}%
                          </span>
                        </div>
                      </td>
                      {/* Estado */}
                      <td className="px-4 py-3.5 text-center">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold border ${cfg.badge}`}>
                          <span className={`w-1 h-1 rounded-full ${cfg.dot}`} />
                          {cfg.label}
                        </span>
                      </td>
                      {/* Costo unitario */}
                      <td className="px-4 py-3.5 text-center text-white tabular-nums">
                        {linea.costo_unitario
                          ? <span><span className="text-zinc-400">{linea.moneda ?? 'COP'} </span>{fmtNum(linea.costo_unitario)}</span>
                          : <span className="text-zinc-500">—</span>}
                      </td>
                      {/* Subtotal */}
                      <td className="px-4 py-3.5 text-center font-mono font-bold text-white tabular-nums">
                        {fmtCOP(linea.subtotal)}
                      </td>
                      {/* FSMs */}
                      <td className="px-4 py-3.5">
                        {linea.fsm_numeros && linea.fsm_numeros.length > 0 ? (
                          <div className="flex gap-1 flex-wrap">
                            {linea.fsm_numeros.slice(0, 2).map(fsm => (
                              <span key={fsm} className="bg-zinc-800 text-white text-xs px-2 py-0.5 rounded-lg border border-zinc-700">
                                {fsm}
                              </span>
                            ))}
                            {linea.fsm_numeros.length > 2 && (
                              <span className="text-zinc-400 text-xs px-1">+{linea.fsm_numeros.length - 2}</span>
                            )}
                          </div>
                        ) : (
                          <span className="text-zinc-500">—</span>
                        )}
                      </td>
                      {/* Acción */}
                      <td className="px-4 py-3.5 text-center">
                        <button
                          onClick={() => handleAbrirModal(linea)}
                          disabled={cargando === linea.id || linea.estado_linea_oc === 'Completada' || linea.estado_linea_oc === 'Cancelada'}
                          className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-all ${
                            cargando === linea.id
                              ? 'bg-zinc-800 text-zinc-600 cursor-not-allowed'
                              : linea.estado_linea_oc === 'Completada'
                              ? 'bg-green-500/10 text-green-600 border border-green-500/20 cursor-default'
                              : linea.estado_linea_oc === 'Cancelada'
                              ? 'bg-zinc-800 text-zinc-700 cursor-default'
                              : 'bg-amber-500/15 text-amber-400 hover:bg-amber-500/25 border border-amber-500/30 cursor-pointer'
                          }`}>
                          {cargando === linea.id ? '…' :
                           linea.estado_linea_oc === 'Completada' ? '✓ OK' :
                           linea.estado_linea_oc === 'Cancelada' ? '—' :
                           'Registrar'}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── MODAL: Agregar línea ──────────────────────────────── */}
      {agregando && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl w-full max-w-lg shadow-2xl">
            <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-zinc-800">
              <div>
                <h2 className="text-white font-bold">Nueva línea en OC</h2>
                <p className="text-zinc-500 text-xs mt-0.5">Agrega una referencia a esta orden de compra</p>
              </div>
              <button onClick={() => { setAgregando(false); setErrAgregar('') }}
                className="w-8 h-8 flex items-center justify-center rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white text-lg transition-colors">
                ×
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">Referencia *</label>
                  <input type="text" value={nuevaLinea.referencia}
                    onChange={e => setNuevaLinea({ ...nuevaLinea, referencia: e.target.value })}
                    placeholder="T24000" className={INP} />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">Cantidad solicitada *</label>
                  <input type="number" min="1" step="any" value={nuevaLinea.cantidad_solicitada}
                    onChange={e => setNuevaLinea({ ...nuevaLinea, cantidad_solicitada: e.target.value })}
                    placeholder="10" className={INP} />
                </div>
                <div className="col-span-2">
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">Descripción</label>
                  <input type="text" value={nuevaLinea.descripcion}
                    onChange={e => setNuevaLinea({ ...nuevaLinea, descripcion: e.target.value })}
                    placeholder="Nombre del producto" className={INP} />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">Costo unitario</label>
                  <input type="number" min="0" step="any" value={nuevaLinea.costo_unitario}
                    onChange={e => setNuevaLinea({ ...nuevaLinea, costo_unitario: e.target.value })}
                    placeholder="0" className={INP} />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">Moneda</label>
                  <select value={nuevaLinea.moneda}
                    onChange={e => setNuevaLinea({ ...nuevaLinea, moneda: e.target.value })}
                    className={INP}>
                    <option value="EUR">EUR</option>
                    <option value="USD">USD</option>
                    <option value="COP">COP</option>
                  </select>
                </div>
              </div>
              {errAgregar && (
                <p className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2">{errAgregar}</p>
              )}
              <div className="flex gap-3 pt-1">
                <button onClick={() => { setAgregando(false); setErrAgregar('') }}
                  className="flex-1 py-2.5 rounded-xl border border-zinc-700 text-zinc-400 hover:text-white text-sm transition-colors">
                  Cancelar
                </button>
                <button onClick={handleAgregarLinea} disabled={loadAgregar}
                  className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm disabled:opacity-50 transition-colors">
                  {loadAgregar ? 'Agregando…' : '+ Agregar línea'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: Recepción ─────────────────────────────────── */}
      {modalAbierto && lineaSeleccionada && (
        <RegistroRecepcionModal
          linea={lineaSeleccionada}
          onClose={() => { setModalAbierto(false); setLineaSeleccionada(null) }}
          onConfirm={handleConfirmarRecepcion}
          isLoading={cargando === lineaSeleccionada.id}
        />
      )}
    </>
  )
}
