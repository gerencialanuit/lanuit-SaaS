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
  const [y, m, d] = iso.split('T')[0].split('-')
  return `${d}/${m}/${y}`
}

function fmtFechaLarga(iso: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' })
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

  // 2. Líneas (orden de inserción = orden original del despacho)
  const { data: lineas } = await supabase
    .from('despachos_detalle')
    .select('referencia, descripcion, cantidad_despachada, ubicacion_origen')
    .eq('despacho_id', id)
    .order('created_at', { ascending: true })

  // 3. FSM — datos que el comercial diligencia en la solicitud
  const { data: pedido } = await supabase
    .from('pedidos')
    .select('numero_fsm, nombre_proyecto, cotizacion_id, comercial_solicita, persona_recibe, ciudad_entrega, numero_celular, observaciones_entrega, fecha_planeada_entrega')
    .eq('id', despacho.pedido_id)
    .single()

  // Cliente desde cotización → tercero (nombre legal y NIT)
  let clienteNombre = '—'
  let clienteNIT    = '—'

  if (pedido?.cotizacion_id) {
    const { data: cot } = await supabase
      .from('cotizaciones')
      .select('cliente:terceros(nombre, identificacion, tipo_identificacion)')
      .eq('id', pedido.cotizacion_id)
      .single()

    if (cot) {
      const c = (cot as any).cliente
      clienteNombre = c?.nombre ?? '—'
      clienteNIT    = c?.tipo_identificacion && c?.identificacion
        ? `${c.tipo_identificacion}: ${c.identificacion}`
        : '—'
    }
  }

  // Datos de entrega desde el FSM (diligenciados por el comercial)
  const personaRecibe    = pedido?.persona_recibe       ?? '—'
  const ciudadEntrega    = pedido?.ciudad_entrega        ?? '—'
  const celularContacto  = pedido?.numero_celular        ?? null
  const obsEntregaFSM    = pedido?.observaciones_entrega ?? null
  const comercial        = pedido?.comercial_solicita    ?? '—'

  // 4. Empresa
  const { data: empresa } = await supabase
    .from('empresa_config')
    .select('razon_social, nombre_comercial, mostrar_nombre_comercial, identificacion, tipo_identificacion, digito_verificacion, direccion, ciudad, telefono1, correo_contacto, logo_url')
    .eq('id', 'principal')
    .maybeSingle()

  const nombreEmpresa = empresa
    ? (empresa.mostrar_nombre_comercial && empresa.nombre_comercial ? empresa.nombre_comercial : empresa.razon_social)
    : 'La Nuit'

  const nitEmpresa = empresa
    ? `${empresa.tipo_identificacion ?? 'NIT'}: ${empresa.identificacion ?? ''}${empresa.digito_verificacion ? '-' + empresa.digito_verificacion : ''}`
    : '—'

  // 5. Tipo despacho y labels de transporte
  const esInterno = despacho.tipo_despacho === 'Interno'
  const labelResponsable = esInterno ? 'Conductor' : 'Operador Logístico'

  // Filas de la tabla de ítems
  const filas = (lineas ?? []).map((l: any, idx: number) => `
    <tr style="border-bottom:1px solid #eee;${idx % 2 === 1 ? 'background:#fafafa;' : ''}">
      <td style="padding:7px 8px;text-align:center;color:#aaa;font-size:8pt;">${idx + 1}</td>
      <td style="padding:7px 8px;font-family:monospace;font-weight:700;color:#C9A84C;font-size:8.5pt;">${esc(l.referencia)}</td>
      <td style="padding:7px 8px;color:#333;font-size:8.5pt;">${esc(l.descripcion)}</td>
      <td style="padding:7px 8px;text-align:center;font-size:8pt;color:#666;">${esc(l.ubicacion_origen)}</td>
      <td style="padding:7px 8px;text-align:center;font-weight:700;font-size:9.5pt;color:#111;">${l.cantidad_despachada}</td>
    </tr>`
  ).join('')

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8"/>
  <title>Remisión — ${esc(despacho.numero_despacho)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, sans-serif; background: #fff; color: #111; font-size: 9pt; }
    @page { size: letter portrait; margin: 14mm 18mm; }
    @media print { .no-print { display: none !important; } }
  </style>
</head>
<body>

<!-- Botón imprimir -->
<div class="no-print" style="position:fixed;top:16px;right:16px;display:flex;gap:8px;z-index:100;">
  <button onclick="window.print()"
    style="padding:8px 18px;background:#C9A84C;color:#000;border:none;border-radius:8px;font-size:13px;font-weight:700;cursor:pointer;">
    🖨️ Imprimir / PDF
  </button>
  <button onclick="window.close()"
    style="padding:8px 14px;background:#222;color:#ccc;border:1px solid #444;border-radius:8px;font-size:13px;cursor:pointer;">
    ✕ Cerrar
  </button>
</div>

<div style="max-width:720px;margin:0 auto;padding:24px 0;">

  <!-- ── Header empresa ─────────────────────────────────────────── -->
  <div style="display:flex;align-items:flex-start;justify-content:space-between;border-bottom:3px solid #C9A84C;padding-bottom:14px;margin-bottom:18px;">
    <div>
      <img src="${LOGO}" alt="${esc(nombreEmpresa)}" style="height:50px;width:auto;display:block;margin-bottom:6px;" />
      <div style="font-size:8pt;color:#555;line-height:1.7;">
        <div style="font-weight:700;color:#111;">${esc(nombreEmpresa)}</div>
        <div>${esc(nitEmpresa)}</div>
        <div>${esc(empresa?.direccion)}, ${esc(empresa?.ciudad)}</div>
        ${empresa?.telefono1 ? `<div>Tel: ${esc(empresa.telefono1)}</div>` : ''}
        ${empresa?.correo_contacto ? `<div>${esc(empresa.correo_contacto)}</div>` : ''}
      </div>
    </div>
    <div style="text-align:right;">
      <div style="font-size:7.5pt;color:#888;text-transform:uppercase;letter-spacing:1px;margin-bottom:4px;">Remisión de Mercancía</div>
      <div style="font-size:16pt;font-weight:700;font-family:monospace;color:#111;">${esc(despacho.numero_despacho)}</div>
      <div style="margin-top:6px;display:inline-block;background:#${despacho.estado === 'Entregado' ? '16a34a' : despacho.estado === 'Despachado' ? '2563eb' : 'f59e0b'}22;
        border:1px solid #${despacho.estado === 'Entregado' ? '16a34a' : despacho.estado === 'Despachado' ? '2563eb' : 'f59e0b'}55;
        color:#${despacho.estado === 'Entregado' ? '15803d' : despacho.estado === 'Despachado' ? '1d4ed8' : 'd97706'};
        padding:3px 10px;border-radius:20px;font-size:8.5pt;font-weight:700;">
        ${esc(despacho.estado)}
      </div>
    </div>
  </div>

  <!-- ── Info cliente y proyecto ──────────────────────────────────── -->
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:16px;">

    <!-- Bloque cliente / destinatario (datos del comercial en el FSM) -->
    <div style="background:#f8f8f8;border:1px solid #eee;border-radius:8px;padding:12px 14px;">
      <div style="font-size:7pt;color:#C9A84C;text-transform:uppercase;font-weight:700;letter-spacing:0.5px;margin-bottom:8px;">
        Cliente / Destinatario
      </div>
      <!-- Nombre legal y NIT (desde cotización) -->
      <div style="font-size:10pt;font-weight:700;color:#111;margin-bottom:2px;">${esc(clienteNombre)}</div>
      <div style="font-size:8pt;color:#666;margin-bottom:8px;">${esc(clienteNIT)}</div>
      <!-- Datos de entrega diligenciados por el comercial en la FSM -->
      <div style="border-top:1px solid #eee;padding-top:8px;display:grid;grid-template-columns:1fr 1fr;gap:6px;">
        <div>
          <div style="font-size:7pt;color:#888;text-transform:uppercase;letter-spacing:0.3px;">Persona que recibe</div>
          <div style="font-size:8.5pt;font-weight:600;color:#111;">${esc(personaRecibe)}</div>
        </div>
        <div>
          <div style="font-size:7pt;color:#888;text-transform:uppercase;letter-spacing:0.3px;">Ciudad de entrega</div>
          <div style="font-size:8.5pt;font-weight:600;color:#111;">${esc(ciudadEntrega)}</div>
        </div>
        ${celularContacto ? `
        <div style="grid-column:span 2;">
          <div style="font-size:7pt;color:#888;text-transform:uppercase;letter-spacing:0.3px;">Celular / Contacto</div>
          <div style="font-size:8.5pt;font-weight:600;color:#111;">${esc(celularContacto)}</div>
        </div>` : ''}
      </div>
    </div>

    <!-- Bloque FSM y fechas -->
    <div style="background:#f8f8f8;border:1px solid #eee;border-radius:8px;padding:12px 14px;">
      <div style="font-size:7pt;color:#C9A84C;text-transform:uppercase;font-weight:700;letter-spacing:0.5px;margin-bottom:8px;">
        Solicitud / Despacho
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        ${[
          ['FSM',              pedido?.numero_fsm       ?? '—'],
          ['Proyecto',         pedido?.nombre_proyecto  ?? '—'],
          ['Comercial',        comercial],
          ['F. entrega prom.', fmtFecha(pedido?.fecha_planeada_entrega ?? null)],
          ['Fecha despacho',   fmtFecha(despacho.fecha_despacho)],
          ['Confirmado por',   despacho.confirmado_por ?? '—'],
        ].map(([l, v]) => `
          <div>
            <div style="font-size:7pt;color:#888;text-transform:uppercase;letter-spacing:0.3px;">${l}</div>
            <div style="font-size:8.5pt;font-weight:600;color:#111;">${esc(v as string)}</div>
          </div>`).join('')}
      </div>
    </div>
  </div>

  <!-- ── Datos de transporte ──────────────────────────────────────── -->
  <div style="background:#fff8e7;border:1px solid #f5e08a;border-radius:8px;padding:10px 14px;margin-bottom:16px;">
    <div style="font-size:7pt;color:#92400e;text-transform:uppercase;font-weight:700;letter-spacing:0.5px;margin-bottom:8px;">
      ${esc(esInterno ? '🚛 Transporte Propio' : '📦 Operador Logístico')}
    </div>
    <div style="display:grid;grid-template-columns:${esInterno ? '1fr 1fr' : '1fr 1fr 1fr'};gap:12px;">
      <div>
        <div style="font-size:7pt;color:#888;text-transform:uppercase;">${labelResponsable}</div>
        <div style="font-size:9pt;font-weight:700;color:#111;">${esc(despacho.transportador)}</div>
      </div>
      <div>
        <div style="font-size:7pt;color:#888;text-transform:uppercase;">Vehículo / Placa</div>
        <div style="font-size:9pt;font-weight:700;color:#111;">${esc(despacho.vehiculo)}</div>
      </div>
      ${!esInterno ? `
      <div>
        <div style="font-size:7pt;color:#888;text-transform:uppercase;">Nº Guía / Tracking</div>
        <div style="font-size:9pt;font-weight:700;color:#111;">${esc(despacho.numero_guia)}</div>
      </div>` : ''}
    </div>
  </div>

  <!-- ── Tabla de ítems ───────────────────────────────────────────── -->
  <table style="width:100%;border-collapse:collapse;font-size:8.5pt;margin-bottom:18px;border:1px solid #ddd;">
    <thead>
      <tr style="background:#111;color:#C9A84C;">
        <th style="padding:8px;width:30px;text-align:center;font-size:7.5pt;text-transform:uppercase;">#</th>
        <th style="padding:8px;text-align:left;font-size:7.5pt;text-transform:uppercase;letter-spacing:0.4px;">Referencia</th>
        <th style="padding:8px;text-align:left;font-size:7.5pt;text-transform:uppercase;letter-spacing:0.4px;">Descripción</th>
        <th style="padding:8px;width:90px;text-align:center;font-size:7.5pt;text-transform:uppercase;">Ubicación</th>
        <th style="padding:8px;width:52px;text-align:center;font-size:7.5pt;text-transform:uppercase;">Cant.</th>
      </tr>
    </thead>
    <tbody>
      ${filas || `<tr><td colspan="5" style="padding:14px;text-align:center;color:#aaa;">Sin referencias</td></tr>`}
    </tbody>
    <tfoot>
      <tr style="background:#f5f5f5;border-top:2px solid #C9A84C;">
        <td colspan="4" style="padding:8px 10px;font-weight:700;font-size:8.5pt;color:#555;">
          Total ítems: ${(lineas ?? []).length} referencia${(lineas ?? []).length !== 1 ? 's' : ''}
        </td>
        <td style="padding:8px;text-align:center;font-weight:700;font-size:10pt;color:#111;">
          ${(lineas ?? []).reduce((s: number, l: any) => s + Number(l.cantidad_despachada), 0)}
        </td>
      </tr>
    </tfoot>
  </table>

  ${obsEntregaFSM ? `
  <!-- Observaciones de entrega (desde FSM) -->
  <div style="background:#fff8e7;border:1px solid #f5e08a;border-left:3px solid #C9A84C;border-radius:6px;padding:10px 14px;margin-bottom:12px;font-size:8.5pt;color:#444;">
    <div style="font-weight:700;font-size:7.5pt;text-transform:uppercase;color:#92400e;margin-bottom:5px;letter-spacing:0.5px;">Instrucciones de entrega (comercial)</div>
    <div>${esc(obsEntregaFSM)}</div>
  </div>` : ''}
  ${despacho.observaciones ? `
  <!-- Observaciones del despacho (bodega) -->
  <div style="background:#f8f8f8;border:1px solid #eee;border-radius:6px;padding:10px 14px;margin-bottom:12px;font-size:8.5pt;color:#444;">
    <div style="font-weight:700;font-size:7.5pt;text-transform:uppercase;color:#888;margin-bottom:5px;letter-spacing:0.5px;">Observaciones del despacho (bodega)</div>
    <div>${esc(despacho.observaciones)}</div>
  </div>` : ''}

  <!-- ── Firmas ─────────────────────────────────────────────────────── -->
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:12px;">

    <!-- Firma quien despacha -->
    <div style="text-align:center;">
      <div style="border-top:1.5px solid #333;padding-top:8px;margin-top:40px;">
        <div style="font-size:8.5pt;font-weight:700;color:#111;">
          ${esc(despacho.confirmado_por || 'Bodeguero')}
        </div>
        <div style="font-size:7.5pt;color:#666;margin-top:2px;">Despachado por — ${esc(nombreEmpresa)}</div>
        <div style="font-size:7.5pt;color:#888;margin-top:2px;">Fecha: ${fmtFechaLarga(despacho.fecha_despacho)}</div>
      </div>
    </div>

    <!-- Firma quien recibe -->
    <div style="text-align:center;">
      <div style="border-top:1.5px solid #333;padding-top:8px;margin-top:40px;">
        ${despacho.recibido_por
          ? `<div style="font-size:8.5pt;font-weight:700;color:#111;">${esc(despacho.recibido_por)}</div>
             <div style="font-size:7.5pt;color:#666;margin-top:2px;">Recibido por — ${esc(clienteNombre)}</div>
             <div style="font-size:7.5pt;color:#888;margin-top:2px;">Fecha: ${fmtFechaLarga(despacho.fecha_entrega_real)}</div>`
          : `<div style="font-size:8.5pt;font-weight:700;color:#999;">________________________________</div>
             <div style="font-size:7.5pt;color:#555;margin-top:2px;">Nombre, firma y cédula</div>
             ${personaRecibe !== '—' ? `<div style="font-size:7pt;color:#aaa;margin-top:1px;">Destinado a: ${esc(personaRecibe)}</div>` : ''}
             <div style="font-size:7.5pt;color:#888;margin-top:2px;">${esc(clienteNombre)}</div>`
        }
      </div>
    </div>
  </div>

  <!-- ── Footer ─────────────────────────────────────────────────────── -->
  <div style="margin-top:20px;border-top:1px solid #eee;padding-top:10px;text-align:center;font-size:7pt;color:#aaa;line-height:1.8;">
    <div>${esc(nombreEmpresa)} &nbsp;·&nbsp; ${esc(nitEmpresa)}</div>
    <div>${esc(empresa?.direccion ?? '')}, ${esc(empresa?.ciudad ?? '')} &nbsp;·&nbsp; Tel: ${esc(empresa?.telefono1 ?? '')}</div>
    <div style="margin-top:3px;font-style:italic;">Este documento es una remisión de mercancía, no tiene validez fiscal como factura de venta.</div>
  </div>

</div>
</body>
</html>`

  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  })
}
