# ROADMAP — ERP La Nuit
> Última actualización: 2026-04-21 (Hito 5.1 completado)
> Metodología: progreso medido por hitos completados dentro de cada fase.
> Estado actual del proyecto: **corriendo en modo desarrollo (localhost)**. Sin despliegue, sin autenticación, sin dominio propio.

---

## LEYENDA DE ESTADOS
| Símbolo | Significado |
|---|---|
| ✅ | Completado |
| 🔄 | En progreso |
| 🔜 | Próximo |
| ⏳ | Pendiente |
| 🚫 | Bloqueado por dependencia |

---

## ═══════════════════════════════════════
## FASES COMPLETADAS
## ═══════════════════════════════════════

---

### FASE 0 — Cimientos del Sistema ✅ COMPLETA
> Base técnica y maestros del negocio.

| # | Hito | Estado |
|---|---|---|
| 0.1 | Setup Next.js 16 + Supabase + Tailwind | ✅ |
| 0.2 | Layout, sidebar y navegación | ✅ |
| 0.3 | Dashboard base con KPIs | ✅ |
| 0.4 | Maestro de terceros (clientes / proveedores) | ✅ |
| 0.5 | Maestro de comerciales | ✅ |
| 0.6 | Maestro de marcas (moneda, país, margen) | ✅ |
| 0.7 | Maestro de ciudades | ✅ |
| 0.8 | Maestro de ubicaciones de bodega | ✅ |
| 0.9 | Módulo empresa (datos generales) | ✅ |
| 0.10 | Chat IA de inventario (asistente interno) | ✅ |
| 0.11 | News Ticker / mensajes internos | ✅ |

---

### FASE 1 — Inventario Core ✅ COMPLETA
> Gestión básica del almacén: productos, stock, movimientos.

| # | Hito | Estado |
|---|---|---|
| 1.1 | Catálogo de productos (CRUD completo) | ✅ |
| 1.2 | Galería de imágenes por producto | ✅ |
| 1.3 | Vista de inventario consolidado con filtros | ✅ |
| 1.4 | Movimientos: entradas, salidas, traslados | ✅ |
| 1.5 | Tránsitos entre bodegas | ✅ |
| 1.6 | Importaciones (ingreso de mercancía) | ✅ |
| 1.7 | Recepciones de mercancía | ✅ |
| 1.8 | Sistema de reservas activas por proyecto/FSM | ✅ |
| 1.9 | Vista de transacciones históricas | ✅ |
| 1.10 | Vista `inventario_resumen` de stock disponible | ✅ |

---

### FASE 2 — Ventas y CRM ✅ COMPLETA
> Flujo comercial desde el lead hasta la cotización aprobada.

| # | Hito | Estado |
|---|---|---|
| 2.1 | Módulo de cotizaciones (crear, editar, líneas) | ✅ |
| 2.2 | Versionado de cotizaciones con historial | ✅ |
| 2.3 | Propuestas múltiples por proyecto | ✅ |
| 2.4 | Flujo de aprobación comercial | ✅ |
| 2.5 | Aprobación financiera con autorización | ✅ |
| 2.6 | Generación PDF de cotización | ✅ |
| 2.7 | Pre-reservas vinculadas a cotizaciones | ✅ |
| 2.8 | Descuentos por línea y globales | ✅ |
| 2.9 | Módulo de proyectos | ✅ |
| 2.10 | CRM con fases Kanban y actividades | ✅ |
| 2.11 | Visitas técnicas | ✅ |
| 2.12 | Saldos y abonos de clientes | ✅ |
| 2.13 | Catálogos por cliente | ✅ |
| 2.14 | Solicitudes de muestras | ✅ |
| 2.15 | Post-ventas (garantías, solicitudes) | ✅ |
| 2.16 | TRM en tiempo real | ✅ |
| 2.17 | Estado "Aprobación Abastecimiento" en FSMs | ✅ |

---

### FASE 3 — FSM y Órdenes de Compra ✅ COMPLETA
> Abastecimiento: desde la solicitud de material hasta la recepción.

| # | Hito | Estado |
|---|---|---|
| 3.1 | Creación de FSM vinculada a cotización | ✅ |
| 3.2 | Pre-llenado de fecha de entrega desde cotización | ✅ |
| 3.3 | Aprobación abastecimiento con reservas automáticas | ✅ |
| 3.4 | Cálculo de brechas (por comprar vs. reservada) | ✅ |
| 3.5 | Sugerencias de compra agrupadas por proveedor | ✅ |
| 3.6 | Creación de OC desde sugerencias | ✅ |
| 3.7 | Ciclo estados OC: Borrador → Enviada → Confirmada → En Tránsito → Recibida | ✅ |
| 3.8 | Historial auditable de cambios de estado OC | ✅ |
| 3.9 | Registro de recepción parcial/total por línea | ✅ |
| 3.10 | Detección automática OC completada | ✅ |
| 3.11 | Trazabilidad "Fecha Est. Entrega FSM" con historial | ✅ |
| 3.12 | Notificación en FSM al cambiar ETA de OC vinculada | ✅ |
| 3.13 | Asociación bidireccional OC ↔ FSM clicable | ✅ |
| 3.14 | Estado de Llenado FSM calculado automáticamente | ✅ |
| 3.15 | Estado de Proceso FSM 100% automático y bloqueado | ✅ |
| 3.16 | Vista Operaciones: monitoring de OCs | ✅ |
| 3.17 | Historial de cambios de fecha de entrega FSM | ✅ |

