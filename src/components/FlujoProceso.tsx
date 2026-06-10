'use client'

import { useState } from 'react'
import Link from 'next/link'

// ─── Dimensiones ──────────────────────────────────────────────────────────────
const NW = 150   // node width
const NH = 58    // node height
const CW = 1540  // canvas width
const CH = 580   // canvas height

type Side = 'right' | 'left' | 'top' | 'bottom'

interface FNode {
  id: string
  label: string
  sub: string
  icon: string
  x: number
  y: number
  color: string
  href: string
}

interface FEdge {
  from: string
  to: string
  label?: string
  dashed?: boolean
  color?: string
  fromSide?: Side
  toSide?: Side
}

// ─── Nodos ────────────────────────────────────────────────────────────────────
const NODES: FNode[] = [
  // ── Carril 1: Ventas & CRM (y=55)
  { id: 'lead',       label: 'Lead / CRM',       sub: 'Oportunidad comercial',  icon: '🎯', x: 30,   y: 55,  color: '#8b5cf6', href: '/ventas/proyectos'             },
  { id: 'cot',        label: 'Cotización',        sub: 'Propuesta al cliente',   icon: '📄', x: 230,  y: 55,  color: '#3b82f6', href: '/ventas/cotizaciones'           },
  { id: 'aprob',      label: 'Aprobación',        sub: 'Financiera',             icon: '✅', x: 430,  y: 55,  color: '#06b6d4', href: '/ventas/aprobacion-financiera'  },
  { id: 'fsm',        label: 'FSM / Pedido',      sub: 'Orden de servicio',      icon: '📋', x: 640,  y: 55,  color: '#f59e0b', href: '/ventas'                        },
  { id: 'despacho',   label: 'Despacho',          sub: 'Salida de mercancía',    icon: '📦', x: 850,  y: 55,  color: '#10b981', href: '/ventas/despachos'              },
  { id: 'factura',    label: 'Factura',           sub: 'Documento de cobro',     icon: '🧾', x: 1060, y: 55,  color: '#c9a84c', href: '/finanzas/facturas'             },
  { id: 'pago',       label: 'Pago / Cobro',      sub: 'Recaudo',                icon: '💰', x: 1280, y: 55,  color: '#22c55e', href: '/finanzas/pagos'                },

  // ── Carril 2: Compras & Proveedores (y=245)
  { id: 'sol_oc',     label: 'Solicitud OC',      sub: 'Necesidad de compra',    icon: '🛒', x: 430,  y: 245, color: '#a855f7', href: '/compras'                       },
  { id: 'oc',         label: 'Orden de Compra',   sub: 'Al proveedor',           icon: '📃', x: 640,  y: 245, color: '#9333ea', href: '/compras/ordenes'               },
  { id: 'transito',   label: 'En Tránsito',       sub: 'Seguimiento logístico',  icon: '🚚', x: 850,  y: 245, color: '#6366f1', href: '/compras/ordenes'               },
  { id: 'recepcion',  label: 'Recepción',         sub: 'Entrada a bodega',       icon: '📥', x: 1060, y: 245, color: '#0ea5e9', href: '/compras/ordenes'               },
  { id: 'cartera',    label: 'Cartera',           sub: 'Aging & vencimientos',   icon: '📈', x: 1280, y: 245, color: '#c9a84c', href: '/finanzas/cartera'              },

  // ── Carril 3: Inventario & Bodega (y=430)
  { id: 'ajuste',     label: 'Ajuste / Traspaso', sub: 'Corrección de stock',    icon: '⚖️', x: 230,  y: 430, color: '#6b7280', href: '/inventario/ajustes'            },
  { id: 'stock',      label: 'Inventario',        sub: 'Stock disponible',       icon: '🏭', x: 430,  y: 430, color: '#16a34a', href: '/inventario'                    },
  { id: 'kardex',     label: 'Kardex',            sub: 'Trazabilidad total',     icon: '📊', x: 640,  y: 430, color: '#15803d', href: '/inventario/kardex'             },
  { id: 'devolucion', label: 'Devolución',        sub: 'Retorno de mercancía',   icon: '↩️', x: 850,  y: 430, color: '#dc2626', href: '/ventas/devoluciones'           },
  { id: 'nota_cred',  label: 'Nota Crédito',      sub: 'Ajuste financiero',      icon: '📝', x: 1060, y: 430, color: '#d97706', href: '/finanzas/notas-credito'        },
]

