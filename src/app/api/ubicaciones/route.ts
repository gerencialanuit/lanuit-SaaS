import { supabase } from '@/lib/supabase'
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET() {
  const { data, error } = await supabase
    .from('ubicaciones')
    .select('id, id_ubicacion, codigo, nombre, tipo_ubicacion, ciudad, direccion, es_fisica, permite_stock, activo')
    .order('nombre')

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data ?? [])
}