---

## ═══════════════════════════════════════
## FASES PENDIENTES
## ═══════════════════════════════════════

---

### FASE 4 — Despacho y Entrega ✅ COMPLETA
> Cerrar el ciclo logístico: sacar material del almacén con trazabilidad y evidencia de entrega.

**Objetivo:** Cada FSM abastecida genera un despacho trazable que descuenta inventario, libera reservas y registra evidencia de entrega al cliente.

| # | Hito | Estado |
|---|---|---|
| 4.1 | Modelo de datos: tablas `despachos` y `despachos_detalle` | ✅ |
| 4.2 | Crear despacho desde FSM con líneas en estado RESERVADO | ✅ |
| 4.3 | Picking list imprimible (ordenado por ubicación de bodega) | ✅ |
| 4.4 | Validación de stock disponible antes de confirmar salida | ✅ |
| 4.5 | Confirmación de alistamiento por bodeguero (usuario, fecha, hora) | ✅ |
| 4.6 | Movimiento de SALIDA automático al confirmar despacho | ✅ |
| 4.7 | Liberación automática de reservas al despachar | ✅ |
| 4.8 | Despachos parciales (varios despachos por FSM) | ✅ |
| 4.9 | Generación de PDF remisión con logo, detalle, firmas | ✅ |
| 4.10 | Datos de transporte: transportador, vehículo, guía | ✅ |
| 4.11 | Confirmación de entrega en obra (fecha real, persona, firma) | ✅ |
| 4.12 | Carga de evidencias fotográficas de entrega | ✅ |
| 4.13 | Actualización FSM → "Entregada" cuando 100% despachado | ✅ |
| 4.14 | Devoluciones de despacho (retorno de mercancía) | ✅ |
| 4.15 | Historial de despachos por FSM, proyecto y cliente | ✅ |
| 4.16 | KPIs logísticos: tiempo alistamiento, % despachos a tiempo | ✅ |

---

### FASE 5 — Administración Avanzada de Inventario 🆕
> Fase nueva. Gestión profesional del inventario físico: kardex valorizado, conteos cíclicos, ajustes controlados y conexión real con bodegas.

**Objetivo:** Precisión de inventario ≥ 98% (IRA), cumplir estándares contables de valorización, y operar múltiples bodegas con disciplina.

| # | Hito | Estado |
|---|---|---|
| 5.1 | Kardex detallado por producto y ubicación (entradas, salidas, saldos) | ✅ |
| 5.2 | Valorización de inventario: promedio ponderado (default) | ✅ |
| 5.3 | Valorización FIFO opcional por producto | ✅ |
| 5.4 | Stock mínimo, stock máximo y punto de reorden por producto/ubicación | ✅ |
| 5.5 | Alertas automáticas de stock bajo mínimo | ✅ |
| 5.6 | Traspasos entre bodegas con workflow (solicitud → aprobación → tránsito → recepción) | ✅ |
| 5.7 | Gestión de lotes (productos con caducidad / número de lote) | ✅ |
| 5.8 | Números de serie (productos de alto valor, trazabilidad unitaria) | ✅ |
| 5.9 | Códigos de barras / QR por producto | ✅ |
| 5.10 | Etiquetas imprimibles por ubicación y por producto | ✅ |
| 5.11 | Clasificación ABC de productos (por rotación, valor, margen) | ✅ |
| 5.12 | Programación de conteos cíclicos (A=mensual, B=trimestral, C=semestral) | ✅ |
| 5.13 | Ejecución de conteo: bloqueo de ubicación, captura móvil, reconteo | ✅ |
| 5.14 | Reconciliación de diferencias con aprobación de ajuste | ✅ |
| 5.15 | Ajustes de inventario con motivo y autorización (exceso, faltante, daño, merma, obsolescencia) | ✅ |
| 5.16 | Bitácora completa de ajustes (usuario, fecha, motivo, valor impactado) | ✅ |
| 5.17 | Inventario físico anual: preparación, congelación, conteo, diferencias, ajuste masivo | ✅ |
| 5.18 | Reporte IRA (Inventory Record Accuracy) por bodega y por clase ABC | ✅ |
| 5.19 | Gestión de mercancía en cuarentena / bloqueada / por revisión | ✅ |
| 5.20 | Mercancía en consignación (propia y de terceros) | ✅ |
| 5.21 | Multi-bodega con permisos por usuario (quién puede operar cada bodega) | ⏳ |
| 5.22 | App móvil PWA para bodeguero: escaneo código, consulta stock, movimientos rápidos | ✅ |
| 5.23 | Reporte de mermas y ajustes por período con causa raíz | ✅ |
| 5.24 | Valorización total del inventario al cierre de mes | ✅ |

