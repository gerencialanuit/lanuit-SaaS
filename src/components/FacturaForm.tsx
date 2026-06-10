'use client'
import { useState, useTransition, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { crearFactura, type LineaFacturaInput, type CuotaInput } from '@/app/actions'
import { supabase } from '@/lib/supabase'
import RefInput from '@/components/RefInput'

type FSM = {
  id: string
  numero_fsm: string
  nombre_proyecto: string
  cotizacion_id: string | null
  numero_cotizacion: string | null
  cliente_id: string
  cliente_nombre: string
  cliente_nit: string
  comercial_solicita: string
  descuento_pct: number
  estado: string
}

type Cliente = { id: string; nombre: string; nit: string }

type Props = {
  fsms: FSM[]
  todosClientes: Cliente[]
  trmActual: number
}

function fmtCOP(n: number) {
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
}

/** Convierte un costo desde su moneda de origen a la moneda de la factura usando la TRM */
function convertirCosto(
  costo:          number,
  monedaCosto:    string,
  monedaFactura:  string,
  trmVal:         number,
): number {
  if (!costo || monedaCosto === monedaFactura) return costo
  // Moneda extranjera (USD/EUR) → COP
  if (monedaCosto !== 'COP' && monedaFactura === 'COP') {
    return Math.round(costo * trmVal)
  }
  // COP → moneda extranjera
  if (monedaCosto === 'COP' && monedaFactura !== 'COP') {
    return Math.round((costo / trmVal) * 100) / 100
  }
  // Cross-rate (USD ↔ EUR): sin tabla de cross-rates, devolver sin cambio
  return costo
}

const METODOS_CUOTA = ['30 días', '60 días', '90 días', 'Contado', 'Cuotas personalizadas'] as const
const MONEDAS       = ['COP', 'USD', 'EUR'] as const

export default function FacturaForm({ fsms, todosClientes, trmActual }: Props) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState('')

  // Origen
  const [origen, setOrigen]               = useState<'fsm' | 'manual'>('fsm')
  const [fsmSeleccionado, setFsmSeleccionado] = useState('')
  const [clienteId, setClienteId]         = useState('')

  // Tipo de facturación desde FSM
  const [tipoFacturacion, setTipoFacturacion] = useState<'completa' | 'despacho' | 'anticipo'>('completa')
  // Despachos del FSM seleccionado (para factura parcial)
  const [despachos, setDespachos] = useState<{ id: string; numero_despacho: string; fecha_despacho: string | null; estado: string }[]>([])
  const [despachoSeleccionado, setDespachoSeleccionado] = useState('')
  // Anticipo seleccionado para facturar
  const [anticipoAFacturar, setAnticipoAFacturar] = useState('')

  // Lista local de clientes (permite agregar nuevos sin reload)
  const [clientes, setClientes]           = useState<{ id: string; nombre: string; nit: string }[]>(todosClientes)

  // Panel crear cliente rápido
  const [showNuevoCliente, setShowNuevoCliente] = useState(false)
  const [nuevoCliente, setNuevoCliente] = useState({ nombre: '', nit: '', telefono: '', email: '', ciudad: '' })
  const [savingCliente, setSavingCliente] = useState(false)

  // Comerciales (dropdown desde /api/comerciales)
  const [comerciales, setComerciales] = useState<{ id: string; nombre: string; cargo: string | null }[]>([])

  // Info básica
  const [comercial, setComercial]         = useState('')
  const [fechaEmision, setFechaEmision]   = useState(new Date().toISOString().slice(0, 10))
  const [condPago, setCondPago]           = useState('Contado')
  const [fechaVenc, setFechaVenc]         = useState('')
  const [observaciones, setObservaciones] = useState('')
  const [moneda, setMoneda]               = useState<typeof MONEDAS[number]>('COP')
  const [trm, setTrm]                     = useState(String(trmActual))
  // TRM live desde Banrep (reemplaza el valor estático de parametros_sistema)
  const [trmLive, setTrmLive]             = useState<{ usd: number; eur: number } | null>(null)
  const [trmLoading, setTrmLoading]       = useState(true)

  // Líneas
  const [lineas, setLineas] = useState<LineaFacturaInput[]>([
    { descripcion: '', cantidad: 1, precio_unitario: 0, descuento_pct: 0, iva_pct: 19 }
  ])
  // Notas de conversión TRM por línea: índice → { costoOrig, monedaOrig, trmUsada }
  const [convNotas, setConvNotas] = useState<Record<number, { costoOrig: number; monedaOrig: string; trmUsada: number } | null>>({})

  // Descuento global
  const [descGlobal, setDescGlobal] = useState('0')
  const [ivaPct, setIvaPct]         = useState('19')

  // Retenciones
  const [apRteFuente, setApRteFuente] = useState(false)
  const [pctRteFuente, setPctRteFuente] = useState('3.5')
  const [apRteIva, setApRteIva]       = useState(false)
  const [pctRteIva, setPctRteIva]     = useState('15')
  const [apRteIca, setApRteIca]       = useState(false)
  const [pctRteIca, setPctRteIca]     = useState('0.414')

  // Anticipos disponibles
  const [anticiposDisp, setAnticiposDisp] = useState<{ id: string; monto: number; concepto: string; created_at: string }[]>([])
  const [anticiposSelec, setAnticiposSelec] = useState<string[]>([])

  // Cuotas
  const [tipoCuota, setTipoCuota] = useState<typeof METODOS_CUOTA[number]>('Contado')
  const [cuotas, setCuotas]       = useState<CuotaInput[]>([])
  const [numCuotas, setNumCuotas] = useState('2')

  // Fetch comerciales al montar
  useEffect(() => {
    fetch('/api/comerciales')
      .then(r => r.json())
      .then(data => { if (Array.isArray(data)) setComerciales(data) })
      .catch(() => {})
  }, [])

  // Fetch TRM live desde /api/trm (Banco de la República) al montar
  useEffect(() => {
    fetch('/api/trm')
      .then(r => r.json())
      .then(data => {
        if (data?.usd?.rate) {
          const rates = { usd: data.usd.rate, eur: data.eur?.rate ?? data.usd.rate }
          setTrmLive(rates)
          // Actualizar campo TRM con la tasa correcta según moneda activa
          const rate = moneda === 'EUR' ? rates.eur : rates.usd
          setTrm(String(Math.round(rate)))
        }
      })
      .catch(() => { /* fallback al trmActual ya cargado */ })
      .finally(() => setTrmLoading(false))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Al cambiar moneda, actualizar TRM con la tasa live correspondiente
  useEffect(() => {
    if (!trmLive) return
    const rate = moneda === 'EUR' ? trmLive.eur : trmLive.usd
    setTrm(String(Math.round(rate)))
  }, [moneda, trmLive])

  // Helper: traer mapa de precios desde cotización vinculada
  async function getPreciosMap(cotizacion_id: string): Promise<Record<string, { precio_unitario: number; descuento_pct: number }>> {
    const { data } = await supabase
      .from('cotizaciones_detalle')
      .select('referencia, precio_unitario, descuento_pct, valor_unitario_antes_iva')
      .eq('cotizacion_id', cotizacion_id)
    const map: Record<string, { precio_unitario: number; descuento_pct: number }> = {}
    ;(data ?? []).forEach(d => {
      map[d.referencia] = {
        precio_unitario: Number(d.valor_unitario_antes_iva ?? d.precio_unitario ?? 0),
        descuento_pct:   Number(d.descuento_pct ?? 0),
      }
    })
    return map
  }

  // Al seleccionar FSM → cargar datos base + despachos + anticipos
  useEffect(() => {
    if (!fsmSeleccionado) return
    const fsm = fsms.find(f => f.id === fsmSeleccionado)
    if (!fsm) return
    setClienteId(fsm.cliente_id ?? '')
    setComercial(fsm.comercial_solicita ?? '')
    setDescGlobal(String(fsm.descuento_pct ?? 0))
    setTipoFacturacion('completa')
    setDespachoSeleccionado('')
    setAnticipoAFacturar('')

    // Despachos del FSM (para opción de factura parcial)
    supabase.from('despachos')
      .select('id, numero_despacho, fecha_despacho, estado')
      .eq('pedido_id', fsmSeleccionado)
      .in('estado', ['Despachado', 'Entregado'])
      .order('fecha_despacho', { ascending: true })
      .then(({ data }) => setDespachos(data ?? []))

    // Anticipos desde la cotización vinculada
    if (fsm.cotizacion_id) {
      supabase.from('cotizaciones_abonos')
        .select('id, monto, concepto, created_at')
        .eq('cotizacion_id', fsm.cotizacion_id)
        .order('created_at', { ascending: true })
        .then(({ data }) => setAnticiposDisp(data ?? []))
    } else {
      setAnticiposDisp([])
    }

    // Retenciones del cliente
    supabase.from('retenciones_config')
      .select('*')
      .eq('tercero_id', fsm.cliente_id ?? '')
      .single()
      .then(({ data: ret }) => {
        if (ret) {
          setApRteFuente(ret.aplica_rte_fuente); setPctRteFuente(String(ret.rte_fuente_pct))
          setApRteIva(ret.aplica_rte_iva);       setPctRteIva(String(ret.rte_iva_pct))
          setApRteIca(ret.aplica_rte_ica);       setPctRteIca(String(ret.rte_ica_pct))
        }
      })

    // Cargar líneas completas del FSM por defecto
    cargarLineasFSM(fsmSeleccionado, fsm.cotizacion_id)
  }, [fsmSeleccionado]) // eslint-disable-line react-hooks/exhaustive-deps

  // Cargar líneas según tipo de facturación
  useEffect(() => {
    if (!fsmSeleccionado) return
    const fsm = fsms.find(f => f.id === fsmSeleccionado)
    if (!fsm) return

    if (tipoFacturacion === 'completa') {
      cargarLineasFSM(fsmSeleccionado, fsm.cotizacion_id)
    } else if (tipoFacturacion === 'despacho' && despachoSeleccionado) {
      cargarLineasDespacho(despachoSeleccionado, fsm.cotizacion_id)
    } else if (tipoFacturacion === 'anticipo' && anticipoAFacturar) {
      cargarLineaAnticipo(anticipoAFacturar)
    }
  }, [tipoFacturacion, despachoSeleccionado, anticipoAFacturar]) // eslint-disable-line react-hooks/exhaustive-deps

  async function cargarLineasFSM(pedidoId: string, cotizacionId: string | null) {
    const { data: lineasFSM } = await supabase
      .from('pedidos_detalle')
      .select('referencia, descripcion, cantidad, orden')
      .eq('pedido_id', pedidoId)
      .order('orden')
    if (!lineasFSM || lineasFSM.length === 0) return
    const preciosMap = cotizacionId ? await getPreciosMap(cotizacionId) : {}
    setLineas(lineasFSM.map(l => ({
      referencia:      l.referencia ?? '',
      descripcion:     l.descripcion ?? l.referencia ?? 'Ítem',
      cantidad:        Number(l.cantidad ?? 1),
      precio_unitario: preciosMap[l.referencia]?.precio_unitario ?? 0,
      descuento_pct:   preciosMap[l.referencia]?.descuento_pct ?? 0,
      iva_pct:         19,
    })))
    setConvNotas({})
  }

  async function cargarLineasDespacho(despachoId: string, cotizacionId: string | null) {
    const { data: lineasDes } = await supabase
      .from('despachos_detalle')
      .select('referencia, descripcion, cantidad_despachada')
      .eq('despacho_id', despachoId)
    if (!lineasDes || lineasDes.length === 0) return
    const preciosMap = cotizacionId ? await getPreciosMap(cotizacionId) : {}
    setLineas(lineasDes.map(l => ({
      referencia:      l.referencia ?? '',
      descripcion:     l.descripcion ?? l.referencia ?? 'Ítem',
      cantidad:        Number(l.cantidad_despachada ?? 1),
      precio_unitario: preciosMap[l.referencia]?.precio_unitario ?? 0,
      descuento_pct:   preciosMap[l.referencia]?.descuento_pct ?? 0,
      iva_pct:         19,
    })))
    setConvNotas({})
  }

  function cargarLineaAnticipo(anticipoId: string) {
    const anticipo = anticiposDisp.find(a => a.id === anticipoId)
    if (!anticipo) return
    // El anticipo ya incluye IVA → descontar para obtener base gravable
    const montoTotal = Number(anticipo.monto)
    const baseGravable = Math.round(montoTotal / 1.19)
    setLineas([{
      referencia:      '',
      descripcion:     `Anticipo — ${anticipo.concepto || 'Pago anticipado'}`,
      cantidad:        1,
      precio_unitario: baseGravable,
      descuento_pct:   0,
      iva_pct:         19,
    }])
    setConvNotas({})
  }

  // Cálculos en tiempo real
  const subtotal    = lineas.reduce((s, l) => {
    const d = Number(l.descuento_pct ?? 0)
    return s + Number(l.cantidad) * Number(l.precio_unitario) * (1 - d / 100)
  }, 0)
  const descV       = subtotal * (parseFloat(descGlobal) / 100 || 0)
  const subtotalN   = subtotal - descV
  const ivaV        = subtotalN * (parseFloat(ivaPct) / 100 || 0.19)
  const totalBruto  = subtotalN + ivaV
  const rteFV       = apRteFuente ? subtotalN * (parseFloat(pctRteFuente) / 100 || 0) : 0
  const rteIvaV     = apRteIva    ? ivaV      * (parseFloat(pctRteIva) / 100 || 0)    : 0
  const rteIcaV     = apRteIca    ? subtotalN * (parseFloat(pctRteIca) / 100 || 0)    : 0
  const totalRet    = rteFV + rteIvaV + rteIcaV
  const totalNeto   = totalBruto - totalRet
  const anticiposAp = anticiposDisp
    .filter(a => anticiposSelec.includes(a.id))
    .reduce((s, a) => s + Number(a.monto), 0)
  const saldoFinal  = Math.max(totalNeto - anticiposAp, 0)

  // Generar cuotas automáticas
  function generarCuotas() {
    const n = parseInt(numCuotas) || 2
    const valorCuota = Math.floor(totalNeto / n)
    const inicio = fechaEmision ? new Date(fechaEmision) : new Date()
    const nuevasCuotas: CuotaInput[] = Array.from({ length: n }, (_, i) => {
      const fechaCuota = new Date(inicio)
      fechaCuota.setDate(fechaCuota.getDate() + 30 * (i + 1))
      return {
        numero_cuota: i + 1,
        fecha_vencimiento: fechaCuota.toISOString().slice(0, 10),
        valor: i === n - 1 ? totalNeto - valorCuota * (n - 1) : valorCuota,
      }
    })
    setCuotas(nuevasCuotas)
  }

  // Crear cliente rápido
  async function crearClienteRapido() {
    if (!nuevoCliente.nombre.trim()) return
    setSavingCliente(true)
    try {
      const { data, error } = await supabase
        .from('terceros')
        .insert({
          nombre:             nuevoCliente.nombre.trim(),
          tipo:               'Cliente',
          nit:                nuevoCliente.nit.trim() || null,
          tipo_identificacion: nuevoCliente.nit ? 'NIT' : null,
          identificacion:     nuevoCliente.nit.trim() || null,
          telefono:           nuevoCliente.telefono.trim() || null,
          email:              nuevoCliente.email.trim() || null,
          ciudad:             nuevoCliente.ciudad.trim() || null,
        })
        .select('id, nombre, nit')
        .single()
      if (error) throw new Error(error.message)
      if (data) {
        const nuevo = { id: data.id, nombre: data.nombre, nit: data.nit ?? '' }
        setClientes(prev => [...prev, nuevo].sort((a, b) => a.nombre.localeCompare(b.nombre)))
        setClienteId(data.id)
        setShowNuevoCliente(false)
        setNuevoCliente({ nombre: '', nit: '', telefono: '', email: '', ciudad: '' })
      }
    } catch (e: any) {
      alert('Error al crear cliente: ' + e.message)
    } finally {
      setSavingCliente(false)
    }
  }

  function toggleAnticipo(id: string) {
    setAnticiposSelec(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
  }

  function addLinea() {
    setLineas(prev => [...prev, { descripcion: '', cantidad: 1, precio_unitario: 0, descuento_pct: 0, iva_pct: 19 }])
  }
  function removeLinea(i: number) {
    setLineas(prev => prev.filter((_, idx) => idx !== i))
    setConvNotas(prev => {
      const next: typeof prev = {}
      Object.entries(prev).forEach(([k, v]) => {
        const ki = Number(k)
        if (ki !== i) next[ki > i ? ki - 1 : ki] = v
      })
      return next
    })
  }
  function updateLinea(i: number, field: keyof LineaFacturaInput, value: string | number) {
    setLineas(prev => prev.map((l, idx) => idx === i ? { ...l, [field]: value } : l))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!clienteId) { setError('Selecciona un cliente'); return }
    if (lineas.length === 0 || lineas.some(l => !l.descripcion)) { setError('Todas las líneas deben tener descripción'); return }

    startTransition(async () => {
      try {
        const fsmActual = fsms.find(f => f.id === fsmSeleccionado)
        const res = await crearFactura({
          pedido_id:        origen === 'fsm' ? fsmSeleccionado || undefined : undefined,
          cotizacion_id:    origen === 'fsm' ? fsmActual?.cotizacion_id || undefined : undefined,
          cliente_id:       clienteId,
          comercial:        comercial || undefined,
          fecha_emision:    new Date(fechaEmision).toISOString(),
          fecha_vencimiento: fechaVenc || undefined,
          moneda_origen:    moneda,
          trm_aplicada:     moneda !== 'COP' ? parseFloat(trm) || trmActual : 1,
          descuento_pct:    parseFloat(descGlobal) || 0,
          iva_pct:          parseFloat(ivaPct) || 19,
          rte_fuente:       rteFV,
          rte_iva:          rteIvaV,
          rte_ica:          rteIcaV,
          anticipos_ids:    anticiposSelec.length > 0 ? anticiposSelec : undefined,
          lineas,
          cuotas:           tipoCuota === 'Cuotas personalizadas' ? cuotas : undefined,
          observaciones:    observaciones || undefined,
          condiciones_pago: condPago || undefined,
        })
        router.push(`/finanzas/facturas/${res.factura_id}`)
      } catch (e: any) {
        setError(e.message)
      }
    })
  }

  const fsmActual = fsms.find(f => f.id === fsmSeleccionado)

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Origen */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
        <h2 className="text-sm font-semibold text-zinc-300 mb-4">Origen de la factura</h2>
        <div className="flex gap-3 mb-4">
          {(['fsm', 'manual'] as const).map(o => (
            <button type="button" key={o} onClick={() => setOrigen(o)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                origen === o ? 'bg-amber-500 text-black' : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
              }`}>
              {o === 'fsm' ? '📋 Desde FSM' : '✏️ Factura manual'}
            </button>
          ))}
        </div>

        {origen === 'fsm' ? (
          <div>
            <label className="text-xs text-zinc-400 block mb-1">FSM (Orden de servicio) *</label>
            <select value={fsmSeleccionado} onChange={e => setFsmSeleccionado(e.target.value)}
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-white text-sm">
              <option value="">— Selecciona una FSM —</option>
              {fsms.map(f => (
                <option key={f.id} value={f.id}>
                  [{f.estado}] {f.numero_fsm} · {f.cliente_nombre} · {f.nombre_proyecto}
                </option>
              ))}
            </select>
            {fsmActual && (
              <div className="mt-2 p-2.5 bg-zinc-800/60 rounded-lg border border-zinc-700 text-xs text-zinc-400 space-y-0.5">
                <p><span className="text-zinc-500">Cliente:</span> <span className="text-zinc-200">{fsmActual.cliente_nombre}</span>{fsmActual.cliente_nit && <span className="ml-1 text-zinc-500">· NIT {fsmActual.cliente_nit}</span>}</p>
                <p><span className="text-zinc-500">Proyecto:</span> <span className="text-zinc-200">{fsmActual.nombre_proyecto}</span></p>
                {fsmActual.numero_cotizacion && <p><span className="text-zinc-500">Cotización:</span> <span className="text-amber-400/80 font-mono">{fsmActual.numero_cotizacion}</span></p>}
                <p><span className="text-zinc-500">Estado FSM:</span> <span className="text-zinc-200">{fsmActual.estado}</span></p>
              </div>
            )}
            {/* Comercial — editable aun en modo FSM */}
            <div className="mt-3">
              <label className="text-xs text-zinc-400 block mb-1">Comercial</label>
              <select value={comercial} onChange={e => setComercial(e.target.value)}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-white text-sm">
                <option value="">— Sin asignar —</option>
                {comerciales.map(c => (
                  <option key={c.id} value={c.nombre}>{c.nombre}{c.cargo ? ` · ${c.cargo}` : ''}</option>
                ))}
              </select>
            </div>

            {/* Tipo de facturación — visible una vez se elige la FSM */}
            {fsmActual && (
              <div className="mt-4 pt-4 border-t border-zinc-700/60">
                <label className="text-xs text-zinc-400 block mb-2">Tipo de facturación</label>
                <div className="flex gap-2 flex-wrap">
                  {/* FSM Completa */}
                  <button
                    type="button"
                    onClick={() => setTipoFacturacion('completa')}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                      tipoFacturacion === 'completa'
                        ? 'bg-amber-500 text-black'
                        : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
                    }`}
                  >
                    📋 FSM Completa
                  </button>

                  {/* Despacho parcial — solo si hay despachos */}
                  {despachos.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setTipoFacturacion('despacho')}
                      className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                        tipoFacturacion === 'despacho'
                          ? 'bg-blue-500 text-white'
                          : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
                      }`}
                    >
                      📦 Por Despacho
                      <span className="text-[10px] opacity-70">({despachos.length})</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm bg-zinc-800/40 text-zinc-600 cursor-not-allowed" title="No hay despachos registrados para esta FSM">
                      📦 Por Despacho
                      <span className="text-[10px]">sin despachos</span>
                    </div>
                  )}

                  {/* Anticipo — solo si hay abonos en la cotización */}
                  {anticiposDisp.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setTipoFacturacion('anticipo')}
                      className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                        tipoFacturacion === 'anticipo'
                          ? 'bg-emerald-500 text-white'
                          : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
                      }`}
                    >
                      💰 Anticipo
                      <span className="text-[10px] opacity-70">({anticiposDisp.length})</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm bg-zinc-800/40 text-zinc-600 cursor-not-allowed" title="No hay anticipos registrados en la cotización vinculada">
                      💰 Anticipo
                      <span className="text-[10px]">sin anticipos</span>
                    </div>
                  )}
                </div>

                {/* Selector despacho */}
                {tipoFacturacion === 'despacho' && (
                  <div className="mt-3">
                    <label className="text-xs text-zinc-400 block mb-1">Despacho a facturar</label>
                    <select
                      value={despachoSeleccionado}
                      onChange={e => setDespachoSeleccionado(e.target.value)}
                      className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-white text-sm"
                    >
                      <option value="">— Selecciona un despacho —</option>
                      {despachos.map(d => (
                        <option key={d.id} value={d.id}>
                          {d.numero_despacho}
                          {d.fecha_despacho
                            ? ` · ${new Date(d.fecha_despacho).toLocaleDateString('es-CO')}`
                            : ''}
                          {` · ${d.estado}`}
                        </option>
                      ))}
                    </select>
                    {!despachoSeleccionado && (
                      <p className="text-[10px] text-zinc-500 mt-1">Selecciona el despacho para cargar solo las líneas despachadas</p>
                    )}
                  </div>
                )}

                {/* Selector anticipo */}
                {tipoFacturacion === 'anticipo' && (
                  <div className="mt-3">
                    <label className="text-xs text-zinc-400 block mb-1">Anticipo a facturar</label>
                    <select
                      value={anticipoAFacturar}
                      onChange={e => setAnticipoAFacturar(e.target.value)}
                      className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-white text-sm"
                    >
                      <option value="">— Selecciona un anticipo —</option>
                      {anticiposDisp.map(a => (
                        <option key={a.id} value={a.id}>
                          {a.concepto || 'Pago anticipado'}
                          {` · ${fmtCOP(Number(a.monto))}`}
                          {` · ${new Date(a.created_at).toLocaleDateString('es-CO')}`}
                        </option>
                      ))}
                    </select>
                    {!anticipoAFacturar && (
                      <p className="text-[10px] text-zinc-500 mt-1">Se generará una línea con base gravable = monto / 1.19 e IVA 19%</p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Cliente + botón agregar */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs text-zinc-400">Cliente *</label>
                  <button
                    type="button"
                    onClick={() => setShowNuevoCliente(v => !v)}
                    className="text-[10px] flex items-center gap-1 text-amber-400 hover:text-amber-300 transition-colors"
                  >
                    <span className="text-base leading-none">+</span> Agregar cliente
                  </button>
                </div>
                <select value={clienteId} onChange={e => setClienteId(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-white text-sm">
                  <option value="">— Selecciona —</option>
                  {clientes.map(c => (
                    <option key={c.id} value={c.id}>{c.nombre}{c.nit ? ` · ${c.nit}` : ''}</option>
                  ))}
                </select>
              </div>
              {/* Comercial dropdown */}
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Comercial</label>
                <select value={comercial} onChange={e => setComercial(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-white text-sm">
                  <option value="">— Sin asignar —</option>
                  {comerciales.map(c => (
                    <option key={c.id} value={c.nombre}>{c.nombre}{c.cargo ? ` · ${c.cargo}` : ''}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Panel crear cliente rápido */}
            {showNuevoCliente && (
              <div className="border border-amber-500/30 bg-amber-500/5 rounded-xl p-4 space-y-3">
                <p className="text-xs font-semibold text-amber-400">Nuevo cliente</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2">
                    <label className="text-[10px] text-zinc-500 block mb-1">Nombre / Razón social *</label>
                    <input type="text" value={nuevoCliente.nombre}
                      onChange={e => setNuevoCliente(p => ({ ...p, nombre: e.target.value }))}
                      placeholder="Empresa S.A.S. o Nombre Apellido"
                      className="w-full bg-zinc-800 border border-zinc-700 rounded px-2.5 py-1.5 text-white text-sm" />
                  </div>
                  <div>
                    <label className="text-[10px] text-zinc-500 block mb-1">NIT / Cédula</label>
                    <input type="text" value={nuevoCliente.nit}
                      onChange={e => setNuevoCliente(p => ({ ...p, nit: e.target.value }))}
                      placeholder="900.123.456-7"
                      className="w-full bg-zinc-800 border border-zinc-700 rounded px-2.5 py-1.5 text-white text-sm" />
                  </div>
                  <div>
                    <label className="text-[10px] text-zinc-500 block mb-1">Ciudad</label>
                    <input type="text" value={nuevoCliente.ciudad}
                      onChange={e => setNuevoCliente(p => ({ ...p, ciudad: e.target.value }))}
                      placeholder="Bogotá"
                      className="w-full bg-zinc-800 border border-zinc-700 rounded px-2.5 py-1.5 text-white text-sm" />
                  </div>
                  <div>
                    <label className="text-[10px] text-zinc-500 block mb-1">Teléfono</label>
                    <input type="text" value={nuevoCliente.telefono}
                      onChange={e => setNuevoCliente(p => ({ ...p, telefono: e.target.value }))}
                      placeholder="+57 300 000 0000"
                      className="w-full bg-zinc-800 border border-zinc-700 rounded px-2.5 py-1.5 text-white text-sm" />
                  </div>
                  <div>
                    <label className="text-[10px] text-zinc-500 block mb-1">Email</label>
                    <input type="email" value={nuevoCliente.email}
                      onChange={e => setNuevoCliente(p => ({ ...p, email: e.target.value }))}
                      placeholder="contacto@empresa.com"
                      className="w-full bg-zinc-800 border border-zinc-700 rounded px-2.5 py-1.5 text-white text-sm" />
                  </div>
                </div>
                <div className="flex gap-2 pt-1">
                  <button type="button" onClick={crearClienteRapido} disabled={savingCliente || !nuevoCliente.nombre.trim()}
                    className="px-4 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-black text-xs font-semibold rounded-lg transition-colors">
                    {savingCliente ? 'Guardando…' : 'Guardar cliente'}
                  </button>
                  <button type="button" onClick={() => { setShowNuevoCliente(false); setNuevoCliente({ nombre: '', nit: '', telefono: '', email: '', ciudad: '' }) }}
                    className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-400 text-xs rounded-lg transition-colors">
                    Cancelar
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Fechas y condiciones */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
        <h2 className="text-sm font-semibold text-zinc-300 mb-4">Fechas y condiciones</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <label className="text-xs text-zinc-400 block mb-1">Fecha emisión *</label>
            <input type="date" value={fechaEmision} onChange={e => setFechaEmision(e.target.value)}
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
          </div>
          <div>
            <label className="text-xs text-zinc-400 block mb-1">Fecha vencimiento</label>
            <input type="date" value={fechaVenc} onChange={e => setFechaVenc(e.target.value)}
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
          </div>
          <div>
            <label className="text-xs text-zinc-400 block mb-1">Condiciones de pago</label>
            <input type="text" value={condPago} onChange={e => setCondPago(e.target.value)}
              placeholder="30 días, Contado…"
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
          </div>
          <div>
            <label className="text-xs text-zinc-400 block mb-1">Moneda</label>
            <select value={moneda} onChange={e => setMoneda(e.target.value as any)}
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm">
              {MONEDAS.map(m => <option key={m}>{m}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs text-zinc-400 block mb-1 flex items-center gap-2">
              TRM (COP/{moneda === 'COP' ? 'USD' : moneda})
              {moneda !== 'COP' && <span className="text-amber-500">· usada en totales</span>}
            </label>
            <div className="relative">
              <input
                type="number"
                value={trm}
                onChange={e => setTrm(e.target.value)}
                min="1"
                step="10"
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500"
              />
              {trmLoading && (
                <div className="absolute right-2 top-1/2 -translate-y-1/2">
                  <div className="w-3 h-3 border-2 border-zinc-600 border-t-amber-500 rounded-full animate-spin" />
                </div>
              )}
            </div>
            <p className="text-[10px] mt-0.5 flex items-center gap-1.5">
              {trmLive ? (
                <>
                  <span className="text-emerald-500">● Banrep en vivo</span>
                  <span className="text-zinc-500">
                    USD {trmLive.usd.toLocaleString('es-CO', { maximumFractionDigits: 0 })}
                    {' · '}EUR {trmLive.eur.toLocaleString('es-CO', { maximumFractionDigits: 0 })}
                  </span>
                  {trmLive && Number(trm) !== Math.round(moneda === 'EUR' ? trmLive.eur : trmLive.usd) && (
                    <button
                      type="button"
                      onClick={() => {
                        const rate = moneda === 'EUR' ? trmLive.eur : trmLive.usd
                        setTrm(String(Math.round(rate)))
                      }}
                      className="text-amber-500 hover:text-amber-400 underline"
                    >
                      Restaurar
                    </button>
                  )}
                </>
              ) : (
                <span className="text-zinc-600">
                  Referencia: {Number(trmActual).toLocaleString('es-CO', { maximumFractionDigits: 0 })}
                </span>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Líneas */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-zinc-300">Líneas de factura</h2>
          <button type="button" onClick={addLinea}
            className="text-xs px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg">
            + Agregar línea
          </button>
        </div>
        <div className="space-y-3">
          {lineas.map((l, i) => (
            <div key={i} className="grid grid-cols-12 gap-2 items-start">
              <div className="col-span-4">
                {i === 0 && <label className="text-[10px] text-zinc-500 block mb-1">Referencia / Descripción *</label>}
                <RefInput
                  value={l.referencia ?? ''}
                  placeholder="Buscar referencia…"
                  allowFree
                  showStock
                  onSelect={p => {
                    updateLinea(i, 'referencia', p.referencia)
                    updateLinea(i, 'descripcion', p.descripcion)
                    if (p.costo_unitario != null && (!l.precio_unitario || l.precio_unitario === 0)) {
                      const monedaCosto = p.moneda ?? 'COP'
                      // Usar la tasa de la moneda DEL PRODUCTO, no de la factura
                      const trmVal = monedaCosto === 'EUR'
                        ? (trmLive?.eur ?? Number(trm) ?? trmActual)
                        : (trmLive?.usd ?? Number(trm) ?? trmActual)
                      const precio = convertirCosto(p.costo_unitario, monedaCosto, moneda, trmVal)
                      updateLinea(i, 'precio_unitario', precio)
                      // Guardar nota si hubo conversión
                      if (monedaCosto !== moneda) {
                        setConvNotas(prev => ({ ...prev, [i]: { costoOrig: p.costo_unitario!, monedaOrig: monedaCosto, trmUsada: trmVal } }))
                      } else {
                        setConvNotas(prev => ({ ...prev, [i]: null }))
                      }
                    }
                  }}
                  onChange={raw => updateLinea(i, 'referencia', raw)}
                />
                <input
                  type="text"
                  value={l.descripcion}
                  onChange={e => updateLinea(i, 'descripcion', e.target.value)}
                  placeholder="Descripción del producto/servicio"
                  className="w-full bg-zinc-800 border border-zinc-700 rounded px-2 py-1.5 text-white text-sm mt-1"
                />
              </div>
              <div className="col-span-2">
                {i === 0 && <label className="text-[10px] text-zinc-500 block mb-1">Cantidad</label>}
                <input type="number" value={l.cantidad} onChange={e => updateLinea(i, 'cantidad', parseFloat(e.target.value) || 0)}
                  min="0" step="1"
                  className="w-full bg-zinc-800 border border-zinc-700 rounded px-2 py-1.5 text-white text-sm" />
              </div>
              <div className="col-span-2">
                {i === 0 && <label className="text-[10px] text-zinc-500 block mb-1">P. Unitario</label>}
                <input
                  type="number"
                  value={l.precio_unitario}
                  onChange={e => {
                    updateLinea(i, 'precio_unitario', parseFloat(e.target.value) || 0)
                    // Al editar manualmente, limpiar nota de conversión
                    setConvNotas(prev => ({ ...prev, [i]: null }))
                  }}
                  min="0"
                  step="1000"
                  className="w-full bg-zinc-800 border border-zinc-700 rounded px-2 py-1.5 text-white text-sm"
                />
                {convNotas[i] && (
                  <p className="text-[10px] text-amber-500/80 mt-0.5 leading-tight">
                    {convNotas[i]!.costoOrig.toLocaleString('es-CO', { maximumFractionDigits: 2 })}&nbsp;
                    {convNotas[i]!.monedaOrig} × {Number(convNotas[i]!.trmUsada).toLocaleString('es-CO', { maximumFractionDigits: 0 })}
                  </p>
                )}
              </div>
              <div className="col-span-1">
                {i === 0 && <label className="text-[10px] text-zinc-500 block mb-1">Desc%</label>}
                <input type="number" value={l.descuento_pct ?? 0} onChange={e => updateLinea(i, 'descuento_pct', parseFloat(e.target.value) || 0)}
                  min="0" max="100"
                  className="w-full bg-zinc-800 border border-zinc-700 rounded px-2 py-1.5 text-white text-sm" />
              </div>
              <div className="col-span-1">
                {i === 0 && <label className="text-[10px] text-zinc-500 block mb-1">IVA%</label>}
                <input type="number" value={l.iva_pct ?? 19} onChange={e => updateLinea(i, 'iva_pct', parseFloat(e.target.value) || 0)}
                  min="0" max="100"
                  className="w-full bg-zinc-800 border border-zinc-700 rounded px-2 py-1.5 text-white text-sm" />
              </div>
              <div className="col-span-2 flex items-end gap-2">
                {i === 0 && <label className="text-[10px] text-zinc-500 block mb-1 w-full">Total línea</label>}
                <div className="text-right flex-1">
                  <p className="text-sm text-zinc-300 font-medium">
                    {fmtCOP(Number(l.cantidad) * Number(l.precio_unitario) * (1 - (Number(l.descuento_pct ?? 0) / 100)))}
                  </p>
                </div>
                {lineas.length > 1 && (
                  <button type="button" onClick={() => removeLinea(i)} className="text-zinc-600 hover:text-red-400 text-lg leading-none">×</button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Descuento global + IVA */}
        <div className="mt-4 pt-4 border-t border-zinc-800 grid grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-zinc-400 block mb-1">Descuento global (%)</label>
            <input type="number" value={descGlobal} onChange={e => setDescGlobal(e.target.value)}
              min="0" max="100"
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
          </div>
          <div>
            <label className="text-xs text-zinc-400 block mb-1">IVA global (%)</label>
            <input type="number" value={ivaPct} onChange={e => setIvaPct(e.target.value)}
              min="0" max="100"
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
          </div>
        </div>

        {/* Resumen */}
        <div className="mt-4 pt-4 border-t border-zinc-800 space-y-1 text-sm">
          <div className="flex justify-between text-zinc-500"><span>Subtotal</span><span>{fmtCOP(subtotal)}</span></div>
          {descV > 0 && <div className="flex justify-between text-zinc-500"><span>Descuento ({descGlobal}%)</span><span className="text-red-400">− {fmtCOP(descV)}</span></div>}
          <div className="flex justify-between text-zinc-500"><span>IVA ({ivaPct}%)</span><span>{fmtCOP(ivaV)}</span></div>
          {totalRet > 0 && <div className="flex justify-between text-zinc-500"><span>Retenciones</span><span className="text-orange-400">− {fmtCOP(totalRet)}</span></div>}
          <div className="flex justify-between text-white font-bold text-base pt-1 border-t border-zinc-800">
            <span>Total Neto</span><span>{fmtCOP(totalNeto)}</span>
          </div>
        </div>
      </div>

      {/* Retenciones */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
        <h2 className="text-sm font-semibold text-zinc-300 mb-4">Retenciones (Colombia)</h2>
        <div className="space-y-3">
          {[
            { label: 'RteFuente', desc: '% sobre subtotal. Bienes=3.5%, Servicios=4%, Honorarios=11%', ap: apRteFuente, setAp: setApRteFuente, pct: pctRteFuente, setPct: setPctRteFuente, val: rteFV },
            { label: 'RteIVA',   desc: '% sobre el valor del IVA (gran contribuyente retiene 15% del IVA)', ap: apRteIva, setAp: setApRteIva, pct: pctRteIva, setPct: setPctRteIva, val: rteIvaV },
            { label: 'RteICA',   desc: '% sobre subtotal. Varía por municipio (Bogotá=0.414%, Medellín=0.966%)', ap: apRteIca, setAp: setApRteIca, pct: pctRteIca, setPct: setPctRteIca, val: rteIcaV },
          ].map(r => (
            <div key={r.label} className="flex items-center gap-4">
              <label className="flex items-center gap-2 cursor-pointer w-32">
                <input type="checkbox" checked={r.ap} onChange={e => r.setAp(e.target.checked)}
                  className="accent-amber-500" />
                <span className="text-sm text-zinc-300 font-medium">{r.label}</span>
              </label>
              <input type="number" value={r.pct} onChange={e => r.setPct(e.target.value)}
                disabled={!r.ap} step="0.01" min="0"
                className="w-24 bg-zinc-800 border border-zinc-700 rounded px-2 py-1.5 text-white text-sm disabled:opacity-30" />
              <span className="text-xs text-zinc-500 flex-1">{r.desc}</span>
              {r.ap && <span className="text-orange-400 text-sm font-medium w-28 text-right">{fmtCOP(r.val)}</span>}
            </div>
          ))}
        </div>
      </div>

      {/* Anticipos disponibles */}
      {anticiposDisp.length > 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-zinc-300 mb-1">Anticipos de la cotización</h2>
          <p className="text-xs text-zinc-500 mb-4">Selecciona los anticipos a aplicar como pre-pago de esta factura</p>
          <div className="space-y-2">
            {anticiposDisp.map(a => (
              <label key={a.id} className="flex items-center gap-3 cursor-pointer p-3 rounded-lg hover:bg-zinc-800 transition-colors">
                <input type="checkbox"
                  checked={anticiposSelec.includes(a.id)}
                  onChange={() => toggleAnticipo(a.id)}
                  className="accent-amber-500" />
                <span className="text-sm text-zinc-300 flex-1">{a.concepto ?? 'Anticipo'}</span>
                <span className="text-emerald-400 font-medium text-sm">{fmtCOP(Number(a.monto))}</span>
                <span className="text-zinc-600 text-xs">{new Date(a.created_at).toLocaleDateString('es-CO')}</span>
              </label>
            ))}
          </div>
          {anticiposSelec.length > 0 && (
            <div className="mt-3 pt-3 border-t border-zinc-800 flex justify-between text-sm">
              <span className="text-zinc-400">Total anticipos aplicados</span>
              <span className="text-emerald-400 font-semibold">{fmtCOP(anticiposAp)}</span>
            </div>
          )}
          {anticiposAp > 0 && (
            <div className="flex justify-between text-sm mt-1">
              <span className="text-zinc-400">Saldo a cobrar</span>
              <span className={saldoFinal <= 0 ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>
                {saldoFinal <= 0 ? '✓ Pagada al crear' : fmtCOP(saldoFinal)}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Cuotas */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
        <h2 className="text-sm font-semibold text-zinc-300 mb-4">Plan de pagos (opcional)</h2>
        <div className="flex gap-3 items-end flex-wrap">
          <div>
            <label className="text-xs text-zinc-400 block mb-1">Tipo</label>
            <select value={tipoCuota} onChange={e => setTipoCuota(e.target.value as any)}
              className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm">
              {METODOS_CUOTA.map(m => <option key={m}>{m}</option>)}
            </select>
          </div>
          {tipoCuota === 'Cuotas personalizadas' && (
            <>
              <div>
                <label className="text-xs text-zinc-400 block mb-1">N° cuotas</label>
                <input type="number" value={numCuotas} onChange={e => setNumCuotas(e.target.value)} min="2" max="24"
                  className="w-20 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
              </div>
              <button type="button" onClick={generarCuotas}
                className="px-3 py-2 bg-zinc-700 hover:bg-zinc-600 text-zinc-300 rounded-lg text-sm">
                Generar cuotas
              </button>
            </>
          )}
        </div>
        {cuotas.length > 0 && (
          <div className="mt-4 space-y-2">
            {cuotas.map((c, i) => (
              <div key={i} className="flex items-center gap-3">
                <span className="text-xs text-zinc-500 w-16">Cuota {c.numero_cuota}</span>
                <input type="date" value={c.fecha_vencimiento}
                  onChange={e => setCuotas(prev => prev.map((x, j) => j === i ? { ...x, fecha_vencimiento: e.target.value } : x))}
                  className="bg-zinc-800 border border-zinc-700 rounded px-2 py-1.5 text-white text-sm" />
                <input type="number" value={c.valor}
                  onChange={e => setCuotas(prev => prev.map((x, j) => j === i ? { ...x, valor: parseFloat(e.target.value) || 0 } : x))}
                  step="1000"
                  className="w-36 bg-zinc-800 border border-zinc-700 rounded px-2 py-1.5 text-white text-sm" />
                <span className="text-xs text-zinc-500">{fmtCOP(c.valor)}</span>
              </div>
            ))}
            <div className="text-xs text-zinc-500 pt-1">
              Total cuotas: {fmtCOP(cuotas.reduce((s, c) => s + c.valor, 0))} de {fmtCOP(totalNeto)}
            </div>
          </div>
        )}
      </div>

      {/* Observaciones */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
        <label className="text-xs text-zinc-400 block mb-1">Observaciones</label>
        <textarea value={observaciones} onChange={e => setObservaciones(e.target.value)} rows={2}
          className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm resize-none" />
      </div>

      {error && <p className="text-red-400 text-sm bg-red-500/10 rounded-lg px-4 py-3">{error}</p>}

      <div className="flex gap-4 pb-6">
        <button type="button" onClick={() => router.back()}
          className="px-6 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg text-sm font-medium">
          Cancelar
        </button>
        <button type="submit" disabled={pending}
          className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-lg text-sm disabled:opacity-50 flex-1 md:flex-none">
          {pending ? 'Creando factura…' : `Crear Factura — ${fmtCOP(totalNeto)}`}
        </button>
      </div>
    </form>
  )
}
