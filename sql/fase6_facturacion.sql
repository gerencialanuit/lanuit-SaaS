-- ============================================================
-- FASE 6 — FACTURACIÓN Y CARTERA
-- Ejecutar en Supabase SQL Editor
-- ============================================================

-- ── 1. Resolución / numeración (base para DIAN) ──────────────
CREATE TABLE IF NOT EXISTS resoluciones_facturacion (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  prefijo             TEXT        NOT NULL DEFAULT 'F',
  numero_desde        INT         NOT NULL DEFAULT 1,
  numero_hasta        INT         NOT NULL DEFAULT 99999,
  consecutivo_actual  INT         NOT NULL DEFAULT 0,
  fecha_desde         DATE,
  fecha_hasta         DATE,
  numero_resolucion   TEXT,                       -- número real DIAN (futuro)
  tipo_ambiente       TEXT        NOT NULL DEFAULT 'INTERNO',  -- INTERNO | PRUEBAS | PRODUCCION
  activa              BOOLEAN     NOT NULL DEFAULT true,
  notas               TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE resoluciones_facturacion DISABLE ROW LEVEL SECURITY;

-- Resolución interna por defecto
INSERT INTO resoluciones_facturacion (prefijo, numero_desde, numero_hasta, tipo_ambiente, notas)
VALUES ('F', 1, 99999, 'INTERNO', 'Numeración interna — migrar a DIAN en Fase 12')
ON CONFLICT DO NOTHING;

-- ── 2. Configuración de retenciones por tercero ──────────────
-- Retenciones colombianas parametrizadas:
--   RteFuente: % sobre subtotal (bienes=3.5%, servicios=4%, honorarios=11%)
--   RteIVA:    % sobre el valor del IVA (15% = lo que retiene el gran contribuyente)
--   RteICA:    % sobre subtotal (varía por municipio: Bogotá~0.414%, Medellín~0.966%)
CREATE TABLE IF NOT EXISTS retenciones_config (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tercero_id          UUID        NOT NULL REFERENCES terceros(id) ON DELETE CASCADE,
  -- RteFuente
  aplica_rte_fuente   BOOLEAN     NOT NULL DEFAULT false,
  rte_fuente_pct      NUMERIC(8,4) NOT NULL DEFAULT 3.5,   -- % sobre subtotal
  rte_fuente_concepto TEXT        NOT NULL DEFAULT 'bienes', -- bienes|servicios|honorarios|arrendamiento
  -- RteIVA
  aplica_rte_iva      BOOLEAN     NOT NULL DEFAULT false,
  rte_iva_pct         NUMERIC(8,4) NOT NULL DEFAULT 15,    -- % sobre valor_iva
  -- RteICA
  aplica_rte_ica      BOOLEAN     NOT NULL DEFAULT false,
  rte_ica_pct         NUMERIC(8,4) NOT NULL DEFAULT 0.414, -- % sobre subtotal
  rte_ica_municipio   TEXT,
  -- Metadatos
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tercero_id)
);
ALTER TABLE retenciones_config DISABLE ROW LEVEL SECURITY;

