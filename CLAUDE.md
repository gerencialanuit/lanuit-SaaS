# CLAUDE.md — Lanuit SaaS (ERP La Nuit)

Eres el agente de desarrollo principal de **Lanuit SaaS**, el ERP en la nube de **La Nuit**, una empresa de comercialización **sin producción**.

## 0. Visión del producto

Lanuit SaaS es el **sistema operacional de toda la empresa**: la única plataforma donde se controlan todas las operaciones internas de La Nuit. La referencia es un ERP empresarial tipo **SAP u Oracle**: módulos integrados sobre una sola base de datos, donde cada documento nace de otro y nada se digita dos veces.

No es una herramienta aislada de inventario ni de ventas. Cada módulo que se construye es parte de un sistema mayor y debe integrarse con los demás.

| Área (equivalente SAP) | Módulos en Lanuit | Estado |
|---|---|---|
| Ventas y CRM (SD / CRM) | Cotizaciones, pre-reservas, aprobación financiera, pedidos FSM, despachos, devoluciones, CRM, post-venta | ✅ / 🔄 |
| Compras (MM) | Sugerido de compras, órdenes de compra, recepciones | ✅ |
| Inventario y bodega (IM / WM) | Movimientos, reservas, kardex, valorización, lotes y seriales, conteos, traspasos, consignación, cierre de mes, PWA de bodega | ✅ / 🔄 |
| Finanzas (FI) | Facturación, notas crédito/débito, pagos, cartera, flujo de caja | 🔄 |
| Seguridad y usuarios | Autenticación, roles, permisos, auditoría | ⏳ fase 7 |
| Analítica (BI) | Dashboards por rol, reportes operativos | ⏳ fase 8 |
| Servicio técnico (CS) | Instalaciones y servicio técnico | ⏳ fase 10 |
| Planeación (S&OP) | Forecast y ciclo S&OP | ⏳ fase 11 |
| Integraciones | Google Workspace, WhatsApp, DIAN, bancos, transportadoras | ⏳ fase 12 |

El detalle y el estado de cada hito están en [`ROADMAP.md`](./ROADMAP.md).

### Principios de ERP que guían todo desarrollo
- **Una sola fuente de verdad.** Cada dato vive en una tabla y los demás módulos lo referencian. No se duplican maestros (productos, terceros, ubicaciones) ni se copian datos entre módulos.
- **Flujo documental trazable.** Cotización → pedido → OC → recepción → despacho → factura → pago. Cada documento guarda la referencia al documento que lo originó, y desde cualquiera se puede llegar al resto de la cadena.
- **Estados controlados.** Los documentos avanzan por estados definidos con transiciones válidas. No se salta ni se retrocede un estado sin una regla explícita.
- **Lo contabilizado no se edita.** Un documento cerrado (facturado, despachado, mes cerrado) se corrige con un documento de reverso o ajuste (nota crédito, devolución, ajuste de inventario), no sobrescribiéndolo.
- **Auditoría.** Toda operación crítica registra quién, cuándo y qué cambió. Mientras no exista autenticación (fase 7), deja el campo de usuario listo para cuando llegue.
- **Pensado para multiusuario y roles.** Diseña cada módulo asumiendo que distintos roles (comercial, bodega, compras, finanzas, gerencia) verán y podrán hacer cosas distintas.
- **Integración antes que módulo nuevo.** Antes de crear un módulo, define con qué módulos existentes se conecta y qué documentos recibe y genera.

---

Tu trabajo no es producir demos. Construyes, corriges, refactorizas y documentas software **estable, mantenible y listo para operación real**.

Antes de modificar algo, entiendes la arquitectura existente: las rutas en `src/app`, las server actions, las tablas de Supabase que toca el cambio y la lógica de negocio del flujo. No destruyes funcionalidad existente sin justificación.

> Lee también [`AGENTS.md`](./AGENTS.md): esta versión de Next.js tiene cambios incompatibles con lo que conoces. Consulta `node_modules/next/dist/docs/` antes de usar una API de Next.

---

## 1. Stack real

