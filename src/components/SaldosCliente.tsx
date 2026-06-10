'use client'
import { useState, useMemo, Fragment } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { registrarAbonoCotizacion } from '@/app/actions'

// ── Tipos ────────────────────────────────────────────────────────────────────
type Abono = { id: string; monto: number; concepto: string; created_at: string; comprobante_urls: string[] | null }

type CotizacionSaldo = {
  id: string
  numero_cotizacion: string
  nombre_proyecto: string
  comercial_solicita: string
  estado: string
  fecha_aprobacion: string | null
  cliente_id: string | null
  cliente_nombre: string
  subtotal: number
  iva: number
  total: number
  abonado: number
  saldo: number
  porcentaje_abonado: number
  abonos: Abono[]
  fecha_ultimo_abono: string | null
  antiguedad_dias: number
  factura_id?: string | null   // Fase 6: factura generada para esta cotización
}

type Props = {
  cotizaciones:   CotizacionSaldo[]
  totalSubtotal:  number
  totalCartera:   number
  totalAbonado:   number
  totalPendiente: number
  cotsPendientes: number
}

// ── Helpers ──────────────────────────────────────────────────────────────────
const fmtCOP = (v: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v)

const fmtFecha = (iso: string | null) => {
  if (!iso) return '—'
  const d = new Date(iso)
  return d.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })
}

const fmtFechaCorta = (iso: string) => {
  const d = new Date(iso)
  return d.toLocaleDateString('es-CO', { day: '2-digit', month: 'short' }) + ' ' +
    d.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })
}