---

### FASE 6 — Facturación Electrónica y Cartera 🔄
> Monetizar el ciclo: facturar lo despachado, cumplir DIAN, y cobrar lo facturado.

**Objetivo:** Facturación electrónica válida ante DIAN, cartera controlada con aging y conciliación.

| # | Hito | Estado |
|---|---|---|
| 6.1 | Generación de factura desde cotización aprobada (botón manual) | ✅ |
| 6.2 | Factura vinculada a cotización con anticipos aplicados + soporte multi-moneda | ✅ |
| 6.3 | Numeración interna F-{año}-{XXXX} + tabla resoluciones_facturacion lista para DIAN | ✅ |
| 6.4 | Retenciones parametrizadas por tercero: RteFuente, RteIVA, RteICA (Colombia) | ✅ |
| 6.5 | Notas crédito (Devolución, Descuento posterior, Anulación, Precio incorrecto) | ✅ |
| 6.6 | Notas débito (Ajuste precio, Intereses mora, Gastos adicionales) | ✅ |
| 6.7 | Módulo de cartera: aging 30/60/90/120+ días agrupado por cliente | ✅ |
| 6.8 | Registro de pagos con distribución a una o varias facturas + retenciones certificadas | ✅ |
| 6.9 | Aplicación de pago a múltiples facturas en un solo registro | ✅ |
| 6.10 | Recibos de caja generados automáticamente por cada pago (RC-{año}-{XXXX}) | ✅ |
| 6.11 | Detección automática de facturas vencidas + plan de cuotas con seguimiento | ✅ |
| 6.12 | Vista cartera con aging visual por cliente y bandas de color | ✅ |
| 6.13 | Integración facturación electrónica DIAN (proveedor tecnológico) | ⏳ Diferido → Fase 12 |
| 6.14 | Exportación contable (SIIGO / Alegra / World Office / Contai) | ⏳ Diferido → Fase 12 |
| 6.15 | Flujo de caja proyectado 6 meses: entradas (facturas) vs. salidas (OCs) | ✅ |

---

### FASE 7 — Autenticación, Usuarios, Perfiles de Permisos y Seguridad ⏳
> Crítica antes de producción. Hoy cualquiera con la URL tiene acceso total.

**Objetivo:** Cada usuario tiene identidad propia, está asignado a un **perfil de permisos** definido, y cada acción queda auditada. El sistema usa RLS en base de datos para que los permisos sean infranqueables incluso si alguien evade el front.

**Conceptos clave:**
- **Rol** = categoría amplia (Admin, Comercial, Compras, Bodega, Finanzas…)
- **Perfil de permisos** = plantilla nombrada que combina rol + permisos granulares + límites de monto + alcance geográfico + módulos visibles
- **Usuario** = persona, asignada a uno o varios perfiles

#### 7.A — Autenticación base
| # | Hito | Estado |
|---|---|---|
| 7.1 | Supabase Auth (email/password + magic link) | ⏳ |
| 7.2 | Registro restringido: solo por invitación del Admin (no auto-registro) | ⏳ |
| 7.3 | Recuperación de contraseña | ⏳ |
| 7.4 | Control de sesiones concurrentes y logout forzado | ⏳ |
| 7.5 | 2FA opcional para roles sensibles (Admin, Finanzas, Gerencia) | ⏳ |

#### 7.B — Gestión de usuarios (ciclo de vida)
| # | Hito | Estado |
|---|---|---|
| 7.6 | Tabla `usuarios` vinculada a `auth.users` de Supabase | ⏳ |
| 7.7 | Invitación por email (Admin genera invitación → usuario completa registro) | ⏳ |
| 7.8 | Panel Admin: listado de usuarios con filtros (activo, rol, última conexión) | ⏳ |
| 7.9 | Crear usuario: nombre, email, rol base, perfil de permisos, cargo, firma digital | ⏳ |
| 7.10 | Editar usuario (cambio de rol/perfil, actualización de datos) | ⏳ |
| 7.11 | Desactivar / reactivar usuario (soft delete, preservando auditoría) | ⏳ |
| 7.12 | Bloqueo temporal por intentos fallidos o decisión del Admin | ⏳ |
| 7.13 | Delegación temporal de permisos (vacaciones, cobertura) con fecha de expiración | ⏳ |

