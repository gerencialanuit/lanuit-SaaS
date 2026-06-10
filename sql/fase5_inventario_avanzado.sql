-- ═══════════════════════════════════════════════════════════════
-- FASE 5.17 — Inventario Físico Anual (congelación + ajuste masivo)
-- FASE 5.18 — Reporte IRA
-- FASE 5.19 — Cuarentena
-- FASE 5.23 — Mermas
-- FASE 5.24 — Valorización cierre de mes
-- ═══════════════════════════════════════════════════════════════

-- ── 1. Parámetros del sistema (key-value) ─────────────────────
CREATE TABLE IF NOT EXISTS parametros_sistema (
  clave       TEXT PRIMARY KEY,
  valor       TEXT NOT NULL DEFAULT '',
  descripcion TEXT,
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE parametros_sistema DISABLE ROW LEVEL SECURITY;

-- Valor inicial: inventario NO congelado
INSERT INTO parametros_sistema (clave, valor, descripcion)
VALUES ('inventario_congelado', 'false', 'Si true, bloquea la creación de movimientos durante inventario anual')
ON CONFLICT (clave) DO NOTHING;

INSERT INTO parametros_sistema (clave, valor, descripcion)
VALUES ('inventario_anual_conteo_id', '', 'UUID del conteo de inventario anual activo')
ON CONFLICT (clave) DO NOTHING;

-- ── 2. Columnas adicionales en conteos_inventario ─────────────
ALTER TABLE conteos_inventario
  ADD COLUMN IF NOT EXISTS es_inventario_anual BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS congelado_desde     TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS descongelado_en     TIMESTAMPTZ;

-- ── 3. Snapshots de cierre de mes (5.24) ──────────────────────
CREATE TABLE IF NOT EXISTS cierres_mes (
  id                UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  periodo           TEXT    NOT NULL UNIQUE,   -- 'YYYY-MM'
  total_referencias INT     NOT NULL DEFAULT 0,
  total_unidades    NUMERIC(15,4) NOT NULL DEFAULT 0,
  valor_total       NUMERIC(20,2) NOT NULL DEFAULT 0,
  snapshot          JSONB,  -- [{referencia, stock, costo, valor}]
  creado_por        TEXT,
  created_at        TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE cierres_mes DISABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_cierres_periodo ON cierres_mes(periodo DESC);