-- ── 3. Facturas ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS facturas (
  id                    UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  numero_factura        TEXT        UNIQUE NOT NULL,        -- F-2026-0001
  -- Origen
  cotizacion_id         UUID        REFERENCES cotizaciones(id) ON DELETE SET NULL,
  cliente_id            UUID        REFERENCES terceros(id) ON DELETE SET NULL,
  comercial             TEXT,
  -- Fechas
  fecha_emision         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  fecha_vencimiento     DATE,
  -- Moneda
  moneda_origen         TEXT        NOT NULL DEFAULT 'COP',  -- COP|USD|EUR
  trm_aplicada          NUMERIC(18,4) NOT NULL DEFAULT 1,    -- TRM día emisión
  -- Valores base
  subtotal              NUMERIC(18,2) NOT NULL DEFAULT 0,    -- suma de líneas sin desc
  descuento_pct         NUMERIC(8,4)  NOT NULL DEFAULT 0,
  descuento_valor       NUMERIC(18,2) NOT NULL DEFAULT 0,
  subtotal_neto         NUMERIC(18,2) NOT NULL DEFAULT 0,    -- subtotal - descuento
  iva_pct               NUMERIC(8,4)  NOT NULL DEFAULT 19,
  iva_valor             NUMERIC(18,2) NOT NULL DEFAULT 0,
  -- Retenciones
  rte_fuente            NUMERIC(18,2) NOT NULL DEFAULT 0,
  rte_iva               NUMERIC(18,2) NOT NULL DEFAULT 0,
  rte_ica               NUMERIC(18,2) NOT NULL DEFAULT 0,
  total_retenciones     NUMERIC(18,2) NOT NULL DEFAULT 0,
  -- Totales
  total_bruto           NUMERIC(18,2) NOT NULL DEFAULT 0,    -- subtotal_neto + iva_valor
  total_neto            NUMERIC(18,2) NOT NULL DEFAULT 0,    -- total_bruto - retenciones
  -- Anticipos y pagos
  anticipos_aplicados   NUMERIC(18,2) NOT NULL DEFAULT 0,    -- de cotizaciones_abonos
  total_pagado          NUMERIC(18,2) NOT NULL DEFAULT 0,    -- de pagos post-factura
  saldo_pendiente       NUMERIC(18,2) NOT NULL DEFAULT 0,    -- total_neto - anticipos - pagos
  -- Estado
  estado                TEXT        NOT NULL DEFAULT 'Borrador'
                          CHECK (estado IN ('Borrador','Emitida','Parcialmente Pagada','Pagada','Vencida','Anulada')),
  -- Campos DIAN (bases para Fase 12)
  numero_dian           TEXT,
  cufe                  TEXT,
  qr_code               TEXT,
  xml_url               TEXT,
  pdf_url               TEXT,
  -- Extras
  observaciones         TEXT,
  condiciones_pago      TEXT,         -- '30 días', 'Contado', 'Cuotas', etc.
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE facturas DISABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_facturas_cotizacion  ON facturas(cotizacion_id);
CREATE INDEX IF NOT EXISTS idx_facturas_cliente     ON facturas(cliente_id);
CREATE INDEX IF NOT EXISTS idx_facturas_estado      ON facturas(estado);
CREATE INDEX IF NOT EXISTS idx_facturas_fecha       ON facturas(fecha_emision);

-- ── 4. Detalle de factura ────────────────────────────────────
CREATE TABLE IF NOT EXISTS facturas_detalle (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  factura_id      UUID        NOT NULL REFERENCES facturas(id) ON DELETE CASCADE,
  referencia      TEXT,
  descripcion     TEXT        NOT NULL,
  cantidad        NUMERIC(18,4) NOT NULL DEFAULT 1,
  precio_unitario NUMERIC(18,4) NOT NULL DEFAULT 0,
  descuento_pct   NUMERIC(8,4)  NOT NULL DEFAULT 0,
  valor_neto      NUMERIC(18,2) NOT NULL DEFAULT 0,   -- cant * precio * (1-desc%)
  iva_pct         NUMERIC(8,4)  NOT NULL DEFAULT 19,
  iva_valor       NUMERIC(18,2) NOT NULL DEFAULT 0,
  total_linea     NUMERIC(18,2) NOT NULL DEFAULT 0,
  despacho_id     UUID,         -- despacho origen (referencia libre, sin FK para flexibilidad)
  orden           INT           NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE facturas_detalle DISABLE ROW LEVEL SECURITY;

-- ── 5. Cuotas de pago ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS facturas_cuotas (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  factura_id        UUID        NOT NULL REFERENCES facturas(id) ON DELETE CASCADE,
  numero_cuota      INT         NOT NULL,
  fecha_vencimiento DATE        NOT NULL,
  valor             NUMERIC(18,2) NOT NULL,
  valor_pagado      NUMERIC(18,2) NOT NULL DEFAULT 0,
  estado            TEXT        NOT NULL DEFAULT 'Pendiente'
                      CHECK (estado IN ('Pendiente','Pagada','Vencida','Parcial')),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE facturas_cuotas DISABLE ROW LEVEL SECURITY;

-- ── 6. Anticipos vinculados a factura ────────────────────────
-- Registra qué abonos de cotizacion fueron "aplicados" como anticipo
CREATE TABLE IF NOT EXISTS facturas_anticipos (
  id                    UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  factura_id            UUID        NOT NULL REFERENCES facturas(id) ON DELETE CASCADE,
  cotizacion_abono_id   UUID        REFERENCES cotizaciones_abonos(id),
  monto                 NUMERIC(18,2) NOT NULL,
  descripcion           TEXT,
  fecha_aplicacion      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE facturas_anticipos DISABLE ROW LEVEL SECURITY;

-- ── 7. Pagos (post-factura) ──────────────────────────────────
CREATE TABLE IF NOT EXISTS pagos (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  numero_pago         TEXT        UNIQUE NOT NULL,    -- PAG-2026-0001
  cliente_id          UUID        REFERENCES terceros(id) ON DELETE SET NULL,
  fecha_pago          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  monto_total         NUMERIC(18,2) NOT NULL,
  metodo_pago         TEXT        NOT NULL,           -- Transferencia|Cheque|Efectivo|PSE|Tarjeta
  referencia_bancaria TEXT,
  banco               TEXT,
  comprobante_url     TEXT,
  observaciones       TEXT,
  estado              TEXT        NOT NULL DEFAULT 'Aplicado'
                        CHECK (estado IN ('Pendiente','Aplicado','Rechazado')),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE pagos DISABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_pagos_cliente ON pagos(cliente_id);

-- ── 8. Distribución de pago entre facturas ───────────────────
CREATE TABLE IF NOT EXISTS pagos_facturas (
  id                    UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  pago_id               UUID        NOT NULL REFERENCES pagos(id) ON DELETE CASCADE,
  factura_id            UUID        NOT NULL REFERENCES facturas(id),
  monto_aplicado        NUMERIC(18,2) NOT NULL,
  -- Retenciones certificadas en este pago
  rte_fuente_cert       NUMERIC(18,2) NOT NULL DEFAULT 0,
  rte_iva_cert          NUMERIC(18,2) NOT NULL DEFAULT 0,
  rte_ica_cert          NUMERIC(18,2) NOT NULL DEFAULT 0,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE pagos_facturas DISABLE ROW LEVEL SECURITY;

-- ── 9. Recibos de caja ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS recibos_caja (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  numero_recibo   TEXT        UNIQUE NOT NULL,    -- RC-2026-0001
  pago_id         UUID        REFERENCES pagos(id) ON DELETE SET NULL,
  cliente_id      UUID        REFERENCES terceros(id) ON DELETE SET NULL,
  valor           NUMERIC(18,2) NOT NULL,
  concepto        TEXT,
  fecha_recibo    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  pdf_url         TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE recibos_caja DISABLE ROW LEVEL SECURITY;

-- ── 10. Notas crédito ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS notas_credito (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  numero_nota     TEXT        UNIQUE NOT NULL,   -- NC-2026-0001
  factura_id      UUID        NOT NULL REFERENCES facturas(id),
  cliente_id      UUID        REFERENCES terceros(id) ON DELETE SET NULL,
  motivo          TEXT        NOT NULL
                    CHECK (motivo IN ('Devolución','Descuento posterior','Anulación','Precio incorrecto','Otro')),
  descripcion     TEXT,
  valor           NUMERIC(18,2) NOT NULL,
  estado          TEXT        NOT NULL DEFAULT 'Borrador'
                    CHECK (estado IN ('Borrador','Emitida','Anulada')),
  numero_dian     TEXT,       -- futuro Fase 12
  pdf_url         TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE notas_credito DISABLE ROW LEVEL SECURITY;

-- ── 11. Notas débito ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS notas_debito (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  numero_nota     TEXT        UNIQUE NOT NULL,   -- ND-2026-0001
  factura_id      UUID        NOT NULL REFERENCES facturas(id),
  cliente_id      UUID        REFERENCES terceros(id) ON DELETE SET NULL,
  motivo          TEXT        NOT NULL
                    CHECK (motivo IN ('Ajuste de precio','Intereses de mora','Gastos adicionales','Otro')),
  descripcion     TEXT,
  tasa_mora_pct   NUMERIC(8,4),     -- % mora diario/mensual si aplica
  dias_mora       INT,
  valor           NUMERIC(18,2) NOT NULL,
  estado          TEXT        NOT NULL DEFAULT 'Borrador'
                    CHECK (estado IN ('Borrador','Emitida','Anulada')),
  numero_dian     TEXT,
  pdf_url         TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE notas_debito DISABLE ROW LEVEL SECURITY;

-- ── 12. Columna en cotizaciones para link a factura ──────────
ALTER TABLE cotizaciones ADD COLUMN IF NOT EXISTS factura_id UUID REFERENCES facturas(id) ON DELETE SET NULL;

-- ── 13. Contadores internos para numeración ──────────────────
-- Reutiliza parametros_sistema si existe, o crea entradas nuevas
INSERT INTO parametros_sistema (clave, valor, descripcion) VALUES
  ('consecutivo_facturas',     '0', 'Último consecutivo de facturas generadas'),
  ('consecutivo_pagos',        '0', 'Último consecutivo de pagos/recibos'),
  ('consecutivo_notas_credito','0', 'Último consecutivo de notas crédito'),
  ('consecutivo_notas_debito', '0', 'Último consecutivo de notas débito')
ON CONFLICT (clave) DO NOTHING;

-- ── Verificación ─────────────────────────────────────────────
DO $$
BEGIN
  RAISE NOTICE 'Fase 6 aplicada correctamente:';
  RAISE NOTICE '  ✓ resoluciones_facturacion';
  RAISE NOTICE '  ✓ retenciones_config';
  RAISE NOTICE '  ✓ facturas + facturas_detalle + facturas_cuotas';
  RAISE NOTICE '  ✓ facturas_anticipos';
  RAISE NOTICE '  ✓ pagos + pagos_facturas';
  RAISE NOTICE '  ✓ recibos_caja';
  RAISE NOTICE '  ✓ notas_credito + notas_debito';
  RAISE NOTICE '  ✓ cotizaciones.factura_id (columna añadida)';
  RAISE NOTICE '  ✓ parametros_sistema (consecutivos)';
END $$;
