'use client'
import { useState, useRef, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { supabaseBrowser } from '@/lib/supabase-browser'
import { registrarEvidencia, eliminarEvidencia } from '@/app/actions'

type Evidencia = {
  id:           string
  storage_path: string
  url:          string
  nombre:       string | null
  descripcion:  string | null
  tipo:         string | null
  created_at:   string
}

type Props = {
  despachoId: string
  evidencias: Evidencia[]
}

const BUCKET = 'evidencias-despachos'

const SECCIONES = [
  {
    tipo:     'despacho' as const,
    titulo:   'Evidencia fotográfica de despacho',
    icono:    '🏭',
    subtitulo: 'Fotos tomadas al momento de la salida de bodega',
  },
  {
    tipo:     'entrega' as const,
    titulo:   'Evidencia fotográfica de entrega',
    icono:    '📍',
    subtitulo: 'Fotos tomadas al momento de la entrega en obra',
  },
] as const

const fmtFecha = (iso: string) =>
  new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })

export default function EvidenciasDespacho({ despachoId, evidencias: init }: Props) {
  const router                       = useRouter()
  const [items, setItems]            = useState<Evidencia[]>(init)
  const [lightbox, setLightbox]      = useState<Evidencia | null>(null)
  const [isPending, startTransition] = useTransition()

  // Un estado de carga y error por sección
  const [uploading, setUploading] = useState<Record<string, boolean>>({ despacho: false, entrega: false })
  const [progress,  setProgress]  = useState<Record<string, string | null>>({ despacho: null, entrega: null })
  const [errors,    setErrors]    = useState<Record<string, string | null>>({ despacho: null, entrega: null })

  const refDespacho = useRef<HTMLInputElement>(null)
  const refEntrega  = useRef<HTMLInputElement>(null)
  const fileRefs    = { despacho: refDespacho, entrega: refEntrega }

  // ── Subida ─────────────────────────────────────────────────────────────
  async function handleFiles(files: FileList | null, tipo: 'despacho' | 'entrega') {
    if (!files || files.length === 0) return
    setErrors(prev  => ({ ...prev, [tipo]: null }))
    setUploading(prev => ({ ...prev, [tipo]: true }))

    const newItems: Evidencia[] = []

    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      setProgress(prev => ({ ...prev, [tipo]: `Subiendo ${i + 1} de ${files.length}: ${file.name}` }))

      if (!file.type.startsWith('image/')) {
        setErrors(prev => ({ ...prev, [tipo]: `"${file.name}" no es una imagen válida` }))
        continue
      }
      if (file.size > 8 * 1024 * 1024) {
        setErrors(prev => ({ ...prev, [tipo]: `"${file.name}" supera el límite de 8 MB` }))
        continue
      }

      const ext         = file.name.split('.').pop() ?? 'jpg'
      const storagePath = `despachos/${despachoId}/${tipo}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`

      const { error: uploadErr } = await supabaseBrowser.storage
        .from(BUCKET)
        .upload(storagePath, file, { cacheControl: '3600', upsert: false })

      if (uploadErr) {
        setErrors(prev => ({ ...prev, [tipo]: `Error subiendo "${file.name}": ${uploadErr.message}` }))
        continue
      }

      const { data: urlData } = supabaseBrowser.storage.from(BUCKET).getPublicUrl(storagePath)
      const url = urlData.publicUrl

      try {
        const { id } = await registrarEvidencia({
          despacho_id:  despachoId,
          storage_path: storagePath,
          url,
          nombre:       file.name,
          tipo,
        })
        newItems.push({ id, storage_path: storagePath, url, nombre: file.name, descripcion: null, tipo, created_at: new Date().toISOString() })
      } catch (e: any) {
        setErrors(prev => ({ ...prev, [tipo]: e.message ?? 'Error registrando evidencia' }))
      }
    }

    setItems(prev => [...newItems, ...prev])
    setUploading(prev => ({ ...prev, [tipo]: false }))
    setProgress(prev  => ({ ...prev, [tipo]: null }))
    const ref = fileRefs[tipo].current
    if (ref) ref.value = ''
    router.refresh()
  }

  // ── Eliminar ───────────────────────────────────────────────────────────
  function handleDelete(ev: Evidencia) {
    if (!confirm(`¿Eliminar la foto "${ev.nombre ?? 'sin nombre'}"?`)) return
    startTransition(async () => {
      await supabaseBrowser.storage.from(BUCKET).remove([ev.storage_path])
      try {
        await eliminarEvidencia({ evidencia_id: ev.id, despacho_id: despachoId })
        setItems(prev => prev.filter(i => i.id !== ev.id))
        if (lightbox?.id === ev.id) setLightbox(null)
        router.refresh()
      } catch (e: any) {
        // silencio — raro que falle si storage ya fue borrado
      }
    })
  }

  // ── Render de una sección ──────────────────────────────────────────────
  function renderSeccion(sec: typeof SECCIONES[number]) {
    const fotos      = items.filter(e => (e.tipo ?? 'entrega') === sec.tipo)
    const isUploading = uploading[sec.tipo]
    const prog        = progress[sec.tipo]
    const err         = errors[sec.tipo]

    return (
      <div key={sec.tipo} className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">

        {/* Header de sección */}
        <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span>{sec.icono}</span>
            <div>
              <h3 className="text-sm font-semibold text-white">{sec.titulo}</h3>
              <p className="text-[10px] text-zinc-500 mt-0.5">{sec.subtitulo}</p>
            </div>
            {fotos.length > 0 && (
              <span className="ml-1 px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 text-xs font-semibold">
                {fotos.length}
              </span>
            )}
          </div>
          <button
            onClick={() => fileRefs[sec.tipo].current?.click()}
            disabled={isUploading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-400 hover:text-white text-xs font-semibold transition-colors disabled:opacity-50 shrink-0"
          >
            {isUploading ? (
              <>
                <span className="inline-block w-3 h-3 border-2 border-zinc-500 border-t-amber-400 rounded-full animate-spin" />
                Subiendo…
              </>
            ) : '📷 Agregar fotos'}
          </button>
          <input
            ref={fileRefs[sec.tipo]}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={e => handleFiles(e.target.files, sec.tipo)}
          />
        </div>

        <div className="p-4 space-y-3">
          {prog && (
            <p className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
              ⏳ {prog}
            </p>
          )}
          {err && (
            <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
              {err}
            </p>
          )}

          {fotos.length > 0 ? (
            <div className="grid grid-cols-3 gap-3">
              {fotos.map(ev => (
                <div key={ev.id} className="relative group rounded-lg overflow-hidden bg-zinc-900 border border-zinc-800">
                  <button onClick={() => setLightbox(ev)} className="block w-full aspect-square relative">
                    <Image
                      src={ev.url}
                      alt={ev.nombre ?? 'Evidencia'}
                      fill
                      sizes="160px"
                      className="object-cover"
                      unoptimized
                    />
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                      <span className="text-white text-lg opacity-0 group-hover:opacity-100 transition-opacity">🔍</span>
                    </div>
                  </button>
                  <div className="px-2 py-1.5">
                    <p className="text-[10px] text-zinc-500 truncate">{fmtFecha(ev.created_at)}</p>
                    {ev.descripcion && (
                      <p className="text-[10px] text-zinc-400 truncate mt-0.5">{ev.descripcion}</p>
                    )}
                  </div>
                  <button
                    onClick={() => handleDelete(ev)}
                    disabled={isPending}
                    title="Eliminar foto"
                    className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/70 hover:bg-red-600 text-white text-xs flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-6 text-center">
              <p className="text-xs text-zinc-600">Sin fotos registradas</p>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <>
      {/* Dos secciones apiladas */}
      <div className="space-y-4">
        {SECCIONES.map(sec => renderSeccion(sec))}
      </div>

      {/* Lightbox compartido */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <div className="relative max-w-3xl w-full" onClick={e => e.stopPropagation()}>
            <img
              src={lightbox.url}
              alt={lightbox.nombre ?? 'Evidencia'}
              className="w-full h-auto max-h-[80vh] object-contain rounded-lg"
            />
            <div className="flex items-center justify-between mt-3 px-1">
              <div>
                <p className="text-sm text-white font-semibold">{lightbox.nombre ?? 'Sin nombre'}</p>
                {lightbox.descripcion && (
                  <p className="text-xs text-zinc-400 mt-0.5">{lightbox.descripcion}</p>
                )}
                <p className="text-xs text-zinc-500 mt-0.5">{fmtFecha(lightbox.created_at)}</p>
              </div>
              <div className="flex gap-2">
                <a
                  href={lightbox.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-semibold transition-colors"
                  onClick={e => e.stopPropagation()}
                >
                  🔗 Abrir original
                </a>
                <button
                  onClick={() => setLightbox(null)}
                  className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-400 text-xs transition-colors"
                >
                  ✕ Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