#### 7.C — Roles y perfiles de permisos
| # | Hito | Estado |
|---|---|---|
| 7.14 | Catálogo de roles base: Admin, Gerencia, Comercial, Compras, Bodega, Finanzas, Cliente | ⏳ |
| 7.15 | Tabla `perfiles_permisos`: plantillas nombradas reutilizables | ⏳ |
| 7.16 | Matriz de permisos por módulo (ver, crear, editar, eliminar, aprobar) | ⏳ |
| 7.17 | Permisos específicos por acción crítica (aprobar OC, ver costos, editar precios, ver márgenes) | ⏳ |
| 7.18 | Límites cuantitativos por perfil (ej: monto máximo aprobación OC, descuento máx cotización) | ⏳ |
| 7.19 | Alcance geográfico / por cliente (comercial solo ve sus clientes / su ciudad) | ⏳ |
| 7.20 | Alcance por bodega (bodeguero solo opera su bodega asignada) | ⏳ |
| 7.21 | Asignación usuario → perfil(es) (un usuario puede tener varios perfiles) | ⏳ |
| 7.22 | Perfiles pre-configurados de fábrica (templates listos: "Comercial Senior", "Comprador Jr", etc.) | ⏳ |
| 7.23 | Clonar perfil existente para crear variante personalizada | ⏳ |
| 7.24 | Vista "¿Qué puede hacer este usuario?" — simulador de permisos | ⏳ |

#### 7.D — Aplicación de permisos en el sistema
| # | Hito | Estado |
|---|---|---|
| 7.25 | Middleware Next.js: protección server-side de rutas por rol/perfil | ⏳ |
| 7.26 | Row Level Security (RLS) en todas las tablas críticas de Supabase | ⏳ |
| 7.27 | Ocultamiento de acciones en UI según permisos (botones, campos, columnas) | ⏳ |
| 7.28 | Validación de permisos en cada server action crítica | ⏳ |
| 7.29 | Mensajes claros cuando se intenta una acción sin permiso | ⏳ |

#### 7.E — Auditoría y trazabilidad
| # | Hito | Estado |
|---|---|---|
| 7.30 | Log de auditoría: usuario, timestamp, IP, acción, payload (before/after) | ⏳ |
| 7.31 | Historial de cambios de perfil por usuario (quién, cuándo, por qué) | ⏳ |
| 7.32 | Reporte de "quién tiene permiso para X" (útil para auditoría externa) | ⏳ |
| 7.33 | Reemplazo de `usuario: 'sistema'` por usuario real en auditorías existentes (OC historial, cambios fecha FSM, cambios ETA) | ⏳ |
| 7.34 | Registro de login/logout y sesiones activas | ⏳ |

---

### FASE 8 — BI, Reportería y Analytics 🆕 (Expandida)
> Fase nueva expandida. Convertir datos en inteligencia de negocio accionable.

**Objetivo:** Gerencia y equipos operan con datos en tiempo real, no con Excel improvisado.

#### 8.A — Dashboards ejecutivos por rol
| # | Hito | Estado |
|---|---|---|
| 8.1 | Dashboard Ejecutivo: ventas mes, margen, cartera, stock valorizado, OCs abiertas, FSMs | ⏳ |
| 8.2 | Dashboard Comercial: pipeline, cierre por comercial, actividad CRM, top clientes | ⏳ |
| 8.3 | Dashboard Bodega: movimientos del día, stock crítico, despachos pendientes | ⏳ |
| 8.4 | Dashboard Compras: OCs activas, valor comprometido, lead time, cumplimiento proveedor | ⏳ |
| 8.5 | Dashboard Financiero: cartera aging, flujo caja, margen por marca/proyecto | ⏳ |

#### 8.B — Reportes operativos
| # | Hito | Estado |
|---|---|---|
| 8.6 | Ventas por período / comercial / producto / cliente / ciudad | ⏳ |
| 8.7 | Análisis ABC de productos (rotación, valor, margen) | ⏳ |
| 8.8 | Rotación de inventario (turns) y días de inventario (DOH) | ⏳ |
| 8.9 | OTIF de despachos (On Time In Full) | ⏳ |
| 8.10 | OTIF de proveedores (cumplimiento de OCs) | ⏳ |
| 8.11 | DSO de clientes (Days Sales Outstanding) y aging | ⏳ |
| 8.12 | Ventas perdidas por falta de stock (lost sales) | ⏳ |
| 8.13 | Análisis Pareto de clientes y productos (80/20) | ⏳ |
| 8.14 | Margen bruto por línea, marca, proyecto, comercial | ⏳ |
| 8.15 | Forecast accuracy MAPE (cuando Fase 11 esté activa) | ⏳ |

#### 8.C — Infraestructura BI
| # | Hito | Estado |
|---|---|---|
| 8.16 | Exportación universal de reportes a Excel y PDF con branding | ⏳ |
| 8.17 | Programación de reportes automáticos por email (semanal / mensual) | ⏳ |
| 8.18 | Conexión a herramienta externa BI opcional (Metabase / Power BI / Looker Studio) | ⏳ |
| 8.19 | Vistas materializadas y cubos OLAP para consultas rápidas | ⏳ |

