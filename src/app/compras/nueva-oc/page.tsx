'use client'

import { useState, useEffect, useCallback, useRef, Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { getDatosEmpresa } from '@/app/empresa/actions'
import { crearOrdenCompra } from '@/app/actions'
import type { DatosEmpresa } from '@/app/empresa/actions'

// ── Tipos ──────────────────────────────────────────────────────────────────────
type Linea = {
  _id:           string
  referencia:    string
  descripcion:   string
  unidad_medida: string
  cantidad:      number
  costo_unitario: number | null
  moneda:        string
  fsm_numeros:   string[]
}

type TRM = { usd: { rate: number }; eur: { rate: number } }

const MONEDAS        = ['COP', 'USD', 'EUR']
const COND_PAGO_OPC  = ['Contado', '15 días', '30 días', '45 días', '60 días', '90 días', 'Anticipo 50% / 50% entrega']

// ── Helpers ────────────────────────────────────────────────────────────────────
const fmtCOP = (v: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v)

const fmtNum = (v: number | null, dec = 2) =>
  v == null ? '—' : v.toLocaleString('es-CO', { maximumFractionDigits: dec })

const fmtExt = (v: number, dec = 2) =>
  v.toLocaleString('es-CO', { minimumFractionDigits: dec, maximumFractionDigits: dec })

function uid() {
  return Math.random().toString(36).slice(2, 10)
}

function esc(s: string | null | undefined) {
  if (!s) return '—'
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

const inputCls  = 'w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-1.5 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500 transition-colors'
const selectCls = 'w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:border-amber-500 transition-colors'

// ── Componente principal ───────────────────────────────────────────────────────
export default function NuevaOCPage() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center h-64"><p className="text-zinc-500 text-sm">Cargando…</p></div>}>
      <NuevaOCForm />
    </Suspense>
  )
}

