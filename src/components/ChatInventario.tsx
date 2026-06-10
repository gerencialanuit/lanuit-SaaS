'use client'
import { useState, useRef, useEffect, useTransition } from 'react'

// ─── Tipos ────────────────────────────────────────────────────────────────────
type Role    = 'user' | 'assistant'
type Message = {
  id:        string
  role:      Role
  content:   string
  toolsUsed?: string[]
  error?:    boolean
}

// ─── Sugerencias rápidas ──────────────────────────────────────────────────────
const SUGERENCIAS = [
  'Muéstrame el resumen del sistema',
  '¿Qué productos tienen stock bajo?',
  '¿Cómo está la cartera pendiente de cobro?',
  '¿Cuántas cotizaciones están aprobadas?',
  '¿Cuánto stock tenemos de [referencia]?',
  '¿Cuáles son los proyectos activos?',
  'Ver detalle de cotización [número]',
  '¿Qué clientes tienen saldo vencido?',
]

const TOOL_LABELS: Record<string, string> = {
  buscar_producto:    '🔍 Buscando producto',
  consultar_stock:    '📦 Consultando stock',
  listar_stock_bajo:  '⚠️ Revisando stock bajo',
  ver_movimientos:    '🔄 Leyendo movimientos',
  ver_reservas:       '⏳ Consultando reservas',
  resumen_inventario: '📊 Generando resumen',
  ver_cotizaciones:   '📄 Consultando cotizaciones',
  ver_pedidos:        '🛒 Consultando pedidos',
  ver_proyectos:      '🏗️ Consultando proyectos',
  ver_terceros:       '👥 Buscando terceros',
  ver_compras:        '📥 Consultando compras',
  ver_muestras:       '🎨 Consultando muestras',
  ver_transacciones:  '↕️ Consultando transacciones',
  ver_ubicaciones:        '📍 Consultando ubicaciones',
  ver_saldos_cartera:     '💳 Consultando cartera',
  ver_detalle_cotizacion: '📋 Cargando cotización',
}

// ─── Helper: formatear texto de respuesta ────────────────────────────────────
function FormatText({ text }: { text: string }) {
  // Dividir en párrafos respetando saltos de línea
  const lines = text.split('\n')
  return (
    <div className="space-y-0.5">
      {lines.map((line, i) => {
        if (!line.trim()) return <div key={i} className="h-2" />

        // Línea con viñeta
        if (line.startsWith('• ') || line.startsWith('- ')) {
          const content = line.slice(2)
          return (
            <div key={i} className="flex gap-2">
              <span className="text-amber-500 shrink-0 mt-0.5">•</span>
              <span className="text-zinc-200 text-sm leading-relaxed">
                <InlineBold text={content} />
              </span>
            </div>
          )
        }

        // Encabezado (línea que termina en : y no es muy larga)
        if (line.endsWith(':') && line.length < 60) {
          return (
            <p key={i} className="text-zinc-400 text-xs font-semibold uppercase tracking-wider mt-2 mb-0.5">
              {line.slice(0, -1)}
            </p>
          )
        }

        // Línea normal
        return (
          <p key={i} className="text-zinc-200 text-sm leading-relaxed">
            <InlineBold text={line} />
          </p>
        )
      })}
    </div>
  )
}

function InlineBold({ text }: { text: string }) {
  // Render **bold** text
  const parts = text.split(/\*\*(.*?)\*\*/g)
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1
          ? <strong key={i} className="text-white font-semibold">{part}</strong>
          : <span key={i}>{part}</span>
      )}
    </>
  )
}

