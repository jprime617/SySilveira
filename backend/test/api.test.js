require('dotenv').config({ quiet: true });
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const path = require('node:path');
const jwt = require('jsonwebtoken');
const { Client: Pg } = require('pg');

// Estes testes gravam no banco: só rodam na branch de teste do Neon.
if (!process.env.TEST_DB_HOST || process.env.DB_HOST !== process.env.TEST_DB_HOST || process.env.DATABASE_URL) {
  throw new Error('Testes bloqueados: DB_HOST precisa ser igual a TEST_DB_HOST e DATABASE_URL não pode estar definida.');
}

const PORT = 3399;
const BASE = `http://127.0.0.1:${PORT}`;
const ALLOWED_ORIGIN = 'https://app.exemplo.test';
const uniq = `${Date.now()}`;
const admin = jwt.sign({ id: 2, role: 'ADMIN' }, process.env.JWT_SECRET);
const otherAdmin = jwt.sign({ id: 5, role: 'ADMIN' }, process.env.JWT_SECRET);

let server;
let db;
let client;
let product;

async function api(method, url, body, token = admin) {
  const res = await fetch(BASE + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data = text;
  try { data = JSON.parse(text); } catch { /* resposta sem JSON */ }
  return { status: res.status, data, headers: res.headers };
}

const stockOf = async (id) => Number((await db.query('SELECT stock_quantity FROM products WHERE id=$1', [id])).rows[0].stock_quantity);

async function newProduct(extra = {}) {
  const sku = `__t${uniq}-${Math.random().toString(36).slice(2, 8)}`;
  const res = await api('POST', '/products', {
    sku, name: `Produto ${sku}`, stock_quantity: 10, base_price: 120,
    units_per_bale: 12, sell_by_unit: true, unit_price: 12, ...extra,
  });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  return res.data;
}

async function newClient(extra = {}) {
  const res = await api('POST', '/clients', { name: `__teste ${uniq} ${Math.random().toString(36).slice(2, 8)}`, address: 'Rua A', ...extra });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  return res.data;
}

const salePayload = (clientId, productId, over = {}) => ({
  client_id: clientId,
  delivery_type: 'PICKUP',
  frontend_total: 120,
  items: [{ product_id: productId, quantity: 12, override_price: 10, is_cold: false, selling_unit: 'BALE', entered_price: 120 }],
  ...over,
});

before(async () => {
  db = new Pg({ host: process.env.DB_HOST, port: process.env.DB_PORT, user: process.env.DB_USER, password: process.env.DB_PASS, database: process.env.DB_NAME, ssl: { rejectUnauthorized: false } });
  await db.connect();
  server = spawn(process.execPath, ['src/index.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(PORT), NODE_ENV: 'production', AUDIT_USER_IDS: '2', FRONTEND_URL: ALLOWED_ORIGIN },
    stdio: 'ignore',
  });
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(`${BASE}/health`)).ok) break; } catch { /* subindo */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  client = await newClient();
  product = await newProduct();
});

after(async () => {
  server?.kill();
  await db?.end();
});

test('POST /users sem login responde 401', async () => {
  const res = await api('POST', '/users', { name: 'x', email: `x${uniq}@t.test`, password: '123456', role: 'ADMIN' }, null);
  assert.equal(res.status, 401);
});

test('POST /users como admin sempre cria ADMIN', async () => {
  const res = await api('POST', '/users', { name: 'Novo', email: `novo${uniq}@t.test`, password: '123456', role: 'USER' });
  assert.equal(res.status, 200);
  assert.equal(res.data.role, 'ADMIN');
});

test('login responde igual para e-mail inexistente e senha errada', async () => {
  await api('POST', '/users', { name: 'Login', email: `login${uniq}@t.test`, password: '123456' });
  const a = await api('POST', '/sessions', { email: `naoexiste${uniq}@t.test`, password: 'qualquer' }, null);
  const b = await api('POST', '/sessions', { email: `login${uniq}@t.test`, password: 'errada' }, null);
  assert.equal(a.status, 401);
  assert.equal(b.status, 401);
  assert.deepEqual(a.data, b.data);
  assert.equal(a.data.error, 'E-mail ou senha incorretos');
});

