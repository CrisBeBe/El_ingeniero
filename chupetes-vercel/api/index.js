const express = require('express');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');

const app = express();
app.use(cors());
app.use(express.json());

// ── Supabase ── variables de entorno desde Vercel Dashboard
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_KEY
);

// ── Verificar conexión ──────────────────────────────────────
app.get('/api/ping', async (req, res) => {
  try {
    const { error } = await supabase.from('sabores').select('id').limit(1);
    if (error) return res.status(500).json({ ok: false, error: error.message });
    res.json({ ok: true, msg: 'Conectado a Supabase' });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ── SABORES ────────────────────────────────────────────────
app.get('/api/sabores', async (req, res) => {
  const { data, error } = await supabase.from('sabores').select('id, nombre').order('nombre');
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.post('/api/sabores', async (req, res) => {
  const nombre = req.body?.nombre?.trim();
  if (!nombre) return res.status(400).json({ error: 'Nombre requerido' });
  const { data, error } = await supabase.from('sabores').insert({ nombre }).select('id, nombre').single();
  if (error) return res.status(400).json({ error: error.code === '23505' ? 'Ya existe ese sabor' : error.message });
  res.json(data);
});

app.delete('/api/sabores/:id', async (req, res) => {
  const { error } = await supabase.from('sabores').delete().eq('id', req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

// ── PUNTOS DE VENTA ────────────────────────────────────────
app.get('/api/puntos', async (req, res) => {
  const { data, error } = await supabase.from('puntos').select('id, nombre').order('nombre');
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.post('/api/puntos', async (req, res) => {
  const nombre = req.body?.nombre?.trim();
  if (!nombre) return res.status(400).json({ error: 'Nombre requerido' });
  const { data, error } = await supabase.from('puntos').insert({ nombre }).select('id, nombre').single();
  if (error) return res.status(400).json({ error: error.code === '23505' ? 'Ya existe ese punto' : error.message });
  res.json(data);
});

app.delete('/api/puntos/:id', async (req, res) => {
  const { error } = await supabase.from('puntos').delete().eq('id', req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

// ── VENTAS ─────────────────────────────────────────────────
app.get('/api/ventas', async (req, res) => {
  const { fecha } = req.query;
  let q = supabase
    .from('ventas')
    .select('id, tipo, cantidad, precio_unitario, total, fecha, hora, sabores(nombre), puntos(nombre)')
    .order('created_at', { ascending: false });
  if (fecha) q = q.eq('fecha', fecha);
  const { data, error } = await q;
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.post('/api/ventas', async (req, res) => {
  const { tipo, sabor_id, punto_id, cantidad, precio_unitario } = req.body;
  if (!tipo || !sabor_id || !cantidad || !precio_unitario)
    return res.status(400).json({ error: 'Faltan datos requeridos' });
  if (!['unidad', 'cantidad'].includes(tipo))
    return res.status(400).json({ error: 'Tipo inválido' });
  if (tipo === 'cantidad' && !punto_id)
    return res.status(400).json({ error: 'Punto de venta requerido para venta por cantidad' });
  if (cantidad < 1) return res.status(400).json({ error: 'Cantidad mínima: 1' });
  if (precio_unitario <= 0) return res.status(400).json({ error: 'Precio debe ser mayor a 0' });

  // ── Validar stock disponible ───────────────────────────────
  const [{ data: prod }, { data: vend }] = await Promise.all([
    supabase.from('produccion').select('cantidad').eq('sabor_id', sabor_id),
    supabase.from('ventas').select('cantidad').eq('sabor_id', sabor_id),
  ]);
  const totalProd = (prod || []).reduce((s, r) => s + r.cantidad, 0);
  const totalVend = (vend || []).reduce((s, r) => s + r.cantidad, 0);
  const stockDisp = totalProd - totalVend;
  if (stockDisp <= 0)
    return res.status(400).json({ error: '❌ Sin stock disponible para ese sabor' });
  if (cantidad > stockDisp)
    return res.status(400).json({ error: `❌ Stock insuficiente. Solo hay ${stockDisp} disponibles` });

  const total = Number((cantidad * precio_unitario).toFixed(2));
  const fecha = new Date().toISOString().slice(0, 10);
  const hora = new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });

  const { data, error } = await supabase.from('ventas')
    .insert({ tipo, sabor_id, punto_id: punto_id || null, cantidad, precio_unitario, total, fecha, hora })
    .select('id, tipo, cantidad, precio_unitario, total, fecha, hora, sabores(nombre), puntos(nombre)')
    .single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.delete('/api/ventas/:id', async (req, res) => {
  const { error } = await supabase.from('ventas').delete().eq('id', req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

// ── PRODUCCIÓN (sin costo — solo cantidad y sabor) ─────────
app.get('/api/produccion', async (req, res) => {
  const { data, error } = await supabase
    .from('produccion')
    .select('id, cantidad, fecha, hora, sabores(nombre)')
    .order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.post('/api/produccion', async (req, res) => {
  const { sabor_id, cantidad } = req.body;
  if (!sabor_id) return res.status(400).json({ error: 'Selecciona un sabor' });
  if (!cantidad || cantidad < 1) return res.status(400).json({ error: 'Cantidad mínima: 1' });
  const fecha = new Date().toISOString().slice(0, 10);
  const hora = new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });
  const { data, error } = await supabase.from('produccion')
    .insert({ sabor_id, cantidad, fecha, hora })
    .select('id, cantidad, fecha, hora, sabores(nombre)')
    .single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.delete('/api/produccion/:id', async (req, res) => {
  const { error } = await supabase.from('produccion').delete().eq('id', req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

// ── GASTOS ─────────────────────────────────────────────────
app.get('/api/gastos', async (req, res) => {
  const { data, error } = await supabase
    .from('gastos').select('id, descripcion, monto, fecha')
    .order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.post('/api/gastos', async (req, res) => {
  const descripcion = req.body?.descripcion?.trim();
  const monto = Number(req.body?.monto);
  if (!descripcion) return res.status(400).json({ error: 'Descripción requerida' });
  if (!monto || monto <= 0) return res.status(400).json({ error: 'Monto inválido' });
  const fecha = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase.from('gastos')
    .insert({ descripcion, monto, fecha }).select('id, descripcion, monto, fecha').single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.delete('/api/gastos/:id', async (req, res) => {
  const { error } = await supabase.from('gastos').delete().eq('id', req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

// ── RESUMEN (una sola llamada para el dashboard) ────────────
app.get('/api/resumen', async (req, res) => {
  const fecha = req.query.fecha || new Date().toISOString().slice(0, 10);
  const [vH, vA, pA, gA, gH] = await Promise.all([
    supabase.from('ventas').select('cantidad, total, sabores(nombre), puntos(nombre)').eq('fecha', fecha),
    supabase.from('ventas').select('cantidad, total, sabor_id, punto_id, sabores(nombre), puntos(nombre)'),
    supabase.from('produccion').select('cantidad, sabor_id, sabores(nombre)'),
    supabase.from('gastos').select('monto'),
    supabase.from('gastos').select('monto').eq('fecha', fecha),
  ]);

  const vh = vH.data || [], va = vA.data || [], pa = pA.data || [], ga = gA.data || [], gh = gH.data || [];
  const ingHoy = vh.reduce((s, v) => s + Number(v.total), 0);
  const cantHoy = vh.reduce((s, v) => s + v.cantidad, 0);
  const costoHoy = gh.reduce((s, g) => s + Number(g.monto), 0);
  const ingTotal = va.reduce((s, v) => s + Number(v.total), 0);
  const costoTotal = ga.reduce((s, g) => s + Number(g.monto), 0);
  const prodTotal = pa.reduce((s, p) => s + p.cantidad, 0);
  const vendTotal = va.reduce((s, v) => s + v.cantidad, 0);

  const porPunto = {};
  vh.filter(v => v.puntos).forEach(v => {
    const n = v.puntos.nombre;
    if (!porPunto[n]) porPunto[n] = { cant: 0, total: 0 };
    porPunto[n].cant += v.cantidad;
    porPunto[n].total += Number(v.total);
  });

  const porSabor = {};
  vh.forEach(v => {
    const n = v.sabores?.nombre || '?';
    porSabor[n] = (porSabor[n] || 0) + v.cantidad;
  });

  const stockPorSabor = {};
  pa.forEach(p => {
    const n = p.sabores?.nombre; if (!n) return;
    if (!stockPorSabor[n]) stockPorSabor[n] = { prod: 0, vend: 0 };
    stockPorSabor[n].prod += p.cantidad;
  });
  va.forEach(v => {
    const n = v.sabores?.nombre; if (!n) return;
    if (!stockPorSabor[n]) stockPorSabor[n] = { prod: 0, vend: 0 };
    stockPorSabor[n].vend += v.cantidad;
  });

  const rendPuntos = {};
  va.filter(v => v.puntos).forEach(v => {
    const n = v.puntos.nombre;
    if (!rendPuntos[n]) rendPuntos[n] = { cant: 0, total: 0 };
    rendPuntos[n].cant += v.cantidad;
    rendPuntos[n].total += Number(v.total);
  });

  res.json({
    hoy: { ingreso: +ingHoy.toFixed(2), cantidad: cantHoy, costo: +costoHoy.toFixed(2), ganancia: +(ingHoy - costoHoy).toFixed(2) },
    total: { ingreso: +ingTotal.toFixed(2), costo: +costoTotal.toFixed(2), ganancia: +(ingTotal - costoTotal).toFixed(2), margen: ingTotal > 0 ? Math.round((ingTotal - costoTotal) / ingTotal * 100) : 0 },
    stock: { producidos: prodTotal, vendidos: vendTotal, disponible: Math.max(0, prodTotal - vendTotal) },
    stockPorSabor, porPunto, porSabor, rendPuntos
  });
});

module.exports = app;