// ─── Componente principal ─────────────────────────────────────────────────────
export default function ChatInventario() {
  const [messages,  setMessages]  = useState<Message[]>([])
  const [input,     setInput]     = useState('')
  const [loading,   setLoading]   = useState(false)
  const [toolState, setToolState] = useState<string | null>(null)
  const [, startTransition] = useTransition()
  const bottomRef  = useRef<HTMLDivElement>(null)
  const inputRef   = useRef<HTMLTextAreaElement>(null)

  // Auto-scroll al fondo cuando llegan mensajes
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  // Historial para la API (solo role + content de texto)
  function buildApiMessages() {
    return messages
      .filter(m => !m.error)
      .map(m => ({ role: m.role, content: m.content }))
  }

  async function sendMessage(text: string) {
    if (!text.trim() || loading) return

    const userMsg: Message = {
      id:      crypto.randomUUID(),
      role:    'user',
      content: text.trim(),
    }

    setMessages(prev => [...prev, userMsg])
    setInput('')
    setLoading(true)
    setToolState('Pensando…')

    try {
      const apiMessages = [
        ...buildApiMessages(),
        { role: 'user' as const, content: text.trim() },
      ]

      const res = await fetch('/api/chat', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ messages: apiMessages }),
      })

      const data = await res.json()

      if (!res.ok || data.error) throw new Error(data.error ?? 'Error del servidor')

      // Actualizar toolState mientras procesamos
      if (data.toolsUsed?.length) {
        const lastTool = data.toolsUsed[data.toolsUsed.length - 1]
        setToolState(TOOL_LABELS[lastTool] ?? lastTool)
      }

      const assistantMsg: Message = {
        id:        crypto.randomUUID(),
        role:      'assistant',
        content:   data.reply,
        toolsUsed: data.toolsUsed,
      }

      startTransition(() => {
        setMessages(prev => [...prev, assistantMsg])
      })
    } catch (err) {
      const errMsg: Message = {
        id:      crypto.randomUUID(),
        role:    'assistant',
        content: `⚠️ ${err instanceof Error ? err.message : 'Error al procesar la consulta. Intenta de nuevo.'}`,
        error:   true,
      }
      setMessages(prev => [...prev, errMsg])
    } finally {
      setLoading(false)
      setToolState(null)
      inputRef.current?.focus()
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage(input)
    }
  }

  function clearChat() {
    setMessages([])
    setInput('')
    inputRef.current?.focus()
  }

  const hasMessages = messages.length > 0

  return (
    <div className="flex flex-col h-full">

      {/* ── Header ───────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-center justify-center text-lg">
            🤖
          </div>
          <div>
            <h1 className="font-bold text-white text-base leading-none">Asistente de Inventario</h1>
            <p className="text-xs text-zinc-500 mt-0.5">Inventario, cartera, cotizaciones, proyectos, clientes y más</p>
          </div>
        </div>
        {hasMessages && (
          <button
            onClick={clearChat}
            className="text-xs text-zinc-600 hover:text-zinc-300 transition-colors px-3 py-1.5 rounded-lg hover:bg-zinc-900"
          >
            Limpiar
          </button>
        )}
      </div>

      {/* ── Área de mensajes ─────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">

        {/* Estado vacío / bienvenida */}
        {!hasMessages && (
          <div className="flex flex-col items-center justify-center h-full text-center px-4 py-8 space-y-6">
            <div className="w-16 h-16 bg-amber-500/10 border-2 border-amber-500/20 rounded-2xl flex items-center justify-center text-3xl">
              📦
            </div>
            <div>
              <p className="text-white font-semibold text-lg">¿Qué quieres saber de Lanuit?</p>
              <p className="text-zinc-500 text-sm mt-1">
                Inventario, cartera, cotizaciones, proyectos, pedidos, clientes, compras y más.
              </p>
            </div>

            {/* Sugerencias */}
            <div className="grid grid-cols-2 gap-2 w-full max-w-lg">
              {SUGERENCIAS.map((s, i) => (
                <button
                  key={i}
                  onClick={() => {
                    // Si tiene placeholder, abrir input con el texto
                    if (s.includes('[')) {
                      setInput(s.replace(/\[.*?\]/, ''))
                      inputRef.current?.focus()
                    } else {
                      sendMessage(s)
                    }
                  }}
                  className="text-left text-xs px-3 py-2.5 bg-zinc-900 border border-zinc-800 rounded-xl text-zinc-400 hover:text-zinc-200 hover:border-zinc-700 transition-all leading-snug"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Mensajes */}
        {messages.map(msg => (
          <div
            key={msg.id}
            className={`flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}
          >
            {/* Avatar */}
            <div className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
              msg.role === 'user'
                ? 'bg-amber-500 text-black'
                : 'bg-zinc-800 text-zinc-400'
            }`}>
              {msg.role === 'user' ? 'Tú' : '🤖'}
            </div>

            {/* Burbuja */}
            <div className={`max-w-[82%] rounded-2xl px-4 py-3 ${
              msg.role === 'user'
                ? 'bg-amber-500 text-black rounded-tr-sm'
                : msg.error
                  ? 'bg-red-900/30 border border-red-700/40 rounded-tl-sm'
                  : 'bg-zinc-900 border border-zinc-800 rounded-tl-sm'
            }`}>
              {msg.role === 'user' ? (
                <p className="text-sm font-medium">{msg.content}</p>
              ) : (
                <FormatText text={msg.content} />
              )}

              {/* Herramientas usadas */}
              {msg.toolsUsed?.length ? (
                <div className="flex flex-wrap gap-1 mt-2 pt-2 border-t border-zinc-800">
                  {[...new Set(msg.toolsUsed)].map(t => (
                    <span key={t} className="text-[10px] px-1.5 py-0.5 bg-zinc-800 text-zinc-500 rounded">
                      {TOOL_LABELS[t] ?? t}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        ))}

        {/* Indicador de carga */}
        {loading && (
          <div className="flex gap-3">
            <div className="shrink-0 w-7 h-7 rounded-full bg-zinc-800 flex items-center justify-center text-xs">
              🤖
            </div>
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl rounded-tl-sm px-4 py-3">
              <div className="flex items-center gap-2">
                <div className="flex gap-1">
                  {[0, 1, 2].map(i => (
                    <div
                      key={i}
                      className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-bounce"
                      style={{ animationDelay: `${i * 0.15}s` }}
                    />
                  ))}
                </div>
                {toolState && (
                  <span className="text-xs text-zinc-500 italic">{toolState}</span>
                )}
              </div>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* ── Input ────────────────────────────────────────────────────────── */}
      <div className="px-4 pb-4 pt-2 border-t border-zinc-800/60">
        <div className="flex gap-2 items-end bg-zinc-900 border border-zinc-700 rounded-2xl px-4 py-2.5 focus-within:border-amber-500/40 transition-colors">
          <textarea
            ref={inputRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Escribe tu pregunta... (Enter para enviar)"
            rows={1}
            disabled={loading}
            className="flex-1 bg-transparent text-sm text-white placeholder:text-zinc-600 resize-none focus:outline-none max-h-32 disabled:opacity-50"
            style={{ fieldSizing: 'content' } as React.CSSProperties}
          />
          <button
            onClick={() => sendMessage(input)}
            disabled={!input.trim() || loading}
            className="shrink-0 w-8 h-8 bg-amber-500 hover:bg-amber-400 disabled:opacity-30 disabled:cursor-not-allowed text-black rounded-xl flex items-center justify-center transition-all"
            title="Enviar (Enter)"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
              <path d="M3.105 2.289a.75.75 0 00-.826.95l1.414 4.925A1.5 1.5 0 005.135 9.25h6.115a.75.75 0 010 1.5H5.135a1.5 1.5 0 00-1.442 1.086l-1.414 4.926a.75.75 0 00.826.95 28.896 28.896 0 0015.293-7.154.75.75 0 000-1.115A28.897 28.897 0 003.105 2.289z" />
            </svg>
          </button>
        </div>
        <p className="text-[10px] text-zinc-700 text-center mt-1.5">
          Shift+Enter para nueva línea · Powered by Claude
        </p>
      </div>
    </div>
  )
}
