'use client'
import { useState, useMemo, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  TECNICOS,
  ESTADOS_VISITA,
  ESTADO_VISITA_COLORS,
  TECH_PALETTE,
} from '@/lib/tecnicos'
import { actualizarEstadoVisita } from '@/app/actions'

// ─── Tipos ────────────────────────────────────────────────────────────────────

export type VisitaRow = {
  id:                string
  numero_visita:     string
  fecha_visita:      string   // YYYY-MM-DD
  hora_inicio:       string | null
  hora_fin:          string | null
  tecnico:           string
  tipo_visita:       string
  estado:            string
  direccion:         string | null
  ciudad:            string | null
  descripcion:       string | null
  comercial_solicita: string
  cliente_nombre:    string | null
  proyecto_nombre:   string | null
}

// ─── Helpers de fecha ─────────────────────────────────────────────────────────

function getMonday(date: Date): Date {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  const day = d.getDay()           // 0 = Dom
  const diff = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diff)
  return d
}

function addDays(date: Date, n: number): Date {
  const d = new Date(date)
  d.setDate(d.getDate() + n)
  return d
}

function dateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function fmtHora(t: string | null): string {
  return t ? t.slice(0, 5) : ''
}

function fmtFechaLarga(key: string): string {
  const [y, m, day] = key.split('-').map(Number)
  const date = new Date(y, m - 1, day)
  const dias = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
  const meses = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']
  return `${dias[date.getDay()]} ${day} de ${meses[m - 1]} ${y}`
}

const DIAS_SHORT  = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const MESES_SHORT = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']

// ─── Componente principal ─────────────────────────────────────────────────────

interface Props {
  visitas: VisitaRow[]
}

