import { supabase } from '@/lib/supabase'
import { NextResponse } from 'next/server'

export const revalidate = 0

export async function GET() {
  const [prereservas, financiera, fsm] = await Promise.all([
    supabase
      .from('prereservas_cotizacion')
      .select('id', { count: 'exact', head: true })
      .eq('estado', 'ACTIVA'),
    supabase
      .from('cotizaciones')
      .select('id', { count: 'exact', head: true })
      .eq('estado', 'Por Aprobar Financiera'),
    supabase
      .from('pedidos')
      .select('id', { count: 'exact', head: true })
      .eq('estado_abastecimiento', 'Pendiente Aprobación'),
  ])

  return NextResponse.json({
    prereservas: prereservas.count ?? 0,
    financiera:  financiera.count  ?? 0,
    fsm:         fsm.count         ?? 0,
  })
}
