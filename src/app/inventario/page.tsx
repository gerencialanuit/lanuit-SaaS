import { supabase } from '@/lib/supabase'
import InventarioTabs from '@/components/InventarioTabs'

export const revalidate = 30

export default async function InventarioPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const { tab } = await searchParams

  const [
    { data: inv },
    { data: porUbicacion },
    { data: movs },
    { data: reservas },
    { data: pedidos },
  ] = await Promise.all([
    supabase.from('inventario_resumen').select('*').order('referencia'),
    supabase.from('inventario_ubicaciones').select('*').order('referencia'),
    supabase.from('movimientos').select('tipo_movimiento, cantidad, fecha').order('fecha', { ascending: false }).limit(100),
    supabase.from('reservas').select('estado').eq('estado', 'ACTIVA'),
    supabase.from('pedidos').select('estado'),
  ])

  const reservasActivas    = reservas?.length ?? 0
  const pedidosPendientes  = (pedidos ?? []).filter((p: any) => p.estado === 'Pendiente').length

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Inventario</h1>
        <p className="text-zinc-400 text-sm mt-0.5">Stock, ubicaciones y reportes operativos en tiempo real</p>
      </div>

      <InventarioTabs
        inv={inv ?? []}
        porUbicacion={porUbicacion ?? []}
        movs={movs ?? []}
        reservasActivas={reservasActivas}
        pedidosPendientes={pedidosPendientes}
        tabInicial={tab ?? 'resumen'}
      />
    </div>
  )
}
