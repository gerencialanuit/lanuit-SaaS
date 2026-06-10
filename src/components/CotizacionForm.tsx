'use client'
import { useState, useEffect, useRef, useId } from 'react'
import { useRouter } from 'next/navigation'
import { crearCotizacion, crearProyecto, guardarMotivoPrereservas } from '@/app/actions'
import RefAutocomplete, { type RefSuggestion } from '@/components/RefAutocomplete'
import { fechaHoy, sumarDiasAHoy, sumarDiasAFecha } from '@/lib/dates'

type Tercero   = { id: string; nombre: string; comercial?: string | null }
type Proyecto  = { id: string; codigo: string; nombre: string; cliente_id: string | null; comercial?: string | null }
type LineaItem = {
  id: string; lineal: string; zona: string; referencia: string; descripcion: string; marca: string
  unidad_medida: string; cantidad: string; precio_unitario: string; descuento_pct: string
  observaciones: string; stockDisponible: number | null; leadTimeDias: number
  noEncontrado: boolean; searching: boolean
  prereserva: boolean
  // Campos de costo importado
  valor_costo: string; trm: string; factor_margen: string
  tipo_abastecimiento: string; moneda: string
}

function nuevaLinea(): LineaItem {
  return {
    id: Math.random().toString(36).slice(2), lineal: '', zona: '', referencia: '', descripcion: '',
    marca: '', unidad_medida: 'UND', cantidad: '', precio_unitario: '', descuento_pct: '0',
    observaciones: '', stockDisponible: null, leadTimeDias: 0, noEncontrado: false, searching: false,
    prereserva: false,
    valor_costo: '', trm: '', factor_margen: '', tipo_abastecimiento: '', moneda: 'USD',
  }
}


const INPUT = "w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500"

const fmtCOP = (n: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)

const fmtMiles = (v: string) => {
  const n = Number(v)
  if (!v || isNaN(n)) return ''
  return new Intl.NumberFormat('es-CO', { maximumFractionDigits: 4 }).format(n)
}

// Input numérico con separador de miles al perder el foco
function NumericInput({ value, onChange, placeholder, className }: {
  value: string; onChange: (v: string) => void; placeholder?: string; className?: string
}) {
  const [focused, setFocused] = useState(false)
  return (
    <input
      type="text" inputMode="decimal"
      value={focused ? value : fmtMiles(value)}
      onChange={e => onChange(e.target.value.replace(/[^0-9.,]/g, '').replace(/\./g, '').replace(',', '.'))}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      placeholder={placeholder}
      className={className}
    />
  )
}

// ── Panel de disponibilidad ────────────────────────────────────────────────────
function DisponibilidadPanel({ lineas }: { lineas: LineaItem[] }) {
  const activas = lineas.filter(l => l.referencia.trim() && Number(l.cantidad) > 0 && l.stockDisponible !== null)
  const total = activas.length
  if (total === 0) return null

  const cantReq = (l: LineaItem) => Number(l.cantidad)

  const completas  = activas.filter(l => (l.stockDisponible ?? 0) >= cantReq(l))
  const parciales  = activas.filter(l => (l.stockDisponible ?? 0) > 0 && (l.stockDisponible ?? 0) < cantReq(l))
  const sinStock   = activas.filter(l => (l.stockDisponible ?? 0) <= 0)
  const conFalta   = activas.filter(l => (l.stockDisponible ?? 0) < cantReq(l))

  const maxLeadTime = conFalta.length > 0
    ? Math.max(...conFalta.map(l => l.leadTimeDias ?? 0))
    : 0
  const fechaPlaneada = maxLeadTime > 0 ? sumarDiasAHoy(maxLeadTime) : null

  const esTodo    = completas.length === total
  const esParcial = completas.length > 0 && completas.length < total

  return (
    <div className={`mx-5 my-3 rounded-xl border px-4 py-3 flex items-center justify-between gap-4 flex-wrap
      ${esTodo   ? 'bg-green-500/10 border-green-500/30' :
        esParcial ? 'bg-yellow-500/10 border-yellow-500/30'
                  : 'bg-red-500/10 border-red-500/30'}`}>

      {/* Indicador izquierdo */}
      <div className="flex items-center gap-3">
        <span className="text-xl">
          {esTodo ? '✅' : esParcial ? '⚠️' : '❌'}
        </span>
        <div>
          <p className={`text-sm font-semibold ${esTodo ? 'text-green-400' : esParcial ? 'text-yellow-400' : 'text-red-400'}`}>
            {esTodo
              ? '100% disponible en inventario'
              : esParcial
              ? `Disponibilidad parcial`
              : 'Sin disponibilidad en inventario'}
          </p>
          <p className="text-xs text-zinc-500 mt-0.5">
            {completas.length}/{total} referencias con stock suficiente
            {parciales.length > 0 && ` · ${parciales.length} parciales`}
            {sinStock.length > 0 && ` · ${sinStock.length} sin stock`}
          </p>
        </div>
      </div>

      {/* Fecha planeada de entrega */}
      {fechaPlaneada && (
        <div className="text-right">
          <p className="text-xs text-zinc-500">Fecha planeada de entrega</p>
          <p className="text-base font-bold font-mono text-orange-400">{fechaPlaneada}</p>
          <p className="text-xs text-zinc-600">Lead time máx: {maxLeadTime} días</p>
        </div>
      )}
    </div>
  )
}

// ── Helpers campos modal ──────────────────────────────────────────────────────
const COND_INPUT = "w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500"

function CondInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label className="text-xs text-zinc-400 mb-1 block font-medium">{label}</label>
      <input value={value} onChange={e => onChange(e.target.value)} className={COND_INPUT} />
    </div>
  )
}

