import { supabase } from '@/lib/supabase'
import FacturaForm from '@/components/FacturaForm'
export const revalidate = 0

export default async function NuevaFacturaPage() {
  // FSMs facturables: todo lo que no sea Cancelado o Pendiente sin actividad
  // Incluye 'En proceso' porque puede tener despachos ya enviados
  // NO filtramos por factura_id aquí (la columna puede no existir aún en pedidos)
  const { data: pedidosRaw } = await supabase
    .from('pedidos')
    .select('id, numero_fsm, nombre_proyecto, cotizacion_id, comercial_solicita, estado')
    .in('estado', ['En proceso', 'Completado', 'Entregada'])
    .order('created_at', { ascending: false })

  // Excluir FSMs ya facturados consultando la tabla facturas (no depende de pedidos.factura_id)
  const { data: yaFacturados } = await supabase
    .from('facturas')
    .select('pedido_id')
    .not('pedido_id', 'is', null)
  const pedidosFacturadosIds = new Set((yaFacturados ?? []).map((f: any) => f.pedido_id as string))

  const pedidos = (pedidosRaw ?? []).filter(p => !pedidosFacturadosIds.has(p.id))

  // Obtener info de cliente y descuento desde las cotizaciones vinculadas
  const cotIds = [...new Set(pedidos.map(p => p.cotizacion_id).filter((id): id is string => !!id))]
  let cotMap: Record<string, { cliente_id: string; descuento_pct: number; numero_cotizacion: string }> = {}
  if (cotIds.length > 0) {
    const { data: cots } = await supabase
      .from('cotizaciones')
      .select('id, cliente_id, descuento_pct, numero_cotizacion')
      .in('id', cotIds)
    ;(cots ?? []).forEach(c => {
      cotMap[c.id] = { cliente_id: c.cliente_id, descuento_pct: c.descuento_pct ?? 0, numero_cotizacion: c.numero_cotizacion }
    })
  }

  // Obtener nombres de clientes
  const clienteIds = [...new Set(
    Object.values(cotMap).map(c => c.cliente_id).filter((id): id is string => !!id)
  )]
  let clienteMap: Record<string, { nombre: string; nit: string }> = {}
  if (clienteIds.length > 0) {
    const { data: terceros } = await supabase.from('terceros').select('id, nombre, nit').in('id', clienteIds)
    ;(terceros ?? []).forEach(t => { clienteMap[t.id] = { nombre: t.nombre, nit: t.nit ?? '' } })
  }

  // Todos los clientes para factura manual
  const { data: todosClientes } = await supabase
    .from('terceros')
    .select('id, nombre, nit')
    .eq('tipo', 'Cliente')
    .order('nombre')

  // TRM actual (fallback si falla /api/trm)
  const { data: trmData } = await supabase
    .from('parametros_sistema')
    .select('valor')
    .eq('clave', 'trm_actual')
    .single()
  const trmActual = parseFloat(trmData?.valor ?? '4200')

  // Enriquecer FSMs con info del cliente
  const fsms = pedidos.map(p => {
    const cot = p.cotizacion_id ? cotMap[p.cotizacion_id] : null
    const clienteId = cot?.cliente_id ?? ''
    const cliente = clienteId ? clienteMap[clienteId] : null
    return {
      id:                p.id,
      numero_fsm:        p.numero_fsm,
      nombre_proyecto:   p.nombre_proyecto,
      cotizacion_id:     p.cotizacion_id ?? null,
      numero_cotizacion: cot?.numero_cotizacion ?? null,
      cliente_id:        clienteId,
      cliente_nombre:    cliente?.nombre ?? 'Sin cliente',
      cliente_nit:       cliente?.nit ?? '',
      comercial_solicita: p.comercial_solicita ?? '',
      descuento_pct:     cot?.descuento_pct ?? 0,
      estado:            p.estado,
    }
  })

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Nueva Factura</h1>
        <p className="text-zinc-500 text-sm mt-0.5">Genera un documento de cobro desde una FSM o manualmente</p>
      </div>
      <FacturaForm
        fsms={fsms}
        todosClientes={todosClientes ?? []}
        trmActual={trmActual}
      />
    </div>
  )
}