---

### FASE 9 — Notificaciones Internas y Alertas ⏳
> Infraestructura de notificaciones dentro del ERP. La parte "hacia afuera" (WhatsApp, Google Workspace, Portal cliente) está en Fase 12.

**Objetivo:** Que el sistema avise a cada rol lo que necesita saber, en tiempo real, sin seguimiento manual.

| # | Hito | Estado |
|---|---|---|
| 9.1 | Notificaciones in-app en tiempo real (Supabase Realtime) | ⏳ |
| 9.2 | Bandeja de notificaciones por usuario (leídas / no leídas / archivo) | ⏳ |
| 9.3 | Preferencias por usuario (qué eventos recibir, por qué canal, silencio nocturno) | ⏳ |
| 9.4 | Motor de eventos: publicar evento → suscriptores reciben notificación | ⏳ |
| 9.5 | Email transaccional base (Resend): FSM aprobada, OC enviada, cotización lista | ⏳ |
| 9.6 | Alerta de OC vencida (ETA superada sin recibir) | ⏳ |
| 9.7 | Alerta de FSM sin atender > N días | ⏳ |
| 9.8 | Alerta de stock bajo mínimo (consume datos de Fase 5) | ⏳ |
| 9.9 | Alerta de cartera vencida (consume datos de Fase 6) | ⏳ |
| 9.10 | Notificación a comercial cuando se despacha / entrega su FSM | ⏳ |
| 9.11 | Digest diario / semanal por rol (resumen de pendientes) | ⏳ |
| 9.12 | Canal de soporte interno integrado (tickets / chat interno) | ⏳ |
| 9.13 | Escalamiento automático de alertas no atendidas | ⏳ |

---

### FASE 10 — Instalaciones y Servicio Técnico ⏳
> La Nuit no solo vende, también instala. Esta fase cierra ese ciclo.

**Objetivo:** Trazabilidad completa de proyectos técnicos con evidencias digitales.

| # | Hito | Estado |
|---|---|---|
| 10.1 | Modelo de datos: tabla `instalaciones` vinculada a proyectos y FSMs | ⏳ |
| 10.2 | Asignación de equipo técnico (uno o varios técnicos por instalación) | ⏳ |
| 10.3 | Calendario de agenda de instalaciones por técnico | ⏳ |
| 10.4 | Checklist de instalación dinámico por tipo de producto (mobile-first) | ⏳ |
| 10.5 | Captura de evidencias fotográficas geo-referenciadas | ⏳ |
| 10.6 | Registro de tiempo real (inicio, pausas, fin) | ⏳ |
| 10.7 | Materiales adicionales usados en sitio (ajuste a FSM original) | ⏳ |
| 10.8 | Firma digital del cliente en obra | ⏳ |
| 10.9 | Acta de entrega técnica PDF con fotos, firmas, timestamps | ⏳ |
| 10.10 | Seguimiento de garantías vinculado a instalación específica | ⏳ |
| 10.11 | Historial técnico completo por proyecto | ⏳ |
| 10.12 | Mantenimiento post-venta (programado y correctivo) | ⏳ |
| 10.13 | Encuesta de satisfacción post-instalación (NPS) | ⏳ |

---

### FASE 11 — S&OP / Demand Planning (Oliver Wight) 🆕
> Fase nueva. Ciclo mensual integrado de planeación según Oliver Wight. Conecta ventas, operaciones, compras y finanzas en un mismo plan.

**Objetivo:** Pasar de reacción a planeación. Reducir quiebres de stock, mejorar cumplimiento, alinear áreas en un plan único con 18 meses de horizonte.

#### 11.A — Forecast y Demand Planning
| # | Hito | Estado |
|---|---|---|
| 11.1 | Modelo de datos: forecast por producto/período/cliente | ⏳ |
| 11.2 | Captura colaborativa de forecast (comercial ingresa por cliente/proyecto) | ⏳ |
| 11.3 | Agregación automática a familia / marca / línea | ⏳ |
| 11.4 | Horizonte rolling de 18 meses (3 congelados + 15 planeables) | ⏳ |
| 11.5 | Forecast estadístico base (promedio móvil, tendencia, estacionalidad) | ⏳ |
| 11.6 | Tracking de forecast accuracy (MAPE, bias) por comercial y SKU | ⏳ |
| 11.7 | Alertas de desviación consumo real vs. plan | ⏳ |

#### 11.B — Ciclo S&OP mensual (Oliver Wight)
| # | Hito | Estado |
|---|---|---|
| 11.8 | **Product Review** — revisión de portafolio, NPI, descontinuados | ⏳ |
| 11.9 | **Demand Review** — validación pronóstico vs. pipeline real | ⏳ |
| 11.10 | **Supply Review** — capacidad compra, lead times, restricciones | ⏳ |
| 11.11 | Balance demanda/suministro: identificación de brechas futuras | ⏳ |
| 11.12 | **Pre-S&OP** — reconciliación comercial-operativa-financiera | ⏳ |
| 11.13 | **Executive S&OP** — decisión de escenarios y plan aprobado | ⏳ |
| 11.14 | Agenda mensual y actas digitales del ciclo | ⏳ |

