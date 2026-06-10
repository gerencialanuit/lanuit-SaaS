import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import VisitaForm from '@/components/VisitaForm'

export const revalidate = 30

export default async function NuevaVisitaPage() {
  const [
    { data: terceros },
    { data: proyectos },
    { data: cotizaciones },
  ] = await Promise.all([
    supabase
      .from('terceros')
      .select('id, nombre, comercial')
      .eq('activo', true)
      .order('nombre'),
    supabase
      .from('proyectos')
      .select('id, nombre, cliente_id')
      .eq('activo', true)
      .order('nombre'),
    supabase
      .from('cotizaciones')
      .select('id, numero_cotizacion, nombre_proyecto, cliente_id, estado')
      .in('estado', ['Borrador', 'Enviada', 'Aprobada'])
      .order('numero_cotizacion', { ascending: false }),
  ])

  return (
    <div className="p-6 max-w-3xl">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-zinc-500 mb-6">
        <Link href="/ventas/visitas" className="hover:text-amber-400 transition-colors">
          Visitas Técnicas
        </Link>
        <span>/</span>
        <span className="text-zinc-300">Nueva Visita</span>
      </div>

      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white tracking-tight">Nueva Visita Técnica</h1>
        <p className="text-sm text-zinc-400 mt-0.5">
          Programa una instalación o servicio técnico para un cliente
        </p>
      </div>

      <VisitaForm
        terceros={terceros ?? []}
        proyectos={proyectos ?? []}
        cotizaciones={cotizaciones ?? []}
      />
    </div>
  )
}