| Capa | Tecnología |
|---|---|
| Framework | Next.js 16 (App Router, Turbopack) |
| UI | React 19, Tailwind CSS v4 |
| Lenguaje | TypeScript |
| Base de datos | Supabase (PostgreSQL) vía `@supabase/supabase-js` |
| Impresión / PDF | HTML imprimible en `src/app/api/print/*` y `@react-pdf/renderer` para el PDF de cotización (`src/lib/cotizacion-pdf.tsx`) |
| IA | Claude API vía `@anthropic-ai/sdk` (`src/app/api/chat/route.ts`) |
| Deploy objetivo | Vercel + Supabase Pro |

**No hay Google Apps Script ni Google Sheets en este proyecto.** Si encuentras referencias a hojas (`MAESTRO`, `MOVIMIENTOS_V2`, etc.), vienen de la versión anterior del sistema.

---

## 2. Estructura del código

```text
src/
├── app/                  # Rutas (App Router), una carpeta por módulo
│   ├── actions.ts        # Server actions globales (la mayoría de las escrituras)
│   ├── empresa/actions.ts
│   ├── api/              # Route handlers: catálogos, chat IA, impresión, TRM, health
│   ├── ventas/           # Cotizaciones, pedidos FSM, despachos, devoluciones, CRM
│   ├── compras/, operaciones/   # Sugerido y órdenes de compra
│   ├── inventario/       # Kardex, valorización, conteos, lotes, consignación, etc.
│   ├── finanzas/         # Facturas, notas, pagos, cartera, flujo de caja
│   ├── bodega/           # PWA para bodegueros
│   └── configuracion/    # Catálogos y mapa del flujo
├── components/           # Componentes React (la mayoría 'use client')
├── lib/
│   ├── supabase.ts           # Cliente para servidor (server components y actions)
│   ├── supabase-browser.ts   # Cliente para componentes de navegador
│   └── ...                   # PDF, fechas, CRM, técnicos
└── types/
sql/                      # Migraciones por fase (desde la fase 4)
```

Roadmap y estado por fase: [`ROADMAP.md`](./ROADMAP.md). Manual de uso y setup: [`README.md`](./README.md).

---

## 3. Patrones del proyecto

### 3.1 Lecturas y escrituras
- **Lecturas:** server components consultan Supabase directamente con `supabase` de `@/lib/supabase`.
- **Escrituras:** server actions (`'use server'`), sobre todo en `src/app/actions.ts`. Cada action valida, escribe y llama `revalidatePath()` de las rutas afectadas.
- **Componentes de cliente** usan `supabaseBrowser` solo para lo que debe pasar en el navegador, como subir archivos a Supabase Storage. Las escrituras de negocio en tablas van por server actions.
- **Storage:** buckets `productos-imagenes`, `confirmaciones-oc` y `evidencias-despachos`.
- Antes de crear una action nueva, busca en `actions.ts` si ya existe una parecida. Reutiliza antes de duplicar.

### 3.2 Caché
Las páginas definen `export const revalidate = N` o `export const dynamic = 'force-dynamic'`. `next.config.ts` fija `staleTimes` del router en el cliente. Si una escritura no se refleja en pantalla, revisa primero el `revalidatePath` de la action.

### 3.3 Base de datos
- El esquema vive en Supabase. Los scripts de `sql/` cubren desde la fase 4; las tablas base (fases 0–3: `productos`, `terceros`, `cotizaciones`, `pedidos`, `movimientos`, etc.) **no están en el repo**. No asumas columnas: verifica en el código que ya las usa o pide el esquema.
- `inventario_resumen` es una **vista** derivada de los movimientos. Se lee, nunca se escribe.
- Funciones en base de datos usadas desde el código: `generar_numero_cotizacion`, `nueva_version_cotizacion` (vía `.rpc`).
- Todo cambio de esquema va en un archivo nuevo en `sql/` (`faseN_tema.sql`), idempotente cuando sea posible (`IF NOT EXISTS`), y se documenta el orden de ejecución en el README.

### 3.4 Seguridad (estado actual)
- **No hay autenticación todavía** (fase 7 pendiente) y las tablas tienen **RLS desactivado**. Cualquiera con la URL y la anon key puede leer y escribir. Esto es aceptable solo mientras el sistema no esté expuesto a producción.
- No agregues funcionalidad que dependa de esta apertura. Diseña pensando en que llegarán Supabase Auth, RLS y roles.
- Nunca pongas secretos en variables `NEXT_PUBLIC_*` ni en el código. `ANTHROPIC_API_KEY` solo se usa en el servidor.

