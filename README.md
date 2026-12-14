# Lanuit SaaS — ERP Cloud

Sistema ERP empresarial desarrollado para **La Nuit** sobre Next.js 16 + Supabase.

Lanuit SaaS es el **sistema operacional de toda la empresa**: una sola plataforma para controlar todas las operaciones internas de La Nuit, al estilo de un ERP como SAP u Oracle. Integra en una misma base de datos los módulos críticos de la compañía (ventas y CRM, compras, inventario y bodega, finanzas, y más adelante seguridad, BI, servicio técnico, planeación S&OP e integraciones externas), de modo que cada documento nace del anterior y nada se digita dos veces.

Hoy cubre el ciclo completo del negocio, desde la oportunidad comercial hasta el recaudo, y la gestión avanzada de inventario.

---

## Estado del proyecto

| Fase | Módulo | Estado |
|---|---|---|
| 0 | Cimientos (maestros, layout, IA) | ✅ Completa |
| 1 | Inventario Core | ✅ Completa |
| 2 | Ventas y CRM | ✅ Completa |
| 3 | FSM y Órdenes de Compra | ✅ Completa |
| 4 | Despacho y Entrega | ✅ Completa |
| 5 | Administración Avanzada de Inventario | 🔄 En progreso |
| 6 | Facturación y Cartera | 🔄 En progreso |
| 7 | Autenticación y Permisos | ⏳ Pendiente |
| 8–14 | BI, Notificaciones, Integraciones, Go-Live | ⏳ Pendiente |

> Roadmap detallado: [`ROADMAP.md`](./ROADMAP.md)

---

## Stack tecnológico

| Capa | Tecnología |
|---|---|
| Framework | Next.js 16 (App Router + Turbopack) |
| Base de datos | Supabase (PostgreSQL) |
| Estilos | Tailwind CSS v4 |
| Lenguaje | TypeScript |
| Impresión / PDF | HTML imprimible en `/api/print/*` (cotización, factura, picking, remisión) y `@react-pdf/renderer` para el PDF de cotización |
| IA | Claude API (asistente de inventario) |
| Deploy (objetivo) | Vercel + Supabase Pro |

---

## Módulos disponibles

### Ventas
- **Cotizaciones** — creación, versionado, historial, PDF imprimible
- **Pre-reservas** — vinculadas a cotizaciones con aprobación
- **Aprobación Financiera** — flujo de autorización con montos
- **Pedidos FSM** — órdenes de venta con estados automáticos
- **Despachos** — picking list, remisión PDF, evidencias fotográficas
- **Devoluciones** — retorno de mercancía con trazabilidad
- **CRM Kanban** — pipeline comercial por fases, visitas y actividades
- **Saldos y Cartera** — anticipos, abonos y estado por cliente
- **Solicitudes Comerciales** — muestras, post-ventas, garantías

### Operaciones / Compras
- **Dashboard** — KPIs en tiempo real
- **Sugerido de Compras** — brechas calculadas por FSM pendiente
- **Órdenes de Compra** — ciclo completo Borrador → Recibida
- **Movimientos** — entradas, salidas, traslados
- **Reservas** — stock comprometido por proyecto

### Inventario
- **Kardex** — movimientos valorizado por producto y ubicación
- **Valorización** — promedio ponderado y FIFO
- **Niveles de Stock** — mínimos, máximos y punto de reorden
- **Alertas de Stock** — productos bajo mínimo
- **Traspasos** — entre bodegas con workflow de aprobación
- **Lotes y Seriales** — trazabilidad por lote o número de serie
- **Etiquetas** — impresión de códigos de barras/QR
- **Clasificación ABC** — por rotación, valor y margen
- **Conteos Cíclicos** — programación A/B/C, ejecución y ajuste
- **Cuarentena** — mercancía bloqueada para revisión
- **Consignaciones** — propia y de terceros
- **Cierre de Mes** — snapshot valorizado al cierre contable
- **Inventario Anual** — congelación, conteo, reconciliación y ajuste masivo
- **Reporte IRA** — Inventory Record Accuracy por bodega y clase ABC
- **Mermas** — registro de ajustes por causa raíz

