-- ══════════════════════════════════════════════════════════════════════════════
-- FASE 4 — DESPACHO Y ENTREGA
-- Ejecutar en Supabase SQL Editor
-- ══════════════════════════════════════════════════════════════════════════════

-- 1. Tabla de cabecera de despachos
CREATE TABLE IF NOT EXISTS despachos (
  id                    UUID         DEFAULT gen_random_uuid() PRIMARY KEY,
  numero_despacho       TEXT         NOT NULL UNIQUE,             -- DES-AAAAMMDD-XXXX
  pedido_id             UUID         NOT NULL REFERENCES pedidos(id) ON DELETE RESTRICT,
  estado                TEXT         NOT NULL DEFAULT 'Preparando',
  -- Preparando | Despachado | Entregado | Cancelado
  observaciones         TEXT,

  -- Alistamiento (quién preparó y cuándo salió de bodega)
  confirmado_por        TEXT,
  fecha_despacho        TIMESTAMPTZ,

  -- Tipo de despacho
  tipo_despacho         TEXT         NOT NULL DEFAULT 'Externo',
  -- 'Interno' = transporte propio (conductor + vehículo empresa)
  -- 'Externo' = operador logístico (empresa + guía de transporte)

  -- Transporte
  transportador         TEXT,        -- Conductor (Interno) | Operador logístico (Externo)
  vehiculo              TEXT,        -- Placa del vehículo (ambos tipos)
  numero_guia           TEXT,        -- Nº guía de transporte (solo Externo)

  -- Confirmación de entrega en obra
  fecha_entrega_real    DATE,
  recibido_por          TEXT,
  observaciones_entrega TEXT,

  created_at            TIMESTAMPTZ  DEFAULT NOW(),
  updated_at            TIMESTAMPTZ  DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_despachos_pedido ON despachos(pedido_id);
CREATE INDEX IF NOT EXISTS idx_despachos_estado  ON despachos(estado);

-- 2. Tabla de líneas de despacho
CREATE TABLE IF NOT EXISTS despachos_detalle (
  id                   UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  despacho_id          UUID    NOT NULL REFERENCES despachos(id) ON DELETE CASCADE,
  pedido_detalle_id    UUID    REFERENCES pedidos_detalle(id),
  referencia           TEXT    NOT NULL,
  descripcion          TEXT,
  cantidad_despachada  NUMERIC NOT NULL DEFAULT 0,
  ubicacion_origen     TEXT,
  created_at           TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_despachos_det_despacho ON despachos_detalle(despacho_id);

-- 3. Nuevo valor de estado_linea en pedidos_detalle: DESPACHADO
-- (no requiere migración de constraint, es solo un nuevo string permitido)

-- 4. Nuevo estado de pedido: Entregada
-- (no requiere migración de constraint, es solo un nuevo string permitido)
