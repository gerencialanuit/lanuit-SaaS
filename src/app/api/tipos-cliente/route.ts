import { supabase } from '@/lib/supabase'
import { NextResponse } from 'next/server'
export const dynamic = 'force-dynamic'

export async function GET() {
  const { data, error } = await supabase
    .from('tipos_cliente')
    .select('id, nombre, activo')
    .order('nombre')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data ?? [])
}

export async function POST(req: Request) {
  try {
    const body   = await req.json()
    const nombre = (body.nombre ?? '').trim()
    if (!nombre) return NextResponse.json({ error: 'El nombre es requerido' }, { status: 400 })
    const { data, error } = await supabase
      .from('tipos_cliente')
      .insert({ nombre, activo: body.activo ?? true })
      .select('id, nombre, activo')
      .single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json(data)
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? 'Error interno' }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json()
    const { id, ...campos } = body
    if (!id) return NextResponse.json({ error: 'ID requerido' }, { status: 400 })

    const update: Record<string, any> = {}
    if (campos.nombre !== undefined) {
      const n = (campos.nombre ?? '').trim()
      if (!n) return NextResponse.json({ error: 'El nombre no puede estar vacío' }, { status: 400 })
      update.nombre = n
    }
    if (campos.activo !== undefined) update.activo = campos.activo

    const { data, error } = await supabase
      .from('tipos_cliente')
      .update(update)
      .eq('id', id)
      .select('id, nombre, activo')
      .single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json(data)
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? 'Error interno' }, { status: 500 })
  }
}