### Finanzas
- **Facturas** — generación desde cotización, multi-moneda, retenciones
- **Notas Crédito/Débito** — devoluciones, descuentos, ajustes de precio
- **Pagos / Recibos de Caja** — aplicación a una o varias facturas
- **Cartera & Aging** — 30/60/90/120+ días con semáforo visual
- **Flujo de Caja** — proyectado a 6 meses (entradas vs. salidas)

### Catálogos / Configuración
- **Maestro de Productos** — CRUD completo con galería de imágenes
- **Ubicaciones de Bodega** — estructura física del almacén
- **Terceros** — clientes y proveedores con catálogos por cliente
- **Empresa** — datos generales, logo y configuración fiscal
- **Flujo del Sistema** — mapa visual N8N-style del proceso completo

### Bodega (PWA)
- Aplicación mobile-first para bodegueros
- Escaneo de código, consulta de stock y movimientos rápidos

### Asistente IA
- Chat integrado con Claude API para consultas de inventario

---

## Correr en local

### 1. Requisitos

- Node.js 20+
- Cuenta en [Supabase](https://supabase.com)
- Clave de API de Anthropic (para el Chat IA)

### 2. Instalar dependencias

```bash
npm install
```

### 3. Variables de entorno

Crear un archivo `.env.local` en la raíz del proyecto:

```env
NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
ANTHROPIC_API_KEY=sk-ant-...
```

### 4. Base de datos

Ejecutar los scripts SQL en el editor de Supabase en este orden:

```
sql/fase4_despachos.sql
sql/fase5_lotes_seriales.sql
sql/fase5_conteos_ciclicos.sql
sql/fase5_inventario_avanzado.sql
sql/fase5_consignacion.sql
sql/fase6_facturacion.sql
sql/fase6b_factura_fsm.sql
```

### 5. Iniciar el servidor de desarrollo

```bash
npm run dev
```

Abrir [http://localhost:3000](http://localhost:3000).

---

## Estructura del proyecto

```
src/
├── app/                    # Rutas Next.js (App Router)
│   ├── api/                # API Routes (health, print, badges, etc.)
│   ├── ventas/             # Cotizaciones, FSM, Despachos, CRM
│   ├── inventario/         # Kardex, Valorización, Conteos, etc.
│   ├── finanzas/           # Facturas, Cartera, Pagos
│   ├── operaciones/        # Órdenes de Compra
│   ├── compras/            # Sugerido y OC detalle
│   ├── bodega/             # PWA Bodeguero
│   ├── configuracion/      # Catálogos y flujo del sistema
│   └── actions.ts          # Server Actions globales
├── components/             # Componentes React reutilizables
├── lib/                    # Clientes Supabase, utilidades, PDF
└── types/                  # TypeScript types compartidos
sql/                        # Scripts de migración de base de datos
```

---

## Próximos hitos críticos

1. **Fase 7 — Autenticación y Permisos**: Supabase Auth + RLS + roles granulares. Requerido antes de salir a producción.
2. **Fase 6b — SQL pendiente**: Ejecutar `sql/fase6b_factura_fsm.sql` en Supabase (vincula facturas ↔ pedidos).
3. **Fase 8 — BI y Dashboards**: Reportes ejecutivos por rol.
4. **Fase 14 — Go Live**: Vercel + dominio `erp.lanuit.com.co` + Supabase Pro.

---

## Convenciones de commits

```
feat:  nueva funcionalidad
fix:   corrección de bug
refactor: reestructuración sin cambio funcional
sql:   cambio de base de datos
docs:  documentación
```

---

## Licencia

Uso interno — La Nuit © 2026. Todos los derechos reservados.
