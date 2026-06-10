import { supabase } from '@/lib/supabase'
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET() {
  const { data, error } = await supabase
    .from('productos')
    .select('marca')
    .eq('activo', true)
    .not('marca', 'is', null)
    .order('marca')

  if (error) return NextResponse.json([])

  // Devolver marcas únicas y no vacías
  const marcas = [...new Set(
    (data ?? [])
      .map(p => p.marca?.trim())
      .filter(Boolean)
  )].sort()

  return NextResponse.json(marcas)
}
