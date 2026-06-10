import { supabase } from '@/lib/supabase'
import UbicacionesCliente from '@/components/UbicacionesCliente'
export const revalidate = 30

export default async function UbicacionesPage() {
  const { data: ubicaciones } = await supabase
    .from('ubicaciones')
    .select('*')
    .order('codigo')
  return <UbicacionesCliente ubicaciones={ubicaciones ?? []} />
}