function NuevaOCForm() {
  const router       = useRouter()
  const searchParams = useSearchParams()
  const proveedor    = searchParams.get('proveedor') ?? ''

  const [empresa,     setEmpresa]     = useState<DatosEmpresa | null>(null)
  const [trm,         setTrm]         = useState<TRM | null>(null)
  const [lineas,      setLineas]      = useState<Linea[]>([])
  const [proyectosDetectados, setProyectosDetectados] = useState<string[]>([])
  const [condPago,               setCondPago]               = useState('30 días')
  const [descuentoPct,           setDescuentoPct]           = useState('0')
  const [fechaCompromisoCliente, setFechaCompromisoCliente] = useState('')
  const [fechaETA,               setFechaETA]               = useState('')
  const [observaciones, setObservaciones] = useState('')
  const [trmUSDmanual, setTrmUSDmanual] = useState('')
  const [trmEURmanual, setTrmEURmanual] = useState('')
  const [guardando,   setGuardando]   = useState(false)
  const [error,       setError]       = useState<string | null>(null)
  const [cargando,    setCargando]    = useState(true)

  // Guardia contra la doble invocación de efectos en React 18 Strict Mode
  const didInit = useRef(false)

  // ── Carga inicial ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (didInit.current) return
    didInit.current = true

    // Leer sessionStorage ANTES de cualquier await para que no se pierda
    const raw = sessionStorage.getItem('nueva_oc_draft')
    if (raw) sessionStorage.removeItem('nueva_oc_draft')

    const init = async () => {
      // Datos empresa
      const emp = await getDatosEmpresa()
      setEmpresa(emp)

      // TRM — carga la tasa de mercado y pre-rellena los campos editables
      fetch('/api/trm')
        .then(r => r.json())
        .then((data: TRM) => {
          setTrm(data)
          setTrmUSDmanual(String(Math.round(data.usd.rate)))
          setTrmEURmanual(String(Math.round(data.eur.rate)))
        })
        .catch(console.error)

      // Cargar líneas del draft y pre-seleccionar proyecto
      if (raw) {
        try {
          const draft = JSON.parse(raw)

          // Líneas
          const lineasDraft = (draft.lineas ?? []).map((l: any) => ({
            _id:            uid(),
            referencia:     l.referencia    ?? '',
            descripcion:    l.descripcion   ?? '',
            unidad_medida:  l.unidad_medida ?? '',
            cantidad:       Number(l.cantidad)      || 0,
            costo_unitario: l.costo_unitario != null ? Number(l.costo_unitario) : null,
            moneda:         l.moneda ?? 'COP',
            fsm_numeros:    l.fsm_numeros   ?? [],
          }))
          setLineas(lineasDraft.length > 0 ? lineasDraft : [emptyLine()])

          // Proyectos detectados desde los FSMs
          const proyectosNombres: string[] = draft.proyectos_nombres ?? []
          if (proyectosNombres.length > 0) setProyectosDetectados(proyectosNombres)

          // Fechas desde draft
          if (draft.fecha_compromiso_cliente) setFechaCompromisoCliente(draft.fecha_compromiso_cliente)
          if (draft.fecha_entrega_estimada)   setFechaETA(draft.fecha_entrega_estimada)
        } catch {
          setLineas([emptyLine()])
        }
      } else {
        // Sin draft: abrir con una línea vacía
        setLineas([emptyLine()])
      }

      setCargando(false)
    }
    init()
  }, [])

  // ── Helpers de líneas ────────────────────────────────────────────────────────
  function emptyLine(): Linea {
    return { _id: uid(), referencia: '', descripcion: '', unidad_medida: '', cantidad: 0, costo_unitario: null, moneda: 'COP', fsm_numeros: [] }
  }

  const setLinea = useCallback((id: string, patch: Partial<Linea>) => {
    setLineas(prev => prev.map(l => l._id === id ? { ...l, ...patch } : l))
  }, [])

  const addLinea = () => setLineas(prev => [...prev, emptyLine()])

  const removeLinea = (id: string) => {
    setLineas(prev => prev.length > 1 ? prev.filter(l => l._id !== id) : prev)
  }

  // ── Cálculos por línea ───────────────────────────────────────────────────────
  function subtotalLinea(l: Linea) {
    return (l.costo_unitario ?? 0) * l.cantidad
  }

  function subtotalLineaCOP(l: Linea) {
    const sub = subtotalLinea(l)
    if (l.moneda === 'COP') return sub
    const rate = l.moneda === 'EUR'
      ? (Number(trmEURmanual) || trm?.eur.rate || 0)
      : (Number(trmUSDmanual) || trm?.usd.rate || 0)
    return sub * rate
  }

  function trmParaMoneda(moneda: string) {
    if (moneda === 'COP') return null
    return moneda === 'EUR'
      ? (Number(trmEURmanual) || trm?.eur.rate || null)
      : (Number(trmUSDmanual) || trm?.usd.rate || null)
  }

  // ── Resumen financiero ───────────────────────────────────────────────────────
  const subEURbruto  = lineas.filter(l => l.moneda === 'EUR').reduce((s, l) => s + subtotalLinea(l), 0)
  const subUSDbruto  = lineas.filter(l => l.moneda === 'USD').reduce((s, l) => s + subtotalLinea(l), 0)
  const subCOPbruto  = lineas.reduce((s, l) => s + subtotalLineaCOP(l), 0)

  // Descuento aplicado a todas las monedas con el mismo porcentaje
  const descuentoPctNum  = Math.min(Math.max(parseFloat(descuentoPct) || 0, 0), 100)
  const factor           = 1 - descuentoPctNum / 100

  const subEUR  = subEURbruto * factor
  const subUSD  = subUSDbruto * factor
  const subCOPbase = subCOPbruto * factor

  const descuentoEUR  = subEURbruto  - subEUR
  const descuentoUSD  = subUSDbruto  - subUSD
  const descuentoValor = subCOPbruto - subCOPbase

  const ivaEUR  = subEUR  * 0.19
  const ivaUSD  = subUSD  * 0.19
  const ivaCOP  = subCOPbase * 0.19

  const totalEUR = subEUR  + ivaEUR
  const totalUSD = subUSD  + ivaUSD
  const totalCOP = subCOPbase + ivaCOP

  const hayEUR     = subEURbruto > 0
  const hayUSD     = subUSDbruto > 0
  const hayResumen = subCOPbruto > 0

  // ── Generador de PDF (HTML en ventana nueva) ─────────────────────────────────
  function handleVerPDF() {
    const hoy = new Date().toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' })
    const nit  = empresa?.identificacion
      ? `${empresa.identificacion}${empresa.digito_verificacion ? `-${empresa.digito_verificacion}` : ''}`
      : '—'

    const logoHtml = empresa?.logo_url
      ? `<img src="${empresa.logo_url}" alt="Logo" style="height:52px;width:auto;display:block;" />`
      : `<div style="font-size:18pt;font-weight:700;color:#C9A84C;font-family:monospace;">${empresa?.razon_social ?? 'LA NUIT'}</div>`

    // ── Filas de la tabla ─────────────────────────────────────────────────────
    const lineasValidas = lineas.filter(l => l.referencia.trim())
    const filas = lineasValidas.map((l, idx) => {
      const sub = subtotalLinea(l)
      const subStr = sub > 0
        ? sub.toLocaleString('es-CO', { maximumFractionDigits: 0 })
        : '—'
      const costoStr = l.costo_unitario != null ? fmtExt(l.costo_unitario) : '—'
      const bgRow   = idx % 2 === 0 ? '#fff' : '#fafafa'
      return `
        <tr style="background:${bgRow};">
          <td style="padding:7px 8px;text-align:center;color:#888;font-size:8pt;">${String(idx + 1).padStart(2, '0')}</td>
          <td style="padding:7px 8px;font-weight:700;color:#C9A84C;font-size:8.5pt;">${esc(l.referencia)}</td>
          <td style="padding:7px 8px;font-size:8.5pt;color:#222;">${esc(l.descripcion) || '—'}</td>
          <td style="padding:7px 8px;text-align:center;font-size:8.5pt;color:#555;">${esc(l.unidad_medida) || '—'}</td>
          <td style="padding:7px 8px;text-align:center;font-weight:700;font-size:8.5pt;">${l.cantidad}</td>
          <td style="padding:7px 8px;text-align:right;font-size:8.5pt;">${costoStr}</td>
          <td style="padding:7px 8px;text-align:center;font-size:8.5pt;font-weight:700;color:#555;">${esc(l.moneda)}</td>
          <td style="padding:7px 8px;text-align:right;font-weight:700;color:#C9A84C;font-size:8.5pt;">${subStr}</td>
        </tr>`
    }).join('')

    // ── Bloque de totales por moneda ──────────────────────────────────────────
    function bloqueMoneda(titulo: string, color: string, sub: number, desc: number, iva: number, total: number, trmaStr: string) {
      const descRow = descuentoPctNum > 0 ? `
        <div style="display:flex;justify-content:space-between;padding:6px 14px;border-bottom:1px solid #f0e8e8;font-size:8.5pt;color:#e11d48;">
          <span>Desc. ${descuentoPctNum}%</span><span style="font-weight:700;">-${fmtExt(desc)}</span>
        </div>
        <div style="display:flex;justify-content:space-between;padding:6px 14px;border-bottom:1px solid #eee;font-size:8.5pt;color:#555;">
          <span>Base</span><span style="font-weight:600;color:#111;">${fmtExt(sub)}</span>
        </div>` : ''
      return `
        <div style="min-width:220px;border:1px solid #eee;border-radius:8px;overflow:hidden;flex:1;">
          <div style="background:#111;color:${color};padding:7px 14px;font-size:9pt;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;display:flex;justify-content:space-between;align-items:center;">
            <span>${esc(titulo)}</span>
            ${trmaStr ? `<span style="font-size:7.5pt;color:#888;">TRM ${trmaStr}</span>` : ''}
          </div>
          <div style="display:flex;justify-content:space-between;padding:6px 14px;border-bottom:1px solid #eee;font-size:8.5pt;color:#555;">
            <span>Subtotal</span><span style="font-weight:600;color:#111;">${fmtExt(sub + desc)}</span>
          </div>
          ${descRow}
          <div style="display:flex;justify-content:space-between;padding:6px 14px;border-bottom:1px solid #eee;font-size:8.5pt;color:#555;">
            <span>IVA 19%</span><span style="font-weight:600;color:#111;">${fmtExt(iva)}</span>
          </div>
          <div style="display:flex;justify-content:space-between;padding:10px 14px;background:#111;font-size:10.5pt;font-weight:700;color:${color};">
            <span>TOTAL</span><span>${fmtExt(total)}</span>
          </div>
        </div>`
    }

    const trmUSDStr = trm ? trm.usd.rate.toLocaleString('es-CO', { maximumFractionDigits: 0 }) : ''
    const trmEURStr = trm ? trm.eur.rate.toLocaleString('es-CO', { maximumFractionDigits: 0 }) : ''

    // COP nativo: solo líneas cuya moneda es COP (no conversiones de EUR/USD)
    const subCOPnativoBruto = lineas
      .filter(l => l.moneda === 'COP')
      .reduce((s, l) => s + subtotalLinea(l), 0)
    const hayCOPnativo    = subCOPnativoBruto > 0
    const subCOPnativoNet = subCOPnativoBruto * factor
    const descCOPnativo   = subCOPnativoBruto - subCOPnativoNet
    const ivaCOPnativo    = subCOPnativoNet * 0.19
    const totalCOPnativo  = subCOPnativoNet + ivaCOPnativo

    // Mostrar COP solo si hay líneas nativas en COP
    // No mostrar COP si la orden es 100% en EUR/USD
    const mostrarCOP = hayCOPnativo

    const bloquesHTML = (hayEUR || hayUSD || mostrarCOP) ? `
      <div style="display:flex;gap:16px;flex-wrap:wrap;margin-bottom:20px;">
        ${hayEUR ? bloqueMoneda('EUR', '#d4a8f0', subEUR, descuentoEUR, ivaEUR, totalEUR, trmEURStr) : ''}
        ${hayUSD ? bloqueMoneda('USD', '#93c5fd', subUSD, descuentoUSD, ivaUSD, totalUSD, trmUSDStr) : ''}
        ${mostrarCOP ? bloqueMoneda('COP', '#86efac', subCOPnativoNet, descCOPnativo, ivaCOPnativo, totalCOPnativo, '') : ''}
      </div>` : ''

    // ── Badges proyectos ──────────────────────────────────────────────────────
    const proyBadges = proyectosDetectados.length > 0
      ? proyectosDetectados.map(p => `<span style="display:inline-block;background:#C9A84C22;color:#C9A84C;border:1px solid #C9A84C55;padding:2px 9px;border-radius:20px;font-weight:700;font-size:8pt;margin-right:5px;">${esc(p)}</span>`).join('')
      : '<span style="color:#aaa;">—</span>'

    // ── HTML completo ─────────────────────────────────────────────────────────
    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8"/>
  <title>Orden de Compra — ${esc(proveedor)}</title>
  <style>
    *{box-sizing:border-box;margin:0;padding:0;}
    body{font-family:Arial,sans-serif;background:#fff;color:#111;font-size:9pt;}
    @page{size:letter portrait;margin:14mm 18mm;}
    @media print{.no-print{display:none!important;}}
    .pagina{max-width:750px;margin:0 auto;padding:28px 0;}
    table{border-collapse:collapse;width:100%;border:0.3px solid #ccc;}
    th{background:#111;color:#C9A84C;padding:7px 8px;font-size:7.5pt;text-transform:uppercase;letter-spacing:0.4px;border:0.3px solid #ccc;}
    td{border:0.3px solid #ddd;vertical-align:middle;}
  </style>
</head>
<body>

<div class="no-print" style="position:fixed;top:14px;right:14px;display:flex;gap:8px;z-index:100;">
  <button onclick="window.print()" style="padding:8px 18px;background:#C9A84C;color:#000;border:none;border-radius:8px;font-size:13px;font-weight:700;cursor:pointer;">
    🖨️ Imprimir / Guardar PDF
  </button>
  <button onclick="window.close()" style="padding:8px 14px;background:#222;color:#ccc;border:1px solid #444;border-radius:8px;font-size:13px;cursor:pointer;">
    ✕ Cerrar
  </button>
</div>

<div class="pagina">

  <!-- Encabezado -->
  <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:3px solid #C9A84C;padding-bottom:12px;margin-bottom:18px;">
    <div>${logoHtml}</div>
    <div style="text-align:right;line-height:1.7;">
      <div style="font-size:13pt;font-weight:700;color:#C9A84C;font-family:monospace;letter-spacing:1px;">ORDEN DE COMPRA</div>
      <div style="font-size:8pt;color:#888;margin-top:2px;"><span style="color:#555;">BORRADOR</span> · ${hoy}</div>
      <div style="font-size:8pt;color:#888;">Proveedor: <span style="color:#111;font-weight:700;">${esc(proveedor)}</span></div>
    </div>
  </div>

  <!-- Datos del Comprador + Orden -->
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:18px;">

    <!-- Comprador -->
    <div style="border:1px solid #eee;border-radius:8px;overflow:hidden;">
      <div style="background:#111;color:#C9A84C;padding:6px 12px;font-size:7.5pt;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;">
        Datos del Comprador
      </div>
      <div style="padding:10px 12px;line-height:2;font-size:8.5pt;">
        <div><span style="color:#888;min-width:90px;display:inline-block;">Razón Social</span> <strong>${esc(empresa?.razon_social)}</strong></div>
        <div><span style="color:#888;min-width:90px;display:inline-block;">NIT</span> ${esc(nit)}</div>
        <div><span style="color:#888;min-width:90px;display:inline-block;">Contacto</span> ${esc(empresa?.contacto)}</div>
        <div><span style="color:#888;min-width:90px;display:inline-block;">Correo</span> ${esc(empresa?.correo_contacto)}</div>
        <div><span style="color:#888;min-width:90px;display:inline-block;">Dirección</span> ${esc(empresa?.direccion)}</div>
        <div><span style="color:#888;min-width:90px;display:inline-block;">Ciudad</span> ${esc(empresa?.ciudad)}</div>
        <div><span style="color:#888;min-width:90px;display:inline-block;">Teléfono</span> ${esc(empresa?.telefono1)}</div>
      </div>
    </div>

    <!-- Datos OC -->
    <div style="border:1px solid #eee;border-radius:8px;overflow:hidden;">
      <div style="background:#111;color:#C9A84C;padding:6px 12px;font-size:7.5pt;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;">
        Datos de la Orden
      </div>
      <div style="padding:10px 12px;line-height:2;font-size:8.5pt;">
        <div><span style="color:#888;min-width:120px;display:inline-block;">Proveedor</span> <strong>${esc(proveedor)}</strong></div>
        <div style="display:flex;align-items:flex-start;gap:6px;"><span style="color:#888;min-width:120px;flex-shrink:0;">Proyecto(s)</span><div>${proyBadges}</div></div>
        <div><span style="color:#888;min-width:120px;display:inline-block;">Cond. de Pago</span> ${esc(condPago) || '—'}</div>
        <div><span style="color:#888;min-width:120px;display:inline-block;">Fecha Est. Entrega</span> ${fechaETA ? (() => { const [y,m,d] = fechaETA.split('-'); return `${d}/${m}/${y}` })() : '—'}</div>
        ${descuentoPctNum > 0 ? `<div><span style="color:#888;min-width:120px;display:inline-block;">Descuento Global</span> <strong style="color:#e11d48;">${descuentoPctNum}%</strong></div>` : ''}
      </div>
    </div>

  </div>

  <!-- Tabla de ítems -->
  <table style="margin-bottom:18px;font-size:8.5pt;">
    <thead>
      <tr>
        <th style="text-align:center;width:36px;">#</th>
        <th style="text-align:left;min-width:90px;">Referencia</th>
        <th style="text-align:left;min-width:160px;">Descripción</th>
        <th style="text-align:center;width:50px;">Unidad</th>
        <th style="text-align:center;width:60px;">Cant.</th>
        <th style="text-align:right;width:90px;">Costo Unit.</th>
        <th style="text-align:center;width:50px;">Moneda</th>
        <th style="text-align:right;width:110px;">Subtotal</th>
      </tr>
    </thead>
    <tbody>${filas}</tbody>
  </table>

  ${bloquesHTML ? `
  <!-- Totales por moneda -->
  <div style="margin-bottom:18px;">
    <div style="font-size:8pt;color:#888;text-transform:uppercase;letter-spacing:0.5px;font-weight:700;margin-bottom:10px;">Resumen — Moneda Extranjera</div>
    ${bloquesHTML}
  </div>` : ''}

  ${observaciones ? `
  <!-- Observaciones -->
  <div style="background:#f8f8f8;border:1px solid #eee;border-radius:8px;padding:10px 14px;margin-bottom:14px;">
    <div style="font-weight:700;font-size:7.5pt;text-transform:uppercase;color:#888;margin-bottom:5px;letter-spacing:0.5px;">Observaciones</div>
    <div style="font-size:8.5pt;color:#444;">${esc(observaciones)}</div>
  </div>` : ''}

  <!-- Footer -->
  <div style="margin-top:20px;border-top:1px solid #ddd;padding-top:10px;text-align:center;font-size:7.5pt;color:#aaa;line-height:1.8;">
    <div>Orden de Compra — BORRADOR · ${esc(proveedor)} · Generado el ${hoy}</div>
    ${empresa?.pagina_web ? `<div>${esc(empresa.pagina_web)}</div>` : ''}
  </div>

</div>
</body>
</html>`

    const win = window.open('', '_blank', 'width=960,height=780')
    if (win) {
      win.document.write(html)
      win.document.close()
    }
  }

  // ── Submit ───────────────────────────────────────────────────────────────────
  async function handleSubmit() {
    setError(null)

    // Validar fecha de entrega
    if (!fechaETA.trim()) {
      setError('Fecha Est. Entrega FSM es requerida')
      return
    }

    const lineasValidas = lineas.filter(l => l.referencia.trim() && l.cantidad > 0)
    if (!lineasValidas.length) {
      setError('Agrega al menos una línea con referencia y cantidad > 0')
      return
    }
    setGuardando(true)
    try {
      const tieneUSD = lineasValidas.some(l => l.moneda === 'USD')
      const tieneEUR = lineasValidas.some(l => l.moneda === 'EUR')
      const result = await crearOrdenCompra({
        proveedor,
        lineas: lineasValidas.map(l => ({
          referencia:     l.referencia.trim(),
          descripcion:    l.descripcion || null,
          unidad_medida:  l.unidad_medida || null,
          cantidad:       l.cantidad,
          costo_unitario: l.costo_unitario,
          moneda:         l.moneda,
          fsm_numeros:    l.fsm_numeros,
        })),
        trm:     tieneUSD ? (Number(trmUSDmanual) || null) : null,
        trm_eur: tieneEUR ? (Number(trmEURmanual) || null) : null,
        fecha_estimada_entrega:   fechaETA || null,
        fecha_compromiso_cliente: fechaCompromisoCliente || null,
        observaciones:            observaciones || null,
        proyecto_nombre:          proyectosDetectados.length > 0 ? proyectosDetectados.join(', ') : null,
        condiciones_pago:         condPago || null,
      })
      router.push(`/operaciones/ordenes-compra`)
    } catch (err: any) {
      setError(err.message ?? 'Error al crear la OC')
    } finally {
      setGuardando(false)
    }
  }

  // ── Loading ───────────────────────────────────────────────────────────────────
  if (cargando) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-zinc-500 text-sm">Cargando datos…</div>
      </div>
    )
  }

  // ── Render ────────────────────────────────────────────────────────────────────
  return (
    <div className="max-w-7xl mx-auto space-y-6">

      {/* ── Encabezado ── */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.back()}
            className="text-zinc-400 hover:text-white transition-colors p-1"
          >
            ← Volver
          </button>
          <div>
            <h1 className="text-2xl font-bold text-white">Nueva Orden de Compra</h1>
            <p className="text-zinc-400 text-sm mt-0.5">
              Proveedor: <span className="text-amber-400 font-semibold">{proveedor}</span>
              <span className="text-zinc-600 mx-2">·</span>
              <span className="text-zinc-500">Fecha de emisión:</span>{' '}
              <span className="text-zinc-300">{new Date().toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' })}</span>
            </p>
          </div>
        </div>

        {/* Botón PDF */}
        <button
          type="button"
          onClick={handleVerPDF}
          title="Vista previa PDF / Imprimir"
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-600/20 border border-rose-500/40 hover:bg-rose-600/30 hover:border-rose-500/60 text-rose-400 hover:text-rose-300 text-sm font-semibold transition-all"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
            <polyline points="14 2 14 8 20 8"/>
            <line x1="16" y1="13" x2="8" y2="13"/>
            <line x1="16" y1="17" x2="8" y2="17"/>
            <polyline points="10 9 9 9 8 9"/>
          </svg>
          PDF
        </button>
      </div>

      {/* ── Barra sticky de resumen financiero ── */}
      {hayResumen && (
        <div className="sticky top-0 z-30 bg-zinc-950/95 backdrop-blur-sm border border-zinc-800 rounded-xl px-6 py-4 flex items-center gap-4 flex-wrap">
          <span className="text-xs text-zinc-500 uppercase tracking-wider font-semibold mr-2">Resumen</span>

          {/* ── Bloque EUR ── */}
          {hayEUR && (
            <>
              <div className="flex items-center gap-2 bg-zinc-900/60 rounded-lg px-3 py-2">
                <span className="text-sm text-purple-400 font-bold">EUR</span>
                {trm && <span className="text-xs text-zinc-500">TRM {trm.eur.rate.toLocaleString('es-CO', { maximumFractionDigits: 0 })}</span>}
              </div>
              <div className="bg-zinc-900 border border-zinc-700 rounded-lg px-5 py-2.5 text-center min-w-[120px]">
                <p className="text-xs text-zinc-500 uppercase tracking-wider font-medium mb-0.5">Subtotal EUR</p>
                <p className="text-base font-bold text-white font-mono">{subEURbruto.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
              </div>
              {descuentoPctNum > 0 && (
                <div className="bg-rose-500/10 border border-rose-500/30 rounded-lg px-5 py-2.5 text-center min-w-[130px]">
                  <p className="text-xs text-rose-400/80 uppercase tracking-wider font-medium mb-0.5">Desc. {descuentoPctNum}% EUR</p>
                  <p className="text-base font-bold text-rose-400 font-mono">-{descuentoEUR.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                </div>
              )}
              <div className="bg-zinc-900 border border-zinc-700 rounded-lg px-5 py-2.5 text-center min-w-[120px]">
                <p className="text-xs text-zinc-500 uppercase tracking-wider font-medium mb-0.5">IVA 19% EUR</p>
                <p className="text-base font-bold text-zinc-300 font-mono">{ivaEUR.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
              </div>
              <div className="bg-purple-500/10 border border-purple-500/40 rounded-lg px-5 py-2.5 text-center min-w-[130px]">
                <p className="text-xs text-purple-400/80 uppercase tracking-wider font-medium mb-0.5">Total EUR</p>
                <p className="text-lg font-bold text-purple-300 font-mono">{totalEUR.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
              </div>
              <span className="text-zinc-700 text-xl self-stretch flex items-center">|</span>
            </>
          )}

          {/* ── Bloque USD ── */}
          {hayUSD && (
            <>
              <div className="flex items-center gap-2 bg-zinc-900/60 rounded-lg px-3 py-2">
                <span className="text-sm text-blue-400 font-bold">USD</span>
                {trm && <span className="text-xs text-zinc-500">TRM {trm.usd.rate.toLocaleString('es-CO', { maximumFractionDigits: 0 })}</span>}
              </div>
              <div className="bg-zinc-900 border border-zinc-700 rounded-lg px-5 py-2.5 text-center min-w-[120px]">
                <p className="text-xs text-zinc-500 uppercase tracking-wider font-medium mb-0.5">Subtotal USD</p>
                <p className="text-base font-bold text-white font-mono">{subUSDbruto.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
              </div>
              {descuentoPctNum > 0 && (
                <div className="bg-rose-500/10 border border-rose-500/30 rounded-lg px-5 py-2.5 text-center min-w-[130px]">
                  <p className="text-xs text-rose-400/80 uppercase tracking-wider font-medium mb-0.5">Desc. {descuentoPctNum}% USD</p>
                  <p className="text-base font-bold text-rose-400 font-mono">-{descuentoUSD.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                </div>
              )}
              <div className="bg-zinc-900 border border-zinc-700 rounded-lg px-5 py-2.5 text-center min-w-[120px]">
                <p className="text-xs text-zinc-500 uppercase tracking-wider font-medium mb-0.5">IVA 19% USD</p>
                <p className="text-base font-bold text-zinc-300 font-mono">{ivaUSD.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
              </div>
              <div className="bg-blue-500/10 border border-blue-500/40 rounded-lg px-5 py-2.5 text-center min-w-[130px]">
                <p className="text-xs text-blue-400/80 uppercase tracking-wider font-medium mb-0.5">Total USD</p>
                <p className="text-lg font-bold text-blue-300 font-mono">{totalUSD.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
              </div>
              <span className="text-zinc-700 text-xl self-stretch flex items-center">|</span>
            </>
          )}

          {/* ── Bloque COP ── */}
          <div className="bg-zinc-900 border border-zinc-700 rounded-lg px-5 py-2.5 text-center min-w-[140px]">
            <p className="text-xs text-zinc-500 uppercase tracking-wider font-medium mb-0.5">Subtotal COP</p>
            <p className="text-base font-bold text-white font-mono">{fmtCOP(subCOPbruto)}</p>
          </div>
          {descuentoPctNum > 0 && (
            <div className="bg-rose-500/10 border border-rose-500/30 rounded-lg px-5 py-2.5 text-center min-w-[140px]">
              <p className="text-xs text-rose-400/80 uppercase tracking-wider font-medium mb-0.5">Desc. {descuentoPctNum}% COP</p>
              <p className="text-base font-bold text-rose-400 font-mono">-{fmtCOP(descuentoValor)}</p>
            </div>
          )}
          <div className="bg-zinc-900 border border-zinc-700 rounded-lg px-5 py-2.5 text-center min-w-[120px]">
            <p className="text-xs text-zinc-500 uppercase tracking-wider font-medium mb-0.5">IVA 19%</p>
            <p className="text-base font-bold text-zinc-300 font-mono">{fmtCOP(ivaCOP)}</p>
          </div>
          <div className="bg-green-500/10 border border-green-500/50 rounded-lg px-5 py-2.5 text-center min-w-[150px]">
            <p className="text-xs text-green-400/80 uppercase tracking-wider font-medium mb-0.5">Total COP</p>
            <p className="text-xl font-bold text-green-400 font-mono">{fmtCOP(totalCOP)}</p>
          </div>
        </div>
      )}

      {/* ── Información del documento ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

        {/* Datos empresa (solo lectura) */}
        <section className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3 bg-zinc-900/60 border-b border-zinc-800">
            <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">Datos del Comprador</h2>
          </div>
          <div className="px-5 py-4 space-y-3">
            {[
              { label: 'Razón Social', value: empresa?.razon_social || '—' },
              { label: 'NIT',          value: empresa?.identificacion ? `${empresa.identificacion}${empresa.digito_verificacion ? `-${empresa.digito_verificacion}` : ''}` : '—' },
              { label: 'Contacto',     value: empresa?.contacto || '—' },
              { label: 'Correo',       value: empresa?.correo_contacto || '—' },
              { label: 'Dirección',    value: empresa?.direccion || '—' },
            ].map(f => (
              <div key={f.label} className="grid grid-cols-[120px_1fr] gap-2 text-sm">
                <span className="text-zinc-500">{f.label}</span>
                <span className="text-zinc-200 font-medium">{f.value}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Datos de la OC */}
        <section className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3 bg-zinc-900/60 border-b border-zinc-800">
            <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">Datos de la Orden</h2>
          </div>
          <div className="px-5 py-4 space-y-3">

            <div className="grid grid-cols-[150px_1fr] items-center gap-2">
              <label className="text-sm text-zinc-400">Proveedor</label>
              <p className="text-white font-semibold text-sm">{proveedor}</p>
            </div>

            <div className="grid grid-cols-[150px_1fr] items-start gap-2">
              <label className="text-sm text-zinc-400 pt-1.5">Nombre del Proyecto</label>
              <div className="pt-1.5">
                {proyectosDetectados.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {proyectosDetectados.map(n => (
                      <span
                        key={n}
                        className="inline-flex items-center gap-1.5 bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-medium px-2.5 py-1 rounded-full"
                      >
                        {n}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="text-zinc-600 text-sm">— Sin proyecto asociado —</span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-[150px_1fr] items-center gap-2">
              <label className="text-sm text-zinc-400">Condiciones de Pago</label>
              <div className="flex gap-2">
                <input
                  className={inputCls}
                  value={condPago}
                  onChange={e => setCondPago(e.target.value)}
                  placeholder="Ej: 30 días"
                />
                <select
                  className="bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1.5 text-xs text-zinc-400 focus:outline-none focus:border-amber-500 shrink-0"
                  value=""
                  onChange={e => { if (e.target.value) setCondPago(e.target.value) }}
                >
                  <option value="">Opciones</option>
                  {COND_PAGO_OPC.map(o => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-[150px_1fr] items-center gap-2">
              <label className="text-sm text-zinc-400">Descuento Global</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={descuentoPct}
                  onChange={e => {
                    const v = e.target.value
                    if (v === '' || (Number(v) >= 0 && Number(v) <= 100)) setDescuentoPct(v)
                  }}
                  placeholder="0"
                  className="w-24 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-1.5 text-sm text-white text-right font-mono focus:outline-none focus:border-amber-500"
                />
                <span className="text-zinc-400 text-sm font-semibold">%</span>
                {descuentoPctNum > 0 && subCOPbruto > 0 && (
                  <div className="flex items-center gap-2 text-xs ml-2">
                    <span className="text-zinc-500">→</span>
                    <span className="text-rose-400 font-semibold">-{fmtCOP(descuentoValor)}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-[150px_1fr] items-center gap-2">
              <label className="text-sm text-zinc-400">
                Compromiso Cliente
                <span className="block text-[10px] text-zinc-600 font-normal leading-tight">Fecha FSM</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  className={inputCls}
                  value={fechaCompromisoCliente}
                  onChange={e => setFechaCompromisoCliente(e.target.value)}
                />
                {fechaCompromisoCliente && (
                  <span className="shrink-0 text-xs bg-blue-500/15 border border-blue-500/30 text-blue-400 px-2 py-1 rounded-lg font-medium">
                    📋 FSM
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-[150px_1fr] items-center gap-2">
              <label className="text-sm text-zinc-400">
                Fecha Est. Entrega FSM <span className="text-red-400">*</span>
                <span className="block text-[10px] text-zinc-600 font-normal leading-tight">Lead time proveedor</span>
              </label>
              <input
                type="date"
                className={`${inputCls} ${!fechaETA ? 'border-amber-500/50' : ''}`}
                value={fechaETA}
                onChange={e => setFechaETA(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-[150px_1fr] items-start gap-2">
              <label className="text-sm text-zinc-400 pt-1.5">Observaciones</label>
              <textarea
                className={`${inputCls} resize-none`}
                rows={2}
                value={observaciones}
                onChange={e => setObservaciones(e.target.value)}
                placeholder="Instrucciones especiales, referencias de contacto, etc."
              />
            </div>

            {(hayUSD || hayEUR) && (
              <div className="grid grid-cols-[150px_1fr] items-start gap-2 pt-3 border-t border-zinc-800">
                <label className="text-sm text-zinc-400 pt-2">
                  TRM de Compra
                  <span className="block text-[10px] text-zinc-500 font-normal leading-tight mt-0.5">Tasa usada al pagar al proveedor</span>
                </label>
                <div className="space-y-2 pt-1">
                  {hayUSD && (
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono text-zinc-400 w-8 shrink-0">USD</span>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={trmUSDmanual}
                        onChange={e => setTrmUSDmanual(e.target.value)}
                        placeholder="Ej: 4250"
                        className="w-32 bg-zinc-900 border border-amber-500/40 rounded-lg px-3 py-1.5 text-sm text-white font-mono focus:outline-none focus:border-amber-500"
                      />
                      <span className="text-xs text-zinc-500">COP/USD</span>
                      {trm && trmUSDmanual && Math.abs(Number(trmUSDmanual) - trm.usd.rate) > 100 && (
                        <span className="text-[10px] text-amber-400">⚠ Mercado: {fmtNum(trm.usd.rate, 0)}</span>
                      )}
                    </div>
                  )}
                  {hayEUR && (
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono text-zinc-400 w-8 shrink-0">EUR</span>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={trmEURmanual}
                        onChange={e => setTrmEURmanual(e.target.value)}
                        placeholder="Ej: 4650"
                        className="w-32 bg-zinc-900 border border-amber-500/40 rounded-lg px-3 py-1.5 text-sm text-white font-mono focus:outline-none focus:border-amber-500"
                      />
                      <span className="text-xs text-zinc-500">COP/EUR</span>
                      {trm && trmEURmanual && Math.abs(Number(trmEURmanual) - trm.eur.rate) > 100 && (
                        <span className="text-[10px] text-amber-400">⚠ Mercado: {fmtNum(trm.eur.rate, 0)}</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

          </div>
        </section>
      </div>

      {/* ── Tabla de líneas ── */}
      <section className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3 bg-zinc-900/60 border-b border-zinc-800 flex items-center justify-between">
          <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
            Ítems de la Orden · <span className="text-white">{lineas.length} línea(s)</span>
          </h2>
          {(trmUSDmanual || trmEURmanual || trm) && (
            <div className="flex items-center gap-4 text-xs text-zinc-500">
              <span>TRM USD: <span className="text-white font-mono">{trmUSDmanual || fmtNum(trm?.usd.rate ?? 0, 0)}</span></span>
              <span>TRM EUR: <span className="text-white font-mono">{trmEURmanual || fmtNum(trm?.eur.rate ?? 0, 0)}</span></span>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-white uppercase border-b border-zinc-800 bg-zinc-900/30">
                <th className="text-center px-3 py-2 w-10">#</th>
                <th className="text-left   px-3 py-2 min-w-[120px]">Referencia</th>
                <th className="text-left   px-3 py-2 min-w-[180px]">Descripción</th>
                <th className="text-center px-3 py-2 w-20">Unidad</th>
                <th className="text-center px-3 py-2 w-28">Cant. Planeada</th>
                <th className="text-center px-3 py-2 w-32">Costo Unitario</th>
                <th className="text-center px-3 py-2 w-24">Moneda</th>
                <th className="text-center px-3 py-2 w-40">Subtotal</th>
                <th className="px-2 py-2 w-8"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60">
              {lineas.map((l, idx) => {
                const sub = subtotalLinea(l)

                return (
                  <tr key={l._id} className="hover:bg-zinc-900/30 transition-colors">

                    {/* # */}
                    <td className="px-3 py-2 text-center text-zinc-500 font-mono">
                      {String(idx + 1).padStart(2, '0')}
                    </td>

                    {/* Referencia */}
                    <td className="px-3 py-2">
                      <input
                        className="w-full bg-zinc-800 border border-zinc-700 rounded px-2 py-1 text-amber-400 font-medium focus:outline-none focus:border-amber-500"
                        value={l.referencia}
                        onChange={e => setLinea(l._id, { referencia: e.target.value })}
                        placeholder="REF-001"
                      />
                    </td>

                    {/* Descripción */}
                    <td className="px-3 py-2">
                      <input
                        className="w-full bg-zinc-800 border border-zinc-700 rounded px-2 py-1 text-zinc-300 focus:outline-none focus:border-amber-500"
                        value={l.descripcion}
                        onChange={e => setLinea(l._id, { descripcion: e.target.value })}
                        placeholder="Descripción del ítem"
                      />
                    </td>

                    {/* Unidad */}
                    <td className="px-3 py-2 text-center text-zinc-300 text-xs">
                      {l.unidad_medida || '—'}
                    </td>

                    {/* Cantidad */}
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        min={0}
                        className="w-full bg-zinc-800 border border-zinc-700 rounded px-2 py-1 text-center text-red-400 font-semibold focus:outline-none focus:border-amber-500"
                        value={l.cantidad === 0 ? '' : l.cantidad}
                        onChange={e => setLinea(l._id, { cantidad: Number(e.target.value) || 0 })}
                        placeholder="0"
                      />
                    </td>

                    {/* Costo unitario */}
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        className="w-full bg-zinc-800 border border-zinc-700 rounded px-2 py-1 text-center text-white focus:outline-none focus:border-amber-500"
                        value={l.costo_unitario ?? ''}
                        onChange={e => setLinea(l._id, { costo_unitario: e.target.value === '' ? null : Number(e.target.value) })}
                        placeholder="0.00"
                      />
                    </td>

                    {/* Moneda */}
                    <td className="px-3 py-2 text-center text-zinc-300 text-xs font-semibold">
                      {l.moneda || '—'}
                    </td>

                    {/* Subtotal en moneda */}
                    <td className="px-3 py-2 text-center text-white font-semibold">
                      {sub > 0
                        ? <span>{sub.toLocaleString('es-CO', { maximumFractionDigits: 2 })} <span className="text-zinc-500">{l.moneda}</span></span>
                        : <span className="text-zinc-600">—</span>
                      }
                    </td>

                    {/* Eliminar */}
                    <td className="px-2 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => removeLinea(l._id)}
                        disabled={lineas.length <= 1}
                        className="text-zinc-600 hover:text-red-400 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                        title="Eliminar línea"
                      >
                        ✕
                      </button>
                    </td>

                  </tr>
                )
              })}
            </tbody>

          </table>
        </div>

        {/* Botón agregar línea */}
        <div className="px-5 py-3 border-t border-zinc-800">
          <button
            type="button"
            onClick={addLinea}
            className="flex items-center gap-2 text-sm text-amber-400 hover:text-amber-300 transition-colors"
          >
            <span className="text-lg leading-none">+</span> Agregar línea
          </button>
        </div>
      </section>

      {/* ── Error ── */}
      {error && (
        <div className="px-4 py-3 rounded-lg text-sm font-medium bg-red-500/15 border border-red-500/30 text-red-400">
          ✗ {error}
        </div>
      )}

      {/* ── Acciones ── */}
      <div className="flex items-center justify-between pb-10">
        <button
          type="button"
          onClick={() => router.back()}
          className="px-5 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm rounded-lg transition-colors"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={handleSubmit}
          disabled={guardando}
          className="px-7 py-2.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed text-black font-bold text-sm rounded-lg transition-colors"
        >
          {guardando ? 'Generando OC…' : '📋 Generar OC (Borrador)'}
        </button>
      </div>

    </div>
  )
}