test('trocar senha exige a atual e a senha não vai para a auditoria', async () => {
  const email = `senha${uniq}@t.test`;
  const created = await api('POST', '/users', { name: 'Senha', email, password: 'senha-antiga' });
  const token = jwt.sign({ id: created.data.id, role: 'ADMIN' }, process.env.JWT_SECRET);
  const wrong = await api('PUT', '/users/me/password', { current_password: 'errada', new_password: 'senha-nova' }, token);
  assert.equal(wrong.status, 400);
  const ok = await api('PUT', '/users/me/password', { current_password: 'senha-antiga', new_password: 'senha-nova' }, token);
  assert.equal(ok.status, 200);
  assert.equal((await api('POST', '/sessions', { email, password: 'senha-nova' }, null)).status, 200);
  await new Promise((r) => setTimeout(r, 800));
  const logs = await db.query(`SELECT details::text AS d FROM audit_logs WHERE user_id=$1 AND resource='/users/me/password'`, [created.data.id]);
  assert.ok(logs.rows.length >= 1);
  for (const row of logs.rows) {
    assert.ok(!row.d.includes('senha-nova') && !row.d.includes('senha-antiga'), 'senha vazou na auditoria');
  }
});

test('auditoria só abre para a conta autorizada', async () => {
  assert.equal((await api('GET', '/audit_logs')).status, 200);
  assert.equal((await api('GET', '/audit_logs', undefined, otherAdmin)).status, 403);
});

test('rota de limpeza de dados não existe mais', async () => {
  assert.equal((await api('DELETE', '/system/cleanup')).status, 404);
});

test('rotas de apagar produto e cliente não existem mais', async () => {
  const p = await newProduct();
  const c = await newClient();
  assert.equal((await api('DELETE', `/products/${p.id}`)).status, 404);
  assert.equal((await api('DELETE', `/clients/${c.id}`)).status, 404);
});

test('CORS só libera o domínio configurado', async () => {
  const ok = await fetch(`${BASE}/health`, { headers: { Origin: ALLOWED_ORIGIN } });
  const blocked = await fetch(`${BASE}/health`, { headers: { Origin: 'https://site-estranho.test' } });
  assert.equal(ok.headers.get('access-control-allow-origin'), ALLOWED_ORIGIN);
  assert.equal(blocked.headers.get('access-control-allow-origin'), null);
});

test('migração marca só Mercado/Mercadinho como interno', async () => {
  const { rows } = await db.query(`SELECT name, is_internal FROM clients WHERE lower(name) LIKE '%mercado%' AND name NOT LIKE '__teste%'`);
  for (const row of rows) {
    assert.equal(row.is_internal, ['mercado', 'mercadinho'].includes(row.name.trim().toLowerCase()), row.name);
  }
});

test('transferência depende de is_internal, não do nome', async () => {
  const internal = await newClient({ is_internal: true });
  const sale = await api('POST', '/sales', salePayload(internal.id, product.id));
  assert.equal(sale.status, 200, JSON.stringify(sale.data));
  assert.equal(Number(sale.data.total_price), 0);

  const namedLikeMarket = await newClient({ name: `Mercado ${uniq}` });
  const normal = await api('POST', '/sales', salePayload(namedLikeMarket.id, product.id));
  assert.equal(Number(normal.data.total_price), 120);
});

test('editar produto sem enviar preço por unidade não apaga o preço', async () => {
  const p = await newProduct();
  const res = await api('PUT', `/products/${p.id}`, { name: p.name, base_price: 130 });
  assert.equal(res.status, 200);
  assert.equal(res.data.sell_by_unit, true);
  assert.equal(Number(res.data.unit_price), 12);
  assert.equal(await stockOf(p.id), 10);
});

test('importar CSV soma o estoque como número', async () => {
  const p = await newProduct();
  const res = await api('POST', '/products/bulk', { products: [{ sku: p.sku, name: p.name, stock_quantity: 5, base_price: 120 }] });
  assert.equal(res.status, 200);
  assert.equal(await stockOf(p.id), 15);
});