function CondArea({ label, value, onChange, rows = 4 }: { label: string; value: string; onChange: (v: string) => void; rows?: number }) {
  return (
    <div>
      <label className="text-xs text-zinc-400 mb-1 block font-medium">{label}</label>
      <textarea value={value} onChange={e => onChange(e.target.value)} rows={rows}
        className={`${COND_INPUT} resize-y`} />
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
const DRAFT_KEY = 'cot-borrador-v1'

type DatosCabecera = {
  nombre_proyecto?:        string
  comercial_solicita?:     string
  cliente_id?:             string
  cliente_nombre?:         string
  fecha_vigencia?:         string
  fecha_entrega_estimada?: string
  direccion_entrega?:      string
  numero_celular?:         string
  encabezado?:             string
}

export default function CotizacionForm({
  terceros,
  proyectos = [],
  propuestaNumero = 1,
  propuestaGrupoId,
  datosCabecera,
  tipoCotizacion = 'Productos',
  cotizacionOrigenId,
  subtotalOrigen,
}: {
  terceros:            Tercero[]
  proyectos?:          Proyecto[]
  propuestaNumero?:    number
  propuestaGrupoId?:   string
  datosCabecera?:      DatosCabecera
  tipoCotizacion?:     'Productos' | 'Instalacion' | 'Reparaciones'
  cotizacionOrigenId?: string
  subtotalOrigen?:     number
}) {
  const router   = useRouter()
  const comercialMap        = Object.fromEntries(terceros.map(t => [t.id, t.comercial ?? '']))
  // Proyectos locales: los creados inline durante esta sesión se agregan aquí
  const [proyectosLocales, setProyectosLocales] = useState<Proyecto[]>([])
  const todosProyectos = [...proyectos, ...proyectosLocales].filter(
    (p, idx, arr) => arr.findIndex(x => x.id === p.id) === idx
  )
  const proyectoComercialMap = Object.fromEntries(todosProyectos.map(p => [p.nombre, p.comercial ?? '']))
  const initialId   = useId()
  const lineaCount  = useRef(1)
  const mkId = () => `ln-${++lineaCount.current}-${Date.now()}`

  const [saving, setSaving]     = useState(false)
  const [error,  setError]      = useState<string | null>(null)
  const [marcas, setMarcas]     = useState<string[]>([])
  const [hasDraft, setHasDraft] = useState(false)
  // Modal post-guardado: ¿hay más propuestas?
  const [modalPropuesta,  setModalPropuesta]  = useState(false)
  const [savedId,         setSavedId]         = useState('')
  const [savedGrupoId,    setSavedGrupoId]    = useState('')
  const [prereservaResumen, setPrerreservaResumen] = useState<{ referencia: string; cantidad: number }[]>([])
  const [motivoPrereserva,  setMotivoPrereserva]  = useState('')
  // draftReady: false durante el primer render → impide que el efecto de guardado
  // sobreescriba el borrador antes de que se cargue. Se vuelve true después de
  // intentar leer localStorage, disparando un re-render con el estado restaurado.
  const [draftReady, setDraftReady] = useState(false)
  // Usamos useId() para la línea inicial — garantiza mismo ID en SSR y cliente
  const [lineas, setLineas]   = useState<LineaItem[]>(() => {
    const precioInstalacion = subtotalOrigen ? String(Math.round(subtotalOrigen * 0.10)) : ''
    if (tipoCotizacion === 'Instalacion') {
      return [{ ...nuevaLinea(), id: initialId.replace(/:/g, 'i'), referencia: 'Servicio de Instalación', descripcion: 'Servicio de Instalación', cantidad: '1', precio_unitario: precioInstalacion, noEncontrado: true }]
    }
    if (tipoCotizacion === 'Reparaciones') {
      return [{ ...nuevaLinea(), id: initialId.replace(/:/g, 'i'), referencia: 'Servicio de Reparación', descripcion: 'Servicio de Reparación', cantidad: '1', noEncontrado: true }]
    }
    return [{ ...nuevaLinea(), id: initialId.replace(/:/g, 'i') }]
  })
  // Combobox de cliente
  const [clienteQuery, setClienteQuery]   = useState('')
  const [clienteOpen,  setClienteOpen]    = useState(false)
  const clienteRef = useRef<HTMLDivElement>(null)
  // Ref para detectar si el usuario modificó vigencia manualmente
  const vigenciaManual = useRef(false)
  // Modales de texto expandido por línea
  const [zonaAbierta, setZonaAbierta] = useState<string | null>(null)
  const [obsAbierta,  setObsAbierta]  = useState<string | null>(null)
  const [condsOpen,      setCondsOpen]      = useState(false)
  const [encabezadoOpen, setEncabezadoOpen] = useState(false)
  const [trmUsd, setTrmUsd]     = useState<number>(4000)
  const [trmEur, setTrmEur]     = useState<number>(4400)
  const [descuentoPct, setDescuentoPct] = useState('0')  // Descuento global % sobre subtotal
  // Modal inline: Nuevo Proyecto
  const [modalProy,      setModalProy]      = useState(false)
  const [comerciales,    setComerciales]    = useState<{ id: string; nombre: string }[]>([])
  const [proyClienteId,  setProyClienteId]  = useState('')
  const [proyComercial,  setProyComercial]  = useState('')
  const [proyError,      setProyError]      = useState('')
  const [proyLoading,    setProyLoading]    = useState(false)
  const [marcasFactores, setMarcasFactores] = useState<Record<string, number>>({})

  // Campos bloqueados: propuesta N>1 o instalación/reparación con origen vinculado
  const camposBloqueados = propuestaNumero > 1 || ((tipoCotizacion === 'Instalacion' || tipoCotizacion === 'Reparaciones') && !!datosCabecera)

  const [header, setHeader] = useState(() => ({
    nombre_proyecto:          camposBloqueados ? (datosCabecera?.nombre_proyecto    ?? '') : '',
    comercial_solicita:       camposBloqueados ? (datosCabecera?.comercial_solicita ?? '') : '',
    cliente_id:               camposBloqueados ? (datosCabecera?.cliente_id         ?? '') : '',
    fecha_solicitud:          fechaHoy(),
    fecha_vigencia:           camposBloqueados && datosCabecera?.fecha_vigencia
                                ? datosCabecera.fecha_vigencia
                                : sumarDiasAFecha(fechaHoy(), 15),
    fecha_entrega_estimada:   '',
    direccion_entrega:        '',
    numero_celular:           '',
    observaciones:            '',
    encabezado:               'Atendiendo su amable solicitud, nos permitimos enviar la siguiente cotización con su respectiva descripción y precios.',
    // ── Condiciones comerciales ─────────────────────
    validez_oferta:           '15 días calendario',
    liquidacion:              'El valor en pesos colombianos',
    impuestos:                'Valores antes de IVA',
    forma_pago:               'Si la luminaria se encuentra en stock, el pago será del 100%. Si la luminaria es por pedido, se hace el pago del 70% de anticipo para hacer el pedido a fábrica y el 30% restante 10 días antes de la entrega de la mercancía. El valor total de la compra debe ser cancelado antes del despacho de la mercancía. No se harán excepciones.',
    solicitud_mercancias:     'Es importante que el cliente haga llegar vía correo electrónico el comprobante de pago de la mercancía para que La Nuit pueda proceder a hacer los respectivos trámites con las fábricas en Europa. Este correo debe ser el del project manager que está atendiendo el proyecto.',
    tiempo_entrega:           'Por pedido, de 60 a 90 días.\n\nEl cliente reconoce y acepta que La Nuit dispone hasta de 150 hábiles para entregar la mercancía, teniendo en cuenta que la importación puede demorarse por los trámites de ingreso de mercancías al país.\n\nEs posible manejar un envío aéreo para que la mercancía llegue más rápido al país, pero el cliente debe ser quien asuma el 100% del valor de ese envío.\n\nEl cliente reconoce y acepta que por tratarse de mercancía importada y exclusiva, pueden presentarse circunstancias ajenas a La Nuit, pero que pueden retrasar los tiempos de entrega.',
    garantia_luminaria:       'De 3 a 5 años por defectos de fabricación a partir del momento de entrega del producto.\n\nEs necesario que el cliente envíe fotos del estado de la luminaria, del chip y de la conexión de la misma a la corriente.',
    garantia_bombillo:        '6 meses. Por favor conservar la factura para poder radicar las garantías.',
    instalacion:              'No está incluida.',
    bodegaje:                 'Las demoras por aceptación, pago o recepción de la mercancía por parte del cliente en más de 5 días hábiles, generará un costo de bodegaje equivalente a 50,000 pesos m/c diarios por cada día que pase.',
    transporte:               'Está incluido únicamente dentro del casco urbano de la ciudad de Bogotá D.C. Para envíos a otras ciudades el transporte será cancelado contra entrega por el cliente, y el valor del mismo corresponderá a las tablas de envíos por ciudad.\n\nLa Nuit no se hace responsable por los daños que puedan ocasionarse a los productos en situaciones atípicas de transporte y entrega, tales como subir la mercancía por las fachadas, escaleras pequeñas o ascensores estrechos.\n\nEl despacho se programará conforme a las solicitudes del cliente, en términos de dirección y horarios, pero este a su vez debe tener una disponibilidad de 3 horas para recibir la mercancía.\n\nEs necesario que en caso de no poder recibir la mercancía en la dirección, fecha y hora estipuladas el cliente avise con un mínimo de 12 horas de anticipación para poder hacer la cancelación de la ruta sin generar ningún sobrecosto.\n\nEl transportador dispone de 15 minutos para esperar ser atendido por la persona que recibirá la mercancía. Pasado este tiempo, deberá continuar con su ruta de entregas y tendrá que ser reprogramado el servicio con un sobrecosto de $150,000 m/c que deberán ser cancelados por el cliente por anticipado o a contra entrega.',
    productos_descuento:      'Estos no tienen cambio y cuentan con 2 años de garantía para cualquiera de las marcas.',
    nota:                     'A partir de la aprobación de la presente cotización, La Nuit no acepta cambios o devoluciones.',
    aceptacion_condiciones:   'Las condiciones comerciales previamente establecidas son aceptadas por el cliente quien con la firma de aprobación de la cotización declara haberlas leído, entendido y se compromete a su estricto cumplimiento.',
  }))

  // camposBloqueados ya definido antes del useState (ver arriba)

  useEffect(() => {
    if ((propuestaNumero > 1 || camposBloqueados) && datosCabecera) {
      setHeader(h => ({
        ...h,
        ...(datosCabecera.nombre_proyecto        ? { nombre_proyecto:        datosCabecera.nombre_proyecto }        : {}),
        ...(datosCabecera.comercial_solicita      ? { comercial_solicita:      datosCabecera.comercial_solicita }      : {}),
        ...(datosCabecera.cliente_id              ? { cliente_id:              datosCabecera.cliente_id }              : {}),
        ...(datosCabecera.fecha_vigencia          ? { fecha_vigencia:          datosCabecera.fecha_vigencia }          : {}),
        ...(datosCabecera.fecha_entrega_estimada  ? { fecha_entrega_estimada:  datosCabecera.fecha_entrega_estimada }  : {}),
        ...(datosCabecera.direccion_entrega       ? { direccion_entrega:       datosCabecera.direccion_entrega }       : {}),
        ...(datosCabecera.numero_celular          ? { numero_celular:          datosCabecera.numero_celular }          : {}),
        ...(datosCabecera.encabezado              ? { encabezado:              datosCabecera.encabezado }              : {}),
      }))
      if (datosCabecera.cliente_nombre) setClienteQuery(datosCabecera.cliente_nombre)
      if (datosCabecera.fecha_vigencia) vigenciaManual.current = true
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ── Cargar borrador de localStorage al montar ──────────────────────────────
  // Se ejecuta UNA vez. Al terminar llama setDraftReady(true), lo que provoca un
  // re-render. El efecto de guardado (abajo) tiene draftReady en su array de
  // dependencias, así que NO corre hasta después de ese re-render → nunca
  // sobreescribe el borrador con el estado inicial vacío.
  useEffect(() => {
    // No cargar borrador cuando los campos están bloqueados por origen vinculado
    if (camposBloqueados) { setDraftReady(true); return }
    try {
      const raw = localStorage.getItem(DRAFT_KEY)
      if (raw) {
        const draft = JSON.parse(raw)
        if (draft.header) {
          // No sobreescribir vigencia con string vacío — conserva el default hoy+15
          const { fecha_vigencia: draftVigencia, ...restHeader } = draft.header
          setHeader(h => ({
            ...h,
            ...restHeader,
            ...(draftVigencia ? { fecha_vigencia: draftVigencia } : {}),
          }))
          // Sincronizar combobox de cliente
          if (draft.header.cliente_id) {
            const t = terceros.find(x => x.id === draft.header.cliente_id)
            if (t) setClienteQuery(t.nombre)
          }
          // Marcar vigencia como manual solo si el draft tenía una fecha real
          if (draftVigencia) vigenciaManual.current = true
        }
        if (draft.lineas?.length) {
          setLineas(draft.lineas.map((l: any) => ({
            ...nuevaLinea(), ...l, searching: false,
          })))
          setHasDraft(true)
        }
      }
    } catch { /* borrador corrupto — ignorar */ }
    setDraftReady(true)   // ← desbloquea el efecto de guardado
  }, [])

  // ── Vigencia automática: recalcula cuando cambia fecha_solicitud ────────────
  useEffect(() => {
    if (vigenciaManual.current) return
    if (header.fecha_solicitud) {
      updateHeader('fecha_vigencia', sumarDiasAFecha(header.fecha_solicitud, 15))
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [header.fecha_solicitud])

  // ── Cerrar combobox de cliente al hacer click fuera ─────────────────────────
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (clienteRef.current && !clienteRef.current.contains(e.target as Node)) {
        setClienteOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  // ── Guardar borrador en cada cambio (solo después de que el draft fue leído) ─
  useEffect(() => {
    if (!draftReady) return   // espera al primer re-render post-carga
    try {
      const lineasPersistir = lineas.map(({ searching, noEncontrado, ...rest }) => rest)
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ header, lineas: lineasPersistir }))
    } catch { /* quota excedida — ignorar */ }
  }, [header, lineas, draftReady])

  // ── Cargar catálogos ────────────────────────────────────────────────────────
  useEffect(() => {
    fetch('/api/marcas').then(r => r.json()).then(setMarcas).catch(() => {})
    // Cargar TRM del día — la API devuelve { usd: { rate }, eur: { rate } }
    fetch('/api/trm').then(r => r.json()).then(data => {
      const usd = data?.usd?.rate
      const eur = data?.eur?.rate
      if (usd && usd > 0) setTrmUsd(Math.round(usd) + 300)
      if (eur && eur > 0) setTrmEur(Math.round(eur) + 300)
    }).catch(() => {})
    // Cargar factores de margen por marca
    const ctrl = new AbortController()
    fetch('/api/marcas-catalogo', { signal: ctrl.signal }).then(r => r.json()).then(ms => {
      const map: Record<string, number> = {}
      ;(ms ?? []).forEach((m: any) => { if (m.margen != null) map[m.nombre] = m.margen })
      setMarcasFactores(map)
    }).catch(() => {})
    return () => ctrl.abort()
  }, [])

  const updateHeader = (k: string, v: string) => setHeader(h => ({ ...h, [k]: v }))
  const updateLinea  = (id: string, k: keyof LineaItem, v: any) =>
    setLineas(ls => ls.map(l => l.id === id ? { ...l, [k]: v } : l))

  // ── Modal Nuevo Proyecto ──────────────────────────────────────────────────
  function abrirModalProyecto() {
    // Pre-llenar cliente con el seleccionado en el formulario
    setProyClienteId(header.cliente_id || '')
    setProyComercial(header.cliente_id ? (comercialMap[header.cliente_id] ?? '') : '')
    setProyError('')
    setModalProy(true)
    // Cargar comerciales si no están cargados
    if (comerciales.length === 0) {
      fetch('/api/comerciales').then(r => r.json()).then(data => {
        if (Array.isArray(data)) setComerciales(data.filter((c: any) => c.activo))
      }).catch(() => {})
    }
  }

  async function handleCrearProyecto(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setProyLoading(true); setProyError('')
    try {
      const fd = new FormData(e.currentTarget)
      const nuevo = await crearProyecto(fd)
      // Agregar a la lista local y preseleccionar
      const proyNuevo: Proyecto = {
        id:         nuevo.id,
        codigo:     '',
        nombre:     nuevo.nombre,
        cliente_id: nuevo.cliente_id,
        comercial:  nuevo.comercial,
      }
      setProyectosLocales(prev => [...prev, proyNuevo])
      updateHeader('nombre_proyecto', nuevo.nombre)
      if (nuevo.comercial) updateHeader('comercial_solicita', nuevo.comercial)
      setModalProy(false)
    } catch (err: any) {
      setProyError(err.message ?? 'Error al crear el proyecto')
    } finally {
      setProyLoading(false)
    }
  }

  function limpiarDatos() {
    try { localStorage.removeItem(DRAFT_KEY) } catch { /* */ }
    vigenciaManual.current = false
    const hoy = fechaHoy()
    setHeader(h => ({
      ...h,
      nombre_proyecto: '', comercial_solicita: '', cliente_id: '',
      fecha_solicitud: hoy,
      fecha_vigencia: sumarDiasAFecha(hoy, 15),
      fecha_entrega_estimada: '',
      direccion_entrega: '', numero_celular: '', observaciones: '',
        encabezado: 'Atendiendo su amable solicitud, nos permitimos enviar la siguiente cotización con su respectiva descripción y precios.',
    }))
    setLineas([{ ...nuevaLinea(), id: mkId() }])
    setHasDraft(false)
    setError(null)
    // El efecto de guardado re-guardará el formulario limpio —
    // así en la próxima visita no aparecerá el banner de borrador recuperado
    // (no habrá datos significativos en localStorage)
  }

  function seleccionarRef(lineaId: string, s: RefSuggestion) {
    const moneda = s.moneda || 'USD'
    // Aplica TRM+300 si la moneda es USD o EUR (producto importado en divisa extranjera)
    const trmCalculado = moneda === 'USD' ? String(trmUsd)
                       : moneda === 'EUR' ? String(trmEur)
                       : ''
    const factorMarca = s.marca && marcasFactores[s.marca] ? String(marcasFactores[s.marca]) : ''

    setLineas(ls => ls.map(l => l.id === lineaId ? {
      ...l,
      referencia:           s.referencia,
      descripcion:          s.descripcion              || l.descripcion,
      marca:                s.marca                    || l.marca,
      unidad_medida:        s.unidad_medida            || 'UND',
      stockDisponible:      s.cantidad_disponible,
      leadTimeDias:         s.lead_time_dias           ?? 0,
      noEncontrado:         false,
      searching:            false,
      valor_costo:          s.costo_unitario != null ? String(s.costo_unitario) : '',
      tipo_abastecimiento:  s.tipo_abastecimiento      || '',
      moneda,
      trm:                  trmCalculado,
      factor_margen:        factorMarca,
    } : l))
    if (s.marca && !marcas.includes(s.marca)) setMarcas(prev => [...prev, s.marca].sort())
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!header.nombre_proyecto.trim()) { setError('El nombre del proyecto es obligatorio'); return }
    if (!header.comercial_solicita.trim()) { setError('El comercial que solicita es obligatorio'); return }
    const lineasValidas = lineas.filter(l => l.referencia.trim() && Number(l.cantidad) > 0)
    if (!lineasValidas.length) { setError('Agrega al menos una línea con referencia y cantidad válidas'); return }
    const refInvalida = lineas.find(l => l.referencia.trim() && l.noEncontrado)
    if (refInvalida) { setError(`La referencia "${refInvalida.referencia}" no existe en el Maestro`); return }

    setSaving(true)
    try {
      const result = await crearCotizacion({
        nombre_proyecto:        header.nombre_proyecto,
        comercial_solicita:     header.comercial_solicita,
        cliente_id:             header.cliente_id || undefined,
        fecha_solicitud:        header.fecha_solicitud,
        fecha_vigencia:         header.fecha_vigencia || undefined,
        fecha_entrega_estimada: header.fecha_entrega_estimada || undefined,
        descuento_pct:          descuentoPctNum > 0 ? descuentoPctNum : undefined,
        direccion_entrega:      header.direccion_entrega || undefined,
        numero_celular:         header.numero_celular || undefined,
        observaciones:          header.observaciones || undefined,
        encabezado:             header.encabezado || undefined,
        validez_oferta:         header.validez_oferta || undefined,
        liquidacion:            header.liquidacion || undefined,
        propuesta_numero:       propuestaNumero,
        propuesta_grupo_id:     propuestaGrupoId || undefined,
        tipo_cotizacion:        tipoCotizacion,
        cotizacion_origen_id:   cotizacionOrigenId || undefined,
        lineas: lineasValidas.map((l, i) => {
          const valorCosto    = l.valor_costo    ? Number(l.valor_costo)    : undefined
          const trm           = l.trm            ? Number(l.trm)            : undefined
          const factorMargen  = l.factor_margen  ? Number(l.factor_margen)  : undefined
          const precioUnitario = l.precio_unitario ? Number(l.precio_unitario) : undefined
          const cantidad      = Number(l.cantidad)
          const costoCop      = valorCosto && trm ? valorCosto * trm : undefined
          // valor unitario: primero por fórmula de costo, si no hay, precio_unitario directo
          const valorUnitario = (factorMargen && costoCop)
            ? factorMargen * costoCop
            : precioUnitario
          const valorSubtotal = valorUnitario ? valorUnitario * cantidad : undefined
          return {
            lineal:                    l.lineal.trim() || undefined,
            zona:                      l.zona.trim() || undefined,
            referencia:                l.referencia.trim(),
            descripcion:               l.descripcion.trim() || undefined,
            marca:                     l.marca.trim() || undefined,
            unidad_medida:             l.unidad_medida,
            cantidad,
            precio_unitario:           l.precio_unitario ? Number(l.precio_unitario) : undefined,
            descuento_pct:             l.descuento_pct ? Number(l.descuento_pct) : undefined,
            observaciones:             l.observaciones.trim() || undefined,
            valor_costo:               valorCosto,
            trm,
            factor_margen:             factorMargen,
            costo_cop:                 costoCop,
            valor_unitario_antes_iva:  valorUnitario,
            valor_subtotal:            valorSubtotal,
            tipo_abastecimiento:       l.tipo_abastecimiento || undefined,
            moneda:                    l.moneda || 'USD',
            prereserva:               l.prereserva ?? false,
            orden: i,
          }
        }),
      })
      try { localStorage.removeItem(DRAFT_KEY) } catch { /* */ }

      // Resumen de prereservas para mostrar en el modal
      const resumen = lineasValidas
        .filter(l => l.prereserva)
        .map(l => ({ referencia: l.referencia.trim(), cantidad: Number(l.cantidad) }))
      setPrerreservaResumen(resumen)

      // El grupo es el id de la primera propuesta guardada (si no había grupo previo)
      const grupoId = propuestaGrupoId ?? result.id
      setSavedId(result.id)
      setSavedGrupoId(grupoId)
      setModalPropuesta(true)
      setSaving(false)
    } catch (err: any) {
      setError(err.message ?? 'Error al guardar la cotización')
      setSaving(false)
    }
  }

  async function handleModalPropuestaNo() {
    if (motivoPrereserva.trim()) {
      await guardarMotivoPrereservas(savedId, motivoPrereserva)
    }
    router.push(`/ventas/cotizaciones/${savedId}`)
  }

  async function handleModalPropuestaSi() {
    if (motivoPrereserva.trim()) {
      await guardarMotivoPrereservas(savedId, motivoPrereserva)
    }
    const params = new URLSearchParams({
      pg: savedGrupoId,
      pn: String(propuestaNumero + 1),
    })
    // Forzar recarga completa para que el formulario se reinicie con los nuevos props
    window.location.href = `/ventas/cotizaciones/nueva?${params.toString()}`
  }

  // ── Totales reactivos ────────────────────────────────────────────────────────
  const subtotalBruto = lineas.reduce((acc, l) => {
    const vc = l.valor_costo    ? Number(l.valor_costo)    : 0
    const tr = l.trm            ? Number(l.trm)            : 0
    const fm = l.factor_margen  ? Number(l.factor_margen)  : 0
    const qt = l.cantidad       ? Number(l.cantidad)       : 0
    const pu = l.precio_unitario ? Number(l.precio_unitario) : 0
    if (!qt) return acc
    const costo_cop  = vc && tr ? vc * tr : 0
    const v_unit_cost = fm && costo_cop ? fm * costo_cop : 0
    // Si hay cálculo por costo, usarlo; si no, usar precio_unitario directo
    const v_unit     = v_unit_cost || pu
    const v_subtotal = v_unit * qt
    return acc + v_subtotal
  }, 0)
  const descuentoPctNum  = Math.min(Math.max(parseFloat(descuentoPct) || 0, 0), 100)
  const descuentoValor   = subtotalBruto * (descuentoPctNum / 100)
  const subtotal         = subtotalBruto - descuentoValor   // base imponible (valor antes de impuestos)
  const iva19            = subtotal * 0.19
  const total            = subtotal + iva19

  // ── Disponibilidad (para el banner sticky) ───────────────────────────────────
  // Se considera toda línea con referencia cargada y stock conocido (cantidad puede ser 0 al inicio)
  const dispActivas   = lineas.filter(l => l.referencia.trim() && l.stockDisponible !== null)
  const dispTotal     = dispActivas.length
  const dispCompletas = dispActivas.filter(l => (l.stockDisponible ?? 0) > 0)
  const dispSinStock  = dispActivas.filter(l => (l.stockDisponible ?? 0) <= 0)
  const dispConFalta  = dispActivas.filter(l => (l.stockDisponible ?? 0) < Number(l.cantidad || 1))
  const dispEsTodo    = dispTotal > 0 && dispSinStock.length === 0
  const dispEsParcial = dispTotal > 0 && dispCompletas.length > 0 && dispSinStock.length > 0
  const maxLT         = dispConFalta.length > 0 ? Math.max(...dispConFalta.map(l => l.leadTimeDias ?? 0)) : 0
  const fechaEntLT    = maxLT > 0 ? sumarDiasAHoy(maxLT) : null

  return (
    <>
    {/* Iconos de calendario blancos */}
    <style>{`
      .date-white::-webkit-calendar-picker-indicator { filter: invert(1); cursor: pointer; opacity: 0.7; }
      .date-white::-webkit-calendar-picker-indicator:hover { opacity: 1; }
    `}</style>

    {/* ── Título ── */}
    <div className="flex items-center gap-3">
      <h1 className="text-2xl font-bold text-white">Nueva cotización</h1>
      {propuestaNumero > 1 && (
        <span className="px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30 text-sm font-bold">
          Propuesta {propuestaNumero}
        </span>
      )}
      {tipoCotizacion === 'Instalacion' && (
        <span className="px-2.5 py-1 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 text-sm font-bold">🔧 Instalación</span>
      )}
      {tipoCotizacion === 'Reparaciones' && (
        <span className="px-2.5 py-1 rounded-full bg-orange-500/20 text-orange-400 border border-orange-500/30 text-sm font-bold">🛠️ Reparaciones</span>
      )}
    </div>
    {camposBloqueados && (
      <p className="text-xs text-zinc-500 -mt-4 flex items-center gap-1.5">
        🔒 {propuestaNumero > 1
          ? 'Cliente, proyecto, comercial y fecha heredados de la Propuesta 1'
          : 'Cliente, proyecto y comercial heredados de la cotización de productos vinculada'}
      </p>
    )}

    {/* ── Barra sticky (totales + disponibilidad) ── */}
    {(subtotal > 0 || dispTotal > 0) && (
      <div className="sticky top-0 z-30 bg-zinc-950/95 backdrop-blur-sm border-b border-zinc-800 -mx-6 px-6 py-2 flex items-center gap-3 flex-wrap">

        {/* Totales — solo cuando hay subtotal bruto */}
        {subtotalBruto > 0 && (
          <>
            <span className="text-xs text-zinc-500 mr-1 font-medium uppercase tracking-wider">Resumen</span>
            <div className="bg-zinc-900 border border-zinc-700 rounded-lg px-4 py-1.5 text-center">
              <p className="text-[10px] text-zinc-500 uppercase tracking-wider font-medium">Subtotal</p>
              <p className="text-sm font-bold text-white font-mono">{fmtCOP(subtotalBruto)}</p>
            </div>
            {descuentoPctNum > 0 && (
              <>
                <div className="bg-rose-500/10 border border-rose-500/30 rounded-lg px-4 py-1.5 text-center">
                  <p className="text-[10px] text-rose-400/80 uppercase tracking-wider font-medium">DTCO {descuentoPctNum}%</p>
                  <p className="text-sm font-bold text-rose-400 font-mono">-{fmtCOP(descuentoValor)}</p>
                </div>
                <div className="bg-zinc-900 border border-zinc-600 rounded-lg px-4 py-1.5 text-center">
                  <p className="text-[10px] text-zinc-400 uppercase tracking-wider font-medium">Subtotal/DTCO</p>
                  <p className="text-sm font-bold text-zinc-200 font-mono">{fmtCOP(subtotal)}</p>
                </div>
              </>
            )}
            <div className="bg-zinc-900 border border-zinc-700 rounded-lg px-4 py-1.5 text-center">
              <p className="text-[10px] text-zinc-500 uppercase tracking-wider font-medium">IVA 19%</p>
              <p className="text-sm font-bold text-zinc-300 font-mono">{fmtCOP(iva19)}</p>
            </div>
            <div className="bg-green-500/10 border border-green-500/50 rounded-lg px-4 py-1.5 text-center">
              <p className="text-[10px] text-green-400/80 uppercase tracking-wider font-medium">Total</p>
              <p className="text-base font-bold text-green-400 font-mono">{fmtCOP(total)}</p>
            </div>
          </>
        )}

        {/* Disponibilidad — visible siempre que haya referencias con stock conocido */}
        {dispTotal > 0 && (
          <div className={`flex-1 flex items-center justify-between gap-3 px-4 py-1.5 rounded-lg border ${
            dispEsTodo    ? 'bg-green-500/10 border-green-500/30' :
            dispEsParcial ? 'bg-yellow-500/10 border-yellow-500/30' :
                            'bg-red-500/10 border-red-500/30'}`}>
            <div className="flex items-center gap-3">
              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                dispEsTodo ? 'bg-green-400' : dispEsParcial ? 'bg-yellow-400' : 'bg-red-400'}`} />
              <div>
                <p className={`text-sm font-semibold leading-tight ${
                  dispEsTodo ? 'text-green-400' : dispEsParcial ? 'text-yellow-400' : 'text-red-400'}`}>
                  {dispEsTodo
                    ? '100% disponible en inventario'
                    : dispEsParcial
                    ? 'Disponibilidad parcial'
                    : 'Sin disponibilidad en inventario'}
                </p>
                <p className="text-[10px] text-zinc-500 leading-tight mt-0.5">
                  {dispCompletas.length}/{dispTotal} referencias con stock
                  {dispSinStock.length > 0 && ` · ${dispSinStock.length} sin stock`}
                  {maxLT > 0 && ` · LT máx: ${maxLT} días`}
                </p>
              </div>
            </div>
            {fechaEntLT && (
              <div className="text-right">
                <p className="text-[10px] text-zinc-500">Fecha planeada de entrega</p>
                <p className="text-sm font-bold font-mono text-orange-400">{fechaEntLT}</p>
              </div>
            )}
          </div>
        )}
      </div>
    )}

    <form onSubmit={handleSubmit} className="space-y-6">

      {error && (
        <div className="bg-red-500/10 border border-red-500/40 rounded-lg px-4 py-3 text-sm text-red-400">⚠️ {error}</div>
      )}

      {/* ── ENCABEZADO ── */}
      <div className="bg-zinc-950 rounded-xl border border-zinc-800 p-5">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3 mb-4">
          <h2 className="text-base font-semibold text-white">Datos de la cotización</h2>
          <div className="flex items-center gap-2">
            <button type="button" onClick={limpiarDatos}
              className="text-xs px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-red-900/40 text-zinc-400 hover:text-red-400 border border-zinc-700 hover:border-red-800 transition-colors">
              🗑 Limpiar datos
            </button>
            <button type="submit" disabled={saving}
              className="px-5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm transition-colors disabled:opacity-50">
              {saving ? 'Guardando...' : 'Guardar cotización'}
            </button>
          </div>
        </div>

        {/* Grid 4 columnas */}
        <div className="grid grid-cols-4 gap-4">

          {/* Fila 1: Cliente / Proyecto / Comercial / Fecha solicitud */}
          <div ref={clienteRef} className="relative">
            <label className="text-xs text-zinc-400 mb-1 block">Cliente</label>
            {camposBloqueados ? (
              <div className={`${INPUT} flex items-center gap-2 cursor-not-allowed opacity-70`}>
                🔒 <span>{clienteQuery || '—'}</span>
              </div>
            ) : (
              <div className="relative">
                <input
                  value={clienteQuery}
                  onChange={e => {
                    setClienteQuery(e.target.value)
                    setClienteOpen(true)
                    if (!e.target.value) { updateHeader('cliente_id', ''); updateHeader('nombre_proyecto', '') }
                  }}
                  onFocus={() => setClienteOpen(true)}
                  placeholder="Buscar cliente…"
                  autoComplete="off"
                  className={INPUT}
                />
                {clienteQuery && (
                  <button type="button"
                    onClick={() => { setClienteQuery(''); setClienteOpen(false); updateHeader('cliente_id', ''); updateHeader('nombre_proyecto', '') }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white text-lg leading-none">×</button>
                )}
              </div>
            )}
            {!propuestaNumero || propuestaNumero <= 1 ? clienteOpen && (
              <div className="absolute z-50 w-full mt-1 bg-zinc-900 border border-zinc-700 rounded-lg shadow-xl max-h-56 overflow-y-auto">
                <button type="button"
                  onMouseDown={() => { setClienteQuery(''); setClienteOpen(false); updateHeader('cliente_id', ''); updateHeader('nombre_proyecto', '') }}
                  className="w-full text-left px-3 py-2 text-sm text-zinc-500 hover:bg-zinc-800 border-b border-zinc-800">
                  — Sin cliente —
                </button>
                {terceros.filter(t => t.nombre.toLowerCase().includes(clienteQuery.toLowerCase())).map(t => (
                  <button key={t.id} type="button"
                    onMouseDown={() => {
                      setClienteQuery(t.nombre); setClienteOpen(false)
                      updateHeader('cliente_id', t.id); updateHeader('nombre_proyecto', '')
                      if (comercialMap[t.id]) updateHeader('comercial_solicita', comercialMap[t.id])
                    }}
                    className={`w-full text-left px-3 py-2 text-sm hover:bg-zinc-800 transition-colors ${header.cliente_id === t.id ? 'text-amber-400' : 'text-white'}`}>
                    {t.nombre}
                  </button>
                ))}
                {terceros.filter(t => t.nombre.toLowerCase().includes(clienteQuery.toLowerCase())).length === 0 && (
                  <p className="px-3 py-2 text-sm text-zinc-600 italic">Sin resultados</p>
                )}
              </div>
            ) : null}
          </div>

          <div>
            <label className="text-xs text-zinc-400 mb-1 block">
              Proyecto <span className="text-red-400">*</span>
              <span className="text-zinc-600 ml-1">(obligatorio)</span>
            </label>
            {camposBloqueados ? (
              <div className={`${INPUT} flex items-center gap-2 cursor-not-allowed opacity-70`}>
                🔒 <span>{header.nombre_proyecto || '—'}</span>
              </div>
            ) : (() => {
              const proyectosCliente = header.cliente_id
                ? todosProyectos.filter(p => p.cliente_id === header.cliente_id)
                : todosProyectos
              return (
                <div className="flex gap-2 items-start">
                  <select value={header.nombre_proyecto}
                    onChange={e => {
                      const nombre = e.target.value
                      updateHeader('nombre_proyecto', nombre)
                      const comercialProyecto = proyectoComercialMap[nombre]
                      if (comercialProyecto) updateHeader('comercial_solicita', comercialProyecto)
                    }}
                    required className={`${INPUT} flex-1`}>
                    <option value="">— Selecciona un proyecto —</option>
                    {proyectosCliente.map(p => (
                      <option key={p.id} value={p.nombre}>{p.nombre}</option>
                    ))}
                    {header.cliente_id && proyectosCliente.length === 0 && (
                      <option disabled value="">Sin proyectos para este cliente</option>
                    )}
                  </select>
                  <button
                    type="button"
                    onClick={abrirModalProyecto}
                    title="Crear nuevo proyecto"
                    className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 hover:border-amber-500/50 text-zinc-400 hover:text-amber-400 text-xs font-medium transition-colors whitespace-nowrap"
                  >
                    + Crear proyecto
                  </button>
                </div>
              )
            })()}
          </div>

          <div>
            <label className="text-xs text-zinc-400 mb-1 block">Comercial que solicita <span className="text-red-400">*</span></label>
            {camposBloqueados ? (
              <div className={`${INPUT} flex items-center gap-2 cursor-not-allowed opacity-70`}>
                🔒 <span>{header.comercial_solicita || '—'}</span>
              </div>
            ) : (
              <input value={header.comercial_solicita} onChange={e => updateHeader('comercial_solicita', e.target.value)}
                required placeholder="Nombre del comercial" className={INPUT} />
            )}
          </div>

          <div>
            <label className="text-xs text-zinc-400 mb-1 block">Fecha de solicitud <span className="text-red-400">*</span></label>
            {camposBloqueados ? (
              <div className={`${INPUT} flex items-center gap-2 cursor-not-allowed opacity-70`}>
                🔒 <span>{header.fecha_solicitud || '—'}</span>
              </div>
            ) : (
              <input type="date" value={header.fecha_solicitud}
                onChange={e => { updateHeader('fecha_solicitud', e.target.value); vigenciaManual.current = false }}
                required className={`${INPUT} date-white`} />
            )}
          </div>

          {/* Fila 2: Vigencia / F.Entrega / Dirección / Celular */}
          <div>
            <label className="text-xs text-zinc-400 mb-1 block">
              Vigencia hasta <span className="text-zinc-600 font-normal">(+15 días por defecto)</span>
            </label>
            <input
              type="date"
              value={header.fecha_vigencia}
              onChange={e => { vigenciaManual.current = true; updateHeader('fecha_vigencia', e.target.value) }}
              onKeyDown={e => { if (e.key === 'Backspace' || e.key === 'Delete') { vigenciaManual.current = false } }}
              className={`${INPUT} date-white`}
            />
          </div>

          <div>
            <label className="text-xs text-zinc-400 mb-1 block">Fecha entrega estimada</label>
            <input type="date" value={header.fecha_entrega_estimada}
              onChange={e => updateHeader('fecha_entrega_estimada', e.target.value)}
              className={`${INPUT} date-white`} />
          </div>

          <div>
            <label className="text-xs text-zinc-400 mb-1 block">Dirección de entrega</label>
            <input value={header.direccion_entrega} onChange={e => updateHeader('direccion_entrega', e.target.value)}
              placeholder="Dirección completa" className={INPUT} />
          </div>

          <div>
            <label className="text-xs text-zinc-400 mb-1 block">Número celular</label>
            <input value={header.numero_celular} onChange={e => updateHeader('numero_celular', e.target.value)}
              placeholder="+57 300 000 0000" className={INPUT} />
          </div>

          {/* Fila 3: Observaciones (3 cols) + Condiciones (1 col) */}
          <div className="col-span-3">
            <label className="text-xs text-zinc-400 mb-1 block">Observaciones</label>
            <textarea value={header.observaciones} onChange={e => updateHeader('observaciones', e.target.value)}
              placeholder="Notas generales de la cotización…" rows={3}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500 resize-none" />
          </div>

          <div className="flex flex-col gap-2 justify-end">
            {/* Encabezado */}
            <button type="button" onClick={() => setEncabezadoOpen(true)}
              className="w-full flex items-center justify-between px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-xl transition-colors text-sm font-medium text-white">
              <span className="flex items-center gap-2">
                <span>Encabezado</span>
                {header.encabezado && (
                  <span className="w-2 h-2 rounded-full bg-amber-400 inline-block" title="Con contenido" />
                )}
              </span>
              <span className="text-amber-400 font-bold text-lg leading-none">+</span>
            </button>
            {/* Condiciones comerciales */}
            <button type="button" onClick={() => setCondsOpen(true)}
              className="w-full flex items-center justify-between px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-xl transition-colors text-sm font-medium text-white">
              <span>Condiciones comerciales</span>
              <span className="text-amber-400 font-bold text-lg leading-none">+</span>
            </button>
          </div>

        </div>
      </div>

      {/* ── CARD: Resumen cotización de productos vinculada ── */}
      {tipoCotizacion === 'Instalacion' && subtotalOrigen != null && (
        <div className="bg-blue-500/5 border border-blue-500/20 rounded-xl px-5 py-4 flex items-center gap-6 flex-wrap">
          <div className="flex items-center gap-2 text-blue-400 font-semibold text-sm">
            🔗 Cotización de productos vinculada
          </div>
          <div className="flex items-center gap-6 ml-auto flex-wrap">
            <div className="text-center">
              <p className="text-[10px] text-zinc-500 uppercase tracking-wider font-medium">Subtotal cotización</p>
              <p className="text-base font-bold font-mono text-white">
                {new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(subtotalOrigen)}
              </p>
            </div>
            <div className="text-center">
              <p className="text-[10px] text-zinc-500 uppercase tracking-wider font-medium">10% instalación sugerido</p>
              <p className="text-base font-bold font-mono text-blue-400">
                {new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(Math.round(subtotalOrigen * 0.10))}
              </p>
            </div>
          </div>
          <p className="w-full text-xs text-zinc-600 mt-1">El valor de instalación fue pre-llenado al 10% del subtotal. Puedes ajustarlo en la línea de referencias.</p>
        </div>
      )}

      {/* ── DESCUENTO GLOBAL ── */}
      <div className="bg-zinc-950 rounded-xl border border-zinc-800 px-5 py-4">
        <div className="flex items-center justify-between gap-6">
          <div>
            <h2 className="text-sm font-semibold text-white">Descuento global</h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Se aplica sobre el subtotal total de la cotización. Deja en 0 si no aplica.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={descuentoPct}
                onChange={e => {
                  const v = e.target.value
                  if (v === '' || (Number(v) >= 0 && Number(v) <= 100)) setDescuentoPct(v)
                }}
                placeholder="0"
                className="w-20 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white text-right font-mono focus:outline-none focus:border-amber-500"
              />
              <span className="text-zinc-400 text-sm font-semibold">%</span>
            </div>
            {descuentoPctNum > 0 && subtotalBruto > 0 && (
              <div className="flex items-center gap-3 text-sm font-mono">
                <span className="text-zinc-500 text-xs">→</span>
                <span className="text-rose-400 font-semibold">-{fmtCOP(descuentoValor)}</span>
                <span className="text-zinc-600 text-xs">descuento</span>
                <span className="text-zinc-500 text-xs">·</span>
                <span className="text-zinc-200 font-semibold">{fmtCOP(subtotal)}</span>
                <span className="text-zinc-600 text-xs">base imponible</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── LÍNEAS ── */}
      <div className="bg-zinc-950 rounded-xl border border-zinc-800">
        <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">Referencias solicitadas</h2>
          <button type="button" onClick={() => setLineas(ls => [...ls, { ...nuevaLinea(), id: mkId() }])}
            className="text-sm text-amber-400 hover:text-amber-300 border border-amber-500/30 hover:border-amber-500/60 px-3 py-1.5 rounded-lg transition-colors">
            + Agregar línea
          </button>
        </div>


        <div className="overflow-x-auto">
          <table className="w-full text-xs" style={{ minWidth: '1500px' }}>
            <thead>
              <tr className="text-zinc-500 uppercase border-b border-zinc-800 bg-zinc-950" style={{ fontSize: '10px' }}>
                <th className="text-left px-2 py-2 w-14">Lineal</th>
                <th className="text-left px-2 py-2 w-40">Referencia *</th>
                <th className="text-left px-2 py-2 w-40">Descripción</th>
                <th className="text-left px-2 py-2 w-24">Zona</th>
                <th className="text-left px-2 py-2 w-24">Marca</th>
                <th className="text-left px-2 py-2 w-16">Unidad</th>
                <th className="text-right px-2 py-2 w-16">Cant. *</th>
                <th className="text-right px-2 py-2 w-24">V. Costo</th>
                <th className="text-center px-2 py-2 w-12">Mon.</th>
                <th className="text-right px-2 py-2 w-20">TRM</th>
                <th className="text-right px-2 py-2 w-20">Factor M.</th>
                <th className="text-right px-2 py-2 w-24 text-amber-400/70">Costo COP</th>
                <th className="text-right px-2 py-2 w-24 text-amber-400/70">V. Unit.</th>
                <th className="text-right px-2 py-2 w-24 text-amber-400/70">V. Subtotal</th>
                <th className="text-left px-2 py-2 w-24">Obs.</th>
                <th className="text-center px-2 py-2 w-16">Stock</th>
                <th className="text-center px-2 py-2 w-14" title="Marcar para prereservar este ítem al guardar">Pre-res.</th>
                <th className="text-center px-2 py-2 w-32">F. Planeada</th>
                <th className="w-8"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {lineas.map(linea => (
                <tr key={linea.id} className="hover:bg-zinc-900/30 align-middle">
                  {/* Lineal */}
                  <td className="px-1 py-1">
                    <input value={linea.lineal} onChange={e => updateLinea(linea.id, 'lineal', e.target.value)}
                      placeholder="L1" className="w-full bg-zinc-900 border border-zinc-800 rounded px-2 py-1 text-white text-xs focus:outline-none focus:border-amber-500" />
                  </td>

                  {/* Referencia */}
                  <td className="px-1 py-1">
                    <RefAutocomplete
                      value={linea.referencia}
                      noEncontrado={linea.noEncontrado}
                      searching={linea.searching}
                      placeholder="Buscar ref..."
                      onChange={val => {
                        updateLinea(linea.id, 'referencia', val)
                        if (!val) updateLinea(linea.id, 'noEncontrado', false)
                      }}
                      onSelect={s => seleccionarRef(linea.id, s)}
                    />
                    {linea.noEncontrado && <p className="text-red-400 text-xs mt-0.5 px-1">No existe en Maestro</p>}
                  </td>

                  {/* Descripción */}
                  <td className="px-1 py-1">
                    <input value={linea.descripcion} onChange={e => updateLinea(linea.id, 'descripcion', e.target.value)}
                      placeholder="Auto" className="w-full bg-zinc-900 border border-zinc-800 rounded px-2 py-1 text-zinc-300 text-xs focus:outline-none focus:border-amber-500" />
                  </td>

                  {/* Zona */}
                  <td className="px-1 py-1">
                    <div className="flex items-center gap-1">
                      <input value={linea.zona} onChange={e => updateLinea(linea.id, 'zona', e.target.value)}
                        placeholder="Zona..." className="w-full bg-zinc-900 border border-zinc-800 rounded px-2 py-1 text-zinc-300 text-xs focus:outline-none focus:border-amber-500" />
                      <button type="button" onClick={() => setZonaAbierta(linea.id)}
                        className="flex-shrink-0 w-5 h-5 flex items-center justify-center rounded bg-zinc-800 hover:bg-amber-500/20 text-zinc-500 hover:text-amber-400 text-xs leading-none transition-colors" title="Ampliar zona">+</button>
                    </div>
                  </td>

                  {/* Marca */}
                  <td className="px-1 py-1">
                    <input list={`marcas-cot-${linea.id}`} value={linea.marca}
                      onChange={e => updateLinea(linea.id, 'marca', e.target.value)}
                      placeholder="Marca..." className="w-full bg-zinc-900 border border-zinc-800 rounded px-2 py-1 text-zinc-300 text-xs focus:outline-none focus:border-amber-500" />
                    <datalist id={`marcas-cot-${linea.id}`}>{marcas.map(m => <option key={m} value={m} />)}</datalist>
                  </td>

                  {/* Unidad */}
                  <td className="px-1 py-1">
                    <select value={linea.unidad_medida} onChange={e => updateLinea(linea.id, 'unidad_medida', e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded px-2 py-1 text-zinc-300 text-xs focus:outline-none focus:border-amber-500">
                      {['UND','M2','ML','KG','LT','CJA','PAR','JGO'].map(u => <option key={u}>{u}</option>)}
                    </select>
                  </td>

                  {/* Cantidad */}
                  <td className="px-1 py-1">
                    <input type="number" min="0.01" step="any" value={linea.cantidad} onChange={e => updateLinea(linea.id, 'cantidad', e.target.value)}
                      placeholder="0" className="w-full bg-zinc-900 border border-zinc-800 rounded px-2 py-1 text-white text-xs focus:outline-none focus:border-amber-500 text-right" />
                  </td>

                  {/* Valor Costo */}
                  <td className="px-1 py-1">
                    <NumericInput value={linea.valor_costo} onChange={v => updateLinea(linea.id, 'valor_costo', v)}
                      placeholder="0" className="w-full bg-zinc-900 border border-zinc-800 rounded px-2 py-1 text-white text-xs focus:outline-none focus:border-amber-500 text-right" />
                  </td>

                  {/* Moneda (solo lectura) */}
                  <td className="px-1 py-1 text-center">
                    <span className="text-xs font-mono text-amber-400">{linea.moneda || 'USD'}</span>
                  </td>

                  {/* TRM */}
                  <td className="px-1 py-1">
                    <NumericInput value={linea.trm} onChange={v => updateLinea(linea.id, 'trm', v)}
                      placeholder="—" className="w-full bg-zinc-900 border border-zinc-800 rounded px-2 py-1 text-white text-xs focus:outline-none focus:border-amber-500 text-right" />
                  </td>

                  {/* Factor Margen */}
                  <td className="px-1 py-1">
                    <input type="number" min="0" step="0.0001" value={linea.factor_margen} onChange={e => updateLinea(linea.id, 'factor_margen', e.target.value)}
                      placeholder="—" className="w-full bg-zinc-900 border border-zinc-800 rounded px-2 py-1 text-white text-xs focus:outline-none focus:border-amber-500 text-right" />
                  </td>

                  {/* Costo COP — calculado */}
                  {(() => {
                    const vc = Number(linea.valor_costo) || 0
                    const tr = Number(linea.trm) || 0
                    const fm = Number(linea.factor_margen) || 0
                    const ct = Number(linea.cantidad) || 0
                    const costoCop = vc && tr ? vc * tr : null
                    const valorUnit = fm && costoCop ? fm * costoCop : null
                    const subtotal  = valorUnit ? valorUnit * ct : null
                    const fmt = (n: number) => '$' + Math.round(n).toLocaleString('es-CO')
                    return (
                      <>
                        <td className="px-1 py-1 text-right text-zinc-400 text-xs">{costoCop ? fmt(costoCop) : '—'}</td>
                        <td className="px-1 py-1 text-right text-amber-400 text-xs font-semibold">{valorUnit ? fmt(valorUnit) : '—'}</td>
                        <td className="px-1 py-1 text-right text-amber-400 text-xs font-bold">{subtotal ? fmt(subtotal) : '—'}</td>
                      </>
                    )
                  })()}

                  {/* Observaciones */}
                  <td className="px-1 py-1">
                    <div className="flex items-center gap-1">
                      <input value={linea.observaciones} onChange={e => updateLinea(linea.id, 'observaciones', e.target.value)}
                        placeholder="Obs..." className="w-full bg-zinc-900 border border-zinc-800 rounded px-2 py-1 text-zinc-300 text-xs focus:outline-none focus:border-amber-500" />
                      <button type="button" onClick={() => setObsAbierta(linea.id)}
                        className="flex-shrink-0 w-5 h-5 flex items-center justify-center rounded bg-zinc-800 hover:bg-amber-500/20 text-zinc-500 hover:text-amber-400 text-xs leading-none transition-colors" title="Ampliar observación">+</button>
                    </div>
                  </td>

                  {/* Stock */}
                  <td className="px-1 py-1 text-center">
                    {linea.stockDisponible !== null && (
                      <span className={`text-xs font-bold ${linea.stockDisponible > 0 ? 'text-green-400' : 'text-red-400'}`}>
                        {linea.stockDisponible}
                      </span>
                    )}
                  </td>

                  {/* Prerreserva */}
                  <td className="px-1 py-1 text-center">
                    <button
                      type="button"
                      onClick={() => updateLinea(linea.id, 'prereserva', !linea.prereserva)}
                      title={linea.prereserva ? 'Quitar prereserva' : 'Marcar para prereserva'}
                      className={`w-6 h-6 rounded border-2 flex items-center justify-center mx-auto transition-all ${
                        linea.prereserva
                          ? 'bg-amber-500 border-amber-500 text-black'
                          : 'bg-transparent border-zinc-600 text-transparent hover:border-amber-500/50'
                      }`}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12"/>
                      </svg>
                    </button>
                  </td>

                  {/* Fecha Planeada de Llegada */}
                  <td className="px-1 py-1 text-center">
                    {linea.stockDisponible !== null && linea.stockDisponible <= 0 ? (
                      linea.leadTimeDias > 0 ? (
                        <span className="text-xs text-orange-400 font-mono whitespace-nowrap">
                          {sumarDiasAHoy(linea.leadTimeDias)}
                        </span>
                      ) : (
                        <span className="text-xs text-zinc-600 italic">Sin LT</span>
                      )
                    ) : null}
                  </td>

                  {/* Eliminar */}
                  <td className="px-1 py-1 text-center">
                    {lineas.length > 1 && (
                      <button type="button" onClick={() => setLineas(ls => ls.filter(l => l.id !== linea.id))}
                        className="text-zinc-600 hover:text-red-400 transition-colors text-lg leading-none">×</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Espacio inferior para que el último elemento no quede pegado al borde */}
      <div className="h-4" />
    </form>

    {/* ── Modal Zona ── */}
    {zonaAbierta && (() => {
      const linea = lineas.find(l => l.id === zonaAbierta)
      if (!linea) return null
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm px-4">
          <div className="w-full max-w-2xl bg-zinc-950 border border-zinc-700 rounded-2xl shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800">
              <div>
                <h2 className="text-base font-bold text-white">Zona / Detalle</h2>
                <p className="text-xs text-zinc-500 mt-0.5">Línea {linea.lineal || linea.referencia || '—'}</p>
              </div>
              <button type="button" onClick={() => setZonaAbierta(null)}
                className="text-zinc-400 hover:text-white text-2xl leading-none px-2 transition-colors">×</button>
            </div>
            <div className="p-6">
              <textarea
                autoFocus
                value={linea.zona}
                onChange={e => updateLinea(linea.id, 'zona', e.target.value)}
                rows={8}
                placeholder="Escribe la zona, ubicación o detalle del área de instalación..."
                className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500 resize-none"
              />
            </div>
            <div className="flex justify-end px-6 pb-5">
              <button type="button" onClick={() => setZonaAbierta(null)}
                className="px-6 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm transition-colors">
                Listo
              </button>
            </div>
          </div>
        </div>
      )
    })()}

    {/* ── Modal Observaciones ── */}
    {obsAbierta && (() => {
      const linea = lineas.find(l => l.id === obsAbierta)
      if (!linea) return null
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm px-4">
          <div className="w-full max-w-2xl bg-zinc-950 border border-zinc-700 rounded-2xl shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800">
              <div>
                <h2 className="text-base font-bold text-white">Observaciones</h2>
                <p className="text-xs text-zinc-500 mt-0.5">Línea {linea.lineal || linea.referencia || '—'}</p>
              </div>
              <button type="button" onClick={() => setObsAbierta(null)}
                className="text-zinc-400 hover:text-white text-2xl leading-none px-2 transition-colors">×</button>
            </div>
            <div className="p-6">
              <textarea
                autoFocus
                value={linea.observaciones}
                onChange={e => updateLinea(linea.id, 'observaciones', e.target.value)}
                rows={8}
                placeholder="Escribe las observaciones de esta línea..."
                className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500 resize-none"
              />
            </div>
            <div className="flex justify-end px-6 pb-5">
              <button type="button" onClick={() => setObsAbierta(null)}
                className="px-6 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm transition-colors">
                Listo
              </button>
            </div>
          </div>
        </div>
      )
    })()}

    {/* ── Modal Encabezado ── */}
    {encabezadoOpen && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm px-4">
        <div className="w-full max-w-2xl bg-zinc-950 border border-zinc-700 rounded-2xl shadow-2xl">
          <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800">
            <div>
              <h2 className="text-base font-bold text-white">Encabezado de cotización</h2>
              <p className="text-xs text-zinc-500 mt-0.5">Texto introductorio que aparece en el PDF antes de las líneas</p>
            </div>
            <button type="button" onClick={() => setEncabezadoOpen(false)}
              className="text-zinc-400 hover:text-white text-2xl leading-none px-2 transition-colors">×</button>
          </div>
          <div className="p-6">
            <textarea
              autoFocus
              value={header.encabezado}
              onChange={e => updateHeader('encabezado', e.target.value)}
              rows={8}
              placeholder="Escribe el encabezado o introducción de la cotización…"
              className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500 resize-none"
            />
          </div>
          <div className="flex justify-end px-6 pb-5 gap-3">
            <button type="button" onClick={() => { updateHeader('encabezado', ''); }}
              className="px-4 py-2 rounded-lg text-sm text-zinc-400 hover:text-white border border-zinc-700 hover:border-zinc-500 transition-colors">
              Limpiar
            </button>
            <button type="button" onClick={() => setEncabezadoOpen(false)}
              className="bg-amber-500 hover:bg-amber-400 text-black font-semibold px-6 py-2 rounded-lg text-sm transition-colors">
              Confirmar
            </button>
          </div>
        </div>
      </div>
    )}

    {/* ── Modal Condiciones Comerciales ── */}
    {condsOpen && (
      <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 backdrop-blur-sm pt-8 pb-8 px-4">
        <div className="w-full max-w-[1300px] bg-zinc-950 border border-zinc-700 rounded-2xl shadow-2xl">

          {/* Header modal */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800">
            <div>
              <h2 className="text-lg font-bold text-white">Condiciones Comerciales</h2>
              <p className="text-xs text-zinc-500 mt-0.5">Edita los valores — se guardarán junto con la cotización</p>
            </div>
            <button type="button" onClick={() => setCondsOpen(false)}
              className="text-zinc-400 hover:text-white text-2xl leading-none px-2 transition-colors">×</button>
          </div>

          {/* Cuerpo — grid 3 columnas */}
          <div className="p-6 grid grid-cols-3 gap-5">

            {/* Col 1 */}
            <div className="space-y-4">
              <CondInput label="Validez de la Oferta"
                value={header.validez_oferta} onChange={v => updateHeader('validez_oferta', v)} />
              <CondInput label="Liquidación"
                value={header.liquidacion} onChange={v => updateHeader('liquidacion', v)} />
              <CondInput label="Impuestos"
                value={header.impuestos} onChange={v => updateHeader('impuestos', v)} />
              <CondArea label="Garantía del Bombillo" rows={3}
                value={header.garantia_bombillo} onChange={v => updateHeader('garantia_bombillo', v)} />
              <CondArea label="Instalación" rows={2}
                value={header.instalacion} onChange={v => updateHeader('instalacion', v)} />
              <CondArea label="Productos en Descuento" rows={3}
                value={header.productos_descuento} onChange={v => updateHeader('productos_descuento', v)} />
            </div>

            {/* Col 2 */}
            <div className="space-y-4">
              <CondArea label="Forma de Pago" rows={6}
                value={header.forma_pago} onChange={v => updateHeader('forma_pago', v)} />
              <CondArea label="Solicitud de Mercancía a Europa" rows={5}
                value={header.solicitud_mercancias} onChange={v => updateHeader('solicitud_mercancias', v)} />
              <CondArea label="Bodegaje" rows={4}
                value={header.bodegaje} onChange={v => updateHeader('bodegaje', v)} />
            </div>

            {/* Col 3 */}
            <div className="space-y-4">
              <CondArea label="Tiempo de Entrega" rows={8}
                value={header.tiempo_entrega} onChange={v => updateHeader('tiempo_entrega', v)} />
              <CondArea label="Garantía de la Luminaria" rows={4}
                value={header.garantia_luminaria} onChange={v => updateHeader('garantia_luminaria', v)} />
              <CondArea label="Transporte" rows={6}
                value={header.transporte} onChange={v => updateHeader('transporte', v)} />
              <CondArea label="Nota" rows={2}
                value={header.nota} onChange={v => updateHeader('nota', v)} />
              <CondArea label="Aceptación de Condiciones Comerciales" rows={3}
                value={header.aceptacion_condiciones} onChange={v => updateHeader('aceptacion_condiciones', v)} />
            </div>
          </div>

          {/* Footer modal */}
          <div className="px-6 py-4 border-t border-zinc-800 flex justify-end">
            <button type="button" onClick={() => setCondsOpen(false)}
              className="bg-amber-500 hover:bg-amber-400 text-black font-semibold px-6 py-2 rounded-lg text-sm transition-colors">
              Confirmar condiciones
            </button>
          </div>
        </div>
      </div>
    )}
    {/* ── Modal: ¿Hay más propuestas? ───────────────────────────────────── */}
    {modalPropuesta && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
        <div className="bg-zinc-900 border border-zinc-700 rounded-2xl w-full max-w-md shadow-2xl p-8 text-center">
          <div className="text-4xl mb-4">📋</div>
          <h3 className="text-white font-bold text-xl mb-2">
            Propuesta {propuestaNumero} guardada
          </h3>

          {/* Resumen de prereservas */}
          {prereservaResumen.length > 0 && (
            <div className="mb-5 text-left bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-3 space-y-2">
              <p className="text-amber-400 text-xs font-bold uppercase tracking-wider">
                🔒 Pre-reservas aplicadas al guardar
              </p>
              {prereservaResumen.map(r => (
                <p key={r.referencia} className="text-sm text-zinc-300">
                  <span className="text-amber-400 font-semibold font-mono">{r.referencia}</span>
                  <span className="text-zinc-500"> — se pre-reservaron </span>
                  <span className="text-white font-bold">{r.cantidad} unidad{r.cantidad !== 1 ? 'es' : ''}</span>
                </p>
              ))}
              <div className="pt-2 border-t border-amber-500/20">
                <label className="text-xs text-amber-400/80 font-medium block mb-1">
                  Motivo de la pre-reserva <span className="text-zinc-500 font-normal">(opcional)</span>
                </label>
                <textarea
                  value={motivoPrereserva}
                  onChange={e => setMotivoPrereserva(e.target.value)}
                  placeholder="Ej: Stock crítico para entrega comprometida, cliente confirma pedido…"
                  rows={2}
                  className="w-full bg-zinc-900 border border-amber-500/30 focus:border-amber-500/60 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 resize-none outline-none transition-colors"
                />
              </div>
            </div>
          )}

          <p className="text-zinc-400 text-sm mb-6 leading-relaxed">
            ¿Esta cotización incluye una segunda propuesta para que el cliente pueda comparar opciones?
          </p>
          <div className="flex flex-col gap-3">
            <button
              onClick={handleModalPropuestaSi}
              className="w-full px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm transition-colors">
              Sí, agregar Propuesta {propuestaNumero + 1}
            </button>
            <button
              onClick={handleModalPropuestaNo}
              className="w-full px-5 py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-medium text-sm transition-colors border border-zinc-700">
              No, ir a la cotización
            </button>
          </div>
        </div>
      </div>
    )}

    {/* ── Modal Nuevo Proyecto ────────────────────────────────────────────── */}
    {modalProy && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
        <div className="bg-zinc-900 border border-zinc-700 rounded-2xl w-full max-w-lg shadow-2xl overflow-y-auto max-h-[90vh]">
          <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800">
            <h3 className="text-white font-bold text-lg">Nuevo proyecto</h3>
            <button type="button" onClick={() => setModalProy(false)}
              className="text-zinc-500 hover:text-white text-2xl leading-none">×</button>
          </div>

          <form onSubmit={handleCrearProyecto} className="p-6 space-y-4">
            {/* Cliente */}
            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                Tercero / Cliente <span className="text-red-400">*</span>
              </label>
              <select name="cliente_id" value={proyClienteId}
                onChange={e => {
                  setProyClienteId(e.target.value)
                  setProyComercial(comercialMap[e.target.value] ?? '')
                }}
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500">
                <option value="">— Sin tercero —</option>
                {terceros.map(t => (
                  <option key={t.id} value={t.id}>{t.nombre}</option>
                ))}
              </select>
            </div>

            {/* Nombre + Código */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Nombre del proyecto <span className="text-red-400">*</span>
                </label>
                <input name="nombre" required placeholder="Proyecto ABC"
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500" />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Código</label>
                <div className="w-full bg-zinc-900/50 border border-zinc-800 rounded-lg px-3 py-2 text-zinc-500 text-sm italic">
                  Se genera automáticamente
                </div>
              </div>
            </div>

            {/* Estado + Responsable */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Estado</label>
                <select name="estado" defaultValue="ACTIVO"
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500">
                  {['ACTIVO','COMPLETADO','PAUSADO','CANCELADO'].map(e => (
                    <option key={e} value={e}>{e}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Responsable interno</label>
                <input name="responsable" placeholder="Responsable interno…"
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm placeholder-zinc-600 focus:outline-none focus:border-amber-500" />
              </div>
            </div>

            {/* Comercial */}
            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                Comercial asignado
                <span className="text-zinc-600 ml-1">(se pre-llena del tercero)</span>
              </label>
              <select name="comercial" value={proyComercial}
                onChange={e => setProyComercial(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500">
                <option value="">— Sin comercial —</option>
                {comerciales.map(c => (
                  <option key={c.id} value={c.nombre}>{c.nombre}</option>
                ))}
              </select>
            </div>

            {/* Ciudad + Dirección */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Ciudad</label>
                <input name="ciudad" placeholder="Bogotá"
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm placeholder-zinc-600 focus:outline-none focus:border-amber-500" />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Dirección</label>
                <input name="direccion" placeholder="Calle 123"
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm placeholder-zinc-600 focus:outline-none focus:border-amber-500" />
              </div>
            </div>

            {/* Fechas */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Fecha inicio</label>
                <input name="fecha_inicio" type="date"
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500 date-white" />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Fecha fin</label>
                <input name="fecha_fin" type="date"
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500 date-white" />
              </div>
            </div>

            {proyError && (
              <p className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                ⚠ {proyError}
              </p>
            )}

            <div className="flex gap-3 pt-1">
              <button type="button" onClick={() => setModalProy(false)}
                className="flex-1 px-4 py-2 rounded-lg border border-zinc-700 text-zinc-400 hover:text-white text-sm transition-colors">
                Cancelar
              </button>
              <button type="submit" disabled={proyLoading}
                className="flex-1 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm disabled:opacity-50 transition-colors">
                {proyLoading ? 'Creando…' : 'Crear proyecto'}
              </button>
            </div>
          </form>
        </div>
      </div>
    )}

    </>
  )
}