export default function VisitasCalendario({ visitas }: Props) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [view,          setView]         = useState<'semana' | 'lista'>('semana')
  const [weekStart,     setWeekStart]    = useState<Date>(() => getMonday(new Date()))
  const [filtroTecnico, setFiltroTecnico] = useState('')
  const [filtroEstado,  setFiltroEstado]  = useState('')
  // Overrides locales de estado (feedback inmediato antes del refresco del server)
  const [estadoOverrides, setEstadoOverrides] = useState<Record<string, string>>({})

  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart]
  )

  const todayKey = dateKey(new Date())
  const isCurrentWeek = weekDays.some(d => dateKey(d) === todayKey)

  // Lista de técnicos que aparecen en los datos
  const tecnicosEnData = useMemo(
    () => [...new Set(visitas.map(v => v.tecnico))].sort(),
    [visitas]
  )
  const allTecnicos = useMemo(
    () => [...new Set([...TECNICOS, ...tecnicosEnData])],
    [tecnicosEnData]
  )

  function techColor(tecnico: string) {
    const idx = allTecnicos.indexOf(tecnico)
    return TECH_PALETTE[(idx < 0 ? 0 : idx) % TECH_PALETTE.length]
  }

  // Filtro aplicado
  const visitasFiltradas = useMemo(
    () => visitas.filter(v =>
      (!filtroTecnico || v.tecnico === filtroTecnico) &&
      (!filtroEstado  || (estadoOverrides[v.id] ?? v.estado) === filtroEstado)
    ),
    [visitas, filtroTecnico, filtroEstado, estadoOverrides]
  )

  // Mapa fecha → visitas (para vista semana)
  const visitasPorDia = useMemo(() => {
    const map = new Map<string, VisitaRow[]>()
    for (const v of visitasFiltradas) {
      const k = v.fecha_visita
      if (!map.has(k)) map.set(k, [])
      map.get(k)!.push(v)
    }
    return map
  }, [visitasFiltradas])

  // Stats por estado (sobre datos sin filtro de estado para que los chips muestren totales reales)
  const statsBase = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const v of visitas.filter(v => !filtroTecnico || v.tecnico === filtroTecnico)) {
      const estado = estadoOverrides[v.id] ?? v.estado
      counts[estado] = (counts[estado] ?? 0) + 1
    }
    return counts
  }, [visitas, filtroTecnico, estadoOverrides])

  async function changeEstado(id: string, estado: string) {
    setEstadoOverrides(prev => ({ ...prev, [id]: estado }))
    const fd = new FormData()
    fd.set('id', id)
    fd.set('estado', estado)
    startTransition(async () => {
      await actualizarEstadoVisita(fd)
      router.refresh()
    })
  }

  function estadoActual(v: VisitaRow) {
    return estadoOverrides[v.id] ?? v.estado
  }

  // ─── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-4">

      {/* ── Estado chips / filtro ──────────────────────────────────────────── */}
      <div className="flex flex-wrap gap-2 items-center">
        {Object.keys(ESTADO_VISITA_COLORS).map(est => (
          <button
            key={est}
            onClick={() => setFiltroEstado(filtroEstado === est ? '' : est)}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-medium transition-all ${
              filtroEstado === est
                ? ESTADO_VISITA_COLORS[est]
                : 'bg-zinc-900 border-zinc-800 text-zinc-500 hover:text-zinc-300'
            }`}
          >
            {est}
            <span className="font-mono bg-black/20 px-1.5 py-0.5 rounded text-[10px]">
              {statsBase[est] ?? 0}
            </span>
          </button>
        ))}
        {(filtroEstado || filtroTecnico) && (
          <button
            onClick={() => { setFiltroEstado(''); setFiltroTecnico('') }}
            className="text-xs text-zinc-600 hover:text-zinc-300 transition-colors px-2 py-1"
          >
            ✕ Limpiar filtros
          </button>
        )}
      </div>

      {/* ── Barra de controles ────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-3">

        {/* Leyenda de técnicos con filtro */}
        <div className="flex flex-wrap gap-1.5">
          {tecnicosEnData.map(t => {
            const c = techColor(t)
            const activo = filtroTecnico === t
            return (
              <button
                key={t}
                onClick={() => setFiltroTecnico(filtroTecnico === t ? '' : t)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs transition-all ${
                  activo || filtroTecnico === ''
                    ? c.badge
                    : 'bg-zinc-900 text-zinc-600'
                } ${activo ? 'ring-1 ring-inset ring-white/20' : ''}`}
              >
                <span className={`w-2 h-2 rounded-full shrink-0 ${c.dot}`} />
                {t.split(' ')[0]}
              </button>
            )
          })}
          {tecnicosEnData.length === 0 && (
            <span className="text-xs text-zinc-600 italic">Sin visitas registradas</span>
          )}
        </div>

        {/* Toggle vista */}
        <div className="ml-auto flex items-center gap-1.5 bg-zinc-900 border border-zinc-800 rounded-lg p-0.5">
          <button
            onClick={() => setView('semana')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              view === 'semana' ? 'bg-amber-500 text-black' : 'text-zinc-400 hover:text-white'
            }`}
          >
            📅 Semana
          </button>
          <button
            onClick={() => setView('lista')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              view === 'lista' ? 'bg-amber-500 text-black' : 'text-zinc-400 hover:text-white'
            }`}
          >
            ☰ Lista
          </button>
        </div>
      </div>

      {/* ── Vista Semana ──────────────────────────────────────────────────── */}
      {view === 'semana' && (
        <div className="space-y-3">
          {/* Navegación de semana */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setWeekStart(w => addDays(w, -7))}
              className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 rounded-lg text-xs transition-colors"
            >
              ← Anterior
            </button>
            <button
              onClick={() => setWeekStart(getMonday(new Date()))}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                isCurrentWeek
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
              }`}
            >
              Hoy
            </button>
            <button
              onClick={() => setWeekStart(w => addDays(w, 7))}
              className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 rounded-lg text-xs transition-colors"
            >
              Siguiente →
            </button>
            <span className="text-sm text-zinc-400 font-medium ml-1">
              {weekDays[0].getDate()} – {weekDays[6].getDate()} de{' '}
              {MESES_SHORT[weekDays[0].getMonth()]} {weekDays[0].getFullYear()}
            </span>
            <span className="text-xs text-zinc-600">
              ({visitasFiltradas.filter(v =>
                weekDays.some(d => dateKey(d) === v.fecha_visita)
              ).length} visitas esta semana)
            </span>
          </div>

          {/* Grid semana */}
          <div className="grid grid-cols-7 gap-1.5">
            {weekDays.map((day, i) => {
              const key        = dateKey(day)
              const dayVisitas = (visitasPorDia.get(key) ?? []).sort((a, b) =>
                (a.hora_inicio ?? '25:00').localeCompare(b.hora_inicio ?? '25:00')
              )
              const isToday = key === todayKey

              return (
                <div
                  key={key}
                  className={`rounded-xl border ${
                    isToday
                      ? 'border-amber-500/40 bg-amber-500/5'
                      : 'border-zinc-800 bg-zinc-950'
                  } p-2 min-h-[180px]`}
                >
                  {/* Encabezado del día */}
                  <div className="mb-2 pb-1.5 border-b border-zinc-800/80">
                    <p className={`text-[10px] font-bold uppercase tracking-widest ${
                      isToday ? 'text-amber-400' : 'text-zinc-600'
                    }`}>
                      {DIAS_SHORT[i]}
                    </p>
                    <p className={`text-2xl font-black leading-none mt-0.5 ${
                      isToday ? 'text-amber-400' : 'text-white'
                    }`}>
                      {day.getDate()}
                    </p>
                    {dayVisitas.length > 0 && (
                      <p className="text-[10px] text-zinc-500 mt-0.5">
                        {dayVisitas.length} visita{dayVisitas.length > 1 ? 's' : ''}
                      </p>
                    )}
                  </div>

                  {/* Tarjetas de visitas */}
                  <div className="space-y-1.5">
                    {dayVisitas.map(v => {
                      const c   = techColor(v.tecnico)
                      const est = estadoActual(v)
                      return (
                        <div
                          key={v.id}
                          className={`border-l-[3px] ${c.border} bg-zinc-900 rounded-r-lg p-1.5`}
                        >
                          {/* Hora */}
                          {v.hora_inicio && (
                            <p className="text-[10px] text-zinc-400 font-mono leading-none">
                              {fmtHora(v.hora_inicio)}
                              {v.hora_fin ? `–${fmtHora(v.hora_fin)}` : ''}
                            </p>
                          )}
                          {/* Cliente */}
                          <p className="text-[11px] font-semibold text-white leading-tight mt-0.5 truncate">
                            {v.cliente_nombre ?? '—'}
                          </p>
                          {/* Proyecto */}
                          {v.proyecto_nombre && (
                            <p className="text-[10px] text-zinc-500 truncate leading-tight">
                              {v.proyecto_nombre}
                            </p>
                          )}
                          {/* Tipo */}
                          <p className="text-[10px] text-zinc-600 mt-0.5">{v.tipo_visita}</p>
                          {/* Técnico badge */}
                          <span className={`inline-block mt-1 text-[9px] px-1.5 py-0.5 rounded font-semibold ${c.badge}`}>
                            🔧 {v.tecnico.split(' ')[0]}
                          </span>
                          {/* Estado inline */}
                          <select
                            value={est}
                            onChange={e => changeEstado(v.id, e.target.value)}
                            disabled={pending}
                            title="Cambiar estado"
                            className={`mt-1 block w-full text-[9px] px-1 py-0.5 rounded border cursor-pointer bg-transparent focus:outline-none ${
                              ESTADO_VISITA_COLORS[est] ?? 'border-zinc-700 text-zinc-400'
                            }`}
                          >
                            {ESTADOS_VISITA.map(s => (
                              <option key={s} value={s} className="bg-zinc-900 text-white text-xs">
                                {s}
                              </option>
                            ))}
                          </select>
                        </div>
                      )
                    })}

                    {dayVisitas.length === 0 && (
                      <p className="text-[10px] text-zinc-800 text-center py-4">–</p>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ── Vista Lista ───────────────────────────────────────────────────── */}
      {view === 'lista' && (
        <ListaVisitas
          visitas={visitasFiltradas}
          estadoActual={estadoActual}
          techColor={techColor}
          onChangeEstado={changeEstado}
          pending={pending}
        />
      )}
    </div>
  )
}

// ─── Sub-componente Lista ─────────────────────────────────────────────────────

function ListaVisitas({
  visitas,
  estadoActual,
  techColor,
  onChangeEstado,
  pending,
}: {
  visitas:         VisitaRow[]
  estadoActual:    (v: VisitaRow) => string
  techColor:       (t: string) => typeof TECH_PALETTE[0]
  onChangeEstado:  (id: string, estado: string) => void
  pending:         boolean
}) {
  // Agrupar por fecha y ordenar
  const grouped = useMemo(() => {
    const sorted = [...visitas].sort((a, b) => {
      const d = a.fecha_visita.localeCompare(b.fecha_visita)
      if (d !== 0) return d
      return (a.hora_inicio ?? '25:00').localeCompare(b.hora_inicio ?? '25:00')
    })
    const map = new Map<string, VisitaRow[]>()
    for (const v of sorted) {
      if (!map.has(v.fecha_visita)) map.set(v.fecha_visita, [])
      map.get(v.fecha_visita)!.push(v)
    }
    return [...map.entries()]
  }, [visitas])

  const todayKey = dateKey(new Date())

  if (visitas.length === 0) {
    return (
      <div className="text-center py-20 text-zinc-600 text-sm">
        No hay visitas que coincidan con los filtros aplicados.
      </div>
    )
  }

  return (
    <div className="space-y-8">
      {grouped.map(([fecha, dayVisitas]) => (
        <div key={fecha}>
          {/* Encabezado de fecha */}
          <div className="flex items-center gap-3 mb-3">
            <div className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
              fecha === todayKey
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                : 'bg-zinc-900 text-zinc-300 border-zinc-700'
            }`}>
              {fmtFechaLarga(fecha)}
            </div>
            <div className="flex-1 h-px bg-zinc-800" />
            <span className="text-xs text-zinc-600 shrink-0">
              {dayVisitas.length} visita{dayVisitas.length > 1 ? 's' : ''}
            </span>
          </div>

          {/* Tarjetas del día */}
          <div className="space-y-2">
            {dayVisitas.map(v => {
              const c   = techColor(v.tecnico)
              const est = estadoActual(v)
              return (
                <div
                  key={v.id}
                  className={`border-l-4 ${c.border} bg-zinc-950 border border-zinc-800 rounded-r-xl p-4 flex gap-4 items-start`}
                >
                  {/* Hora */}
                  <div className="shrink-0 w-16 text-center pt-0.5">
                    {v.hora_inicio ? (
                      <>
                        <p className="text-base font-black text-white font-mono">{fmtHora(v.hora_inicio)}</p>
                        {v.hora_fin && (
                          <p className="text-[10px] text-zinc-500 font-mono">{fmtHora(v.hora_fin)}</p>
                        )}
                      </>
                    ) : (
                      <p className="text-[10px] text-zinc-700 italic">S/H</p>
                    )}
                  </div>

                  {/* Info principal */}
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span className="text-xs font-mono text-zinc-500">{v.numero_visita}</span>
                      <span className={`text-xs px-2 py-0.5 rounded border ${
                        ESTADO_VISITA_COLORS[est] ?? 'bg-zinc-800 text-zinc-400 border-zinc-700'
                      }`}>
                        {est}
                      </span>
                      <span className="text-xs px-2 py-0.5 bg-zinc-900 text-zinc-400 rounded border border-zinc-800">
                        {v.tipo_visita}
                      </span>
                    </div>
                    <p className="font-semibold text-white text-sm">
                      {v.cliente_nombre ?? <span className="text-zinc-600 italic">Sin cliente</span>}
                    </p>
                    {v.proyecto_nombre && (
                      <p className="text-xs text-zinc-400">{v.proyecto_nombre}</p>
                    )}
                    {v.descripcion && (
                      <p className="text-xs text-zinc-500 mt-1 line-clamp-2">{v.descripcion}</p>
                    )}
                    <p className="text-xs text-zinc-700 mt-1">
                      📍 {[v.direccion, v.ciudad].filter(Boolean).join(', ') || '—'}
                    </p>
                  </div>

                  {/* Técnico + acciones */}
                  <div className="shrink-0 flex flex-col items-end gap-2 min-w-[140px]">
                    <span className={`text-xs px-2.5 py-1 rounded-lg font-semibold ${c.badge}`}>
                      🔧 {v.tecnico}
                    </span>
                    <p className="text-[11px] text-zinc-600">
                      Solicitó: {v.comercial_solicita}
                    </p>
                    <select
                      value={est}
                      onChange={e => onChangeEstado(v.id, e.target.value)}
                      disabled={pending}
                      className="text-xs bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1 text-zinc-300 cursor-pointer focus:outline-none hover:border-zinc-500 transition-colors"
                    >
                      {ESTADOS_VISITA.map(s => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