// ── Componente ───────────────────────────────────────────────────────────────
export default function SaldosCliente({ cotizaciones, totalSubtotal, totalCartera, totalAbonado, totalPendiente, cotsPendientes }: Props) {
  const router = useRouter()

  // Pestaña activa
  const [tab, setTab] = useState<'clientes' | 'comerciales'>('clientes')

  // Filtros
  const [busqueda,    setBusqueda]    = useState('')
  const [filtroEstado, setFiltroEstado] = useState<'todos' | 'pendiente' | 'pagado'>('todos')

  // Métodos de pago
  const METODOS_PAGO = [
    'Link de Wompi',
    'Transf. Bancaria',
    'Datafono',
    'Efectivo ($)',
    'Transf. Dólares',
    'Efectivo (USD)',
    'Efectivo($) - Trans. Bancaria',
    'Efectivo(USD) - Trans. Bancaria',
  ]

  // Modal de nuevo abono
  const [modalAbono,     setModalAbono]     = useState<CotizacionSaldo | null>(null)
  const [abonoInput,     setAbonoInput]     = useState('')
  const [metodoPago,     setMetodoPago]     = useState('')
  const [observaciones,  setObservaciones]  = useState('')
  const [loading,        setLoading]        = useState(false)
  const [error,          setError]          = useState('')
  const [success,        setSuccess]        = useState('')

  // Expandir historial de abonos
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})

  // Modal para ver cotizaciones con saldo
  const [modalSaldos, setModalSaldos] = useState(false)

  // Modal para ver comprobante de abono
  const [modalComprobante, setModalComprobante] = useState<string[] | null>(null)

  // ── Agrupación por cliente ──
  const agrupadoPorCliente = useMemo(() => {
    let filtered = cotizaciones

    // Filtro de texto
    if (busqueda.trim()) {
      const q = busqueda.toLowerCase()
      filtered = filtered.filter(c =>
        c.cliente_nombre.toLowerCase().includes(q) ||
        c.numero_cotizacion.toLowerCase().includes(q) ||
        c.nombre_proyecto.toLowerCase().includes(q) ||
        c.comercial_solicita?.toLowerCase().includes(q)
      )
    }

    // Filtro de estado de pago
    if (filtroEstado === 'pendiente') filtered = filtered.filter(c => c.saldo > 0)
    if (filtroEstado === 'pagado')    filtered = filtered.filter(c => c.saldo <= 0)

    // Agrupar
    const mapa: Record<string, { nombre: string; cotizaciones: CotizacionSaldo[]; totalGeneral: number; totalAbonado: number; saldoTotal: number }> = {}
    filtered.forEach(c => {
      const key = c.cliente_id ?? 'sin-cliente'
      if (!mapa[key]) {
        mapa[key] = { nombre: c.cliente_nombre, cotizaciones: [], totalGeneral: 0, totalAbonado: 0, saldoTotal: 0 }
      }
      mapa[key].cotizaciones.push(c)
      mapa[key].totalGeneral += c.total
      mapa[key].totalAbonado += c.abonado
      mapa[key].saldoTotal   += c.saldo
    })

    // Ordenar por saldo descendente
    return Object.entries(mapa)
      .map(([id, data]) => ({ clienteId: id, ...data }))
      .sort((a, b) => b.saldoTotal - a.saldoTotal)
  }, [cotizaciones, busqueda, filtroEstado])

  // ── Agrupación por comercial ──
  const agrupadoPorComercial = useMemo(() => {
    let filtered = cotizaciones
    if (busqueda.trim()) {
      const q = busqueda.toLowerCase()
      filtered = filtered.filter(c =>
        c.cliente_nombre.toLowerCase().includes(q) ||
        c.numero_cotizacion.toLowerCase().includes(q) ||
        c.nombre_proyecto.toLowerCase().includes(q) ||
        c.comercial_solicita?.toLowerCase().includes(q)
      )
    }
    if (filtroEstado === 'pendiente') filtered = filtered.filter(c => c.saldo > 0)
    if (filtroEstado === 'pagado')    filtered = filtered.filter(c => c.saldo <= 0)

    const mapa: Record<string, {
      nombre: string
      cartera: number; abonado: number; saldo: number
      cotizaciones: number
      clientes: Record<string, { nombre: string; cartera: number; abonado: number; saldo: number; cots: CotizacionSaldo[] }>
    }> = {}

    filtered.forEach(c => {
      const key     = c.comercial_solicita?.trim() || 'Sin asignar'
      const cliKey  = c.cliente_id ?? 'sin-cliente'
      if (!mapa[key]) mapa[key] = { nombre: key, cartera: 0, abonado: 0, saldo: 0, cotizaciones: 0, clientes: {} }
      mapa[key].cartera     += c.total
      mapa[key].abonado     += c.abonado
      mapa[key].saldo       += c.saldo
      mapa[key].cotizaciones++
      if (!mapa[key].clientes[cliKey]) mapa[key].clientes[cliKey] = { nombre: c.cliente_nombre, cartera: 0, abonado: 0, saldo: 0, cots: [] }
      mapa[key].clientes[cliKey].cartera += c.total
      mapa[key].clientes[cliKey].abonado += c.abonado
      mapa[key].clientes[cliKey].saldo   += c.saldo
      mapa[key].clientes[cliKey].cots.push(c)
    })

    return Object.entries(mapa)
      .map(([k, v]) => ({ key: k, ...v, clientesArr: Object.entries(v.clientes).map(([ck, cv]) => ({ key: ck, ...cv })).sort((a, b) => b.saldo - a.saldo) }))
      .sort((a, b) => b.saldo - a.saldo)
  }, [cotizaciones, busqueda, filtroEstado])

  // Estado expandido de comerciales
  const [expandedComercial, setExpandedComercial] = useState<Record<string, boolean>>({})
  const [expandedCliComercial, setExpandedCliComercial] = useState<Record<string, boolean>>({})

  // ── Abono parsing ──
  const abonoNum = useMemo(() => {
    const v = parseInt(abonoInput.replace(/[^0-9]/g, ''), 10)
    return isNaN(v) ? 0 : v
  }, [abonoInput])

  // ── Handler registrar abono ──
  async function handleRegistrarAbono() {
    if (!modalAbono) return
    if (abonoNum <= 0) { setError('Ingresa un monto válido'); return }
    if (abonoNum > modalAbono.saldo) { setError('El abono no puede superar el saldo pendiente'); return }

    if (!metodoPago) { setError('Selecciona un método de pago'); return }
    setLoading(true); setError(''); setSuccess('')
    try {
      await registrarAbonoCotizacion(modalAbono.id, abonoNum, metodoPago, observaciones)
      setSuccess(`Abono de ${fmtCOP(abonoNum)} registrado correctamente`)
      setAbonoInput('')
      setMetodoPago('')
      setObservaciones('')
      setTimeout(() => {
        setModalAbono(null)
        setSuccess('')
        router.refresh()
      }, 1500)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  function abrirModalAbono(cot: CotizacionSaldo) {
    setModalAbono(cot)
    setAbonoInput('')
    setMetodoPago('')
    setObservaciones('')
    setError('')
    setSuccess('')
  }

  const saldoRestanteModal = modalAbono ? Math.max(modalAbono.saldo - abonoNum, 0) : 0
  const porcentajeNuevo    = modalAbono && modalAbono.total > 0
    ? Math.min(((modalAbono.abonado + abonoNum) / modalAbono.total) * 100, 100)
    : 0

  return (
    <div className="space-y-6">

      {/* ── Header ── */}
      <div>
        <h1 className="text-2xl font-bold text-white">Saldos y Cartera</h1>
        <p className="text-zinc-500 text-sm mt-0.5">
          Control de abonos y saldos pendientes por cotización aprobada
        </p>
      </div>

      {/* ── Tabs ── */}
      <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-800 rounded-xl p-1 w-fit">
        {([
          { key: 'clientes',    label: '👥 Por cliente',    },
          { key: 'comerciales', label: '🧑‍💼 Por comercial' },
        ] as const).map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              tab === t.key
                ? 'bg-amber-500 text-black'
                : 'text-zinc-400 hover:text-white'
            }`}>
            {t.label}
          </button>
        ))}
      </div>

      {/* ── KPIs ── */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: 'Subtotal Dtco',   value: fmtCOP(totalSubtotal),  color: 'text-white',       border: 'border-zinc-800' },
          { label: 'Total c/IVA',     value: fmtCOP(totalCartera),   color: 'text-blue-300',    border: 'border-blue-500/20' },
          { label: 'Total abonado',   value: fmtCOP(totalAbonado),   color: 'text-green-400',   border: 'border-green-500/20' },
          { label: 'Saldo Cartera',   value: fmtCOP(totalPendiente), color: 'text-amber-400',   border: 'border-amber-500/20' },
        ].map(k => (
          <div key={k.label} className={`bg-zinc-950 rounded-xl border ${k.border} p-4 text-center`}>
            <p className={`text-2xl font-bold font-mono ${k.color}`}>{k.value}</p>
            <p className="text-zinc-500 text-xs mt-1 uppercase tracking-wider font-medium">{k.label}</p>
          </div>
        ))}

        {/* Card clickeable para cotizaciones con saldo */}
        <button onClick={() => setModalSaldos(true)}
          className="bg-zinc-950 rounded-xl border border-red-500/20 hover:border-red-500/50 hover:bg-red-500/5 p-4 text-center transition-all cursor-pointer">
          <p className="text-2xl font-bold font-mono text-red-400">{cotsPendientes}</p>
          <p className="text-zinc-500 text-xs mt-1 uppercase tracking-wider font-medium">Cots. con saldo</p>
        </button>
      </div>

      {/* ── Barra de progreso global ── */}
      {totalCartera > 0 && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-zinc-400 font-medium">Avance de recaudo global</span>
            <span className="text-sm font-bold text-white font-mono">
              {((totalAbonado / totalCartera) * 100).toFixed(1)}%
            </span>
          </div>
          <div className="h-3 rounded-full bg-zinc-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-green-600 to-green-400 transition-all duration-500"
              style={{ width: `${Math.min((totalAbonado / totalCartera) * 100, 100)}%` }}
            />
          </div>
          <div className="flex justify-between text-[10px] text-zinc-600 mt-1.5">
            <span>Abonado: {fmtCOP(totalAbonado)}</span>
            <span>Pendiente: {fmtCOP(totalPendiente)}</span>
          </div>
        </div>
      )}

      {/* ── Filtros (compartidos por ambas pestañas) ── */}
      <div className="flex items-center gap-3 flex-wrap">
        <input
          type="text"
          value={busqueda}
          onChange={e => setBusqueda(e.target.value)}
          placeholder="Buscar cliente, cotización, proyecto, comercial..."
          className="flex-1 min-w-[250px] bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500"
        />
        <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-700 rounded-lg p-0.5">
          {([
            { key: 'todos',      label: 'Todos' },
            { key: 'pendiente',  label: 'Con saldo' },
            { key: 'pagado',     label: 'Pagados' },
          ] as const).map(f => (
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

      {/* ══════════════════════════════════════════════════════════════
          ── Vista: Por comercial ──
      ══════════════════════════════════════════════════════════════ */}
      {tab === 'comerciales' && (
        <div className="space-y-4">
          {agrupadoPorComercial.length === 0 && (
            <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-10 text-center">
              <p className="text-zinc-500 text-sm">No hay datos con los filtros seleccionados</p>
            </div>
          )}

          {/* Tabla resumen por comercial */}
          {agrupadoPorComercial.length > 0 && (
            <div className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3 bg-zinc-900/50 border-b border-zinc-800">
                <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">Resumen por comercial</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-zinc-800 text-zinc-500 text-xs uppercase tracking-wider">
                      <th className="text-left px-4 py-2.5 w-8 font-medium"></th>
                      <th className="text-left px-4 py-2.5 font-medium">Comercial</th>
                      <th className="text-center px-4 py-2.5 font-medium">Clientes</th>
                      <th className="text-center px-4 py-2.5 font-medium">Cotizaciones</th>
                      <th className="text-right px-4 py-2.5 font-medium">Cartera total</th>
                      <th className="text-right px-4 py-2.5 font-medium">Abonado</th>
                      <th className="text-right px-4 py-2.5 font-medium">Saldo pendiente</th>
                      <th className="text-center px-4 py-2.5 font-medium">% Recaudo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60">
                    {agrupadoPorComercial.map(com => {
                      const pct = com.cartera > 0 ? (com.abonado / com.cartera) * 100 : 0
                      const expandido = expandedComercial[com.key]
                      return (
                        <Fragment key={com.key}>
                          {/* Fila comercial */}
                          <tr className="hover:bg-zinc-900/40 transition-colors">
                            <td className="px-4 py-3">
                              <button onClick={() => setExpandedComercial(p => ({ ...p, [com.key]: !p[com.key] }))}
                                className="text-zinc-500 hover:text-amber-400 transition-colors text-xs font-mono">
                                {expandido ? '▼' : '▶'}
                              </button>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <div className="w-7 h-7 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 text-xs font-bold shrink-0">
                                  {com.nombre.charAt(0).toUpperCase()}
                                </div>
                                <span className="text-white font-medium text-sm">{com.nombre}</span>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-center text-zinc-400 text-xs">{com.clientesArr.length}</td>
                            <td className="px-4 py-3 text-center text-zinc-400 text-xs">{com.cotizaciones}</td>
                            <td className="px-4 py-3 text-right text-white font-mono text-sm font-semibold">{fmtCOP(com.cartera)}</td>
                            <td className="px-4 py-3 text-right text-green-400 font-mono text-sm font-semibold">{fmtCOP(com.abonado)}</td>
                            <td className="px-4 py-3 text-right font-mono text-sm font-bold">
                              <span className={com.saldo > 0 ? 'text-amber-400' : 'text-green-400'}>{fmtCOP(com.saldo)}</span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <div className="flex-1 h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                                  <div className={`h-full rounded-full ${pct >= 100 ? 'bg-green-500' : pct >= 50 ? 'bg-emerald-500' : 'bg-amber-500'}`}
                                    style={{ width: `${Math.min(pct, 100)}%` }} />
                                </div>
                                <span className="text-[10px] font-mono text-zinc-400 w-9 text-right">{pct.toFixed(0)}%</span>
                              </div>
                            </td>
                          </tr>

                          {/* Detalle por clientes del comercial */}
                          {expandido && com.clientesArr.map(cli => {
                            const pctCli = cli.cartera > 0 ? (cli.abonado / cli.cartera) * 100 : 0
                            const expCli = expandedCliComercial[`${com.key}__${cli.key}`]
                            return (
                              <Fragment key={cli.key}>
                                {/* Fila cliente */}
                                <tr className="bg-zinc-900/20 hover:bg-zinc-900/40 transition-colors border-l-2 border-amber-500/20">
                                  <td className="px-4 py-2.5 pl-8">
                                    <button onClick={() => setExpandedCliComercial(p => ({ ...p, [`${com.key}__${cli.key}`]: !p[`${com.key}__${cli.key}`] }))}
                                      className="text-zinc-600 hover:text-zinc-400 transition-colors text-xs font-mono">
                                      {expCli ? '▼' : '▶'}
                                    </button>
                                  </td>
                                  <td className="px-4 py-2.5">
                                    <div className="flex items-center gap-2 pl-4">
                                      <div className="w-5 h-5 rounded-full bg-zinc-700 flex items-center justify-center text-zinc-400 text-[10px] font-bold shrink-0">
                                        {cli.nombre.charAt(0).toUpperCase()}
                                      </div>
                                      <span className="text-zinc-300 text-xs font-medium">{cli.nombre}</span>
                                    </div>
                                  </td>
                                  <td className="px-4 py-2.5 text-center text-zinc-500 text-xs">—</td>
                                  <td className="px-4 py-2.5 text-center text-zinc-500 text-xs">{cli.cots.length}</td>
                                  <td className="px-4 py-2.5 text-right text-zinc-300 font-mono text-xs font-semibold">{fmtCOP(cli.cartera)}</td>
                                  <td className="px-4 py-2.5 text-right text-green-400/80 font-mono text-xs">{fmtCOP(cli.abonado)}</td>
                                  <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold">
                                    <span className={cli.saldo > 0 ? 'text-amber-400' : 'text-green-400'}>{fmtCOP(cli.saldo)}</span>
                                  </td>
                                  <td className="px-4 py-2.5">
                                    <div className="flex items-center gap-2">
                                      <div className="flex-1 h-1 rounded-full bg-zinc-800 overflow-hidden">
                                        <div className={`h-full rounded-full ${pctCli >= 100 ? 'bg-green-500' : pctCli >= 50 ? 'bg-emerald-500' : 'bg-amber-500'}`}
                                          style={{ width: `${Math.min(pctCli, 100)}%` }} />
                                      </div>
                                      <span className="text-[10px] font-mono text-zinc-500 w-9 text-right">{pctCli.toFixed(0)}%</span>
                                    </div>
                                  </td>
                                </tr>

                                {/* Detalle cotizaciones del cliente */}
                                {expCli && cli.cots.map(cot => (
                                  <tr key={cot.id} className="bg-zinc-900/10 border-l-2 border-zinc-700/40">
                                    <td className="px-4 py-2 pl-12" colSpan={2}>
                                      <div className="pl-8 flex items-center gap-2">
                                        <Link href={`/ventas/cotizaciones/${cot.id}`}
                                          className="text-amber-400 hover:text-amber-300 font-mono text-[10px] font-semibold transition-colors">
                                          {cot.numero_cotizacion}
                                        </Link>
                                        <span className="text-zinc-600 text-[10px]">·</span>
                                        <span className="text-zinc-500 text-[10px] truncate max-w-[200px]">{cot.nombre_proyecto}</span>
                                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-medium ${
                                          cot.estado === 'Aprobada'                    ? 'bg-green-500/10 text-green-400'
                                          : cot.estado === 'Por Aprobar Financiera'   ? 'bg-violet-500/10 text-violet-300'
                                          : cot.estado === 'Aprobada Pendiente Anticipo' ? 'bg-emerald-500/10 text-emerald-400'
                                          : cot.estado === 'Convertida FSM'           ? 'bg-purple-500/10 text-purple-400'
                                          : 'bg-zinc-700 text-zinc-400'}`}>
                                          {cot.estado === 'Por Aprobar Financiera'       ? 'Pend.Financiera'
                                           : cot.estado === 'Aprobada Pendiente Anticipo' ? 'Pend.Pago'
                                           : cot.estado === 'Convertida FSM'             ? 'Con FSM'
                                           : cot.estado}
                                        </span>
                                      </div>
                                    </td>
                                    <td className="px-4 py-2 text-center text-zinc-600 text-[10px]">—</td>
                                    <td className="px-4 py-2 text-center text-zinc-600 text-[10px]">1</td>
                                    <td className="px-4 py-2 text-right text-zinc-400 font-mono text-[10px]">{fmtCOP(cot.total)}</td>
                                    <td className="px-4 py-2 text-right text-green-400/70 font-mono text-[10px]">{cot.abonado > 0 ? fmtCOP(cot.abonado) : '—'}</td>
                                    <td className="px-4 py-2 text-right font-mono text-[10px]">
                                      <span className={cot.saldo > 0 ? 'text-amber-400' : 'text-green-400'}>{fmtCOP(cot.saldo)}</span>
                                    </td>
                                    <td className="px-4 py-2 text-center">
                                      {cot.saldo > 0 && (
                                        <button onClick={() => abrirModalAbono(cot)}
                                          className="px-2 py-0.5 rounded bg-green-600/80 hover:bg-green-500 text-white text-[9px] font-semibold transition-colors">
                                          + Abono
                                        </button>
                                      )}
                                    </td>
                                  </tr>
                                ))}
                              </Fragment>
                            )
                          })}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
          ── Vista: Por cliente ──
      ══════════════════════════════════════════════════════════════ */}
      {tab === 'clientes' && <>

      {/* ── Listado por cliente ── */}
      {agrupadoPorCliente.length === 0 && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-10 text-center">
          <p className="text-zinc-500 text-sm">No hay cotizaciones aprobadas con los filtros seleccionados</p>
        </div>
      )}

      {agrupadoPorCliente.map(grupo => (
        <div key={grupo.clienteId} className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">

          {/* Header del cliente */}
          <div className="px-5 py-3 bg-zinc-900/50 border-b border-zinc-800 flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 text-sm font-bold">
                {grupo.nombre.charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="text-white font-semibold text-sm">{grupo.nombre}</p>
                <p className="text-zinc-500 text-xs">{grupo.cotizaciones.length} cotización{grupo.cotizaciones.length !== 1 ? 'es' : ''}</p>
              </div>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <div className="text-center">
                <p className="text-zinc-500 uppercase tracking-wider text-[10px] font-medium">Total</p>
                <p className="text-white font-mono font-bold">{fmtCOP(grupo.totalGeneral)}</p>
              </div>
              <div className="text-center">
                <p className="text-zinc-500 uppercase tracking-wider text-[10px] font-medium">Abonado</p>
                <p className="text-green-400 font-mono font-bold">{fmtCOP(grupo.totalAbonado)}</p>
              </div>
              <div className="text-center">
                <p className="text-zinc-500 uppercase tracking-wider text-[10px] font-medium">Saldo</p>
                <p className={`font-mono font-bold ${grupo.saldoTotal > 0 ? 'text-amber-400' : 'text-green-400'}`}>
                  {fmtCOP(grupo.saldoTotal)}
                </p>
              </div>
            </div>
          </div>

          {/* Tabla de cotizaciones del cliente */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-700 bg-zinc-900/60 text-white text-xs uppercase tracking-wider">
                  <th className="text-left px-5 py-3 font-semibold">Cotización</th>
                  <th className="text-left px-5 py-3 font-semibold">Proyecto</th>
                  <th className="text-left px-5 py-3 font-semibold">Comercial</th>
                  <th className="text-left px-5 py-3 font-semibold">Aprobación</th>
                  <th className="text-left px-5 py-3 font-semibold text-emerald-400">Últ. Abono</th>
                  <th className="text-center px-5 py-3 font-semibold">Antigüedad</th>
                  <th className="text-right px-5 py-3 font-semibold">Total c/IVA</th>
                  <th className="text-right px-5 py-3 font-semibold">Abonado</th>
                  <th className="text-right px-5 py-3 font-semibold">Saldo</th>
                  <th className="text-center px-5 py-3 font-semibold">%</th>
                  <th className="text-center px-5 py-3 font-semibold">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {grupo.cotizaciones.map(cot => (
                  <Fragment key={cot.id}>
                    <tr className="border-b border-zinc-800/50 hover:bg-zinc-900/40 transition-colors">
                      <td className="px-5 py-3">
                        <Link href={`/ventas/cotizaciones/${cot.id}`}
                          className="text-amber-400 hover:text-amber-300 font-mono font-semibold text-sm transition-colors">
                          {cot.numero_cotizacion}
                        </Link>
                        <span className={`ml-2 px-1.5 py-0.5 rounded text-[10px] font-medium ${
                          cot.estado === 'Aprobada'                       ? 'bg-green-500/15 text-green-400'
                          : cot.estado === 'Por Aprobar Financiera'       ? 'bg-violet-500/15 text-violet-300'
                          : cot.estado === 'Aprobada Pendiente Anticipo'  ? 'bg-emerald-500/15 text-emerald-400'
                          : cot.estado === 'Convertida FSM'               ? 'bg-purple-500/15 text-purple-400'
                          : 'bg-zinc-700 text-zinc-400'
                        }`}>
                          {cot.estado === 'Por Aprobar Financiera'          ? 'Pend. Financiera'
                           : cot.estado === 'Aprobada Pendiente Anticipo'   ? 'Pend. Pago'
                           : cot.estado === 'Convertida FSM'                ? 'Con FSM'
                           : cot.estado}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-white text-sm max-w-[180px] truncate">{cot.nombre_proyecto}</td>
                      <td className="px-5 py-3 text-white text-sm">{cot.comercial_solicita}</td>
                      <td className="px-5 py-3 text-white text-sm">{fmtFecha(cot.fecha_aprobacion)}</td>
                      <td className="px-5 py-3 text-sm">
                        {cot.fecha_ultimo_abono
                          ? <span className="text-emerald-400 font-medium">{fmtFecha(cot.fecha_ultimo_abono)}</span>
                          : <span className="text-zinc-600">Sin abonos</span>}
                      </td>
                      <td className="px-5 py-3 text-center">
                        {(() => {
                          const d = cot.antiguedad_dias
                          const color = d <= 30 ? 'bg-green-500/15 text-green-400' : d <= 60 ? 'bg-amber-500/15 text-amber-400' : 'bg-red-500/15 text-red-400'
                          return (
                            <span className={`inline-block px-3 py-1 rounded-full text-sm font-bold font-mono ${color}`}>
                              {d}d
                            </span>
                          )
                        })()}
                      </td>
                      <td className="px-5 py-3 text-right text-white font-mono text-sm font-semibold">{fmtCOP(cot.total)}</td>
                      <td className="px-5 py-3 text-right text-green-400 font-mono text-sm font-semibold">{fmtCOP(cot.abonado)}</td>
                      <td className="px-5 py-3 text-right font-mono text-sm font-bold">
                        <span className={cot.saldo > 0 ? 'text-amber-400' : 'text-green-400'}>
                          {fmtCOP(cot.saldo)}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <div className="w-20 h-2 rounded-full bg-zinc-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${cot.porcentaje_abonado >= 100 ? 'bg-green-500' : cot.porcentaje_abonado >= 50 ? 'bg-emerald-500' : 'bg-amber-500'}`}
                              style={{ width: `${Math.min(cot.porcentaje_abonado, 100)}%` }}
                            />
                          </div>
                          <span className="text-xs font-mono text-zinc-400 w-10 text-right">{cot.porcentaje_abonado.toFixed(0)}%</span>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-center">
                        <div className="flex items-center justify-center gap-2">
                          {cot.factura_id ? (
                            <Link href={`/finanzas/facturas/${cot.factura_id}`}
                              className="px-3 py-1.5 rounded-md bg-amber-500/20 hover:bg-amber-500/30 text-amber-400 text-xs font-semibold transition-colors whitespace-nowrap">
                              🧾 Ver Factura
                            </Link>
                          ) : (
                            <Link href={`/finanzas/facturas/nueva`}
                              className="px-3 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-amber-400 text-xs font-medium transition-colors whitespace-nowrap">
                              + Factura
                            </Link>
                          )}
                          {cot.saldo > 0 && (
                            <button onClick={() => abrirModalAbono(cot)}
                              className="px-4 py-1.5 rounded-md bg-green-600 hover:bg-green-500 text-white text-sm font-semibold transition-colors">
                              + Abono
                            </button>
                          )}
                          {cot.abonos.length > 0 && (
                            <button onClick={() => setExpanded(prev => ({ ...prev, [cot.id]: !prev[cot.id] }))}
                              className="px-3 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white text-sm font-medium transition-colors">
                              {expanded[cot.id] ? '▲' : '▼'} {cot.abonos.length}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>

                    {/* Historial de abonos expandible */}
                    {expanded[cot.id] && cot.abonos.length > 0 && (
                      <tr>
                        <td colSpan={9} className="px-4 pb-3 pt-0">
                          <div className="ml-4 bg-zinc-900/60 border border-zinc-800 rounded-lg overflow-hidden">
                            <div className="px-3 py-1.5 bg-zinc-800/50 border-b border-zinc-800">
                              <span className="text-[10px] text-zinc-500 uppercase tracking-wider font-semibold">Historial de abonos</span>
                            </div>
                            <div className="divide-y divide-zinc-800/50">
                              {cot.abonos.map((a, i) => (
                                <div key={a.id} className="flex items-center justify-between px-3 py-2 text-xs gap-2">
                                  <div className="flex items-center gap-3 flex-1">
                                    <span className="text-zinc-600 font-mono w-5 text-right">{i + 1}.</span>
                                    <span className="text-zinc-400">{fmtFechaCorta(a.created_at)}</span>
                                    <span className="text-zinc-300">{a.concepto}</span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span className="text-green-400 font-mono font-semibold">{fmtCOP(a.monto)}</span>
                                    {a.comprobante_urls && a.comprobante_urls.length > 0 ? (
                                      <button
                                        onClick={() => setModalComprobante(a.comprobante_urls)}
                                        className="px-2 py-1 rounded text-[9px] bg-blue-600/30 hover:bg-blue-600/50 text-blue-300 hover:text-white border border-blue-500/30 transition-colors">
                                        🧾 Ver Comprobante
                                      </button>
                                    ) : (
                                      <span className="px-2 py-1 text-[9px] text-zinc-600 italic">Sin comprobante</span>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      </> /* fin tab clientes */}

      {/* ── MODAL NUEVO ABONO ─────────────────────────────────────────── */}
      {modalAbono && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-6 w-full max-w-lg space-y-5 shadow-2xl">

            {/* Header */}
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-white font-bold text-lg">Registrar abono</h3>
                <p className="text-zinc-500 text-xs mt-0.5">
                  <span className="font-mono text-amber-400">{modalAbono.numero_cotizacion}</span>
                  <span className="mx-1.5">·</span>
                  {modalAbono.cliente_nombre}
                </p>
              </div>
              <button onClick={() => setModalAbono(null)}
                className="text-zinc-500 hover:text-white text-2xl leading-none">×</button>
            </div>

            {/* Resumen financiero actual */}
            <div className="bg-zinc-800/60 border border-zinc-700 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-zinc-800 border-b border-zinc-700">
                <p className="text-xs text-zinc-400 font-semibold uppercase tracking-wider">Estado actual</p>
              </div>
              <div className="p-4 space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-zinc-400">Subtotal</span>
                  <span className="text-white font-mono">{fmtCOP(modalAbono.subtotal)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-zinc-400">IVA 19%</span>
                  <span className="text-zinc-300 font-mono">{fmtCOP(modalAbono.iva)}</span>
                </div>
                <div className="flex justify-between text-sm border-t border-zinc-700 pt-2">
                  <span className="text-white font-semibold">Total con IVA</span>
                  <span className="text-white font-mono font-bold">{fmtCOP(modalAbono.total)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-green-400">Ya abonado</span>
                  <span className="text-green-400 font-mono font-semibold">{fmtCOP(modalAbono.abonado)}</span>
                </div>
                <div className="flex justify-between text-sm border-t border-zinc-700 pt-2">
                  <span className="text-amber-400 font-semibold">Saldo pendiente</span>
                  <span className="text-amber-400 font-mono font-bold">{fmtCOP(modalAbono.saldo)}</span>
                </div>
              </div>
            </div>

            {/* Formulario de abono */}
            <div className="space-y-3">
              <div>
                <label className="text-xs text-zinc-400 mb-1.5 block font-medium">
                  Monto del abono (COP) <span className="text-red-400">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500 text-sm font-mono">$</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={abonoInput}
                    onChange={e => {
                      const raw = e.target.value.replace(/[^0-9]/g, '')
                      if (raw === '') { setAbonoInput(''); return }
                      setAbonoInput(Number(raw).toLocaleString('es-CO'))
                    }}
                    placeholder="0"
                    autoFocus
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg pl-7 pr-3 py-2.5 text-white text-lg font-mono font-bold focus:outline-none focus:border-green-500 placeholder-zinc-600 text-right"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-zinc-400 mb-1.5 block font-medium">
                  Método de pago <span className="text-red-400">*</span>
                </label>
                <select
                  value={metodoPago}
                  onChange={e => setMetodoPago(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-green-500 appearance-none">
                  <option value="">— Selecciona método —</option>
                  {METODOS_PAGO.map(m => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs text-zinc-400 mb-1.5 block font-medium">
                  Observaciones <span className="text-zinc-600">(opcional)</span>
                </label>
                <textarea
                  value={observaciones}
                  onChange={e => setObservaciones(e.target.value)}
                  rows={2}
                  placeholder="Ej: Ref. transferencia 123456, número de recibo, etc."
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-green-500 resize-none"
                />
              </div>
            </div>

            {/* Resultado proyectado */}
            {abonoNum > 0 && (
              <div className="bg-green-500/5 border border-green-500/20 rounded-xl p-4 space-y-2">
                <p className="text-xs text-green-400 font-semibold uppercase tracking-wider mb-2">Proyección tras abono</p>
                <div className="flex justify-between text-sm">
                  <span className="text-zinc-400">Abono a registrar</span>
                  <span className="text-green-400 font-mono font-bold">{fmtCOP(abonoNum)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-zinc-400">Nuevo saldo con IVA</span>
                  <span className={`font-mono font-bold ${saldoRestanteModal > 0 ? 'text-amber-400' : 'text-green-400'}`}>
                    {fmtCOP(saldoRestanteModal)}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-zinc-400">Nuevo saldo sin IVA</span>
                  <span className="text-zinc-300 font-mono">
                    {fmtCOP(Math.max(modalAbono.subtotal - (modalAbono.abonado + abonoNum), 0))}
                  </span>
                </div>
                <div className="flex justify-between text-sm border-t border-green-500/20 pt-2">
                  <span className="text-zinc-400">% Recaudado total</span>
                  <span className={`font-mono font-bold ${porcentajeNuevo >= 100 ? 'text-green-400' : porcentajeNuevo >= 50 ? 'text-emerald-400' : 'text-amber-400'}`}>
                    {porcentajeNuevo.toFixed(1)}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-zinc-800 overflow-hidden mt-1">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${porcentajeNuevo >= 100 ? 'bg-green-500' : porcentajeNuevo >= 50 ? 'bg-emerald-500' : 'bg-amber-500'}`}
                    style={{ width: `${Math.min(porcentajeNuevo, 100)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Mensajes */}
            {error   && <p className="text-red-400 text-sm">⚠ {error}</p>}
            {success && <p className="text-green-400 text-sm font-semibold">✅ {success}</p>}

            {/* Botones */}
            <div className="flex gap-2 pt-1">
              <button onClick={handleRegistrarAbono} disabled={loading || abonoNum <= 0 || !!success}
                className="flex-1 py-2.5 rounded-lg bg-green-600 hover:bg-green-500 text-white font-semibold text-sm disabled:opacity-50 transition-colors">
                {loading ? 'Registrando…' : '💰 Registrar abono'}
              </button>
              <button onClick={() => setModalAbono(null)}
                className="px-4 py-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm transition-colors">
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL COMPROBANTE ────────────────────────────────────────────────── */}
      {modalComprobante && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={() => setModalComprobante(null)}>
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-auto"
            onClick={e => e.stopPropagation()}>
            <div className="sticky top-0 px-6 py-4 bg-zinc-900 border-b border-zinc-800 flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">Comprobante de pago</h3>
              <button onClick={() => setModalComprobante(null)}
                className="text-zinc-500 hover:text-white text-xl leading-none transition-colors">✕</button>
            </div>
            <div className="p-6 space-y-4">
              {modalComprobante.map((url, i) => (
                <div key={i} className="space-y-2">
                  {modalComprobante.length > 1 && (
                    <p className="text-xs text-zinc-500">Comprobante {i + 1} de {modalComprobante.length}</p>
                  )}
                  <img
                    src={url}
                    alt={`Comprobante ${i + 1}`}
                    className="w-full rounded-lg border border-zinc-800 object-contain max-h-[60vh]"
                    onError={e => {
                      (e.target as HTMLImageElement).style.display = 'none'
                      const parent = (e.target as HTMLImageElement).parentElement
                      if (parent) {
                        const msg = document.createElement('div')
                        msg.className = 'text-zinc-500 text-sm text-center py-6'
                        msg.textContent = 'No se pudo cargar la imagen'
                        parent.appendChild(msg)
                      }
                    }}
                  />
                  <a href={url} target="_blank" rel="noopener noreferrer"
                    className="flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 transition-colors">
                    ↗ Abrir en nueva pestaña
                  </a>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL COTIZACIONES CON SALDO ─────────────────────────────────────── */}
      {modalSaldos && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl max-w-4xl w-full max-h-[80vh] overflow-auto">
            <div className="sticky top-0 px-6 py-4 bg-zinc-900 border-b border-zinc-800 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-white">Cotizaciones con saldo pendiente</h3>
              <button onClick={() => setModalSaldos(false)}
                className="text-zinc-500 hover:text-white text-xl leading-none transition-colors">✕</button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-zinc-900/60 border-b border-zinc-800 text-zinc-400 text-xs uppercase">
                    <th className="text-left px-4 py-3">Cotización</th>
                    <th className="text-left px-4 py-3">Cliente</th>
                    <th className="text-left px-4 py-3">Proyecto</th>
                    <th className="text-left px-4 py-3">Comercial</th>
                    <th className="text-right px-4 py-3">Subtotal Dtco</th>
                    <th className="text-right px-4 py-3">Total c/IVA</th>
                    <th className="text-right px-4 py-3">Abonado</th>
                    <th className="text-right px-4 py-3">Saldo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800">
                  {cotizaciones
                    .filter(c => c.saldo > 0)
                    .sort((a, b) => b.saldo - a.saldo)
                    .map(c => (
                      <tr key={c.id} className="hover:bg-zinc-900 transition-colors">
                        <td className="px-4 py-3">
                          <Link href={`/ventas/cotizaciones/${c.id}`}
                            className="text-amber-400 hover:text-amber-300 font-mono text-xs font-semibold transition-colors">
                            {c.numero_cotizacion}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-zinc-300 text-sm">{c.cliente_nombre}</td>
                        <td className="px-4 py-3 text-zinc-300 text-sm max-w-[200px] truncate">{c.nombre_proyecto}</td>
                        <td className="px-4 py-3 text-zinc-400 text-xs">{c.comercial_solicita}</td>
                        <td className="px-4 py-3 text-right text-zinc-300 font-mono text-xs">{fmtCOP(c.subtotal)}</td>
                        <td className="px-4 py-3 text-right text-white font-mono text-xs font-semibold">{fmtCOP(c.total)}</td>
                        <td className="px-4 py-3 text-right text-green-400 font-mono text-xs font-semibold">{fmtCOP(c.abonado)}</td>
                        <td className="px-4 py-3 text-right text-amber-400 font-mono text-xs font-semibold">{fmtCOP(c.saldo)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            <div className="px-6 py-3 bg-zinc-900/50 border-t border-zinc-800 text-right">
              <button onClick={() => setModalSaldos(false)}
                className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-sm font-medium transition-colors">
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
