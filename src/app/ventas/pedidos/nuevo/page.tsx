import { supabase } from '@/lib/supabase'
import PedidoForm from '@/components/PedidoForm'
import Link from 'next/link'
export const revalidate = 30

export default async function NuevoPedidoPage({
  searchParams,
}: {
  searchParams: Promise<{ cotizacion_id?: string }>
}) {
  const { cotizacion_id } = await searchParams

  // Solo cotizaciones aprobadas para vincular al FSM
  const { data: cotizaciones } = await supabase
    .from('cotizaciones')
    .select('id, numero_cotizacion, nombre_proyecto, estado, comercial_solicita, fecha_entrega_estimada, cliente:terceros(nombre)')
    .eq('estado', 'Aprobada')
    .order('created_at', { ascending: false })

  return (
    <div className="space-y-4 max-w-6xl">
      <div className="flex items-center gap-3">
        <Link href="/ventas" className="text-zinc-500 hover:text-white text-sm transition-colors">
          ← Ventas
        </Link>
        <span className="text-zinc-700">/</span>
        <span className="text-white text-sm">Nuevo FSM</span>
      </div>
      <div>
        <h1 className="text-2xl font-bold text-white">Nuevo Formato de Solicitud de Material</h1>
        <p className="text-zinc-400 text-sm">El número FSM se genera automáticamente al guardar</p>
      </div>
      <PedidoForm
        cotizaciones={(cotizaciones ?? []).map(c => ({
          ...c,
          cliente: Array.isArray(c.cliente) ? (c.cliente[0] ?? null) : c.cliente,
        }))}
        defaultCotizacionId={cotizacion_id ?? ''}
      />
    </div>
  )
}
