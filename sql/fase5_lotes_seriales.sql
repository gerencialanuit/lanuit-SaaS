-- ═══════════════════════════════════════════════════════════════
-- FASE 5.7 — Gestión de Lotes
-- FASE 5.8 — Números de Serie
-- ═══════════════════════════════════════════════════════════════
-- Ejecutar en Supabase → SQL Editor

-- ── 1. Columnas de trazabilidad en productos ──────────────────
ALTER TABLE productos
  ADD COLUMN IF NOT EXISTS gestiona_lotes   BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS gestiona_series  BOOLEAN DEFAULT FALSE;

-- ── 2. Tabla de lotes ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS lotes (
  id               UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  numero_lote      TEXT NOT NULL,
  referencia       TEXT NOT NULL REFERENCES productos(referencia) ON DELETE RESTRICT,
  descripcion      TEXT,
  fecha_ingreso    DATE NOT NULL DEFAULT CURRENT_DATE,
  fecha_vencimiento DATE,
  cantidad_inicial  NUMERIC(15,4) NOT NULL DEFAULT 0,
  cantidad_actual   NUMERIC(15,4) NOT NULL DEFAULT 0,
  ubicacion        TEXT,
  orden_compra_id  UUID REFERENCES ordenes_compra(id) ON DELETE SET NULL,
  estado           TEXT NOT NULL DEFAULT 'Activo'
                   CHECK (estado IN ('Activo', 'Agotado', 'Vencido', 'Cuarentena')),
  notas            TEXT,
  created_at       TIMESTAMPTZ DEFAULT NOW(),
  updated_at       TIMESTAMPTZ DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_lotes_unique      ON lotes(referencia, numero_lote);
CREATE INDEX        IF NOT EXISTS idx_lotes_referencia  ON lotes(referencia);
CREATE INDEX        IF NOT EXISTS idx_lotes_estado      ON lotes(estado);
CREATE INDEX        IF NOT EXISTS idx_lotes_vencimiento ON lotes(fecha_vencimiento)
                    WHERE fecha_vencimiento IS NOT NULL;

-- ── 3. Tabla de seriales ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS seriales (
  id               UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  numero_serie     TEXT NOT NULL UNIQUE,
  referencia       TEXT NOT NULL REFERENCES productos(referencia) ON DELETE RESTRICT,
  descripcion      TEXT,
  estado           TEXT NOT NULL DEFAULT 'Disponible'
                   CHECK (estado IN ('Disponible', 'Despachado', 'Dañado', 'En Reparación', 'Baja')),
  fecha_ingreso    DATE NOT NULL DEFAULT CURRENT_DATE,
  ubicacion        TEXT,
  orden_compra_id  UUID REFERENCES ordenes_compra(id) ON DELETE SET NULL,
  despacho_id      UUID REFERENCES despachos(id)      ON DELETE SET NULL,
  notas            TEXT,
  created_at       TIMESTAMPTZ DEFAULT NOW(),
  updated_at       TIMESTAMPTZ DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_seriales_numero     ON seriales(numero_serie);
CREATE INDEX        IF NOT EXISTS idx_seriales_referencia ON seriales(referencia);
CREATE INDEX        IF NOT EXISTS idx_seriales_estado     ON seriales(estado);
