import { supabase } from '@/lib/supabase'
import PostVentasPanel from '@/components/PostVentasPanel'

export const revalidate = 0

export default async function PostVentasPage() {
  // ── Visitas técnicas ────────────────────────────────────────────────────────
  const [
    { data: visitas },
    { data: terceros },
    { data: proyectos },
    { data: garantias },
  ] = await Promise.all([
    supabase
      .from('visitas_tecnicas')
      .select('*')
      .order('fecha_visita', { ascending: true })
      .order('hora_inicio',  { ascending: true, nullsFirst: false }),
    supabase.from('terceros').select('id, nombre'),
    supabase.from('proyectos').select('id, nombre'),
    supabase
      .from('garantias')
      .select('*, cliente:terceros(id, nombre)')
      .order('created_at', { ascending: false }),
  ])

  const tercerosMap  = new Map((terceros  ?? []).map(t => [t.id as string, t.nombre as string]))
  const proyectosMap = new Map((proyectos ?? []).map(p => [p.id as string, p.nombre as string]))

  type RawVisita = {
    id: string; numero_visita: string; fecha_visita: string
    hora_inicio: string | null; hora_fin: string | null
    cliente_id: string | null; proyecto_id: string | null
    tecnico: string; tipo_visita: string; estado: string
    direccion: string | null; ciudad: string | null
    descripcion: string | null; comercial_solicita: string
  }

  const visitasEnriquecidas = ((visitas ?? []) as RawVisita[]).map(v => ({
    ...v,
    cliente_nombre:  v.cliente_id  ? (tercerosMap.get(v.cliente_id)   ?? null) : null,
    proyecto_nombre: v.proyecto_id ? (proyectosMap.get(v.proyecto_id) ?? null) : null,
  }))

  return (
    <PostVentasPanel
      visitas={visitasEnriquecidas}
      garantias={garantias ?? []}
      terceros={(terceros ?? []) as { id: string; nombre: string }[]}
    />
  )
}
