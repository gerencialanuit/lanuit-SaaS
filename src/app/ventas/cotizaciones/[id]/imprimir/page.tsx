import { supabase } from '@/lib/supabase'
import { notFound } from 'next/navigation'
import PrintButton from '@/components/PrintButton'

export const dynamic = 'force-dynamic'

function fmt(v: number) {
  return '$ ' + v.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
}

function localDate(iso: string | null) {
  if (!iso) return '—'
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

export default async function ImprimirCotizacionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const { data: cot } = await supabase
    .from('cotizaciones')
    .select('*, cliente:terceros(nombre)')
    .eq('id', id)
    .single()

  if (!cot) return notFound()

  const { data: lineasRaw } = await supabase
    .from('cotizaciones_detalle')
    .select('*')
    .eq('cotizacion_id', id)
    .order('lineal', { ascending: true, nullsFirst: false })
    .order('orden')

  const referencias = [...new Set((lineasRaw ?? []).map(l => l.referencia))]
  const { data: prods } = referencias.length > 0
    ? await supabase.from('productos').select('referencia, imagen_url').in('referencia', referencias)
    : { data: [] }

  const imgMap: Record<string, string | null> = Object.fromEntries(
    (prods ?? []).map(p => [p.referencia, p.imagen_url ?? null])
  )
  const lineas = (lineasRaw ?? []).map(l => ({
    ...l,
    imagen_url: imgMap[l.referencia] ?? null,
  }))

  const total = lineas.reduce((sum, l) => {
    const p = l.precio_unitario ?? 0
    const d = l.descuento_pct ?? 0
    return sum + l.cantidad * p * (1 - d / 100)
  }, 0)

  // Agrupar por lineal
  const grupos: Record<string, typeof lineas> = {}
  const sinLineal: typeof lineas = []
  lineas.forEach(l => {
    if (l.lineal) { grupos[l.lineal] = [...(grupos[l.lineal] ?? []), l] }
    else sinLineal.push(l)
  })
  const linealesOrdenados = Object.keys(grupos).sort()
  const todasEnOrden = [...linealesOrdenados.flatMap(k => grupos[k]), ...sinLineal]

  return (
    <>
      {/* Estilos de impresión */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');

        * { box-sizing: border-box; margin: 0; padding: 0; }

        body {
          font-family: 'Inter', Arial, sans-serif;
          background: #fff;
          color: #111;
          font-size: 9pt;
        }

        @page {
          size: letter portrait;
          margin: 15mm 18mm;
        }

        @media print {
          .no-print { display: none !important; }
          body { background: #fff !important; }
          .pagina { page-break-after: always; }
          table { page-break-inside: auto; }
          tr { page-break-inside: avoid; }
        }

        .pagina {
          width: 100%;
          max-width: 720px;
          margin: 0 auto;
          padding: 0;
        }

        /* Header empresa */
        .header-empresa {
          display: flex;
          align-items: center;
          justify-content: space-between;
          border-bottom: 3px solid #C9A84C;
          padding-bottom: 12px;
          margin-bottom: 16px;
        }
        .logo-empresa {
          height: 52px;
          width: auto;
          display: block;
        }
        .cot-numero {
          text-align: right;
        }
        .cot-numero .num {
          font-size: 14pt;
          font-weight: 700;
          color: #111;
          font-family: monospace;
        }

        /* Info cotización */
        .info-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 12px;
          margin-bottom: 16px;
          background: #f8f8f8;
          border-radius: 8px;
          padding: 12px 16px;
          border: 1px solid #eee;
        }
        .info-bloque { }
        .info-label {
          font-size: 7pt;
          color: #888;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          margin-bottom: 2px;
        }
        .info-valor {
          font-size: 9pt;
          font-weight: 600;
          color: #111;
        }

        /* Tabla de líneas */
        .tabla-lineas {
          width: 100%;
          border-collapse: collapse;
          font-size: 8.5pt;
          margin-bottom: 16px;
        }
        .tabla-lineas thead tr {
          background: #111;
          color: #C9A84C;
        }
        .tabla-lineas thead th {
          padding: 7px 8px;
          text-align: left;
          font-weight: 600;
          font-size: 7.5pt;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          border: none;
        }
        .tabla-lineas thead th.right { text-align: right; }
        .tabla-lineas thead th.center { text-align: center; }

        .tabla-lineas tbody tr { border-bottom: 1px solid #eee; }
        .tabla-lineas tbody tr:nth-child(even) { background: #fafafa; }
        .tabla-lineas tbody tr:last-child { border-bottom: 2px solid #C9A84C; }

        .tabla-lineas td {
          padding: 8px 8px;
          vertical-align: middle;
          color: #222;
        }
        .td-right { text-align: right; }
        .td-center { text-align: center; }

        .lineal-badge {
          display: inline-block;
          background: #C9A84C22;
          color: #C9A84C;
          border: 1px solid #C9A84C55;
          padding: 2px 7px;
          border-radius: 4px;
          font-weight: 700;
          font-size: 8pt;
        }
        .ref-text {
          font-family: monospace;
          font-weight: 700;
          color: #C9A84C;
          font-size: 8.5pt;
        }
        .desc-text { color: #333; }
        .marca-text { color: #666; font-size: 7.5pt; }

        .img-cell img {
          width: 80px;
          height: 80px;
          object-fit: cover;
          border-radius: 6px;
          border: 1px solid #ddd;
          display: block;
          margin: 0 auto;
        }
        .img-placeholder {
          width: 80px;
          height: 80px;
          background: #f0f0f0;
          border-radius: 6px;
          border: 1px solid #ddd;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 7pt;
          color: #aaa;
          margin: 0 auto;
        }

        /* Totales */
        .totales-box {
          display: flex;
          justify-content: flex-end;
          margin-bottom: 20px;
        }
        .totales-inner {
          min-width: 260px;
          border: 1px solid #eee;
          border-radius: 8px;
          overflow: hidden;
        }
        .total-fila {
          display: flex;
          justify-content: space-between;
          padding: 6px 14px;
          border-bottom: 1px solid #f0f0f0;
          font-size: 9pt;
        }
        .total-fila:last-child { border-bottom: none; }
        .total-fila.grande {
          background: #111;
          color: #C9A84C;
          font-size: 11pt;
          font-weight: 700;
          padding: 10px 14px;
        }

        /* Observaciones y footer */
        .observaciones-box {
          background: #f8f8f8;
          border: 1px solid #eee;
          border-radius: 8px;
          padding: 10px 14px;
          margin-bottom: 20px;
          font-size: 8.5pt;
          color: #444;
        }
        .observaciones-titulo {
          font-weight: 700;
          font-size: 7.5pt;
          text-transform: uppercase;
          color: #888;
          margin-bottom: 5px;
          letter-spacing: 0.5px;
        }
        .footer-cot {
          border-top: 1px solid #ddd;
          padding-top: 10px;
          text-align: center;
          font-size: 7.5pt;
          color: #aaa;
        }
      `}</style>

      {/* Botón imprimir (no aparece en PDF) */}
      <div className="no-print fixed top-4 right-4 flex gap-2 z-50">
        <PrintButton />
        <a href={`/ventas/cotizaciones/${id}`}
          className="px-4 py-2 bg-zinc-800 text-zinc-300 hover:text-white rounded-lg text-sm border border-zinc-700 transition-colors">
          ← Volver
        </a>
      </div>

      {/* Documento */}
      <div className="pagina">

        {/* Encabezado empresa */}
        <div className="header-empresa">
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="https://tpcrxteodhysjrrdipoy.supabase.co/storage/v1/object/public/Logos%20Nauit/Logo%20Claro%20La%20Nuit.jpg"
              alt="La Nuit"
              className="logo-empresa"
            />
          </div>
          <div className="cot-numero">
            <div className="num">{cot.numero_cotizacion}</div>
          </div>
        </div>

        {/* Info de la cotización */}
        <div className="info-grid">
          <div className="info-bloque">
            <div className="info-label">Cliente</div>
            <div className="info-valor">{cot.cliente?.nombre ?? '—'}</div>
          </div>
          <div className="info-bloque">
            <div className="info-label">Proyecto</div>
            <div className="info-valor">{cot.nombre_proyecto}</div>
          </div>
          <div className="info-bloque">
            <div className="info-label">Comercial</div>
            <div className="info-valor">{cot.comercial_solicita}</div>
          </div>
          <div className="info-bloque">
            <div className="info-label">Fecha solicitud</div>
            <div className="info-valor">{localDate(cot.fecha_solicitud)}</div>
          </div>
          <div className="info-bloque">
            <div className="info-label">Vigencia hasta</div>
            <div className="info-valor">{localDate(cot.fecha_vigencia)}</div>
          </div>
          {cot.fecha_entrega_estimada && (
            <div className="info-bloque">
              <div className="info-label">Entrega estimada</div>
              <div className="info-valor">{localDate(cot.fecha_entrega_estimada)}</div>
            </div>
          )}
          {cot.direccion_entrega && (
            <div className="info-bloque">
              <div className="info-label">Dirección entrega</div>
              <div className="info-valor">{cot.direccion_entrega}</div>
            </div>
          )}
          {cot.persona_recibe && (
            <div className="info-bloque">
              <div className="info-label">Persona recibe</div>
              <div className="info-valor">{cot.persona_recibe}</div>
            </div>
          )}
        </div>

        {/* Tabla de referencias */}
        <table className="tabla-lineas">
          <thead>
            <tr>
              <th style={{ width: '44px' }}>Ítem</th>
              <th className="center" style={{ width: '90px' }}>Imagen</th>
              <th>Referencia</th>
              <th>Descripción</th>
              <th style={{ width: '60px' }}>Marca</th>
              <th className="right" style={{ width: '44px' }}>Und.</th>
              <th className="right" style={{ width: '44px' }}>Cant.</th>
              <th className="right" style={{ width: '80px' }}>P. Unitario</th>
              <th className="right" style={{ width: '44px' }}>Dcto</th>
              <th className="right" style={{ width: '90px' }}>Total línea</th>
            </tr>
          </thead>
          <tbody>
            {todasEnOrden.map((l, idx) => {
              const lineaTotal = l.precio_unitario
                ? l.cantidad * l.precio_unitario * (1 - (l.descuento_pct ?? 0) / 100)
                : null
              return (
                <tr key={l.id}>
                  <td className="td-center">
                    {l.lineal
                      ? <span className="lineal-badge">{l.lineal}</span>
                      : <span style={{ color: '#aaa' }}>{idx + 1}</span>}
                  </td>
                  <td className="td-center img-cell">
                    {l.imagen_url
                      ? <img src={l.imagen_url} alt={l.referencia} />
                      : <div className="img-placeholder">sin foto</div>}
                  </td>
                  <td><span className="ref-text">{l.referencia}</span></td>
                  <td><span className="desc-text">{l.descripcion ?? '—'}</span></td>
                  <td><span className="marca-text">{l.marca ?? '—'}</span></td>
                  <td className="td-right">{l.unidad_medida}</td>
                  <td className="td-right" style={{ fontWeight: 600 }}>{l.cantidad}</td>
                  <td className="td-right">{l.precio_unitario ? fmt(l.precio_unitario) : '—'}</td>
                  <td className="td-right">{l.descuento_pct ? `${l.descuento_pct}%` : '—'}</td>
                  <td className="td-right" style={{ fontWeight: 700, color: '#C9A84C' }}>
                    {lineaTotal ? fmt(lineaTotal) : '—'}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>

        {/* Totales */}
        <div className="totales-box">
          <div className="totales-inner">
            <div className="total-fila">
              <span>Subtotal</span>
              <span>{fmt(total)}</span>
            </div>
            <div className="total-fila grande">
              <span>TOTAL</span>
              <span>{fmt(total)}</span>
            </div>
          </div>
        </div>

        {/* Observaciones */}
        {cot.observaciones && (
          <div className="observaciones-box">
            <div className="observaciones-titulo">Observaciones</div>
            <div>{cot.observaciones}</div>
          </div>
        )}

        {/* Footer */}
        <div className="footer-cot">
          La Nuit · {cot.numero_cotizacion} · Válido hasta {localDate(cot.fecha_vigencia)}
        </div>
      </div>
    </>
  )
}