#### 11.C — Ejecución y control
| # | Hito | Estado |
|---|---|---|
| 11.15 | MPS (Master Procurement Schedule) derivado del plan aprobado | ⏳ |
| 11.16 | Sugerencias de OC alimentadas por el plan (no solo por brecha FSM) | ⏳ |
| 11.17 | Análisis what-if / escenarios de demanda | ⏳ |
| 11.18 | Plan de lanzamiento de nuevos productos (NPI) | ⏳ |
| 11.19 | Análisis de obsolescencia (excess and obsolete inventory) | ⏳ |
| 11.20 | Seguimiento semanal ligero del plan aprobado | ⏳ |

---

### FASE 12 — Integraciones Externas 🆕
> Fase nueva. Conectar el ERP con el ecosistema externo de la empresa y sus clientes: Google Workspace, WhatsApp, DIAN, bancos, transportadoras, y demás.

**Objetivo:** Que el ERP deje de ser una isla. Cada evento del negocio dispara o recibe información de sistemas externos, sin re-digitación manual.

#### 12.A — Google Workspace / Microsoft 365
| # | Hito | Estado |
|---|---|---|
| 12.1 | SSO con Google Workspace (iniciar sesión con cuenta corporativa) | ⏳ |
| 12.2 | Envío de emails desde dominio corporativo vía Gmail API / SMTP Workspace | ⏳ |
| 12.3 | Sincronización con Google Calendar (visitas técnicas, instalaciones, reuniones S&OP) | ⏳ |
| 12.4 | Almacenamiento de PDFs generados en Google Drive (cotizaciones, facturas, remisiones) | ⏳ |
| 12.5 | Google Contacts: sync opcional de terceros | ⏳ |
| 12.6 | Soporte alternativo Microsoft 365 (Outlook, OneDrive, Teams Calendar) | ⏳ |

#### 12.B — WhatsApp Business (comunicación con clientes)
| # | Hito | Estado |
|---|---|---|
| 12.7 | Integración WhatsApp Business API (Meta Cloud API) | ⏳ |
| 12.8 | Templates aprobados por Meta para mensajes transaccionales | ⏳ |
| 12.9 | Envío de cotización al cliente por WhatsApp desde el módulo de ventas | ⏳ |
| 12.10 | Confirmación de despacho con tracking al cliente | ⏳ |
| 12.11 | Recordatorios de cartera vencida automatizados | ⏳ |
| 12.12 | Chat bidireccional comercial ↔ cliente con historial por tercero | ⏳ |
| 12.13 | Distribución de mensajes por comercial asignado al cliente | ⏳ |

#### 12.C — Portal Cliente B2B
| # | Hito | Estado |
|---|---|---|
| 12.14 | Portal externo con login propio para clientes B2B | ⏳ |
| 12.15 | Consulta de estado de cotizaciones y pedidos | ⏳ |
| 12.16 | Consulta de cartera y descarga de facturas / estado de cuenta | ⏳ |
| 12.17 | Solicitud de cotización auto-servicio | ⏳ |
| 12.18 | Solicitud de soporte / garantía desde el portal | ⏳ |

#### 12.D — Facturación electrónica y contabilidad
| # | Hito | Estado |
|---|---|---|
| 12.19 | Proveedor DIAN (The Factory HKA / Carvajal / Facture / Siigo FE) | ⏳ |
| 12.20 | Envío automático de facturas a DIAN con respuesta XML/CUFE | ⏳ |
| 12.21 | Recepción de eventos DIAN (aceptación, rechazo, notas crédito) | ⏳ |
| 12.22 | Exportación automatizada a SIIGO / Alegra / World Office / Contai | ⏳ |
| 12.23 | Sincronización de catálogos contables (cuentas, centros de costo) | ⏳ |
| 12.24 | Radián (recepción de facturas electrónicas de proveedores) | ⏳ |

#### 12.E — Pagos y bancos
| # | Hito | Estado |
|---|---|---|
| 12.25 | Pasarela de pagos: Wompi / ePayco / PayU / Mercado Pago | ⏳ |
| 12.26 | Link de pago embebido en factura electrónica enviada al cliente | ⏳ |
| 12.27 | PSE para clientes B2B desde portal | ⏳ |
| 12.28 | Conciliación bancaria automatizada (API Bancolombia, Davivienda, BBVA) | ⏳ |
| 12.29 | Webhook de confirmación de pago → aplica abono automático a factura | ⏳ |