// ─── Conexiones ───────────────────────────────────────────────────────────────
const EDGES: FEdge[] = [
  // Ventas — flujo principal →
  { from: 'lead',      to: 'cot',        color: '#8b5cf6' },
  { from: 'cot',       to: 'aprob',      color: '#3b82f6' },
  { from: 'aprob',     to: 'fsm',        color: '#06b6d4' },
  { from: 'fsm',       to: 'despacho',   color: '#f59e0b' },
  { from: 'despacho',  to: 'factura',    color: '#10b981' },
  { from: 'factura',   to: 'pago',       color: '#c9a84c' },

  // Cross ↓ FSM → Solicitud OC
  { from: 'fsm',       to: 'sol_oc',     label: 'Abastecimiento', dashed: true, color: '#a855f7', fromSide: 'bottom', toSide: 'top' },

  // Compras — flujo principal →
  { from: 'sol_oc',    to: 'oc',         color: '#a855f7' },
  { from: 'oc',        to: 'transito',   color: '#9333ea' },
  { from: 'transito',  to: 'recepcion',  color: '#6366f1' },

  // Cross ↓ Recepción → Stock
  { from: 'recepcion', to: 'stock',      label: 'Ingreso', dashed: true, color: '#16a34a', fromSide: 'bottom', toSide: 'top' },

  // Cross ↑ Stock → Despacho
  { from: 'stock',     to: 'despacho',   label: 'Reserva', dashed: true, color: '#10b981', fromSide: 'top', toSide: 'bottom' },

  // Inventario →
  { from: 'ajuste',    to: 'stock',      dashed: true, color: '#6b7280' },
  { from: 'stock',     to: 'kardex',     color: '#16a34a' },

  // Cross ↓ Despacho → Devolución
  { from: 'despacho',  to: 'devolucion', label: 'Retorno', dashed: true, color: '#dc2626', fromSide: 'bottom', toSide: 'top' },

  // Devoluciones →
  { from: 'devolucion', to: 'nota_cred', color: '#dc2626' },
  { from: 'devolucion', to: 'stock',     dashed: true, color: '#6b7280' },

  // Finanzas cross
  { from: 'factura',   to: 'cartera',    label: 'Vence', dashed: true, color: '#c9a84c', fromSide: 'bottom', toSide: 'top' },
  { from: 'pago',      to: 'cartera',    dashed: true,   color: '#22c55e', fromSide: 'bottom', toSide: 'top' },
]

// ─── Helpers SVG ─────────────────────────────────────────────────────────────
function getPort(n: FNode, side: Side): [number, number] {
  switch (side) {
    case 'right':  return [n.x + NW,       n.y + NH / 2]
    case 'left':   return [n.x,            n.y + NH / 2]
    case 'top':    return [n.x + NW / 2,   n.y          ]
    case 'bottom': return [n.x + NW / 2,   n.y + NH     ]
  }
}

function buildPath(from: FNode, to: FNode, e: FEdge): string {
  const fs = e.fromSide ?? 'right'
  const ts = e.toSide  ?? 'left'
  const [fx, fy] = getPort(from, fs)
  const [tx, ty] = getPort(to,   ts)

  if (fs === 'right' && ts === 'left') {
    const t = Math.max(Math.abs(tx - fx) * 0.42, 55)
    return `M${fx},${fy} C${fx + t},${fy} ${tx - t},${ty} ${tx},${ty}`
  }
  if (fs === 'bottom' && ts === 'top') {
    const t = Math.max(Math.abs(ty - fy) * 0.42, 40)
    return `M${fx},${fy} C${fx},${fy + t} ${tx},${ty - t} ${tx},${ty}`
  }
  if (fs === 'top' && ts === 'bottom') {
    const t = Math.max(Math.abs(ty - fy) * 0.42, 40)
    return `M${fx},${fy} C${fx},${fy - t} ${tx},${ty + t} ${tx},${ty}`
  }
  return `M${fx},${fy} L${tx},${ty}`
}

