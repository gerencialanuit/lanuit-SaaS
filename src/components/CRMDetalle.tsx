'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { actualizarFaseProyecto, crearCRMActividad } from '@/app/actions'
import { FASES_CRM, getFase } from '@/lib/crm'

// ── Tipos ─────────────────────────────────────────────────────────────────────
type Proyecto = {
  id: string
  codigo: string
  nombre: string
  cliente_id: string | null
  responsable: string | null
  fase_crm: string | null
  fecha_inicio: string | null
  activo: boolean
}

type Tercero = {
  id: string
  nombre: string
  comercial: string | null
  email: string | null
  telefono: string | null
} | null

type Cotizacion = {
  id: string
  numero_cotizacion: string | null
  nombre_proyecto: string | null
  estado: string | null
  created_at: string
  comercial_solicita: string | null
  fecha_vigencia: string | null
  total: number
}

type Pedido = {
  id: string
  numero_fsm: string | null
  nombre_proyecto: string | null
  estado: string | null
  created_at: string
}

type Actividad = {
  id: string
  proyecto_id: string
  tipo: string
  titulo: string
  descripcion: string | null
  fecha: string
  referencia_id: string | null
  referencia_texto: string | null
  usuario: string | null
  created_at: string
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('es-CO', {
    day: '2-digit', month: 'short', year: 'numeric',
  })
}
function fmtCOP(n: number) {
  if (n === 0) return '$ 0'
  if (n >= 1_000_000_000) return `$ ${(n / 1_000_000_000).toFixed(1)}B`
  if (n >= 1_000_000)     return `$ ${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000)         return `$ ${(n / 1_000).toFixed(0)}K`
  return `$ ${n.toLocaleString('es-CO')}`
}
function fmtCOPFull(n: number) {
  return '$ ' + Math.round(n).toLocaleString('es-CO')
}

// ── Configuración de tipos de actividad ───────────────────────────────────────
const TIPOS_ACTIVIDAD = [
  { id: 'nota',         label: 'Nota',             icon: '📝', color: '#71717a' },
  { id: 'llamada',      label: 'Llamada',           icon: '📞', color: '#3b82f6' },
  { id: 'reunion',      label: 'Reunión',           icon: '🤝', color: '#8b5cf6' },
  { id: 'email',        label: 'Email',             icon: '✉️',  color: '#06b6d4' },
  { id: 'visita',       label: 'Visita técnica',    icon: '🔧', color: '#f59e0b' },
  { id: 'propuesta',    label: 'Propuesta',         icon: '📋', color: '#10b981' },
  { id: 'negociacion',  label: 'Negociación',       icon: '💬', color: '#f97316' },
  { id: 'seguimiento',  label: 'Seguimiento',       icon: '🔁', color: '#6366f1' },
  { id: 'alerta',       label: 'Alerta',            icon: '⚠️', color: '#ef4444' },
  { id: 'cierre',       label: 'Cierre',            icon: '🎯', color: '#22c55e' },
  { id: 'entrega',      label: 'Entrega',           icon: '📦', color: '#84cc16' },
  { id: 'postventa',    label: 'Post-venta',        icon: '⭐', color: '#ec4899' },
]

function getTipo(id: string) {
  return TIPOS_ACTIVIDAD.find(t => t.id === id) ?? TIPOS_ACTIVIDAD[0]
}

// ── Eventos automáticos (derivados de cotizaciones / pedidos) ─────────────────
type Evento = {
  fecha: string
  tipo: 'proyecto' | 'cotizacion' | 'pedido' | 'actividad'
  titulo: string
  subtitulo?: string
  estado?: string | null
  link?: string
  total?: number
  descripcion?: string | null
  actividadTipo?: string
  actividadId?: string
}

function buildTimeline(
  proyecto: Proyecto,
  cotizaciones: Cotizacion[],
  pedidos: Pedido[],
  actividades: Actividad[],
): Evento[] {
  const eventos: Evento[] = []

  // Creación del proyecto
  eventos.push({
    fecha: proyecto.fecha_inicio ?? new Date().toISOString(),
    tipo: 'proyecto',
    titulo: 'Proyecto creado',
    subtitulo: proyecto.codigo,
  })

  // Cotizaciones
  cotizaciones.forEach(c => {
    eventos.push({
      fecha: c.created_at,
      tipo: 'cotizacion',
      titulo: `Cotización ${c.numero_cotizacion ?? ''}`,
      subtitulo: c.comercial_solicita ?? undefined,
      estado: c.estado,
      link: `/ventas/cotizaciones/${c.id}`,
      total: c.total,
    })
  })

  // Pedidos FSM
  pedidos.forEach(p => {
    eventos.push({
      fecha: p.created_at,
      tipo: 'pedido',
      titulo: `Pedido FSM ${p.numero_fsm ?? ''}`,
      estado: p.estado,
      link: `/ventas/pedidos/${p.id}`,
    })
  })

  // Actividades manuales
  actividades.forEach(a => {
    eventos.push({
      fecha: a.fecha,
      tipo: 'actividad',
      titulo: a.titulo,
      descripcion: a.descripcion,
      actividadTipo: a.tipo,
      actividadId: a.id,
    })
  })

  // Ordenar cronológicamente
  eventos.sort((a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime())
  return eventos
}

// ── TimelineItem ──────────────────────────────────────────────────────────────
function TimelineItem({ ev, isLast }: { ev: Evento; isLast: boolean }) {
  let dotColor = '#52525b'
  let icon = '●'

  if (ev.tipo === 'proyecto')       { dotColor = '#f59e0b'; icon = '🚀' }
  else if (ev.tipo === 'cotizacion') { dotColor = '#3b82f6'; icon = '📋' }
  else if (ev.tipo === 'pedido')    { dotColor = '#10b981'; icon = '📦' }
  else if (ev.tipo === 'actividad') {
    const t = getTipo(ev.actividadTipo ?? '')
    dotColor = t.color
    icon = t.icon
  }

  const estadoBadge = ev.estado ? (
    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full uppercase tracking-wide"
      style={{ background: dotColor + '25', color: dotColor, border: `1px solid ${dotColor}50` }}>
      {ev.estado}
    </span>
  ) : null

  return (
    <div className="relative flex gap-3 pb-5">
      {/* Línea vertical */}
      {!isLast && (
        <div className="absolute left-[13px] top-7 bottom-0 w-px bg-zinc-800" />
      )}

      {/* Dot */}
      <div className="relative z-10 flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-sm mt-0.5"
        style={{ background: dotColor + '20', border: `2px solid ${dotColor}` }}>
        <span className="text-[11px] leading-none">{icon}</span>
      </div>

      {/* Contenido */}
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              {ev.link ? (
                <Link href={ev.link}
                  className="text-sm font-semibold hover:underline"
                  style={{ color: dotColor }}>
                  {ev.titulo}
                </Link>
              ) : (
                <span className="text-sm font-semibold text-zinc-100">{ev.titulo}</span>
              )}
              {estadoBadge}
              {ev.total !== undefined && ev.total > 0 && (
                <span className="text-xs font-bold text-white" title={fmtCOPFull(ev.total)}>
                  {fmtCOP(ev.total)}
                </span>
              )}
            </div>
            {ev.subtitulo && (
              <p className="text-xs text-zinc-500 mt-0.5">{ev.subtitulo}</p>
            )}
            {ev.descripcion && (
              <p className="text-xs text-zinc-400 mt-1 leading-relaxed whitespace-pre-line">{ev.descripcion}</p>
            )}
          </div>
          <span className="text-[10px] text-zinc-600 whitespace-nowrap shrink-0 mt-0.5">
            {fmtDate(ev.fecha)}
          </span>
        </div>
      </div>
    </div>
  )
}

// ── FormActividad ─────────────────────────────────────────────────────────────
function FormActividad({ proyectoId }: { proyectoId: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [pending, startTransition] = useTransition()
  const [tipo, setTipo] = useState('nota')
  const [titulo, setTitulo] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const [fecha, setFecha] = useState(() => new Date().toISOString().slice(0, 16))
  const [usuario, setUsuario] = useState('')

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!titulo.trim()) return
    const fd = new FormData()
    fd.set('proyecto_id', proyectoId)
    fd.set('tipo', tipo)
    fd.set('titulo', titulo)
    fd.set('descripcion', descripcion)
    fd.set('fecha', new Date(fecha).toISOString())
    fd.set('usuario', usuario)
    startTransition(async () => {
      await crearCRMActividad(fd)
      setTitulo('')
      setDescripcion('')
      setOpen(false)
      router.refresh()
    })
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="w-full py-2.5 rounded-xl border-2 border-dashed border-zinc-700 hover:border-amber-500 text-zinc-500 hover:text-amber-400 text-sm transition-all"
      >
        + Registrar actividad
      </button>
    )
  }

  return (
    <form onSubmit={handleSubmit}
      className="bg-zinc-800/60 border border-zinc-700 rounded-xl p-4 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-white">Nueva actividad</span>
        <button type="button" onClick={() => setOpen(false)}
          className="text-zinc-500 hover:text-white text-xl leading-none">×</button>
      </div>

      {/* Tipo */}
      <div className="grid grid-cols-4 gap-1.5">
        {TIPOS_ACTIVIDAD.map(t => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTipo(t.id)}
            className="flex flex-col items-center gap-0.5 py-1.5 px-1 rounded-lg border text-[10px] font-medium transition-all"
            style={tipo === t.id
              ? { background: t.color + '25', borderColor: t.color, color: t.color }
              : { background: '#18181b', borderColor: '#3f3f46', color: '#71717a' }}
          >
            <span className="text-base leading-tight">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>

      {/* Título */}
      <div>
        <label className="text-xs text-zinc-400 mb-1 block">Título *</label>
        <input
          value={titulo}
          onChange={e => setTitulo(e.target.value)}
          placeholder="Describe la actividad…"
          className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500"
          required
        />
      </div>

      {/* Descripción */}
      <div>
        <label className="text-xs text-zinc-400 mb-1 block">Descripción / Comentarios</label>
        <textarea
          value={descripcion}
          onChange={e => setDescripcion(e.target.value)}
          rows={2}
          placeholder="Detalles adicionales…"
          className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500 resize-none"
        />
      </div>

      {/* Fecha + Usuario */}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-xs text-zinc-400 mb-1 block">Fecha</label>
          <input
            type="datetime-local"
            value={fecha}
            onChange={e => setFecha(e.target.value)}
            className="[color-scheme:dark] w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
          />
        </div>
        <div>
          <label className="text-xs text-zinc-400 mb-1 block">Responsable</label>
          <input
            value={usuario}
            onChange={e => setUsuario(e.target.value)}
            placeholder="Tu nombre…"
            className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500"
          />
        </div>
      </div>

      <div className="flex gap-2 pt-1">
        <button type="submit" disabled={pending || !titulo.trim()}
          className="flex-1 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm transition-colors disabled:opacity-50">
          {pending ? 'Guardando…' : 'Guardar actividad'}
        </button>
        <button type="button" onClick={() => setOpen(false)}
          className="px-4 py-2 rounded-lg bg-zinc-700 hover:bg-zinc-600 text-zinc-300 text-sm transition-colors">
          Cancelar
        </button>
      </div>
    </form>
  )
}

// ── FaseSelector ──────────────────────────────────────────────────────────────
function FaseSelector({ proyectoId, faseActual }: { proyectoId: string; faseActual: string | null }) {
  const router = useRouter()
  const [fase, setFase] = useState(faseActual ?? 'FASE_1')
  const [pending, startTransition] = useTransition()
  const f = getFase(fase)

  function handleChange(nuevaFase: string) {
    setFase(nuevaFase)
    startTransition(async () => {
      await actualizarFaseProyecto(proyectoId, nuevaFase)
      router.refresh()
    })
  }

  return (
    <div className="space-y-1.5">
      <label className="text-xs text-zinc-500 font-medium uppercase tracking-wide">Fase CRM</label>
      <div className="relative">
        <select
          value={fase}
          onChange={e => handleChange(e.target.value)}
          disabled={pending}
          className="w-full appearance-none rounded-lg border px-3 py-2 text-sm font-bold text-white focus:outline-none transition-colors pr-8 cursor-pointer disabled:opacity-60"
          style={{ background: f.hdr, borderColor: f.bdr }}
        >
          {FASES_CRM.map(f2 => (
            <option key={f2.id} value={f2.id} style={{ background: '#18181b', color: '#fff' }}>
              F{f2.num} — {f2.label}
            </option>
          ))}
        </select>
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-white/60 pointer-events-none text-xs">▼</span>
      </div>
      {pending && <p className="text-xs text-amber-400 animate-pulse">Guardando…</p>}
    </div>
  )
}

// ── Hitos del proyecto ────────────────────────────────────────────────────────
const HITOS = [
  { id: 'primer_contacto',       label: 'Primer contacto',          icon: '📞' },
  { id: 'necesidad_identificada',label: 'Necesidad identificada',   icon: '🎯' },
  { id: 'visita_tecnica',        label: 'Visita técnica',           icon: '🔧' },
  { id: 'cotizacion_enviada',    label: 'Cotización enviada',       icon: '📋' },
  { id: 'cotizacion_aprobada',   label: 'Cotización aprobada',      icon: '✅' },
  { id: 'oc_recibida',           label: 'OC recibida',              icon: '📄' },
  { id: 'pedido_generado',       label: 'Pedido FSM generado',      icon: '📦' },
  { id: 'mercancia_recibida',    label: 'Mercancía recibida',       icon: '🏭' },
  { id: 'entrega_cliente',       label: 'Entrega al cliente',       icon: '🚚' },
]

function Checklist({
  cotizaciones,
  pedidos,
  actividades,
}: {
  cotizaciones: Cotizacion[]
  pedidos: Pedido[]
  actividades: Actividad[]
}) {
  const [checked, setChecked] = useState<Record<string, boolean>>(() => {
    const m: Record<string, boolean> = {}
    if (cotizaciones.length > 0)                                               m['cotizacion_enviada'] = true
    if (cotizaciones.some(c => ['aprobada','APROBADA','Aprobada'].includes(c.estado ?? ''))) m['cotizacion_aprobada'] = true
    if (pedidos.length > 0)                                                    m['pedido_generado'] = true
    if (actividades.some(a => a.tipo === 'visita'))                            m['visita_tecnica'] = true
    if (actividades.some(a => a.tipo === 'llamada' || a.tipo === 'reunion'))   m['primer_contacto'] = true
    return m
  })

  function toggle(id: string) {
    setChecked(prev => ({ ...prev, [id]: !prev[id] }))
  }

  const done = HITOS.filter(h => checked[h.id]).length

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs text-zinc-500 font-medium uppercase tracking-wide">Hitos</span>
        <span className="text-xs font-bold text-amber-400">{done}/{HITOS.length}</span>
      </div>
      {/* Progress bar */}
      <div className="h-1 rounded-full bg-zinc-800 mb-3 overflow-hidden">
        <div className="h-full rounded-full bg-amber-500 transition-all duration-300"
          style={{ width: `${(done / HITOS.length) * 100}%` }} />
      </div>
      <div className="space-y-1">
        {HITOS.map(h => (
          <label key={h.id}
            className="flex items-center gap-2 cursor-pointer group py-0.5">
            <input
              type="checkbox"
              checked={!!checked[h.id]}
              onChange={() => toggle(h.id)}
              className="w-3.5 h-3.5 rounded accent-amber-500 flex-shrink-0"
            />
            <span className="text-sm leading-none">{h.icon}</span>
            <span className={`text-xs transition-colors leading-snug ${checked[h.id] ? 'text-zinc-600 line-through' : 'text-zinc-300 group-hover:text-white'}`}>
              {h.label}
            </span>
          </label>
        ))}
      </div>
    </div>
  )
}

// ── Componente principal ──────────────────────────────────────────────────────
export default function CRMDetalle({
  proyecto,
  tercero,
  cotizaciones,
  pedidos,
  actividades,
}: {
  proyecto: Proyecto
  tercero: Tercero
  cotizaciones: Cotizacion[]
  pedidos: Pedido[]
  actividades: Actividad[]
}) {
  const timeline = buildTimeline(proyecto, cotizaciones, pedidos, actividades)
  const fase = getFase(proyecto.fase_crm)
  const totalCots = cotizaciones.reduce((s, c) => s + c.total, 0)

  const stats = [
    { label: 'Cotizaciones', value: String(cotizaciones.length), icon: '📋', color: '#3b82f6' },
    { label: 'Pedidos FSM',  value: String(pedidos.length),      icon: '📦', color: '#10b981' },
    { label: 'Actividades',  value: String(actividades.length),  icon: '📝', color: '#8b5cf6' },
    { label: 'Total',        value: fmtCOP(totalCots),           icon: '💰', color: '#f59e0b' },
  ]

  return (
    <div className="space-y-4">

      {/* ── Header ── */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 px-5 py-4">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <span className="text-xs font-bold px-2.5 py-1 rounded-full uppercase tracking-wide"
                style={{ background: fase.hdr, color: '#fff', border: `1px solid ${fase.bdr}` }}>
                F{fase.num} {fase.label}
              </span>
              <span className="text-zinc-500 text-xs font-mono">{proyecto.codigo}</span>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${proyecto.activo ? 'bg-emerald-500/20 text-emerald-400' : 'bg-zinc-700 text-zinc-500'}`}>
                {proyecto.activo ? '● Activo' : '● Inactivo'}
              </span>
            </div>
            <h2 className="text-xl font-bold text-white leading-tight">{proyecto.nombre}</h2>
            {proyecto.responsable && (
              <p className="text-zinc-500 text-sm mt-1">👤 {proyecto.responsable}</p>
            )}
          </div>
          <p className="text-zinc-600 text-xs shrink-0 mt-1">Desde {proyecto.fecha_inicio ? fmtDate(proyecto.fecha_inicio) : '—'}</p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-4 gap-2 mt-4">
          {stats.map(s => (
            <div key={s.label} className="rounded-lg px-3 py-2.5 text-center"
              style={{ background: s.color + '12', border: `1px solid ${s.color}25` }}>
              <p className="text-base mb-0.5">{s.icon}</p>
              <p className="text-lg font-bold text-white leading-tight">{s.value}</p>
              <p className="text-[10px] text-zinc-500 uppercase tracking-wide mt-0.5">{s.label}</p>
            </div>
          ))}
        </div>
      </div>

      {/* ── Layout: timeline + panel derecho ── */}
      <div className="flex gap-4 items-start">

        {/* ── Timeline ── */}
        <div className="flex-1 min-w-0 rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <h3 className="text-xs font-bold text-zinc-500 mb-5 uppercase tracking-wide">
            Línea de tiempo · {timeline.length} eventos
          </h3>

          {timeline.length === 0 ? (
            <p className="text-zinc-600 text-sm py-4 text-center">No hay eventos registrados aún.</p>
          ) : (
            <div>
              {timeline.map((ev, i) => (
                <TimelineItem
                  key={`${ev.tipo}-${ev.actividadId ?? i}`}
                  ev={ev}
                  isLast={i === timeline.length - 1}
                />
              ))}
            </div>
          )}

          {/* Form nueva actividad */}
          <div className="mt-2">
            <FormActividad proyectoId={proyecto.id} />
          </div>
        </div>

        {/* ── Panel derecho ── */}
        <div className="w-64 shrink-0 space-y-3">

          {/* Fase CRM */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
            <FaseSelector proyectoId={proyecto.id} faseActual={proyecto.fase_crm} />
          </div>

          {/* Cliente */}
          {tercero ? (
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-2">
              <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-wide">Cliente</h4>
              <p className="text-sm font-semibold text-white leading-tight">{tercero.nombre}</p>
              {tercero.comercial && (
                <p className="text-xs text-zinc-400">👤 {tercero.comercial}</p>
              )}
              {tercero.email && (
                <a href={`mailto:${tercero.email}`}
                  className="block text-xs text-amber-400 hover:underline truncate">
                  ✉️ {tercero.email}
                </a>
              )}
              {tercero.telefono && (
                <p className="text-xs text-zinc-400">📞 {tercero.telefono}</p>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
              <p className="text-xs text-zinc-600">Sin cliente asignado</p>
            </div>
          )}

          {/* Cotizaciones resumen */}
          {cotizaciones.length > 0 && (
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-2">
              <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-wide">
                Cotizaciones ({cotizaciones.length})
              </h4>
              {totalCots > 0 && (
                <p className="text-sm font-bold text-white" title={fmtCOPFull(totalCots)}>
                  {fmtCOP(totalCots)}
                </p>
              )}
              <div className="space-y-1.5">
                {cotizaciones.map(c => (
                  <div key={c.id} className="flex items-center justify-between gap-1">
                    <Link href={`/ventas/cotizaciones/${c.id}`}
                      className="text-xs text-blue-400 hover:underline truncate flex-1 font-mono">
                      {c.numero_cotizacion ?? c.id.slice(0, 8)}
                    </Link>
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0 capitalize"
                      style={{
                        background: ['aprobada','APROBADA'].includes(c.estado ?? '') ? '#22c55e25' : '#71717a20',
                        color:      ['aprobada','APROBADA'].includes(c.estado ?? '') ? '#22c55e'   : '#71717a',
                        border:     ['aprobada','APROBADA'].includes(c.estado ?? '') ? '1px solid #22c55e40' : '1px solid #3f3f46',
                      }}>
                      {c.estado ?? '—'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Pedidos FSM */}
          {pedidos.length > 0 && (
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-2">
              <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-wide">
                Pedidos FSM ({pedidos.length})
              </h4>
              <div className="space-y-1.5">
                {pedidos.map(p => (
                  <div key={p.id} className="flex items-center justify-between gap-1">
                    <Link href={`/ventas/pedidos/${p.id}`}
                      className="text-xs text-emerald-400 hover:underline truncate flex-1 font-mono">
                      {p.numero_fsm ?? p.id.slice(0, 8)}
                    </Link>
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0"
                      style={{ background: '#10b98120', color: '#10b981', border: '1px solid #10b98140' }}>
                      {p.estado ?? '—'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Hitos */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
            <Checklist
              cotizaciones={cotizaciones}
              pedidos={pedidos}
              actividades={actividades}
            />
          </div>

        </div>
      </div>
    </div>
  )
}
