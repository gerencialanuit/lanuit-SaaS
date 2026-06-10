-- ═══════════════════════════════════════════════════════════════
-- FASE 5.20 — Mercancía en Consignación (propia y de terceros)
-- ═══════════════════════════════════════════════════════════════

-- ── 1. Encabezado de consignación ────────────────────────────
CREATE TABLE IF NOT EXISTS consignaciones (
  id                   UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  numero_consignacion  TEXT    NOT NULL UNIQUE,
  tipo                 TEXT    NOT NULL
                               CHECK (tipo IN ('PROPIA', 'TERCEROS')),
  -- PROPIA   → nuestra mercancía enviada a un cliente (él la vende por nosotros)
  -- TERCEROS → mercancía de un proveedor en nuestra bodega (nosotros la vendemos)
  tercero_nombre       TEXT    NOT NULL,   -- nombre libre (cliente o proveedor)
  tercero_id           TEXT,              -- UUID en tabla terceros si existe
  estado               TEXT    NOT NULL DEFAULT 'Activa'
                               CHECK (estado IN ('Activa', 'Liquidada', 'Cerrada')),
  fecha_inicio         DATE    NOT NULL,
  fecha_fin_estimada   DATE,
  condiciones          TEXT,              -- ej. "30 días, 5 % comisión"
  observaciones        TEXT,
  creado_por           TEXT,
  created_at           TIMESTAMPTZ DEFAULT NOW(),
  updated_at           TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE consignaciones DISABLE ROW LEVEL SECURITY;

-- ── 2. Líneas de detalle ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS consignaciones_detalle (
  id                UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  consignacion_id   UUID    NOT NULL REFERENCES consignaciones(id) ON DELETE CASCADE,
  referencia        TEXT    NOT NULL,
  descripcion       TEXT,
  cantidad_enviada  NUMERIC(15,4) NOT NULL DEFAULT 0,
  cantidad_vendida  NUMERIC(15,4) NOT NULL DEFAULT 0,
  cantidad_devuelta NUMERIC(15,4) NOT NULL DEFAULT 0,
  precio_unitario   NUMERIC(20,2),
  estado_linea      TEXT    NOT NULL DEFAULT 'Pendiente'
                            CHECK (estado_linea IN ('Pendiente', 'Parcial', 'Completa')),
  created_at        TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE consignaciones_detalle DISABLE ROW LEVEL SECURITY;

-- ── 3. Índices ─────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_consignaciones_estado   ON consignaciones(estado);
CREATE INDEX IF NOT EXISTS idx_consignaciones_tipo     ON consignaciones(tipo);
CREATE INDEX IF NOT EXISTS idx_consig_det_consig_id    ON consignaciones_detalle(consignacion_id);