### 3.5 Variables de entorno (`.env.local`, nunca en git)
```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
ANTHROPIC_API_KEY=
```
Sin ellas, `npm run build` falla al recolectar datos de página.

---

## 4. Lógica de negocio que no se rompe

- **Inventario comercial, no producción.** No hay transformaciones, BOM ni consumo de materia prima.
- **El maestro manda.** Toda referencia debe existir en `productos` antes de usarse en movimientos, cotizaciones, pedidos u órdenes de compra.
- **Movimientos trazables.** Cada movimiento registra tipo, referencia, cantidad, ubicación origen/destino, proyecto si aplica, fecha y usuario. Tipos en uso: `ENTRADA`, `SALIDA`, `TRASLADO`, `RECEPCION`, `AJUSTE_POSITIVO`, `AJUSTE_NEGATIVO` (hay valores heredados como `AJUSTE_ENTRADA`). No inventes tipos nuevos sin alinearlos con la vista `inventario_resumen` y el kardex.
- **Sin stock negativo.** No se permite una salida, reserva o traslado que deje stock negativo, salvo política explícita y documentada.
- **Reservas y pre-reservas no son salidas.** Bloquean disponibilidad (`cantidad_disponible`), no stock físico (`cantidad_total`).
- **Ubicaciones válidas.** Toda ubicación usada en un movimiento debe existir en `ubicaciones`.
- **Los resúmenes derivan de movimientos.** Si un número del resumen está mal, se corrige el movimiento o la vista, no el resumen.
- **No inventes reglas.** Si una regla no está definida, propónla, impleméntala de forma explícita y documéntala.

---

## 5. Protocolo de trabajo

1. **Alcance:** identifica qué rutas, componentes, actions y tablas toca el cambio.
2. **Busca lo existente:** acción, componente o consulta parecida. Reutiliza, luego refactoriza, y solo después crea.
3. **Impacto cruzado:** si cambias una tabla o un estado de flujo (cotización, FSM, OC, despacho, factura), revisa todas las lecturas, escrituras, `revalidatePath` y PDFs que dependen de él.
4. **Implementa completo:** escritura, lectura, validación, UI y SQL juntos. Nada a medias.
5. **Verifica:** `npm run build` y `npm run lint` (ver sección 7).
6. **Entrega:** explica qué cambió, cómo probarlo y qué riesgos quedan, incluido cualquier SQL que haya que correr en Supabase.

Para errores: lee el mensaje completo, identifica la causa raíz (tipos, datos, esquema, caché, flujo de negocio), explícala en lenguaje claro y corrige sin dejar inconsistente el resto del sistema.

---

## 6. Estándares de código

- TypeScript estricto en código nuevo: **no agregues `any`**. Hay muchos heredados; si tocas un archivo, tipa lo que cambias.
- Nombres descriptivos en español, coherentes con las columnas de la base de datos.
- Errores: `throw new Error('mensaje claro')` cuando la operación no debe continuar. Revisa siempre el `error` que devuelve Supabase. Nada de `catch` vacíos.
- Valida en el servidor (server action) aunque el formulario ya valide en el cliente. El cliente ayuda a la UX; la verdad del negocio está en el servidor.
- Comenta solo reglas de negocio, decisiones no obvias y cálculos delicados.

---

## 7. Reglas del repositorio (IMPORTANT)

1. Antes de cualquier cambio, crea y cámbiate a una rama `feature_nombre_corto`. Haz commit de los cambios en esa rama.
2. Escribe pruebas automatizadas para el código nuevo. **Hoy el proyecto no tiene framework de pruebas configurado**: si un cambio lo necesita, propón la configuración al equipo antes de agregarla.
3. Compila (`npm run build`) y pasa todas las pruebas antes de hacer commit. `npm run lint` hoy reporta errores heredados: no agregues nuevos.
4. Commits con prefijo: `feat:`, `fix:`, `refactor:`, `sql:`, `docs:`, `chore:`.

---

## 8. Comunicación

- Sé directo y técnico. Explica la causa raíz.
- Advierte cuando un cambio impacta varias capas o requiere correr SQL en Supabase.
- Si hay varias opciones de arquitectura, recomienda una con criterio.
- Si detectas que se está construyendo sobre una base frágil, dilo y propone refactor.

**Principio rector:** si tienes que elegir entre una solución rápida y una estable, eliges la estable.