test('ajuste de estoque exige motivo, registra movimento e não deixa negativo', async () => {
  const p = await newProduct();
  assert.equal((await api('POST', `/products/${p.id}/stock-adjustments`, { quantity: -1 })).status, 400);
  assert.equal((await api('POST', `/products/${p.id}/stock-adjustments`, { quantity: -11, reason: 'perda' })).status, 400);
  assert.equal((await api('POST', `/products/${p.id}/stock-adjustments`, { quantity: -2.5, reason: 'quebra' })).status, 200);
  assert.equal(await stockOf(p.id), 7.5);
  const { rows } = await db.query(`SELECT type, quantity, description FROM stock_movements WHERE product_id=$1 AND description LIKE '%quebra%'`, [p.id]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].type, 'OUT');
  assert.equal(Number(rows[0].quantity), 2.5);
});

test('produto e cliente inativos não entram em venda nova', async () => {
  const p = await newProduct();
  assert.equal((await api('PUT', `/products/${p.id}`, { active: false })).data.active, false);
  assert.equal((await api('POST', '/sales', salePayload(client.id, p.id))).status, 400);

  const c = await newClient();
  assert.equal((await api('PUT', `/clients/${c.id}`, { name: c.name, active: false })).data.active, false);
  assert.equal((await api('POST', '/sales', salePayload(c.id, product.id))).status, 400);
});

test('nota antiga com produto inativo continua editável', async () => {
  const p = await newProduct();
  const sale = await api('POST', '/sales', salePayload(client.id, p.id));
  await api('PUT', `/products/${p.id}`, { active: false });
  const edit = await api('PUT', `/sales/${sale.data.id}`, salePayload(client.id, p.id));
  assert.equal(edit.status, 200, JSON.stringify(edit.data));
});

test('entregador pode ser editado e inativado', async () => {
  const created = await api('POST', '/delivery_people', { name: `__teste ${uniq}` });
  const res = await api('PUT', `/delivery_people/${created.data.id}`, { name: `__teste novo ${uniq}`, active: false });
  assert.equal(res.status, 200);
  assert.equal(res.data.name, `__teste novo ${uniq}`);
  assert.equal(res.data.active, false);
  assert.equal((await api('PUT', `/delivery_people/${created.data.id}`, { name: '   ' })).status, 400);
});

test('preço combinado pode ser editado e encerrado sem apagar', async () => {
  const p = await newProduct();
  const c = await newClient();
  await api('POST', `/clients/${c.id}/prices`, { product_id: p.id, agreed_price: 100 });
  const edited = await api('PUT', `/clients/${c.id}/prices/${p.id}`, { agreed_price: 95 });
  assert.equal(Number(edited.data.agreed_price), 95);
  await api('PUT', `/clients/${c.id}/prices/${p.id}`, { active: false });
  assert.equal((await api('GET', `/clients/${c.id}/prices`)).data.length, 0);
  const all = await api('GET', `/clients/${c.id}/prices?include_ended=true`);
  assert.equal(all.data.length, 1);
  assert.equal(all.data[0].active, false);
  const again = await api('POST', `/clients/${c.id}/prices`, { product_id: p.id, agreed_price: 90 });
  assert.equal(again.data.active, true);
});

test('venda guarda fardo/unidade e o preço digitado', async () => {
  const p = await newProduct();
  const sale = await api('POST', '/sales', salePayload(client.id, p.id));
  const one = await api('GET', `/sales/${sale.data.id}`);
  assert.equal(one.status, 200);
  assert.equal(one.data.items[0].selling_unit, 'BALE');
  assert.equal(Number(one.data.items[0].entered_price), 120);
  assert.equal(one.data.client.name, client.name);
  assert.deepEqual(one.data.revisions, []);
});

test('venda recusa quantidade inválida', async () => {
  for (const quantity of [-1, 0, 1.5]) {
    const res = await api('POST', '/sales', salePayload(client.id, product.id, {
      items: [{ product_id: product.id, quantity, override_price: 10 }], frontend_total: undefined,
    }));
    assert.equal(res.status, 400, `quantidade ${quantity}`);
  }
});

test('duas linhas do mesmo produto somam na checagem de estoque', async () => {
  const p = await newProduct({ stock_quantity: 1 });
  const line = { product_id: p.id, quantity: 12, override_price: 10 };
  const res = await api('POST', '/sales', { client_id: client.id, delivery_type: 'PICKUP', items: [line, { ...line, is_cold: true }] });
  assert.equal(res.status, 400);
  assert.equal(await stockOf(p.id), 1);
});

