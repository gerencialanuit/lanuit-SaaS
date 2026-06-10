import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import Sidebar from '@/components/Sidebar'
import TRMWidget from '@/components/TRMWidget'
import NewsTicker from '@/components/NewsTicker'
import { supabase } from '@/lib/supabase'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'Lunix Lanuit Cloud',
  description: 'Sistema de administración de inventario',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Lunix Bodega',
  },
  other: {
    'mobile-web-app-capable': 'yes',
  },
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: '#f59e0b',
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Cargamos mensajes activos del ticker
  const { data: tickerData } = await supabase
    .from('ticker_mensajes')
    .select('id, mensaje, orden')
    .eq('activo', true)
    .order('orden', { ascending: true })

  const tickerMensajes = (tickerData ?? []) as { id: string; mensaje: string; orden: number }[]

  return (
    <html lang="es">
      <body className={inter.className}>
        <div className="flex h-screen bg-black text-zinc-100">
          <Sidebar />
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* ── Barra superior ── */}
            <div className="h-11 shrink-0 flex items-center border-b border-zinc-900 bg-black overflow-visible relative z-40">
              {/* Ticker izquierda — ocupa el espacio restante */}
              <NewsTicker mensajes={tickerMensajes} />
              {/* TRM derecha — siempre fijo */}
              <div className="shrink-0 pl-4 pr-5 flex items-center h-full border-l border-zinc-900">
                <TRMWidget />
              </div>
            </div>
            {/* ── Contenido ── */}
            <main className="flex-1 overflow-auto p-6">
              {children}
            </main>
          </div>
        </div>
      </body>
    </html>
  )
}