function midPoint(from: FNode, to: FNode, e: FEdge): [number, number] {
  const fs = e.fromSide ?? 'right'
  const ts = e.toSide  ?? 'left'
  const [fx, fy] = getPort(from, fs)
  const [tx, ty] = getPort(to,   ts)
  return [(fx + tx) / 2, (fy + ty) / 2]
}

// ─── Componente ──────────────────────────────────────────────────────────────
export default function FlujoProceso() {
  const [hovered, setHovered] = useState<string | null>(null)

  const nodeMap = Object.fromEntries(NODES.map(n => [n.id, n]))
  const edgeColors = [...new Set(EDGES.map(e => e.color ?? '#6b7280'))]

  // Nodos conectados al nodo hover
  const connected = hovered
    ? new Set([
        hovered,
        ...EDGES.filter(e => e.from === hovered || e.to === hovered).flatMap(e => [e.from, e.to]),
      ])
    : null

  return (
    <div className="space-y-4">

      {/* Leyenda */}
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {[
          { label: 'Ventas & CRM',        color: '#f59e0b' },
          { label: 'Compras',             color: '#a855f7' },
          { label: 'Inventario',          color: '#16a34a' },
          { label: 'Finanzas',            color: '#c9a84c' },
        ].map(l => (
          <div key={l.label} className="flex items-center gap-2 text-xs text-zinc-400">
            <span className="w-3 h-3 rounded-sm flex-shrink-0" style={{ background: l.color }} />
            {l.label}
          </div>
        ))}
        <div className="flex items-center gap-2 text-xs text-zinc-400">
          <span className="flex items-center"><span className="inline-block w-6 border-t-2 border-white/70" /></span>
          Flujo principal
        </div>
        <div className="flex items-center gap-2 text-xs text-zinc-400">
          <span className="flex items-center"><span className="inline-block w-6 border-t-2 border-dashed border-zinc-500" /></span>
          Flujo transversal
        </div>
        <p className="ml-auto text-[10px] text-zinc-600 self-center">
          Haz hover para resaltar · Click para navegar al módulo
        </p>
      </div>

      {/* Canvas scrollable */}
      <div className="overflow-x-auto overflow-y-hidden border border-zinc-800 rounded-xl"
           style={{ maxWidth: '100%' }}>
        <div
          className="relative"
          style={{
            width: CW,
            height: CH,
            backgroundColor: '#09090b',
            backgroundImage: 'radial-gradient(circle, #27272a 1.2px, transparent 1.2px)',
            backgroundSize: '26px 26px',
          }}
        >

          {/* ── Carriles (swimlanes) ── */}
          {[
            { label: '⚡ Ventas & CRM',         y: 28,  h: 112, bg: 'rgba(245,158,11,0.05)',  border: 'rgba(245,158,11,0.22)',  tc: '#f59e0b' },
            { label: '🛒 Compras & Proveedores', y: 218, h: 112, bg: 'rgba(168,85,247,0.05)',  border: 'rgba(168,85,247,0.22)', tc: '#a855f7' },
            { label: '📦 Inventario & Bodega',   y: 402, h: 112, bg: 'rgba(34,197,94,0.04)',   border: 'rgba(34,197,94,0.18)',  tc: '#22c55e' },
          ].map(lane => (
            <div
              key={lane.label}
              className="absolute rounded-xl mx-3"
              style={{ top: lane.y, left: 0, right: 0, height: lane.h,
                background: lane.bg, border: `1px solid ${lane.border}` }}
            >
              <span
                className="absolute -top-[11px] left-4 text-[10px] font-bold px-2.5 py-0.5 rounded-full"
                style={{ color: lane.tc, background: '#09090b', border: `1px solid ${lane.border}` }}
              >
                {lane.label}
              </span>
            </div>
          ))}

          {/* ── SVG: flechas ── */}
          <svg
            className="absolute inset-0 pointer-events-none overflow-visible"
            width={CW} height={CH}
          >
            <defs>
              {edgeColors.map(c => {
                const id = `arr-${c.replace('#', '')}`
                return (
                  <marker key={id} id={id}
                    markerWidth="7" markerHeight="7" refX="5.5" refY="3" orient="auto">
                    <path d="M0,0.5 L0,5.5 L7,3 z" fill={c} />
                  </marker>
                )
              })}
            </defs>

            {EDGES.map((e, i) => {
              const fn = nodeMap[e.from]
              const tn = nodeMap[e.to]
              if (!fn || !tn) return null
              const color  = e.color ?? '#6b7280'
              const isHighlight = connected
                ? (connected.has(e.from) && connected.has(e.to))
                : true
              const [mx, my] = midPoint(fn, tn, e)

              return (
                <g key={i} style={{ opacity: isHighlight ? 1 : 0.12, transition: 'opacity 0.2s' }}>
                  <path
                    d={buildPath(fn, tn, e)}
                    fill="none"
                    stroke={color}
                    strokeWidth={connected && isHighlight && (e.from === hovered || e.to === hovered) ? 2.5 : 1.6}
                    strokeDasharray={e.dashed ? '6,4' : undefined}
                    markerEnd={`url(#arr-${color.replace('#', '')})`}
                    style={{ transition: 'stroke-width 0.15s' }}
                  />
                  {e.label && (
                    <g>
                      <rect
                        x={mx - 24} y={my - 9} width={48} height={12}
                        rx={4} fill="#09090b" opacity={0.85}
                      />
                      <text x={mx} y={my} textAnchor="middle" dominantBaseline="middle"
                        fill={color} fontSize={8.5} fontWeight={700} letterSpacing={0.3}>
                        {e.label}
                      </text>
                    </g>
                  )}
                </g>
              )
            })}
          </svg>

          {/* ── Nodos ── */}
          {NODES.map(n => {
            const isHov  = hovered === n.id
            const dimmed = connected ? !connected.has(n.id) : false

            return (
              <Link
                key={n.id}
                href={n.href}
                onMouseEnter={() => setHovered(n.id)}
                onMouseLeave={() => setHovered(null)}
                style={{
                  position: 'absolute',
                  left:   n.x,
                  top:    n.y,
                  width:  NW,
                  height: NH,
                  background:       '#1c1c1e',
                  borderTop:        `3px solid ${n.color}`,
                  borderRight:      `1px solid ${isHov ? n.color : '#3f3f46'}`,
                  borderBottom:     `1px solid ${isHov ? n.color : '#3f3f46'}`,
                  borderLeft:       `1px solid ${isHov ? n.color : '#3f3f46'}`,
                  borderRadius:     10,
                  boxShadow:        isHov ? `0 0 0 1px ${n.color}55, 0 4px 20px ${n.color}30` : 'none',
                  display:          'flex',
                  alignItems:       'center',
                  gap:              10,
                  padding:          '0 12px',
                  opacity:          dimmed ? 0.2 : 1,
                  zIndex:           isHov ? 20 : 2,
                  transition:       'opacity 0.18s, box-shadow 0.18s, border-color 0.18s',
                  textDecoration:   'none',
                  cursor:           'pointer',
                }}
              >
                {/* Icono */}
                <div style={{ fontSize: 22, lineHeight: 1, flexShrink: 0 }}>{n.icon}</div>

                {/* Texto */}
                <div style={{ minWidth: 0 }}>
                  <p style={{
                    color: '#ffffff',
                    fontSize: 11,
                    fontWeight: 600,
                    lineHeight: 1.2,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}>
                    {n.label}
                  </p>
                  <p style={{
                    color: '#71717a',
                    fontSize: 9,
                    lineHeight: 1.3,
                    marginTop: 2,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}>
                    {n.sub}
                  </p>
                </div>

                {/* Dot indicador top-right */}
                <div style={{
                  position:    'absolute',
                  top:         6,
                  right:       8,
                  width:       6,
                  height:      6,
                  borderRadius: '50%',
                  background:  isHov ? n.color : '#3f3f46',
                  transition:  'background 0.18s',
                }} />
              </Link>
            )
          })}

        </div>
      </div>
    </div>
  )
}