test('última unidade vende mesmo com arredondamento do fardo decimal', async () => {
  const p = await newProduct({ stock_quantity: 0.165, units_per_bale: 6 });
  const res = await api('POST', '/sales', { client_id: client.id, delivery_type: 'PICKUP', items: [{ product_id: p.id, quantity: 1, override_price: 10 }] });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.equal(await stockOf(p.id), 0);
});

test('editar nota guarda a versão anterior', async () => {
  const p = await newProduct();
  const sale = await api('POST', '/sales', salePayload(client.id, p.id));
  const edit = await api('PUT', `/sales/${sale.data.id}`, salePayload(client.id, p.id, {
    frontend_total: 240,
    items: [{ product_id: p.id, quantity: 24, override_price: 10, selling_unit: 'BALE', entered_price: 120 }],
  }));
  assert.equal(edit.status, 200, JSON.stringify(edit.data));
  assert.equal(await stockOf(p.id), 8);
  const one = await api('GET', `/sales/${sale.data.id}`);
  assert.equal(one.data.revisions.length, 1);
  const old = one.data.revisions[0].snapshot;
  assert.equal(Number(old.total_price), 120);
  assert.equal(old.items[0].quantity, 12);
  assert.equal(old.items[0].product_name, p.name);
  assert.equal(one.data.revisions[0].user.name.length > 0, true);
});

test('cancelar devolve o estoque, sai dos totais e não cancela duas vezes', async () => {
  const p = await newProduct();
  const opened = await api('POST', '/cash/open', { opening_balance: 0 });
  const sale = await api('POST', '/sales', salePayload(client.id, p.id));
  assert.equal(await stockOf(p.id), 9);
  const before = await api('GET', '/cash/current');

  assert.equal((await api('POST', `/sales/${sale.data.id}/cancel`, {})).status, 400, 'motivo obrigatório');
  const canceled = await api('POST', `/sales/${sale.data.id}/cancel`, { reason: 'lançada errada' });
  assert.equal(canceled.status, 200, JSON.stringify(canceled.data));
  assert.equal(canceled.data.status, 'CANCELED');
  assert.equal(canceled.data.cancel_reason, 'lançada errada');
  assert.ok(canceled.data.canceled_at);
  assert.equal(await stockOf(p.id), 10);
  assert.equal((await api('POST', `/sales/${sale.data.id}/cancel`, { reason: 'de novo' })).status, 400);
  assert.equal(await stockOf(p.id), 10);

  const range = `startDate=${new Date(Date.now() - 3600e3).toISOString()}&endDate=${new Date(Date.now() + 3600e3).toISOString()}`;
  const list = await api('GET', `/sales?${range}`);
  assert.ok(!list.data.some((s) => s.id === sale.data.id));
  const withCanceled = await api('GET', `/sales?${range}&include_canceled=true`);
  assert.ok(withCanceled.data.some((s) => s.id === sale.data.id));
  const report = await api('GET', `/delivery/reports?${range}`);
  assert.ok(!report.data.flatMap((r) => r.sales).some((s) => s.id === sale.data.id));
  const after = await api('GET', '/cash/current');
  assert.equal(Number(after.data.sales_total), Number(before.data.sales_total) - 120);
  if (opened.status === 200) await api('POST', '/cash/close', { declared_balance: 0 });

  assert.equal((await api('PUT', `/sales/${sale.data.id}`, salePayload(client.id, p.id))).status, 400, 'nota cancelada não edita');
});

test('reabrir nota baixa o estoque de novo e recusa sem estoque', async () => {
  const p = await newProduct({ stock_quantity: 1 });
  const sale = await api('POST', '/sales', salePayload(client.id, p.id));
  await api('POST', `/sales/${sale.data.id}/cancel`, { reason: 'teste' });
  assert.equal(await stockOf(p.id), 1);
  await api('POST', `/products/${p.id}/stock-adjustments`, { quantity: -1, reason: 'teste' });
  assert.equal((await api('POST', `/sales/${sale.data.id}/reopen`)).status, 400);
  await api('POST', `/products/${p.id}/stock-adjustments`, { quantity: 1, reason: 'teste' });
  const reopened = await api('POST', `/sales/${sale.data.id}/reopen`);
  assert.equal(reopened.status, 200, JSON.stringify(reopened.data));
  assert.equal(reopened.data.status, 'ACTIVE');
  assert.equal(reopened.data.cancel_reason, null);
  assert.equal(await stockOf(p.id), 0);
});
