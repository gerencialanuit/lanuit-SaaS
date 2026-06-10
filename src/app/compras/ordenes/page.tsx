import { supabase } from '@/lib/supabase'
import OrdenesCompraTabla from '@/components/OrdenesCompraTabla'
import type { OC } from '@/types/ordenes-compra'

export const revalidate = 30

export default async function OrdenesCompraPage() {
  // 1. Fetch OCs no canceladas con resumen de líneas
  const { data: ocesRaw, error } = await supabase
    .from('ordenes_compra')
    .select('id, numero_oc, proveedor, estado, total_estimado, moneda, fecha_estimada_entrega')
    .not('estado', 'eq', 'Cancelada')
    .order('fecha_estimada_entrega', { ascending: true })

  if (error) {
    console.error('Error fetching OCs:', error)
    return (
      <div className="text-center py-16">
        <p className="text-red-400">Error al cargar órdenes de compra</p>
      </div>
    )
  }

  // 2. Enriquecer con datos de líneas
  const ordenes: OC[] = await Promise.all(
    (ocesRaw ?? []).map(async (oc: any) => {
      // Fetch líneas para calcular totales
      const { data: lineas } = await supabase
        .from('ordenes_compra_detalle')
        .select('cantidad_solicitada, cantidad_recibida, fsm_numeros')
        .eq('orden_compra_id', oc.id)

      const cant_solicitada_total = (lineas ?? []).reduce((s: number, l: any) => s + Number(l.cantidad_solicitada), 0)
      const cant_recibida_total   = (lineas ?? []).reduce((s: number, l: any) => s + Number(l.cantidad_recibida), 0)
      const fsm_numeros = [...new Set((lineas ?? []).flatMap((l: any) => l.fsm_numeros ?? []))] as string[]

      return {
        id: oc.id,
        numero_oc: oc.numero_oc,
        proveedor: oc.proveedor,
        estado: oc.estado,
        total_estimado: oc.total_estimado,
        moneda: oc.moneda,
        fecha_estimada_entrega: oc.fecha_estimada_entrega,
        fecha_creacion: (() => {
          const m = (oc.numero_oc as string).match(/(\d{8})/)
          if (!m) return null
          const d = m[1]
          return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`
        })(),
        total_lineas: (lineas ?? []).length,
        cant_solicitada_total,
        cant_recibida_total,
        fsm_numeros,
      }
    })
  )

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Órdenes de Compra</h1>
          <p className="text-zinc-400 text-sm mt-0.5">
            Seguimiento y trazabilidad de órdenes desde creación hasta recepción
          </p>
        </div>
        <a href="/compras/nueva-oc"
          className="shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm transition-colors">
          + Nueva OC
        </a>
      </div>
      <OrdenesCompraTabla ordenes={ordenes} />
    </div>
  )
}
