import { supabase } from '@/lib/supabase'
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET() {
  const { data, error } = await supabase
    .from('terceros')
    .select('id, id_tercero, tipo_tercero, nombre, razon_social, documento, email, telefono, ciudad, direccion, contacto, comercial, activo')
    .order('nombre')

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data ?? [])
}