#### 12.F — Logística y transporte
| # | Hito | Estado |
|---|---|---|
| 12.30 | Integración transportadoras: Servientrega, Coordinadora, Envía, TCC | ⏳ |
| 12.31 | Generación automática de guía de transporte desde el despacho (Fase 4) | ⏳ |
| 12.32 | Tracking en tiempo real con el número de guía | ⏳ |
| 12.33 | Notificación al cliente del estado del envío | ⏳ |
| 12.34 | Conciliación de fletes facturados vs. despachos | ⏳ |

#### 12.G — Validaciones y datos de terceros
| # | Hito | Estado |
|---|---|---|
| 12.35 | Validación de NIT con RUES / Cámara de Comercio al crear tercero | ⏳ |
| 12.36 | Consulta DataCrédito / TransUnion para aprobación de crédito (opcional) | ⏳ |
| 12.37 | Validación de email y teléfono (formato, existencia) | ⏳ |

#### 12.H — AI, automatización y documentos
| # | Hito | Estado |
|---|---|---|
| 12.38 | Expansión de Claude API a más casos de uso (redacción cotizaciones, análisis OC) | ⏳ |
| 12.39 | Firma digital legal (Autentic / Firma YA / Docusign) para actas de entrega | ⏳ |
| 12.40 | OCR de facturas de proveedor (Google Document AI / AWS Textract) | ⏳ |
| 12.41 | Webhooks genéricos de salida para integraciones ad-hoc (Zapier, Make, n8n) | ⏳ |
| 12.42 | API REST pública documentada (OpenAPI) para integraciones custom | ⏳ |

---

### FASE 13 — Optimización, Calidad y Testing ⏳
> El sistema está listo para el negocio. Ahora prepararlo para escalar y mantener.

**Objetivo:** Cero deuda técnica crítica. Pipeline CI/CD. Tests automáticos. Documentación.

| # | Hito | Estado |
|---|---|---|
| 13.1 | Auditoría y eliminación de queries N+1 críticos | ⏳ |
| 13.2 | Vistas materializadas en Supabase para reportes pesados | ⏳ |
| 13.3 | Suite tests automatizados (Vitest) para server actions críticas | ⏳ |
| 13.4 | Tests E2E con Playwright (cotización → FSM → OC → despacho → factura) | ⏳ |
| 13.5 | Pipeline CI/CD (GitHub Actions): tests en cada PR | ⏳ |
| 13.6 | Linting/formato estricto (ESLint, Prettier, TypeScript strict) | ⏳ |
| 13.7 | Documentación técnica completa (CLAUDE.md, arquitectura, modelo datos) | ⏳ |
| 13.8 | Manuales de usuario por rol (PDF y video) | ⏳ |
| 13.9 | Refactorización de componentes duplicados | ⏳ |
| 13.10 | Optimización de bundle (lazy loading, dynamic imports) | ⏳ |
| 13.11 | Optimización de imágenes (next/image, formatos modernos) | ⏳ |
| 13.12 | Storybook para componentes UI reutilizables (opcional) | ⏳ |

---

### FASE 14 — Go Live / Salida a Producción 🆕 ÚLTIMA
> Fase nueva. Pasar de localhost a producción real, con dominio, backups, monitoreo y soporte.

**Objetivo:** ERP operando en producción, 24/7, con plan de soporte, monitoreo y recuperación ante desastres.

#### 14.A — Infraestructura
| # | Hito | Estado |
|---|---|---|
| 14.1 | Decisión de hosting: Vercel (recomendado) / Railway / VPS propio | ⏳ |
| 14.2 | Dominio propio (ej: `erp.lanuit.com.co`) con certificado SSL | ⏳ |
| 14.3 | Configuración de variables de entorno production | ⏳ |
| 14.4 | Supabase en plan de producción (Pro) con backups diarios | ⏳ |
| 14.5 | Ambiente de staging separado para UAT | ⏳ |
| 14.6 | CDN para assets estáticos | ⏳ |

#### 14.B — Monitoreo y observabilidad
| # | Hito | Estado |
|---|---|---|
| 14.7 | Monitoreo de errores: Sentry integrado | ⏳ |
| 14.8 | Performance monitoring: Vercel Analytics / New Relic | ⏳ |
| 14.9 | Uptime monitoring: BetterStack / UptimeRobot con alertas | ⏳ |
| 14.10 | Logs centralizados (Axiom / LogTail / Datadog) | ⏳ |
| 14.11 | Status page público (`status.erp.lanuit.com.co`) | ⏳ |

#### 14.C — Continuidad de negocio
| # | Hito | Estado |
|---|---|---|
| 14.12 | Backups automatizados con retención (diario 30d, semanal 12m, mensual 5y) | ⏳ |
| 14.13 | Plan de recuperación ante desastres documentado y probado | ⏳ |
| 14.14 | Runbook de incidentes con niveles de severidad | ⏳ |
| 14.15 | SLA interno definido (uptime 99.5%, tiempo respuesta soporte) | ⏳ |

