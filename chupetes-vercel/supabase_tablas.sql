-- ══════════════════════════════════════════════════════════
-- CHUPETES APP — Base de datos optimizada v2
-- Ejecuta en Supabase > SQL Editor
-- ══════════════════════════════════════════════════════════

-- Limpiar tablas anteriores si existen
DROP TABLE IF EXISTS ventas CASCADE;
DROP TABLE IF EXISTS produccion CASCADE;
DROP TABLE IF EXISTS gastos CASCADE;
DROP TABLE IF EXISTS puntos CASCADE;
DROP TABLE IF EXISTS sabores CASCADE;

-- ── SABORES ────────────────────────────────────────────────
CREATE TABLE sabores (
  id   SERIAL PRIMARY KEY,
  nombre TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── PUNTOS DE VENTA ────────────────────────────────────────
CREATE TABLE puntos (
  id   SERIAL PRIMARY KEY,
  nombre TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── VENTAS ─────────────────────────────────────────────────
-- tipo: 'unidad' (S/2.00) o 'cantidad' (S/1.50 a punto de venta)
CREATE TABLE ventas (
  id              SERIAL PRIMARY KEY,
  tipo            TEXT NOT NULL CHECK (tipo IN ('unidad','cantidad')),
  sabor_id        INTEGER NOT NULL REFERENCES sabores(id) ON DELETE SET NULL,
  punto_id        INTEGER REFERENCES puntos(id) ON DELETE SET NULL,
  cantidad        INTEGER NOT NULL CHECK (cantidad > 0),
  precio_unitario NUMERIC(8,2) NOT NULL CHECK (precio_unitario > 0),
  total           NUMERIC(8,2) NOT NULL,
  fecha           DATE NOT NULL DEFAULT CURRENT_DATE,
  hora            TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_ventas_fecha ON ventas(fecha);

-- ── PRODUCCIÓN (solo sabor + cantidad, sin costo aquí) ─────
CREATE TABLE produccion (
  id         SERIAL PRIMARY KEY,
  sabor_id   INTEGER NOT NULL REFERENCES sabores(id) ON DELETE SET NULL,
  cantidad   INTEGER NOT NULL CHECK (cantidad > 0),
  fecha      DATE NOT NULL DEFAULT CURRENT_DATE,
  hora       TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_prod_fecha ON produccion(fecha);

-- ── GASTOS (materiales, insumos, etc.) ─────────────────────
CREATE TABLE gastos (
  id          SERIAL PRIMARY KEY,
  descripcion TEXT NOT NULL,
  monto       NUMERIC(8,2) NOT NULL CHECK (monto > 0),
  fecha       DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_gastos_fecha ON gastos(fecha);

-- ── SEGURIDAD (acceso desde la API con anon key) ───────────
ALTER TABLE sabores   ENABLE ROW LEVEL SECURITY;
ALTER TABLE puntos    ENABLE ROW LEVEL SECURITY;
ALTER TABLE ventas    ENABLE ROW LEVEL SECURITY;
ALTER TABLE produccion ENABLE ROW LEVEL SECURITY;
ALTER TABLE gastos    ENABLE ROW LEVEL SECURITY;

CREATE POLICY "api_access" ON sabores    FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "api_access" ON puntos     FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "api_access" ON ventas     FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "api_access" ON produccion FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "api_access" ON gastos     FOR ALL USING (true) WITH CHECK (true);
