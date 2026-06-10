-- ═══════════════════════════════════════════════════════════════
-- FASE 5.12 — Programación de Conteos Cíclicos
-- FASE 5.13 — Ejecución de Conteo (captura de cantidades)
-- FASE 5.14 — Reconciliación de Diferencias
-- ═══════════════════════════════════════════════════════════════
-- Ejecutar en Supabase → SQL Editor

-- ── 1. Tabla de conteos programados ───────────────────────────
CREATE TABLE IF NOT EXISTS conteos_inventario (
  id                UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  numero_conteo     TEXT NOT NULL UNIQUE,
  nombre            TEXT,
  ciclo             TEXT CHECK (ciclo IN ('Mensual', 'Trimestral', 'Semestral', 'Anual', 'Spot')),
  clasificacion_abc TEXT DEFAULT 'Todos'
                    CHECK (clasificacion_abc IN ('A', 'B', 'C', 'Todos')),
  ubicacion         TEXT,            -- opcional: limitar a una bodega/ubicación
  estado            TEXT NOT NULL DEFAULT 'Programado'
                    CHECK (estado IN ('Programado', 'En Curso', 'Contado', 'Reconciliado', 'Cancelado')),
  fecha_programada  DATE NOT NULL,
  fecha_inicio      TIMESTAMPTZ,
  fecha_fin         TIMESTAMPTZ,
  total_referencias INT  NOT NULL DEFAULT 0,
  total_contadas    INT  NOT NULL DEFAULT 0,
  creado_por        TEXT,
  observaciones     TEXT,
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  updated_at        TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_conteos_estado   ON conteos_inventario(estado);
CREATE INDEX IF NOT EXISTS idx_conteos_fecha    ON conteos_inventario(fecha_programada);

-- ── 2. Líneas del conteo (snapshot + captura) ─────────────────
CREATE TABLE IF NOT EXISTS conteos_detalle (
  id               UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  conteo_id        UUID NOT NULL REFERENCES conteos_inventario(id) ON DELETE CASCADE,
  referencia       TEXT NOT NULL,
  descripcion      TEXT,
  ubicacion        TEXT,
  cantidad_sistema NUMERIC(15,4) NOT NULL DEFAULT 0,  -- snapshot al iniciar
  cantidad_contada NUMERIC(15,4),                     -- null = aún no contado
  diferencia       NUMERIC(15,4),                     -- contada - sistema
  estado_linea     TEXT NOT NULL DEFAULT 'Pendiente'
                   CHECK (estado_linea IN ('Pendiente', 'Contado', 'Ajustado')),
  ajuste_generado  BOOLEAN DEFAULT FALSE,
  notas            TEXT,
  contado_por      TEXT,
  fecha_conteo     TIMESTAMPTZ,
  created_at       TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_conteos_detalle_conteo ON conteos_detalle(conteo_id);
CREATE INDEX IF NOT EXISTS idx_conteos_detalle_ref    ON conteos_detalle(referencia);
