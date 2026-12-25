require('dotenv').config({ quiet: true });
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const path = require('node:path');
const jwt = require('jsonwebtoken');

// Estes testes gravam no banco: mesma trava do api.test.js.
if (!process.env.TEST_DB_HOST || process.env.DB_HOST !== process.env.TEST_DB_HOST || process.env.DATABASE_URL) {
  throw new Error('Testes bloqueados: DB_HOST precisa ser igual a TEST_DB_HOST e DATABASE_URL não pode estar definida.');
}

const BASE = 'http://127.0.0.1:3398';
const uniq = Date.now();
const token = jwt.sign({ id: 2, role: 'ADMIN' }, process.env.JWT_SECRET);
const period = '?startDate=2031-01-10T03:00:00.000Z&endDate=2031-01-11T02:59:59.999Z';
let server;

async function api(method, url, body, auth = token) {
  const res = await fetch(BASE + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${auth}` } : {}) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}

const gas = (over = {}) => ({ product: `Gás Liquigás ${uniq}`, quantity: 2, unit_price: 125.5, ...over });
const delivery = (over = {}) => ({
  client_name: `Cliente ${uniq}`,
  delivery_person: `Flávio ${uniq}`,
  items: [gas()],
  delivered_at: '2031-01-11T01:30:00.000Z', // 22h30 do dia 10 no Brasil
  ...over,
});

before(async () => {
  server = spawn(process.execPath, ['src/index.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: '3398' },
    stdio: 'ignore',
  });
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`${BASE}/health`)).ok) return; } catch { /* subindo */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('O servidor de teste não subiu.');
});

after(() => server?.kill());

test('exige login', async () => {
  assert.equal((await api('GET', `/sag/deliveries${period}`, undefined, null)).status, 401);
});

test('recusa dados incompletos ou inválidos', async () => {
  const bad = [
    { client_name: ' ' }, { delivery_person: '' }, { delivered_at: 'ontem' },
    { items: undefined }, { items: [] }, { items: [null] }, { items: [gas(), gas({ product: '' })] },
    { items: [gas({ quantity: 0 })] }, { items: [gas({ quantity: 1.5 })] },
    { items: [gas({ unit_price: null })] }, { items: [gas({ unit_price: -1 })] },
  ];
  for (const over of bad) {
    assert.equal((await api('POST', '/sag/deliveries', delivery(over))).status, 400, JSON.stringify(over));
  }
});

test('lança, lista no dia certo, edita, cancela e reativa', async () => {
  const created = await api('POST', '/sag/deliveries', delivery());
  assert.equal(created.status, 200, JSON.stringify(created.data));
  const { id } = created.data;
  const inDay = async () => (await api('GET', `/sag/deliveries${period}`)).data.find((d) => d.id === id);

  assert.equal((await inDay()).items[0].unit_price, '125.50');

  const edited = await api('PUT', `/sag/deliveries/${id}`, delivery({ items: [gas({ quantity: 3 })] }));
  assert.equal(edited.data.items[0].quantity, 3);

  assert.ok((await api('PUT', `/sag/deliveries/${id}/canceled`, { canceled: true })).data.canceled_at);
  assert.equal((await api('PUT', `/sag/deliveries/${id}`, delivery())).status, 400);
  assert.ok((await inDay()).canceled_at, 'cancelada continua na lista');
  assert.equal((await api('PUT', `/sag/deliveries/${id}/canceled`, { canceled: false })).data.canceled_at, null);
});

test('mesma pessoa com outra grafia não divide o total', async () => {
  const res = await api('POST', '/sag/deliveries', delivery({ delivery_person: `  flavio   ${uniq}`, items: [gas({ product: `GAS LIQUIGAS ${uniq}`, unit_price: 130 })] }));
  assert.equal(res.data.delivery_person, `Flávio ${uniq}`);
  assert.equal(res.data.items[0].product, `Gás Liquigás ${uniq}`);
  const { products } = (await api('GET', '/sag/suggestions')).data;
  // O valor diferente vale só para aquela entrega: o cadastro mantém o seu.
  assert.equal(products.find((p) => p.name === `Gás Liquigás ${uniq}`).unit_price, '125.50');
});

test('vários produtos na mesma entrega', async () => {
  const water = { product: `Água ${uniq}`, quantity: 2, unit_price: 15 };
  const summary = (d) => d.items.map((i) => [i.product, i.quantity, i.unit_price]);
  const created = (await api('POST', '/sag/deliveries', delivery({ items: [water, gas({ quantity: 1 })] }))).data;
  assert.deepEqual(summary(created), [[water.product, 2, '15.00'], [gas().product, 1, '125.50']]);

  const { products } = (await api('GET', '/sag/suggestions')).data;
  const { id } = products.find((p) => p.name === water.product);
  await api('PUT', `/sag/products/${id}`, { name: `Água nova ${uniq}`, active: false });

  // Editar troca a lista inteira; o produto inativado que já estava na entrega continua valendo.
  const items = [gas({ quantity: 4 }), { ...water, product: `Água nova ${uniq}` }];
  assert.equal((await api('PUT', `/sag/deliveries/${created.id}`, delivery({ items }))).status, 200);
  const day = (await api('GET', `/sag/deliveries${period}`)).data;
  assert.deepEqual(summary(day.find((d) => d.id === created.id)), [[gas().product, 4, '125.50'], [`Água nova ${uniq}`, 2, '15.00']]);

  // Edição recusada não mexe no que estava salvo.
  assert.equal((await api('POST', '/sag/deliveries', delivery({ items }))).status, 400);
  assert.equal((await api('PUT', `/sag/deliveries/${created.id}`, delivery({ items: [items[1], gas({ product: ' ' })] }))).status, 400);
  assert.equal((await api('GET', `/sag/deliveries${period}`)).data.find((d) => d.id === created.id).items.length, 2);
});

test('cadastros: criar, repetir, renomear e inativar', async () => {
  const created = await api('POST', '/sag/clients', { name: ` Dona  Ana ${uniq}`, address: 'Rua B, 10' });
  assert.equal(created.data.name, `Dona Ana ${uniq}`);
  assert.equal((await api('POST', '/sag/clients', { name: `dona ana ${uniq}` })).status, 400, 'nome repetido');
  assert.equal((await api('POST', '/sag/products', { name: `Sem valor ${uniq}` })).status, 400);
  assert.equal((await api('PUT', '/sag/clients/abc', { name: 'x' })).status, 404);

  const sent = await api('POST', '/sag/deliveries', delivery({ client_name: `DONA ANA ${uniq}` }));
  assert.equal(sent.data.client_name, `Dona Ana ${uniq}`);

  // Renomear leva as entregas antigas junto e não mexe no endereço.
  const renamed = await api('PUT', `/sag/clients/${created.data.id}`, { name: `Ana Maria ${uniq}` });
  assert.equal(renamed.data.address, 'Rua B, 10');
  const day = (await api('GET', `/sag/deliveries${period}`)).data;
  assert.equal(day.find((d) => d.id === sent.data.id).client_name, `Ana Maria ${uniq}`);

  // Inativo sai das sugestões e não entra em entrega nova, mas a antiga ainda pode ser editada.
  await api('PUT', `/sag/clients/${created.data.id}`, { active: false });
  const { clients } = (await api('GET', '/sag/suggestions')).data;
  assert.ok(!clients.some((c) => c.name === `Ana Maria ${uniq}`));
  const old = delivery({ client_name: `Ana Maria ${uniq}` });
  assert.equal((await api('POST', '/sag/deliveries', old)).status, 400);
  assert.equal((await api('PUT', `/sag/deliveries/${sent.data.id}`, old)).status, 200);
});

test('preço combinado: criar, alterar, encerrar e reativar', async () => {
  const client = (await api('POST', '/sag/clients', { name: `Preço ${uniq}` })).data;
  const product = (await api('POST', '/sag/products', { name: `Gás preço ${uniq}`, unit_price: 125 })).data;
  const ids = { client_id: client.id, product_id: product.id };
  const put = (body) => api('PUT', '/sag/client-prices', { ...ids, ...body });
  const active = async () => (await api('GET', '/sag/suggestions')).data.prices.find((p) => p.client_id === client.id);

  assert.equal((await put({})).status, 400, 'sem valor');
  assert.equal((await put({ agreed_price: -1 })).status, 400);
  assert.equal((await put({ product_id: 999999999, agreed_price: 1 })).status, 404);
  assert.equal((await put({ client_id: 'x', agreed_price: 1 })).status, 404);
  assert.equal((await put({ agreed_price: 110 })).status, 200);
  assert.equal((await active()).agreed_price, '110.00');
  await put({ agreed_price: 112.5 });
  assert.equal((await active()).agreed_price, '112.50');

  assert.equal((await put({ active: false })).data.agreed_price, '112.50', 'encerrar guarda o valor');
  assert.equal(await active(), undefined);
  assert.equal((await api('GET', '/sag/client-prices')).data.filter((p) => p.client_id === client.id).length, 1);
  await put({ active: true });
  assert.equal((await active()).agreed_price, '112.50');
});

test('entrega recusada não deixa cadastro para trás', async () => {
  const name = `Cliente fantasma ${uniq}`;
  const person = (await api('POST', '/sag/delivery-people', { name: `Inativo ${uniq}` })).data;
  await api('PUT', `/sag/delivery-people/${person.id}`, { active: false });
  assert.equal((await api('POST', '/sag/deliveries', delivery({ client_name: name, delivery_person: person.name }))).status, 400);
  assert.ok(!(await api('GET', '/sag/clients')).data.some((c) => c.name === name));
});

test('id inválido responde 404', async () => {
  assert.equal((await api('PUT', '/sag/deliveries/abc', delivery())).status, 404);
});
