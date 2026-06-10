-- Vincular facturas con FSM (pedidos)
ALTER TABLE facturas ADD COLUMN IF NOT EXISTS pedido_id UUID REFERENCES pedidos(id);
CREATE INDEX IF NOT EXISTS idx_facturas_pedido ON facturas(pedido_id);

-- Registrar qué FSM fue facturado
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS factura_id UUID REFERENCES facturas(id);
CREATE INDEX IF NOT EXISTS idx_pedidos_factura ON pedidos(factura_id);

-- Deshabilitar RLS (consistente con el resto del proyecto)
ALTER TABLE facturas DISABLE ROW LEVEL SECURITY;
ALTER TABLE pedidos DISABLE ROW LEVEL SECURITY;