#### 14.D — Go Live y transición
| # | Hito | Estado |
|---|---|---|
| 14.16 | Migración de datos reales desde sistemas legacy (Excel, ERP anterior) | ⏳ |
| 14.17 | Validación de datos migrados (cuadre con sistema actual) | ⏳ |
| 14.18 | Capacitación por rol (sesiones + videos grabados) | ⏳ |
| 14.19 | Rollout por fases: piloto 1 usuario/rol → expansión gradual | ⏳ |
| 14.20 | Go Live oficial con cut-over planeado | ⏳ |
| 14.21 | Soporte intensivo primera semana (hypercare) | ⏳ |
| 14.22 | Desconexión del sistema legacy | ⏳ |

#### 14.E — Operación post Go-Live
| # | Hito | Estado |
|---|---|---|
| 14.23 | Proceso de releases: branching, versionado, changelog | ⏳ |
| 14.24 | Canal de soporte post go-live (quién atiende, SLA) | ⏳ |
| 14.25 | Roadmap de mejoras continuas basado en feedback real | ⏳ |

---

## RESUMEN EJECUTIVO

| Fase | Nombre | Estado | Hitos |
|---|---|---|---|
| 0 | Cimientos del Sistema | ✅ Completa | 11/11 |
| 1 | Inventario Core | ✅ Completa | 10/10 |
| 2 | Ventas y CRM | ✅ Completa | 17/17 |
| 3 | FSM y Órdenes de Compra | ✅ Completa | 17/17 |
| 4 | Despacho y Entrega | ✅ Completa | 16/16 |
| 5 | Administración Avanzada de Inventario 🆕 | 🔄 En progreso | 8/24 |
| 6 | Facturación Electrónica y Cartera | 🔄 En progreso | 13/15 |
| 7 | Autenticación, Usuarios, Perfiles y Seguridad | ⏳ Pendiente | 0/34 |
| 8 | BI, Reportería y Analytics 🆕 | ⏳ Pendiente | 0/19 |
| 9 | Notificaciones Internas y Alertas | ⏳ Pendiente | 0/13 |
| 10 | Instalaciones y Servicio Técnico | ⏳ Pendiente | 0/13 |
| 11 | S&OP / Demand Planning (Oliver Wight) 🆕 | ⏳ Pendiente | 0/20 |
| 12 | Integraciones Externas 🆕 | ⏳ Pendiente | 0/42 |
| 13 | Optimización, Calidad y Testing | ⏳ Pendiente | 0/12 |
| 14 | Go Live / Salida a Producción 🆕 | ⏳ Pendiente | 0/25 |

**Progreso total: 70 / 308 hitos (22.7%)**

---

## PRIORIDAD RECOMENDADA

```
🔥 URGENTE       → Fase 4 (Despacho) — cierra el ciclo logístico ya casi hecho
                 → Fase 7 (Auth/Roles) — imposible ir a producción sin esto

📅 CORTO PLAZO   → Fase 5 (Inventario Avanzado) — conteos y precisión antes de escalar
                 → Fase 6 (Facturación) — monetiza el sistema
                 → Fase 8 (BI) — visibilidad para gerencia

📆 MEDIANO       → Fase 9 (Notificaciones) — reduce seguimiento manual
                 → Fase 10 (Instalaciones) — diferenciador competitivo
                 → Fase 12 (Integraciones) — conecta con el ecosistema real

🎯 ESTRATÉGICO   → Fase 11 (S&OP) — madurez de planeación
                 → Fase 13 (Optimización) — preparar escala
                 → Fase 14 (Go Live) — la meta final
```

**Nota sobre Fase 12 (Integraciones):** Puede iniciarse en paralelo con otras fases según dependencias. Por ejemplo:
- Google Workspace SSO (12.A) → requiere Fase 7 (Auth) lista primero
- Facturación DIAN (12.D) → requiere Fase 6 (Facturación) lista primero
- Transportadoras (12.F) → requiere Fase 4 (Despacho) lista primero
- WhatsApp (12.B) → puede arrancar apenas Fase 4 esté lista

---

## MÉTRICAS DE AVANCE

**Por fase:** % hitos completados dentro de la fase
**Por bloque:**
- Bloque Operativo (Fases 4–6): cierre del ciclo de negocio
- Bloque Plataforma (Fases 7–9): infraestructura producto
- Bloque Estratégico (Fases 10–11): diferenciación
- Bloque Conectividad (Fase 12): integraciones externas
- Bloque Industrial (Fases 13–14): calidad, escala y producción

**KPIs de madurez del ERP:**
- Cobertura funcional: fases completadas / 14
- Deuda técnica: # de TODOs críticos abiertos
- Tiempo medio para cerrar un hito (velocity)

---

*Documento vivo. Actualizar cada vez que se cierra un hito.*
*Regla: no pasar a la siguiente fase sin cerrar al menos el 80% de la anterior.*
