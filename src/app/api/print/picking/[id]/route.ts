import { supabase } from '@/lib/supabase'
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

const LOGO = 'https://tpcrxteodhysjrrdipoy.supabase.co/storage/v1/object/public/Logos%20Nauit/Logo%20Claro%20La%20Nuit.jpg'

function esc(s: string | null | undefined) {
  if (!s) return '—'
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function fmtFecha(iso: string | null) {
  if (!iso) return '—'
  const d = new Date(iso)
  return d.toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' })
}

function fmtHora() {
  return new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  // 1. Despacho
  const { data: despacho, error } = await supabase
    .from('despachos')
    .select('*')
    .eq('id', id)
    .single()

  if (error || !despacho) {
    return NextResponse.json({ error: 'Despacho no encontrado' }, { status: 404 })
  }

  // 2. Líneas ordenadas por ubicación de bodega
  const { data: lineasRaw } = await supabase
    .from('despachos_detalle')
    .select('referencia, descripcion, cantidad_despachada, ubicacion_origen')
    .eq('despacho_id', id)
    .order('ubicacion_origen', { ascending: true, nullsFirst: false })

  // 3. FSM info
  const { data: pedido } = await supabase
    .from('pedidos')
    .select('numero_fsm, nombre_proyecto')
    .eq('id', despacho.pedido_id)
    .single()

  // 4. Empresa
  const { data: empresa } = await supabase
    .from('empresa_config')
    .select('razon_social, nombre_comercial, mostrar_nombre_comercial, identificacion, tipo_identificacion, digito_verificacion, direccion, ciudad, telefono1, logo_url')
    .eq('id', 'principal')
    .maybeSingle()

  const lineas = (lineasRaw ?? [])
  const nombreEmpresa = empresa
    ? (empresa.mostrar_nombre_comercial && empresa.nombre_comercial ? empresa.nombre_comercial : empresa.razon_social)
    : 'La Nuit'

  // Agrupar líneas por ubicación para resaltar cambios
  const grupos: { ubicacion: string; lineas: typeof lineas }[] = []
  let ubActual = ''
  lineas.forEach(l => {
    const ub = l.ubicacion_origen ?? 'Sin ubicación'
    if (ub !== ubActual) {
      grupos.push({ ubicacion: ub, lineas: [] })
      ubActual = ub
    }
    grupos[grupos.length - 1].lineas.push(l)
  })

  let itemNum = 0
  const filasHtml = grupos.map(g => {
    const headerUb = `
      <tr>
        <td colspan="5" style="background:#f0f0f0;padding:5px 10px;font-size:8pt;font-weight:700;color:#555;
          text-transform:uppercase;letter-spacing:0.5px;border-top:2px solid #ddd;">
          📍 ${esc(g.ubicacion)}
        </td>
      </tr>`

    const filasLineas = g.lineas.map(l => {
      itemNum++
      return `
        <tr>
          <td style="padding:9px 10px;text-align:center;border-bottom:1px solid #eee;vertical-align:middle;">
            <div style="width:18px;height:18px;border:2px solid #bbb;border-radius:3px;display:inline-block;"></div>
          </td>
          <td style="padding:9px 10px;text-align:center;color:#aaa;font-size:8pt;border-bottom:1px solid #eee;vertical-align:middle;">
            ${itemNum}
          </td>
          <td style="padding:9px 10px;font-family:monospace;font-weight:700;color:#C9A84C;font-size:9pt;border-bottom:1px solid #eee;vertical-align:middle;">
            ${esc(l.referencia)}
          </td>
          <td style="padding:9px 10px;color:#333;font-size:8.5pt;border-bottom:1px solid #eee;vertical-align:middle;">
            ${esc(l.descripcion)}
          </td>
          <td style="padding:9px 10px;text-align:center;font-weight:700;font-size:10pt;color:#111;border-bottom:1px solid #eee;vertical-align:middle;">
            ${l.cantidad_despachada}
          </td>
        </tr>`
    }).join('')

    return headerUb + filasLineas
  }).join('')

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8"/>
  <title>Picking — ${esc(despacho.numero_despacho)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, sans-serif; background: #fff; color: #111; font-size: 9pt; }
    @page { size: letter portrait; margin: 15mm 18mm; }
    @media print { .no-print { display: none !important; } }
  </style>
</head>
<body>

<!-- Botón imprimir -->
<div class="no-print" style="position:fixed;top:16px;right:16px;display:flex;gap:8px;z-index:100;">
  <button onclick="window.print()"
    style="padding:8px 18px;background:#C9A84C;color:#000;border:none;border-radius:8px;font-size:13px;font-weight:700;cursor:pointer;">
    🖨️ Imprimir
  </button>
  <button onclick="window.close()"
    style="padding:8px 14px;background:#222;color:#ccc;border:1px solid #444;border-radius:8px;font-size:13px;cursor:pointer;">
    ✕ Cerrar
  </button>
</div>

<div style="max-width:720px;margin:0 auto;padding:24px 0;">

  <!-- Header -->
  <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:3px solid #C9A84C;padding-bottom:12px;margin-bottom:18px;">
    <div>
      <img src="${LOGO}" alt="${esc(nombreEmpresa)}" style="height:48px;width:auto;display:block;" />
    </div>
    <div style="text-align:right;">
      <div style="font-size:7pt;color:#888;text-transform:uppercase;letter-spacing:1px;">Lista de Picking</div>
      <div style="font-size:14pt;font-weight:700;font-family:monospace;color:#111;">${esc(despacho.numero_despacho)}</div>
      <div style="font-size:8pt;color:#555;margin-top:2px;">Generado: ${fmtFecha(new Date().toISOString())} ${fmtHora()}</div>
    </div>
  </div>

  <!-- Info despacho -->
  <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-bottom:18px;
    background:#f8f8f8;border:1px solid #eee;border-radius:8px;padding:12px 16px;">
    <div>
      <div style="font-size:7pt;color:#888;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:3px;">FSM</div>
      <div style="font-size:9.5pt;font-weight:700;font-family:monospace;color:#C9A84C;">${esc(pedido?.numero_fsm)}</div>
    </div>
    <div>
      <div style="font-size:7pt;color:#888;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:3px;">Proyecto</div>
      <div style="font-size:9pt;font-weight:600;color:#111;">${esc(pedido?.nombre_proyecto)}</div>
    </div>
    <div>
      <div style="font-size:7pt;color:#888;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:3px;">Referencias</div>
      <div style="font-size:9pt;font-weight:700;color:#111;">${lineas.length} ítem${lineas.length !== 1 ? 's' : ''}</div>
    </div>
  </div>

  <!-- Instrucción -->
  <div style="background:#fffbea;border:1px solid #fde68a;border-radius:6px;padding:8px 12px;margin-bottom:14px;font-size:8pt;color:#92400e;">
    ⚠️ Recoge el material en el orden indicado por ubicación. Marca cada ítem al tomarlo del rack. No dejes ubicaciones incompletas antes de pasar a la siguiente.
  </div>

  <!-- Tabla de picking -->
  <table style="width:100%;border-collapse:collapse;font-size:8.5pt;margin-bottom:20px;
    border:1px solid #ddd;border-radius:6px;overflow:hidden;">
    <thead>
      <tr style="background:#111;color:#C9A84C;">
        <th style="padding:8px;width:42px;text-align:center;font-size:7.5pt;text-transform:uppercase;letter-spacing:0.4px;">✓</th>
        <th style="padding:8px;width:36px;text-align:center;font-size:7.5pt;text-transform:uppercase;">#</th>
        <th style="padding:8px;text-align:left;font-size:7.5pt;text-transform:uppercase;letter-spacing:0.4px;">Referencia</th>
        <th style="padding:8px;text-align:left;font-size:7.5pt;text-transform:uppercase;letter-spacing:0.4px;">Descripción</th>
        <th style="padding:8px;width:64px;text-align:center;font-size:7.5pt;text-transform:uppercase;">Cant.</th>
      </tr>
    </thead>
    <tbody>
      ${filasHtml || `<tr><td colspan="5" style="padding:16px;text-align:center;color:#aaa;">Sin líneas registradas</td></tr>`}
    </tbody>
  </table>

  <!-- Firma bodeguero -->
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:32px;margin-top:8px;">
    <div>
      <div style="font-size:8pt;color:#666;margin-bottom:6px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;">
        Preparado por (Bodeguero)
      </div>
      <div style="border-bottom:1.5px solid #333;height:36px;margin-bottom:4px;"></div>
      <div style="display:flex;justify-content:space-between;font-size:7.5pt;color:#888;">
        <span>Nombre y firma</span>
        <span>C.C. _______________</span>
      </div>
    </div>
    <div>
      <div style="font-size:8pt;color:#666;margin-bottom:6px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;">
        Verificado por (Supervisor)
      </div>
      <div style="border-bottom:1.5px solid #333;height:36px;margin-bottom:4px;"></div>
      <div style="display:flex;justify-content:space-between;font-size:7.5pt;color:#888;">
        <span>Nombre y firma</span>
        <span>Fecha: _______________</span>
      </div>
    </div>
  </div>

  <!-- Observaciones picking -->
  <div style="margin-top:16px;border:1px solid #eee;border-radius:6px;padding:10px 12px;">
    <div style="font-size:7.5pt;color:#888;text-transform:uppercase;font-weight:700;letter-spacing:0.5px;margin-bottom:6px;">
      Observaciones / Novedades
    </div>
    <div style="height:48px;border-bottom:1px dashed #ddd;"></div>
  </div>

  <!-- Footer -->
  <div style="margin-top:18px;border-top:1px solid #eee;padding-top:8px;text-align:center;font-size:7pt;color:#bbb;">
    ${esc(nombreEmpresa)} &nbsp;·&nbsp; ${esc(despacho.numero_despacho)} &nbsp;·&nbsp; Impreso: ${fmtFecha(new Date().toISOString())}
  </div>

</div>
</body>
</html>`

  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  })
}
