'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import SystemStatus from './SystemStatus'
import TickerAdmin from './TickerAdmin'

type Badges = { prereservas: number; financiera: number; fsm: number }

const BADGE_HREFS: Record<string, keyof Badges> = {
  '/ventas/prereservas':            'prereservas',
  '/ventas/aprobacion-financiera':  'financiera',
  '/aprobacion-fsm':                'fsm',
}

const nav = [
  { label: 'VENTAS', items: [
    { href: '/terceros',            icon: '👥', label: 'Terceros'             },
    { href: '/proyectos',           icon: '🗂️', label: 'Proyectos'           },
    { href: '/ventas/cotizaciones',           icon: '📄', label: 'Cotizaciones'           },
    { href: '/ventas/prereservas',            icon: '🔒', label: 'Aprobar P-Reservas'      },
    { href: '/ventas/aprobacion-financiera', icon: '🏦', label: 'Aprob. Financiera'       },
    { href: '/ventas/saldos',               icon: '💰', label: 'Saldos y Cartera'        },
    { href: '/ventas/solicitudes',          icon: '📋', label: 'Solicitudes Comerciales' },
    { href: '/ventas',              icon: '🛒', label: 'Pedidos FSM'          },
    { href: '/ventas/despachos',    icon: '🚚', label: 'Despachos'            },
    { href: '/ventas/devoluciones', icon: '↩️', label: 'Devoluciones'         },
    { href: '/ventas/proyectos',    icon: '📌', label: 'CRM'                  },
    { href: '/ventas/post-ventas',  icon: '🛡', label: 'Post-Ventas'          },
  ]},
  { label: 'OPERACIONES', items: [
    { href: '/',              icon: '📊', label: 'Dashboard'     },
    { href: '/movimientos',   icon: '🔄', label: 'Movimientos'   },
    { href: '/reservas',       icon: '📦', label: 'Reservas'           },
    { href: '/aprobacion-fsm', icon: '✅', label: 'Pte x Aprobar FSM'  },
    { href: '/transacciones',  icon: '🧾', label: 'Transacciones'      },
    { href: '/compras',                    icon: '🛒', label: 'Sugerido Compras' },
    { href: '/operaciones/ordenes-compra', icon: '📋', label: 'Órdenes de Compra'  },
  ]},
  { label: 'INVENTARIO', items: [
    { href: '/inventario',                    icon: '📊', label: 'Reportes'           },
    { href: '/inventario/kardex',             icon: '📋', label: 'Kardex'             },
    { href: '/inventario/valorizacion',       icon: '💎', label: 'Valorización'       },
    { href: '/inventario/valorizacion/fifo',  icon: '🔢', label: 'FIFO'               },
    { href: '/inventario/niveles',            icon: '📉', label: 'Niveles Stock'       },
    { href: '/inventario/alertas',            icon: '🔔', label: 'Alertas Stock'       },
    { href: '/inventario/traspasos',          icon: '🔄', label: 'Traspasos'           },
    { href: '/inventario/ajustes',            icon: '✏️', label: 'Ajustes'             },
    { href: '/inventario/clasificacion-abc',  icon: '📈', label: 'Clasificación ABC'   },
    { href: '/inventario/lotes',              icon: '🏷️', label: 'Lotes'               },
    { href: '/inventario/seriales',           icon: '🔖', label: 'Números de Serie'    },
    { href: '/inventario/etiquetas',          icon: '🖨️', label: 'Etiquetas'           },
    { href: '/inventario/conteos',            icon: '🔍', label: 'Conteos Cíclicos'    },
    { href: '/inventario/inventario-anual',  icon: '📦', label: 'Inventario Anual'     },
    { href: '/inventario/reporte-ira',       icon: '🎯', label: 'Reporte IRA'           },
    { href: '/inventario/cuarentena',        icon: '⚠️', label: 'Cuarentena'            },
    { href: '/inventario/mermas',            icon: '📉', label: 'Mermas'                },
    { href: '/inventario/cierre-mes',        icon: '📸', label: 'Cierre de Mes'         },
    { href: '/inventario/consignacion',      icon: '🤝', label: 'Consignaciones'         },
  ]},
  { label: 'FINANZAS', items: [
    { href: '/finanzas/facturas',     icon: '🧾', label: 'Facturas'          },
    { href: '/finanzas/cartera',      icon: '📊', label: 'Cartera & Aging'   },
    { href: '/finanzas/pagos',        icon: '💳', label: 'Pagos / Recibos'   },
    { href: '/finanzas/notas-credito',icon: '📝', label: 'Notas C/D'         },
    { href: '/finanzas/flujo-caja',   icon: '📈', label: 'Flujo de Caja'     },
  ]},
  { label: 'BODEGA', items: [
    { href: '/bodega', icon: '📱', label: 'App Bodeguero (PWA)' },
  ]},
  { label: 'CATÁLOGOS', items: [
    { href: '/productos',              icon: '📋', label: 'Maestro'         },
    { href: '/ubicaciones',            icon: '📍', label: 'Ubicaciones'     },
    { href: '/configuracion',          icon: '⚙️', label: 'Listas'          },
    { href: '/empresa',                icon: '🏢', label: 'Empresa'         },
    { href: '/configuracion/flujo',    icon: '🗺️', label: 'Flujo del Sistema' },
  ]},
  { label: 'ASISTENTE IA', items: [
    { href: '/chat', icon: '🤖', label: 'Chat IA' },
  ]},
]

