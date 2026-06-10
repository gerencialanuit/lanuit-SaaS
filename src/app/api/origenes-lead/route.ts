import { supabase } from '@/lib/supabase'
import { NextResponse } from 'next/server'
export const dynamic = 'force-dynamic'

export async function GET() {
  const { data, error } = await supabase
    .from('origenes_lead')
    .select('id, canal, subcanal, activo, created_at')
    .order('canal')
    .order('subcanal')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data ?? [])
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const canal    = (body.canal    ?? '').trim()
    const subcanal = (body.subcanal ?? '').trim()
    if (!canal)    return NextResponse.json({ error: 'El canal es requerido' },    { status: 400 })
    if (!subcanal) return NextResponse.json({ error: 'El subcanal es requerido' }, { status: 400 })

    const { data, error } = await supabase
      .from('origenes_lead')
      .insert({ canal, subcanal, activo: body.activo ?? true })
      .select('id, canal, subcanal, activo, created_at')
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
    if (campos.canal    !== undefined) update.canal    = (campos.canal    ?? '').trim()
    if (campos.subcanal !== undefined) update.subcanal = (campos.subcanal ?? '').trim()
    if (campos.activo   !== undefined) update.activo   = campos.activo

    if (update.canal    === '') return NextResponse.json({ error: 'Canal no puede estar vacío' },    { status: 400 })
    if (update.subcanal === '') return NextResponse.json({ error: 'Subcanal no puede estar vacío' }, { status: 400 })

    const { data, error } = await supabase
      .from('origenes_lead')
      .update(update)
      .eq('id', id)
      .select('id, canal, subcanal, activo, created_at')
      .single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json(data)
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? 'Error interno' }, { status: 500 })
  }
}
