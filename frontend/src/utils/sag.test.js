import test from 'node:test';
import assert from 'node:assert/strict';
import { deliveryTotal, describeItems, lastSevenDays, priceFor, repriceItems, summarize } from './sag.js';

const row = (delivery_person, product, quantity, unit_price, canceled_at = null) => ({ delivery_person, canceled_at, items: [{ product, quantity, unit_price }] });

test('soma por entregador e produto, sem as canceladas', () => {
  const report = summarize([
    row('Flavio', 'Gás', 1, '125.00'),
    row('Alexsandro', 'Água 20 L', 3, '15.10'),
    row('Flavio', 'Água 20 L', 2, '15.00'),
    row('Flavio', 'Gás', 2, '120.00'),
    row('Flavio', 'Gás', 9, '125.00', '2026-12-25T12:00:00Z'),
  ]);
  assert.equal(report.quantity, 8);
  assert.equal(report.total, 440.3);
  assert.deepEqual(report.people.map((p) => [p.name, p.quantity, p.total, p.deliveries.length]), [['Alexsandro', 3, 45.3, 1], ['Flavio', 5, 395, 3]]);
  assert.deepEqual(report.people[1].products, [{ name: 'Água 20 L', quantity: 2, total: 30 }, { name: 'Gás', quantity: 3, total: 365 }]);
});

test('dia vazio e total da linha', () => {
  assert.deepEqual(summarize([]), { count: 0, quantity: 0, total: 0, products: [], people: [] });
  assert.equal(deliveryTotal(row('Flavio', 'Gás', 3, '0.10')), 0.3);
});

test('entrega com 2 águas e 1 gás', () => {
  const mixed = { delivery_person: 'Flavio', canceled_at: null, items: [{ product: 'Água', quantity: 2, unit_price: '15.10' }, { product: 'Gás', quantity: 1, unit_price: '125.00' }] };
  assert.equal(deliveryTotal(mixed), 155.2);
  assert.equal(describeItems(mixed), '2 x Água, 1 x Gás');
  const report = summarize([mixed, row('Flavio', 'Gás', 1, '120.00')]);
  assert.deepEqual([report.quantity, report.total, report.people[0].deliveries.length], [4, 275.2, 2]);
  assert.deepEqual(report.people[0].products, [{ name: 'Água', quantity: 2, total: 30.2 }, { name: 'Gás', quantity: 2, total: 245 }]);
});

const suggestions = {
  clients: [{ id: 1, name: 'Dona Ana' }, { id: 2, name: 'Beto' }],
  products: [{ id: 7, name: 'Gás Liquigás', unit_price: '125.00' }, { id: 8, name: 'Água', unit_price: '15.00' }],
  prices: [{ client_id: 1, product_id: 7, agreed_price: '110.00' }],
};

test('preço combinado do cliente ou o do cadastro', () => {
  assert.deepEqual(priceFor(suggestions, 'dona ana', 'GAS LIQUIGAS'), { price: 110, normal: 125, agreed: true });
  assert.deepEqual(priceFor(suggestions, 'Beto', 'Gás Liquigás'), { price: 125, normal: 125, agreed: false });
  assert.equal(priceFor(suggestions, 'Dona Ana', 'Novo'), null);
});

test('trocar o cliente acerta só o valor que veio do cadastro', () => {
  const items = [{ product: 'Gás Liquigás', unit_price: 125 }, { product: 'Gás Liquigás', unit_price: 99 }, { product: 'Água', unit_price: 15 }, { product: 'Novo', unit_price: 5 }];
  const prices = (list) => list.map((i) => i.unit_price);
  const ana = repriceItems(suggestions, items, 'Dona An', 'Dona Ana');
  assert.deepEqual(prices(ana), [110, 99, 15, 5]);
  assert.deepEqual(prices(repriceItems(suggestions, ana, 'Dona Ana', 'Beto')), [125, 99, 15, 5]);
});

test('gráfico dos últimos 7 dias', () => {
  const now = new Date(2026, 11, 25, 23, 30);
  const at = (day, hour, canceled_at) => ({ ...row('Flavio', 'Gás', 2, '10.10', canceled_at), delivered_at: new Date(2026, 11, day, hour).toISOString() });
  const days = lastSevenDays([at(25, 22), at(25, 8), at(19, 0), at(18, 23), at(24, 9, '2026-12-24T12:00:00Z')], now);
  assert.deepEqual(days.map((d) => d.key.slice(8)), ['19', '20', '21', '22', '23', '24', '25']);
  assert.deepEqual([days[0].Valor, days[5].Entregas, days[6].Valor, days[6].Entregas], [20.2, 0, 40.4, 2]);
});
