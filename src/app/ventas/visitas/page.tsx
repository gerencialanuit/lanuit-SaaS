import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import VisitasCalendario from '@/components/VisitasCalendario'

export const revalidate = 30

export default async function VisitasPage() {
  // Traer todas las visitas técnicas
  const { data: visitas } = await supabase
    .from('visitas_tecnicas')
    .select('*')
    .order('fecha_visita', { ascending: true })
    .order('hora_inicio',  { ascending: true, nullsFirst: false })

  // Traer catálogos para enriquecer nombres (join manual — evita problemas de FK)
  const [{ data: terceros }, { data: proyectos }] = await Promise.all([
    supabase.from('terceros').select('id, nombre'),
    supabase.from('proyectos').select('id, nombre'),
  ])

  const tercerosMap  = new Map((terceros  ?? []).map(t => [t.id as string, t.nombre as string]))
  const proyectosMap = new Map((proyectos ?? []).map(p => [p.id as string, p.nombre as string]))

  type RawVisita = {
    id: string
    numero_visita: string
    fecha_visita: string
    hora_inicio: string | null
    hora_fin: string | null
    cliente_id: string | null
    proyecto_id: string | null
    tecnico: string
    tipo_visita: string
    estado: string
    direccion: string | null
    ciudad: string | null
    descripcion: string | null
    comercial_solicita: string
  }

  const visitasEnriquecidas = ((visitas ?? []) as RawVisita[]).map(v => ({
    ...v,
    cliente_nombre:  v.cliente_id  ? (tercerosMap.get(v.cliente_id)   ?? null) : null,
    proyecto_nombre: v.proyecto_id ? (proyectosMap.get(v.proyecto_id) ?? null) : null,
  }))

  // Stats rápidas para el header
  const total     = visitasEnriquecidas.length
  const hoy       = new Date()
  const hoyKey    = `${hoy.getFullYear()}-${String(hoy.getMonth()+1).padStart(2,'0')}-${String(hoy.getDate()).padStart(2,'0')}`
  const visitasHoy = visitasEnriquecidas.filter(v => v.fecha_visita === hoyKey).length

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Visitas Técnicas</h1>
          <p className="text-sm text-zinc-400 mt-0.5">
            Programación de instalaciones y servicios por técnico
          </p>
        </div>
        <Link
          href="/ventas/visitas/nueva"
          className="shrink-0 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black font-semibold rounded-lg text-sm transition-colors"
        >
          + Nueva Visita
        </Link>
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
          <p className="text-xs text-zinc-500 uppercase tracking-wide">Total visitas</p>
          <p className="text-3xl font-black text-white mt-1">{total}</p>
        </div>
        <div className="bg-zinc-950 border border-amber-500/20 rounded-xl p-4">
          <p className="text-xs text-amber-400/70 uppercase tracking-wide">Hoy</p>
          <p className="text-3xl font-black text-amber-400 mt-1">{visitasHoy}</p>
        </div>
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
          <p className="text-xs text-zinc-500 uppercase tracking-wide">Programadas</p>
          <p className="text-3xl font-black text-blue-400 mt-1">
            {visitasEnriquecidas.filter(v => v.estado === 'Programada').length}
          </p>
        </div>
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
          <p className="text-xs text-zinc-500 uppercase tracking-wide">Completadas</p>
          <p className="text-3xl font-black text-green-400 mt-1">
            {visitasEnriquecidas.filter(v => v.estado === 'Completada').length}
          </p>
        </div>
      </div>

      {/* Calendario interactivo */}
      <VisitasCalendario visitas={visitasEnriquecidas} />
    </div>
  )
}