export default function Sidebar() {
  const path = usePathname()
  const [badges, setBadges] = useState<Badges>({ prereservas: 0, financiera: 0, fsm: 0 })

  useEffect(() => {
    function fetchBadges() {
      fetch('/api/nav-badges').then(r => r.json()).then(setBadges).catch(() => {})
    }
    fetchBadges()
    const interval = setInterval(fetchBadges, 60_000)
    return () => clearInterval(interval)
  }, [])

  const allHrefs  = nav.flatMap(g => g.items.map(i => i.href))
  const activeHref = allHrefs
    .filter(h => path === h || (h !== '/' && path.startsWith(h + '/')))
    .sort((a, b) => b.length - a.length)[0] ?? null

  return (
    <aside className="
      group/sidebar
      w-14 hover:w-[260px]
      transition-[width] duration-300 ease-in-out
      bg-black border-r border-zinc-900
      flex flex-col overflow-hidden shrink-0
    ">

      {/* ── Logo ── */}
      <div className="px-2 group-hover/sidebar:px-4 py-4 border-b border-zinc-900 transition-[padding] duration-300">
        <div className="flex items-center gap-0 group-hover/sidebar:gap-3">
          <div className="w-10 h-10 bg-zinc-900 border-2 border-amber-500 rounded-xl flex items-center justify-center font-black text-amber-500 text-sm tracking-widest shrink-0">
            LX
          </div>
          {/* Texto solo visible expandido */}
          <div className="overflow-hidden whitespace-nowrap w-0 group-hover/sidebar:w-auto opacity-0 group-hover/sidebar:opacity-100 transition-all duration-300">
            <p className="font-black text-lg text-white leading-none tracking-tight">Lunix</p>
            <p className="text-[13px] font-medium text-zinc-400 leading-none mt-1">Lanuit Cloud</p>
          </div>
        </div>
      </div>

      {/* ── Estado del sistema ── */}
      <SystemStatus />

      {/* ── Nav ── */}
      <nav className="flex-1 px-1.5 group-hover/sidebar:px-3 py-4 space-y-5 overflow-y-auto overflow-x-visible transition-[padding] duration-300">
        {nav.map(group => (
          <div key={group.label}>

            {/* Título de grupo — solo visible expandido */}
            <p className="
              h-4 mb-1.5 px-2
              text-[10px] text-zinc-600 font-semibold tracking-widest uppercase whitespace-nowrap
              overflow-hidden w-0 group-hover/sidebar:w-auto
              opacity-0 group-hover/sidebar:opacity-100
              transition-all duration-300
            ">
              {group.label}
            </p>

            {group.items.map(item => {
              const active = item.href === activeHref
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={item.label}
                  className={`
                    relative flex items-center
                    justify-center group-hover/sidebar:justify-start
                    gap-0 group-hover/sidebar:gap-2.5
                    px-2 group-hover/sidebar:px-3 py-2
                    rounded-md text-sm
                    transition-all duration-200
                    ${active
                      ? 'text-amber-400 bg-amber-500/10'
                      : 'text-white hover:text-white hover:bg-zinc-900/60'
                    }
                  `}
                >
                  {/* Indicador activo */}
                  {active && (
                    <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-4 bg-amber-500 rounded-full
                      opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-300" />
                  )}

                  {/* Icono — siempre visible, con badge encima cuando está colapsado */}
                  <span className="relative text-base leading-none shrink-0">
                    {item.icon}
                    {(() => {
                      const key = BADGE_HREFS[item.href]
                      const count = key ? badges[key] : 0
                      return count > 0 ? (
                        <span className="absolute -top-1.5 -right-1.5 group-hover/sidebar:hidden min-w-[14px] h-[14px] px-0.5 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center leading-none">
                          {count > 99 ? '99+' : count}
                        </span>
                      ) : null
                    })()}
                  </span>

                  {/* Label — solo visible expandido, con badge al lado */}
                  <span className={`
                    flex items-center gap-1.5
                    whitespace-nowrap overflow-visible
                    w-0 group-hover/sidebar:w-auto
                    opacity-0 group-hover/sidebar:opacity-100
                    transition-all duration-300
                    ${active ? 'font-medium' : ''}
                  `}>
                    {item.label}
                    {(() => {
                      const key = BADGE_HREFS[item.href]
                      const count = key ? badges[key] : 0
                      return count > 0 ? (
                        <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center leading-none">
                          {count > 99 ? '99+' : count}
                        </span>
                      ) : null
                    })()}
                  </span>
                </Link>
              )
            })}
          </div>
        ))}
      </nav>

      {/* ── Avisos ticker ── */}
      <TickerAdmin />

      {/* ── Footer ── */}
      <div className="px-2 group-hover/sidebar:px-4 py-3 border-t border-zinc-900 transition-[padding] duration-300">
        <p className="
          text-[10px] text-zinc-700 tracking-wide whitespace-nowrap
          overflow-hidden w-0 group-hover/sidebar:w-auto
          opacity-0 group-hover/sidebar:opacity-100
          transition-all duration-300
        ">
          v0.1.0 · Lanuit © 2026
        </p>
        {/* Punto decorativo cuando está colapsado */}
        <div className="w-1.5 h-1.5 rounded-full bg-zinc-800 mx-auto group-hover/sidebar:hidden" />
      </div>

    </aside>
  )
}
