'use client'
import React from 'react'
import Link from 'next/link'
import { useState, useTransition, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { actualizarEstadoCotizacion } from '@/app/actions'

// ── Constantes de estado ──────────────────────────────────────────────────────
const ESTADOS = ['Borrador', 'En Ajuste', 'Enviada', 'Por Aprobar Financiera', 'Aprobada', 'Aprobada Pendiente Anticipo', 'Rechazada', 'No Elegida', 'Ajustada', 'Vencida', 'Convertida FSM']
// Nota: "En revisión" unificado con "Ajustada" — el RPC se sobreescribe en crearNuevaVersionCotizacion

const ESTADO_STYLES: Record<string, string> = {
  'Borrador':                    'bg-zinc-700 text-zinc-300',
  'En Ajuste':                   'bg-amber-500/20 text-amber-400 border border-amber-500/30',
  'Enviada':                     'bg-blue-500/20 text-blue-400 border border-blue-500/30',
  'Por Aprobar Financiera':      'bg-violet-500/20 text-violet-300 border border-violet-500/30',
  'Aprobada':                    'bg-green-500/20 text-green-400 border border-green-500/30',
  'Aprobada Pendiente Anticipo': 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30',
  'Rechazada':                   'bg-red-500/20 text-red-400 border border-red-500/30',
  'Ajustada':                    'bg-orange-500/20 text-orange-400 border border-orange-500/30',
  'Vencida':                     'bg-orange-500/20 text-orange-400 border border-orange-500/30',
  'Convertida FSM':              'bg-purple-500/20 text-purple-400 border border-purple-500/30',
}

const DOT_STYLES: Record<string, string> = {
  'Borrador':                    'bg-zinc-400',
  'En Ajuste':                   'bg-amber-400',
  'Enviada':                     'bg-blue-400',
  'Por Aprobar Financiera':      'bg-violet-400 animate-pulse',
  'Aprobada':                    'bg-green-400',
  'Aprobada Pendiente Anticipo': 'bg-emerald-400',
  'Rechazada':                   'bg-red-400',
  'Ajustada':                    'bg-orange-400',
  'Vencida':                     'bg-orange-400',
  'Convertida FSM':              'bg-purple-400',
}

const ESTADO_COLOR_TEXT: Record<string, string> = {
  'Borrador':                    'text-zinc-300',
  'En Ajuste':                   'text-amber-400',
  'Enviada':                     'text-blue-400',
  'Por Aprobar Financiera':      'text-violet-300',
  'Aprobada':                    'text-green-400',
  'Aprobada Pendiente Anticipo': 'text-emerald-400',
  'Rechazada':                   'text-red-400',
  'Ajustada':                    'text-orange-400',
  'Vencida':                     'text-orange-400',
  'Convertida FSM':              'text-purple-400',
}
const ESTADO_COLOR_BG: Record<string, string> = {
  'Borrador':                    'bg-zinc-800 border-zinc-700',
  'En Ajuste':                   'bg-amber-500/10 border-amber-500/20',
  'Enviada':                     'bg-blue-500/10 border-blue-500/20',
  'Por Aprobar Financiera':      'bg-violet-500/10 border-violet-500/20',
  'Aprobada':                    'bg-green-500/10 border-green-500/20',
  'Aprobada Pendiente Anticipo': 'bg-emerald-500/10 border-emerald-500/20',
  'Rechazada':                   'bg-red-500/10 border-red-500/20',
  'Ajustada':                    'bg-orange-500/10 border-orange-500/20',
  'Vencida':                     'bg-orange-500/10 border-orange-500/20',
  'Convertida FSM':              'bg-purple-500/10 border-purple-500/20',
}

// ── Etiquetas de visualización (estado real → label en pantalla) ──────────────
const ESTADO_LABEL: Record<string, string> = {
  'Aprobada': 'Aprobada sin FSM',
}
const labelEstado = (est: string) => ESTADO_LABEL[est] ?? est

// ── Estados de Abastecimiento (desde pedidos FSM) ──────────────────────────────
const ESTADO_ABAST_STYLES: Record<string, string> = {
  'Pendiente Aprobación': 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30',
  'Aprobado':             'bg-green-500/20 text-green-400 border border-green-500/30',
  'Rechazado':            'bg-red-500/20 text-red-400 border border-red-500/30',
  'Sin revisar':          'bg-zinc-700 text-zinc-400 border border-zinc-600',
}

// ── Badge de tipo de cotización ───────────────────────────────────────────────
type TipoCotizacion = 'Productos' | 'Instalacion' | 'Reparaciones'

const TIPO_BADGE: Record<TipoCotizacion, { label: string; color: string }> = {
  Productos:    { label: 'Prod.',   color: 'bg-zinc-700 text-zinc-300 border-zinc-600' },
  Instalacion:  { label: 'Instal.', color: 'bg-blue-500/20 text-blue-400 border-blue-500/30' },
  Reparaciones: { label: 'Repar.',  color: 'bg-orange-500/20 text-orange-400 border-orange-500/30' },
}

function TipoBadge({ tipo }: { tipo: string | null | undefined }) {
  const t = (tipo ?? 'Productos') as TipoCotizacion
  const info = TIPO_BADGE[t] ?? TIPO_BADGE.Productos
  return (
    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold whitespace-nowrap ${info.color}`}>
      {info.label}
    </span>
  )
}

// ── Panel de origen desplegado ────────────────────────────────────────────────
function OrigenPanel({ origen }: { origen: OrigenInfo }) {
  const codigoCorto = origen.numero_cotizacion.replace(/^COT-/, '')
  return (
    <div className="mt-1.5 ml-6 rounded-lg border border-blue-500/20 bg-blue-500/5 px-3 py-2 space-y-0.5">
      <p className="text-[9px] text-blue-400/60 font-semibold uppercase tracking-widest">Cotiz. Productos Origen</p>
      <Link
        href={`/ventas/cotizaciones/${origen.id}`}
        onClick={e => e.stopPropagation()}
        className="block font-mono text-xs text-amber-400 hover:text-amber-300 hover:underline underline-offset-2 transition-colors font-bold">
        {codigoCorto}
      </Link>
      <p className="text-[10px] text-zinc-400 leading-snug">{origen.nombre_proyecto}</p>
    </div>
  )
}

// ── Celda código — fila padre ─────────────────────────────────────────────────
function CodigoCeldaPadre({
  familia, tieneVersiones, origen, origenOpen,
}: {
  familia: Familia
  tieneVersiones: boolean
  origen: OrigenInfo | null
  origenOpen: boolean
}) {
  return (
    <td className="px-4 py-3">
      <div className="flex items-center gap-2 flex-wrap">
        <Link href={`/ventas/cotizaciones/${familia.ultima.id}`}
          className="font-mono font-bold text-amber-400 hover:text-amber-300 hover:underline underline-offset-2 transition-colors text-sm tracking-wide">
          {familia.codigoBase}
        </Link>
        {tieneVersiones && (
          <span className="px-1.5 py-0.5 rounded bg-zinc-700 border border-zinc-600 text-zinc-400 text-[10px] font-mono">
            {familia.versiones.length}
          </span>
        )}
        {origen && (
          <span className="w-1.5 h-1.5 rounded-full bg-blue-400 shrink-0" title="Tiene cotización de productos vinculada" />
        )}
      </div>
      {origen && origenOpen && <OrigenPanel origen={origen} />}
    </td>
  )
}

// ── Celda código — fila hija ──────────────────────────────────────────────────
function CodigoCeldaHija({
  v, esUltima, esPropuesta, esVersion, esActual, origen, origenOpen,
}: {
  v: Cotizacion
  esUltima: boolean
  esPropuesta: boolean
  esVersion: boolean
  esActual: boolean
  origen: OrigenInfo | null
  origenOpen: boolean
}) {
  const codigoDisplay = v.numero_cotizacion.replace(/^COT-/, '')
  return (
    <td className="pl-8 pr-4 py-2.5">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-zinc-700 text-sm font-mono select-none">
          {esUltima ? '└' : '├'}
        </span>
        <Link href={`/ventas/cotizaciones/${v.id}`}
          className="font-mono text-xs text-zinc-300 hover:text-amber-400 hover:underline underline-offset-2 transition-colors">
          {codigoDisplay}
        </Link>
        {esPropuesta && (
          <span className="px-1 py-0.5 rounded bg-blue-500/10 border border-blue-500/20 text-blue-400 text-[9px] font-bold">P</span>
        )}
        {esVersion && (
          <span className="px-1 py-0.5 rounded bg-orange-500/10 border border-orange-500/20 text-orange-400 text-[9px] font-bold">V</span>
        )}
        {esActual && (
          <span className="text-[9px] text-amber-500/70 font-semibold uppercase tracking-wide">actual</span>
        )}
        {origen && (
          <span className="w-1.5 h-1.5 rounded-full bg-blue-400 shrink-0" title="Tiene cotización de productos vinculada" />
        )}
      </div>
      {origen && origenOpen && <OrigenPanel origen={origen} />}
    </td>
  )
}

// ── Tipos ─────────────────────────────────────────────────────────────────────
type Cotizacion = {
  id: string
  numero_cotizacion: string
  version: number | null
  cotizacion_raiz_id: string | null
  nombre_proyecto: string
  comercial_solicita: string
  estado: string
  fecha_solicitud: string | null
  fecha_vigencia:  string | null
  created_at:      string | null
  cliente: { nombre: string } | null
  subtotalBruto:  number   // sumatoria de líneas antes de descuento
  descuentoValor: number   // descuento global en $
  subtotalNeto:   number   // después de descuento, sin IVA
  ivaValor:       number   // IVA 19% sobre base imponible
  total:          number   // subtotalNeto + ivaValor
  abono:          number
  tipo_cotizacion: string | null
  cotizacion_origen_id: string | null
  fsm_asociado_id: string | null  // ID del pedido FSM vinculado
}

type OrigenInfo = { id: string; numero_cotizacion: string; nombre_proyecto: string }

type Familia = {
  familiaId:   string        // clave de agrupación: cotizacion_raiz_id || id raíz
  codigoBase:  string        // e.g. "AS0320260005"
  versiones:   Cotizacion[]  // ordenadas por version asc
  primera:     Cotizacion    // V1 → fecha_solicitud original
  ultima:      Cotizacion    // última versión → estado, subtotal, vigencia
}

// ── Helpers de código ─────────────────────────────────────────────────────────
// Extrae el código base: quita prefijo "COT-" y sufijos P1, P2, P2V1, P2V2, -V2 (legacy)
function getCodigoBase(numeroCotizacion: string): string {
  return numeroCotizacion
    .replace(/^COT-/, '')          // Quitar prefijo "COT-"
    .replace(/P\d+(V\d+)?$/, '')   // Quitar P1, P2, P2V1, P2V2, etc.
    .replace(/-V\d+$/, '')         // Compat. legado: quitar "-V2", "-V3"
}

// Muestra el número sin prefijo "COT-" para las filas hijas
function getCodigoDisplay(numeroCotizacion: string): string {
  return numeroCotizacion.replace(/^COT-/, '')
}

// Orden dentro de un grupo: primero por propuesta (P1 < P2), luego por versión (sin V < V1 < V2)
function sortKeyNumero(numero: string): [number, number] {
  const clean = numero.replace(/^COT-/, '')
  const m = clean.match(/P(\d+)(?:V(\d+))?$/)
  if (!m) return [0, 0]
  return [parseInt(m[1]), m[2] ? parseInt(m[2]) : 0]
}

// ── Determina la cotización "actual" de un grupo ─────────────────────────────
// ACTUAL = la propuesta elegida (Aprobada / Aprobada Pendiente Anticipo / Convertida FSM).
// Si esa propuesta tiene versiones (P1V1, P1V2), ACTUAL = la última versión.
// Si no hay propuesta elegida, ACTUAL = última versión de la propuesta activa más reciente.

function findActual(versiones: Cotizacion[]): Cotizacion {
  const est = (v: Cotizacion) => (v.estado ?? '').trim()

  // Prioridad 1: cualquier cotización con estado ganador (elegida/aprobada)
  // Busca directamente en TODAS las versiones (sin agrupar) para evitar fallos de agrupación
  const elegida = versiones.find(v => {
    const e = est(v)
    return e === 'Aprobada' || e === 'Aprobada Pendiente Anticipo' || e === 'Convertida FSM'
  })

  if (elegida) {
    // Si la elegida tiene versiones posteriores (ej: P1 → P1V1 → P1V2), tomar la última
    const clean = elegida.numero_cotizacion.replace(/^COT-/, '')
    const mProp = clean.match(/P(\d+)/)
    const propNum = mProp ? mProp[1] : null

    if (propNum) {
      // Buscar la última versión de esta propuesta (P{n} o P{n}V{x})
      const propPrefix = new RegExp(`P${propNum}(V\\d+)?$`)
      const propVersiones = versiones.filter(v => propPrefix.test(v.numero_cotizacion.replace(/^COT-/, '')))
      if (propVersiones.length > 0) return propVersiones[propVersiones.length - 1]
    }

    return elegida
  }

  // Prioridad 2: última versión de propuesta activa (no descartada)
  const activos = versiones.filter(v => {
    const e = est(v)
    return e !== 'No Elegida' && e !== 'Rechazada' && e !== 'Ajustada'
  })
  if (activos.length > 0) return activos[activos.length - 1]

  // Fallback
  return versiones[versiones.length - 1]
}

// ── Agrupación por familia ────────────────────────────────────────────────────
// Agrupa por codigoBase (derivado del numero_cotizacion), que une propuestas y versiones
function buildFamilias(cotizaciones: Cotizacion[]): Familia[] {
  const map = new Map<string, Cotizacion[]>()

  for (const c of cotizaciones) {
    const key = getCodigoBase(c.numero_cotizacion)
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(c)
  }

  const familias: Familia[] = []
  for (const [codigoBase, items] of map) {
    // Ordenar: P1 primero, luego P1V1, P1V2, P2, P2V1, P2V2...
    const versiones = [...items].sort((a, b) => {
      const [pa, va] = sortKeyNumero(a.numero_cotizacion)
      const [pb, vb] = sortKeyNumero(b.numero_cotizacion)
      return pa !== pb ? pa - pb : va - vb
    })
    const primera = versiones[0]
    const ultima  = findActual(versiones)
    familias.push({
      familiaId:  codigoBase,
      codigoBase,
      versiones,
      primera,
      ultima,
    })
  }

  // Ordenar familias por created_at de la más reciente (más reciente primero)
  return familias.sort((a, b) => {
    const ta = a.ultima.created_at ? new Date(a.ultima.created_at).getTime() : 0
    const tb = b.ultima.created_at ? new Date(b.ultima.created_at).getTime() : 0
    return tb - ta
  })
}

// ── Formateo ─────────────────────────────────────────────────────────────────
function fmtCOP(v: number) {
  return '$ ' + v.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
}

function fmtFecha(iso: string | null) {
  if (!iso) return '—'
  const d = new Date(iso)
  return `${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}`
}

// ── Celda de estado con dropdown via portal ───────────────────────────────────
function EstadoCell({ cot }: { cot: Cotizacion }) {
  const [open,   setOpen]           = useState(false)
  const [estado, setEstado]         = useState(cot.estado)
  const [pending, startTransition]  = useTransition()
  const [coords, setCoords]         = useState({ top: 0, left: 0 })
  const btnRef  = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  function handleOpen() {
    if (btnRef.current) {
      const r = btnRef.current.getBoundingClientRect()
      setCoords({ top: r.bottom + 6, left: r.left + r.width / 2 })
    }
    setOpen(o => !o)
  }

  useEffect(() => {
    function handler(e: MouseEvent) {
      const t = e.target as Node
      if (menuRef.current && !menuRef.current.contains(t) && btnRef.current && !btnRef.current.contains(t))
        setOpen(false)
    }
    if (open) document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  useEffect(() => {
    function handler(e: KeyboardEvent) { if (e.key === 'Escape') setOpen(false) }
    if (open) document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [open])

  function cambiarEstado(nuevoEstado: string) {
    if (nuevoEstado === estado) { setOpen(false); return }
    startTransition(async () => {
      const fd = new FormData()
      fd.set('id', cot.id)
      fd.set('estado', nuevoEstado)
      await actualizarEstadoCotizacion(fd)
      setEstado(nuevoEstado)
      setOpen(false)
    })
  }

  const menu = open && typeof document !== 'undefined'
    ? createPortal(
        <div ref={menuRef}
          style={{ position: 'fixed', top: coords.top, left: coords.left, transform: 'translateX(-50%)', zIndex: 9999 }}
          className="bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl py-1.5 min-w-[150px]">
          {ESTADOS.map(s => (
            <button key={s} onClick={() => cambiarEstado(s)}
              className={`w-full text-left px-3 py-2 text-xs transition-colors hover:bg-zinc-800 flex items-center gap-2
                ${s === estado ? 'text-amber-400 font-semibold' : 'text-zinc-300'}`}>
              <span className={`inline-block w-2 h-2 rounded-full shrink-0 ${DOT_STYLES[s] ?? 'bg-zinc-600'}`} />
              {labelEstado(s)}
              {s === estado && <span className="ml-auto text-amber-500">✓</span>}
            </button>
          ))}
        </div>,
        document.body
      )
    : null

  return (
    <div className="flex justify-center">
      <button ref={btnRef} onClick={handleOpen} disabled={pending} title="Clic para cambiar estado"
        className={`px-2.5 py-0.5 rounded-full text-xs font-medium transition-all cursor-pointer select-none
          ${ESTADO_STYLES[estado] ?? 'bg-zinc-800 text-zinc-400'}
          ${pending ? 'opacity-50' : 'hover:ring-2 hover:ring-amber-500/50 hover:ring-offset-1 hover:ring-offset-zinc-950'}`}>
        {pending ? '···' : labelEstado(estado)}
        <span className="ml-1 opacity-40 text-[9px]">▾</span>
      </button>
      {menu}
    </div>
  )
}

// ── Tabla principal ───────────────────────────────────────────────────────────
export default function CotizacionesTabla({
  cotizaciones,
  origenesMap = {},
  estadoAbastMap = {},
}: {
  cotizaciones: Cotizacion[]
  origenesMap?: Record<string, OrigenInfo>
  estadoAbastMap?: Record<string, string>
}) {
  const familias = buildFamilias(cotizaciones)

  // Estado de expansión de versiones
  const [expandidas, setExpandidas] = useState<Set<string>>(new Set())
  // Estado de expansión de orígenes vinculados (key = cotizacion.id)
  const [origenesAbiertos, setOrigenesAbiertos] = useState<Set<string>>(new Set())
  // Filtro activo por estado (null = mostrar todas)
  const [filtroEstado, setFiltroEstado] = useState<string | null>(null)
  // Filtro de búsqueda por texto
  const [searchTerm, setSearchTerm] = useState<string>('')

  function toggleFamilia(id: string) {
    setExpandidas(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  function toggleOrigen(id: string) {
    setOrigenesAbiertos(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  // Estados que se suman al Total general (cards principales)
  const ESTADOS_PRINCIPALES = [
    'Borrador',
    'En Ajuste',
    'Enviada',
    'Aprobada Pendiente Anticipo',
    'Por Aprobar Financiera',
    'Aprobada',
    'Convertida FSM',
  ]

  // Estados excluidos del total — se muestran visualmente separados
  const ESTADOS_EXCLUIDOS = ['Vencida', 'Rechazada', 'No Elegida', 'Ajustada', 'En revisión']

  const resumenPrincipales = ESTADOS_PRINCIPALES.map(est => {
    const grupo = familias.filter(f => f.ultima.estado === est)
    return { estado: est, cantidad: grupo.length, total: grupo.reduce((s, f) => s + (f.ultima.total ?? 0), 0) }
  }).filter(r => r.cantidad > 0)

  const resumenExcluidos = ESTADOS_EXCLUIDOS.map(est => {
    const grupo = familias.filter(f => f.ultima.estado === est)
    return { estado: est, cantidad: grupo.length, total: grupo.reduce((s, f) => s + (f.ultima.total ?? 0), 0) }
  }).filter(r => r.cantidad > 0)

  // Total general solo sobre estados principales (excluye Vencida y Rechazada)
  const totalGeneral          = resumenPrincipales.reduce((s, r) => s + r.total, 0)
  const totalCantPrincipales  = resumenPrincipales.reduce((s, r) => s + r.cantidad, 0)

  // Función para buscar en una familia
  function coincideConBusqueda(familia: Familia): boolean {
    if (!searchTerm.trim()) return true

    const search = searchTerm.toLowerCase()
    const c = familia.ultima

    // Buscar en: código, cliente, proyecto, comercial
    const codigo = c.numero_cotizacion.toLowerCase()
    const cliente = (c.cliente?.nombre ?? '').toLowerCase()
    const proyecto = (c.nombre_proyecto ?? '').toLowerCase()
    const comercial = (c.comercial_solicita ?? '').toLowerCase()

    return (
      codigo.includes(search) ||
      cliente.includes(search) ||
      proyecto.includes(search) ||
      comercial.includes(search)
    )
  }

  // Familias filtradas según el estado activo y el término de búsqueda
  const familiasFiltradas = familias
    .filter(f => !filtroEstado || f.ultima.estado === filtroEstado)
    .filter(f => coincideConBusqueda(f))

  return (
    <div className="space-y-4">

      {/* ── Tablero de resumen por estado ────────────────────────────── */}
      {(resumenPrincipales.length > 0 || resumenExcluidos.length > 0) && (
        <div className="space-y-2">

          {/* Fila principal — estados que suman al total */}
          <div className="flex gap-3 flex-wrap">
            {resumenPrincipales.map(r => {
              const activo = filtroEstado === r.estado
              return (
                <button
                  key={r.estado}
                  onClick={() => setFiltroEstado(activo ? null : r.estado)}
                  className={`flex-1 min-w-[140px] rounded-xl border px-4 py-3 text-left transition-all
                    ${activo
                      ? 'ring-2 ring-amber-400 ring-offset-2 ring-offset-zinc-950 ' + (ESTADO_COLOR_BG[r.estado] ?? 'bg-zinc-800 border-zinc-700')
                      : (ESTADO_COLOR_BG[r.estado] ?? 'bg-zinc-800 border-zinc-700') + ' hover:brightness-125'
                    }`}>
                  <div className="flex items-center justify-between mb-1">
                    <span className={`text-xs font-semibold ${ESTADO_COLOR_TEXT[r.estado] ?? 'text-zinc-300'}`}>
                      {labelEstado(r.estado)}
                    </span>
                    <span className="text-xs text-zinc-500">{r.cantidad}</span>
                  </div>
                  <p className={`text-base font-bold font-mono ${ESTADO_COLOR_TEXT[r.estado] ?? 'text-zinc-300'}`}>
                    {fmtCOP(r.total)}
                  </p>
                </button>
              )
            })}

            {/* Total general — solo suma estados principales */}
            <button
              onClick={() => setFiltroEstado(null)}
              className={`flex-1 min-w-[140px] rounded-xl border px-4 py-3 text-left transition-all
                ${!filtroEstado
                  ? 'ring-2 ring-amber-400 ring-offset-2 ring-offset-zinc-950 border-amber-500/30 bg-amber-500/5'
                  : 'border-amber-500/30 bg-amber-500/5 hover:brightness-125'
                }`}>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-semibold text-amber-400">Total general</span>
                <span className="text-xs text-zinc-500">{totalCantPrincipales} Cotiz.</span>
              </div>
              <p className="text-base font-bold font-mono text-amber-400">{fmtCOP(totalGeneral)}</p>
            </button>
          </div>

          {/* Fila secundaria — Vencida / Rechazada (excluidas del total) */}
          {resumenExcluidos.length > 0 && (
            <div className="flex gap-3 flex-wrap">
              {resumenExcluidos.map(r => {
                const activo = filtroEstado === r.estado
                return (
                  <button
                    key={r.estado}
                    onClick={() => setFiltroEstado(activo ? null : r.estado)}
                    className={`flex-1 min-w-[140px] rounded-xl border px-4 py-2.5 text-left transition-all opacity-60 hover:opacity-90
                      ${activo
                        ? 'ring-2 ring-zinc-500 ring-offset-1 ring-offset-zinc-950 opacity-100 ' + (ESTADO_COLOR_BG[r.estado] ?? 'bg-zinc-800 border-zinc-700')
                        : (ESTADO_COLOR_BG[r.estado] ?? 'bg-zinc-800 border-zinc-700')
                      }`}>
                    <div className="flex items-center justify-between mb-0.5">
                      <span className={`text-[11px] font-semibold ${ESTADO_COLOR_TEXT[r.estado] ?? 'text-zinc-400'}`}>
                        {labelEstado(r.estado)}
                      </span>
                      <span className="text-[11px] text-zinc-600">{r.cantidad}</span>
                    </div>
                    <p className={`text-sm font-bold font-mono ${ESTADO_COLOR_TEXT[r.estado] ?? 'text-zinc-400'}`}>
                      {fmtCOP(r.total)}
                    </p>
                  </button>
                )
              })}
              {/* Espaciador para alinear visualmente con la fila de arriba */}
              <div className="flex-1 min-w-[140px] px-4 py-2.5 rounded-xl border border-dashed border-zinc-800 flex items-center">
                <span className="text-[10px] text-zinc-700 font-medium">No incluidas en total general</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Barra de búsqueda ────────────────────────────────────────── */}
      <div className="relative">
        <input
          type="text"
          placeholder="Buscar por código, cliente, proyecto o comercial..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full px-4 py-2.5 bg-zinc-900 border border-zinc-700 rounded-lg text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500/50 transition-colors"
        />
        {searchTerm && (
          <button
            onClick={() => setSearchTerm('')}
            className="absolute right-3 top-1/2 transform -translate-y-1/2 text-zinc-500 hover:text-zinc-300 transition-colors"
            title="Limpiar búsqueda">
            ✕
          </button>
        )}
      </div>

      {/* Indicador de filtro activo */}
      {(filtroEstado || searchTerm) && (
        <div className="flex items-center gap-3 px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg w-fit flex-wrap">
          <span className="text-xs text-zinc-400">Filtrando:</span>
          {filtroEstado && (
            <span className={`text-xs font-semibold ${ESTADO_COLOR_TEXT[filtroEstado] ?? 'text-zinc-300'}`}>
              Estado: {labelEstado(filtroEstado)}
            </span>
          )}
          {searchTerm && (
            <span className="text-xs font-semibold text-blue-400">
              Búsqueda: "{searchTerm}"
            </span>
          )}
          <span className="text-zinc-600 text-xs">({familiasFiltradas.length} {familiasFiltradas.length === 1 ? 'familia' : 'familias'})</span>
          <button
            onClick={() => {
              setFiltroEstado(null)
              setSearchTerm('')
            }}
            className="ml-1 text-zinc-500 hover:text-white text-sm leading-none transition-colors"
            title="Quitar todos los filtros">
            ✕
          </button>
        </div>
      )}

      {/* Tabla */}
      <div className="bg-zinc-950 rounded-xl border border-zinc-800 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-zinc-500 text-xs uppercase border-b border-zinc-800 bg-zinc-900/60">
              <th className="text-left px-4 py-3 w-8"></th>
              <th className="text-left px-4 py-3">Código</th>
              <th className="text-left px-4 py-3">Tipo Cotiz.</th>
              <th className="text-left px-4 py-3">Cliente</th>
              <th className="text-left px-4 py-3">Proyecto</th>
              <th className="text-left px-4 py-3">Comercial</th>
              <th className="text-left px-4 py-3">F. Solicitud</th>
              <th className="text-left px-4 py-3">Vigencia</th>
              <th className="text-left px-4 py-3">Últ. versión</th>
              <th className="text-right px-4 py-3">Subtotal</th>
              <th className="text-right px-4 py-3">Descuento</th>
              <th className="text-right px-4 py-3">Subtotal/Dtco</th>
              <th className="text-right px-4 py-3">IVA 19%</th>
              <th className="text-right px-4 py-3">Total</th>
              <th className="text-right px-4 py-3">Abono</th>
              <th className="text-right px-4 py-3">Saldo s/IVA</th>
              <th className="text-right px-4 py-3">Saldo c/IVA</th>
              <th className="text-center px-4 py-3">Estado Cotiz.</th>
              <th className="text-center px-4 py-3">Estado de Aprobación Abastecimiento</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/60">
            {familiasFiltradas.length === 0 && (
              <tr>
                <td colSpan={16} className="px-5 py-12 text-center text-zinc-600">
                  {filtroEstado ? `Sin cotizaciones en estado "${filtroEstado}"` : 'Sin cotizaciones registradas'}
                </td>
              </tr>
            )}

            {familiasFiltradas.map(familia => {
              const tieneVersiones = familia.versiones.length > 1
              const expandida      = expandidas.has(familia.familiaId)
              const vUltima        = familia.ultima.version ?? 1
              const origenPadre    = familia.ultima.cotizacion_origen_id
                ? origenesMap[familia.ultima.cotizacion_origen_id] ?? null
                : null
              const origenPadreAbierto = origenesAbiertos.has(familia.ultima.id)

              // ACTUAL = familia.ultima (ya calculado por findActual en buildFamilias)
              const actualId = familia.ultima.id

              return (
                <React.Fragment key={familia.familiaId}>
                  {/* ── FILA PADRE ────────────────────────────────────── */}
                  <tr
                    className="bg-zinc-900/40 hover:bg-zinc-900/70 transition-colors">

                    {/* Toggle: versiones (si las hay) o bien origen vinculado */}
                    <td className="px-4 py-3 text-center align-top">
                      {tieneVersiones ? (
                        <button onClick={() => toggleFamilia(familia.familiaId)}
                          className="w-5 h-5 rounded flex items-center justify-center text-zinc-400 hover:text-amber-400 hover:bg-zinc-800 transition-colors text-xs font-bold">
                          {expandida ? '▼' : '▶'}
                        </button>
                      ) : origenPadre ? (
                        <button onClick={() => toggleOrigen(familia.ultima.id)}
                          title="Ver cotización de productos vinculada"
                          className="w-5 h-5 rounded flex items-center justify-center text-zinc-400 hover:text-amber-400 hover:bg-zinc-800 transition-colors text-xs font-bold">
                          {origenPadreAbierto ? '▼' : '▶'}
                        </button>
                      ) : (
                        <span className="w-5 h-5 flex items-center justify-center text-zinc-700 text-xs">—</span>
                      )}
                    </td>

                    {/* Código padre */}
                    <CodigoCeldaPadre
                      familia={familia}
                      tieneVersiones={tieneVersiones}
                      origen={origenPadre}
                      origenOpen={origenPadreAbierto}
                    />

                    {/* Tipo cotización — de la última versión (puede cambiar en propuestas) */}
                    <td className="px-4 py-3">
                      <TipoBadge tipo={familia.ultima.tipo_cotizacion} />
                    </td>

                    {/* Cliente — de la primera versión (estable) */}
                    <td className="px-4 py-3 text-zinc-300 text-xs">
                      {familia.primera.cliente?.nombre ?? <span className="text-zinc-600 italic">—</span>}
                    </td>

                    {/* Proyecto — de la última versión */}
                    <td className="px-4 py-3 text-white font-medium text-sm">
                      {familia.ultima.nombre_proyecto}
                    </td>

                    {/* Comercial — de la primera versión */}
                    <td className="px-4 py-3 text-zinc-400 text-xs">
                      {familia.primera.comercial_solicita}
                    </td>

                    {/* F. Solicitud — siempre de la PRIMERA versión */}
                    <td className="px-4 py-3 text-zinc-400 text-xs">
                      {fmtFecha(familia.primera.fecha_solicitud)}
                    </td>

                    {/* Vigencia — de la última versión */}
                    <td className="px-4 py-3 text-zinc-400 text-xs">
                      {fmtFecha(familia.ultima.fecha_vigencia)}
                    </td>

                    {/* Últ. versión — created_at de la última versión */}
                    <td className="px-4 py-3 text-zinc-400 text-xs">
                      {tieneVersiones
                        ? <span className="text-amber-400/80">{fmtFecha(familia.ultima.created_at)}</span>
                        : '—'}
                    </td>

                    {/* Subtotal bruto — antes del descuento */}
                    <td className="px-4 py-3 text-right font-mono text-sm">
                      {familia.ultima.subtotalBruto > 0
                        ? <span className="text-zinc-300">{fmtCOP(familia.ultima.subtotalBruto)}</span>
                        : <span className="text-zinc-600">—</span>}
                    </td>

                    {/* Descuento en $ */}
                    <td className="px-4 py-3 text-right font-mono text-sm">
                      {familia.ultima.descuentoValor > 0
                        ? <span className="text-red-400 font-semibold">-{fmtCOP(familia.ultima.descuentoValor)}</span>
                        : <span className="text-zinc-600">—</span>}
                    </td>

                    {/* Subtotal/Dtco — después del descuento, sin IVA */}
                    <td className="px-4 py-3 text-right font-mono text-sm">
                      {familia.ultima.subtotalNeto > 0
                        ? <span className="text-white font-semibold">{fmtCOP(familia.ultima.subtotalNeto)}</span>
                        : <span className="text-zinc-600">—</span>}
                    </td>

                    {/* IVA 19% */}
                    <td className="px-4 py-3 text-right font-mono text-sm">
                      {familia.ultima.ivaValor > 0
                        ? <span className="text-zinc-400">{fmtCOP(familia.ultima.ivaValor)}</span>
                        : <span className="text-zinc-600">—</span>}
                    </td>

                    {/* Total = subtotalNeto + IVA */}
                    <td className="px-4 py-3 text-right font-mono text-sm">
                      {familia.ultima.total > 0
                        ? <span className="text-amber-400 font-semibold">{fmtCOP(familia.ultima.total)}</span>
                        : <span className="text-zinc-600">—</span>}
                    </td>

                    {/* Abono */}
                    <td className="px-4 py-3 text-right font-mono text-sm">
                      {familia.ultima.abono > 0
                        ? <span className="text-green-400 font-semibold">{fmtCOP(familia.ultima.abono)}</span>
                        : <span className="text-zinc-700">—</span>}
                    </td>

                    {/* Saldo sin IVA y con IVA */}
                    {(() => {
                      const saldoSinIva = Math.max(familia.ultima.subtotalNeto - (familia.ultima.abono ?? 0), 0)
                      const saldoConIva = Math.max(familia.ultima.total       - (familia.ultima.abono ?? 0), 0)
                      const hayAbono = familia.ultima.abono > 0 || ['Aprobada', 'Aprobada Pendiente Anticipo'].includes(familia.ultima.estado)
                      const show = hayAbono && familia.ultima.total > 0
                      return (
                        <>
                          <td className="px-4 py-3 text-right font-mono text-sm">
                            {show
                              ? <span className={`font-semibold ${saldoSinIva > 0 ? 'text-zinc-300' : 'text-green-400'}`}>{fmtCOP(saldoSinIva)}</span>
                              : <span className="text-zinc-700">—</span>}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-sm">
                            {show
                              ? <span className={`font-semibold ${saldoConIva > 0 ? 'text-amber-400' : 'text-green-400'}`}>{fmtCOP(saldoConIva)}</span>
                              : <span className="text-zinc-700">—</span>}
                          </td>
                        </>
                      )
                    })()}

                    {/* Estado Cotización — editable, actúa sobre la última versión */}
                    <td className="px-4 py-3">
                      <EstadoCell cot={familia.ultima} />
                    </td>

                    {/* Estado FSM Abastecimiento — desde el pedido vinculado */}
                    <td className="px-4 py-3 text-center">
                      {familia.ultima.fsm_asociado_id && estadoAbastMap[familia.ultima.fsm_asociado_id] ? (
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${ESTADO_ABAST_STYLES[estadoAbastMap[familia.ultima.fsm_asociado_id]] ?? 'bg-zinc-700 text-zinc-400 border-zinc-600'}`}>
                          {estadoAbastMap[familia.ultima.fsm_asociado_id]}
                        </span>
                      ) : (
                        <span className="text-zinc-600 text-xs">—</span>
                      )}
                    </td>
                  </tr>

                  {/* ── FILAS HIJAS (propuestas + versiones) ─────────── */}
                  {tieneVersiones && expandida && familia.versiones.map((v, idx) => {
                    const esUltima = idx === familia.versiones.length - 1
                    const esActual = v.id === actualId
                    // Detectar tipo: propuesta sin versión, o versión de propuesta
                    const esVersion = /V\d+$/.test(v.numero_cotizacion)
                    const esPropuesta  = !esVersion && /P\d+$/.test(v.numero_cotizacion)
                    const origenHija   = v.cotizacion_origen_id
                      ? origenesMap[v.cotizacion_origen_id] ?? null
                      : null
                    const origenHijaAbierto = origenesAbiertos.has(v.id)
                    return (
                    <tr key={`v-${v.id}`}
                      className="bg-zinc-950 hover:bg-zinc-900/30 transition-colors border-l-2 border-amber-500/20">

                      {/* Toggle: origen vinculado en fila hija */}
                      <td className="px-4 py-2.5 text-center align-top">
                        {origenHija ? (
                          <button onClick={() => toggleOrigen(v.id)}
                            title="Ver cotización de productos vinculada"
                            className="w-5 h-5 rounded flex items-center justify-center text-zinc-400 hover:text-amber-400 hover:bg-zinc-800 transition-colors text-xs font-bold">
                            {origenHijaAbierto ? '▼' : '▶'}
                          </button>
                        ) : (
                          <span className="w-5 h-5" />
                        )}
                      </td>

                      {/* Código con conector visual */}
                      <CodigoCeldaHija
                        v={v}
                        esUltima={esUltima}
                        esPropuesta={esPropuesta}
                        esVersion={esVersion}
                        esActual={esActual}
                        origen={origenHija}
                        origenOpen={origenHijaAbierto}
                      />

                      {/* Tipo cotización individual */}
                      <td className="px-4 py-2.5">
                        <TipoBadge tipo={v.tipo_cotizacion} />
                      </td>

                      {/* Cliente */}
                      <td className="px-4 py-2.5 text-zinc-500 text-xs">
                        {v.cliente?.nombre ?? '—'}
                      </td>

                      {/* Proyecto */}
                      <td className="px-4 py-2.5 text-zinc-400 text-xs">
                        {v.nombre_proyecto}
                      </td>

                      {/* Comercial */}
                      <td className="px-4 py-2.5 text-zinc-500 text-xs">
                        {v.comercial_solicita}
                      </td>

                      {/* F. Solicitud — individual de cada versión */}
                      <td className="px-4 py-2.5 text-zinc-500 text-xs">
                        {fmtFecha(v.fecha_solicitud)}
                      </td>

                      {/* Vigencia */}
                      <td className="px-4 py-2.5 text-zinc-500 text-xs">
                        {fmtFecha(v.fecha_vigencia)}
                      </td>

                      {/* Fecha creación de esta versión */}
                      <td className="px-4 py-2.5 text-zinc-500 text-xs">
                        {fmtFecha(v.created_at)}
                      </td>

                      {/* Subtotal bruto individual */}
                      <td className="px-4 py-2.5 text-right font-mono text-xs">
                        {v.subtotalBruto > 0
                          ? <span className="text-zinc-400">{fmtCOP(v.subtotalBruto)}</span>
                          : <span className="text-zinc-700">—</span>}
                      </td>

                      {/* Descuento individual */}
                      <td className="px-4 py-2.5 text-right font-mono text-xs">
                        {v.descuentoValor > 0
                          ? <span className="text-red-400/80">-{fmtCOP(v.descuentoValor)}</span>
                          : <span className="text-zinc-700">—</span>}
                      </td>

                      {/* Subtotal/Dtco individual */}
                      <td className="px-4 py-2.5 text-right font-mono text-xs">
                        {v.subtotalNeto > 0
                          ? <span className="text-zinc-300">{fmtCOP(v.subtotalNeto)}</span>
                          : <span className="text-zinc-700">—</span>}
                      </td>

                      {/* IVA individual */}
                      <td className="px-4 py-2.5 text-right font-mono text-xs">
                        {v.ivaValor > 0
                          ? <span className="text-zinc-500">{fmtCOP(v.ivaValor)}</span>
                          : <span className="text-zinc-700">—</span>}
                      </td>

                      {/* Total individual */}
                      <td className="px-4 py-2.5 text-right font-mono text-xs">
                        {v.total > 0
                          ? <span className="text-amber-400/70">{fmtCOP(v.total)}</span>
                          : <span className="text-zinc-700">—</span>}
                      </td>

                      {/* Abono individual */}
                      <td className="px-4 py-2.5 text-right font-mono text-xs">
                        {v.abono > 0
                          ? <span className="text-green-400">{fmtCOP(v.abono)}</span>
                          : <span className="text-zinc-700">—</span>}
                      </td>

                      {/* Saldo sin IVA y con IVA individual */}
                      {(() => {
                        const saldoSinIva = Math.max(v.subtotalNeto - (v.abono ?? 0), 0)
                        const saldoConIva = Math.max(v.total        - (v.abono ?? 0), 0)
                        const hayAbono = v.abono > 0 || ['Aprobada', 'Aprobada Pendiente Anticipo'].includes(v.estado)
                        const show = hayAbono && v.total > 0
                        return (
                          <>
                            <td className="px-4 py-2.5 text-right font-mono text-xs">
                              {show
                                ? <span className={saldoSinIva > 0 ? 'text-zinc-400' : 'text-green-400'}>{fmtCOP(saldoSinIva)}</span>
                                : <span className="text-zinc-700">—</span>}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono text-xs">
                              {show
                                ? <span className={saldoConIva > 0 ? 'text-amber-400' : 'text-green-400'}>{fmtCOP(saldoConIva)}</span>
                                : <span className="text-zinc-700">—</span>}
                            </td>
                          </>
                        )
                      })()}

                      {/* Estado Cotización */}
                      <td className="px-4 py-2.5">
                        <EstadoCell cot={v} />
                      </td>

                      {/* Estado FSM Abastecimiento */}
                      <td className="px-4 py-2.5 text-center">
                        {v.fsm_asociado_id && estadoAbastMap[v.fsm_asociado_id] ? (
                          <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${ESTADO_ABAST_STYLES[estadoAbastMap[v.fsm_asociado_id]] ?? 'bg-zinc-700 text-zinc-400 border-zinc-600'}`}>
                            {estadoAbastMap[v.fsm_asociado_id]}
                          </span>
                        ) : (
                          <span className="text-zinc-600 text-xs">—</span>
                        )}
                      </td>
                    </tr>
                  )})}
                </React.Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
