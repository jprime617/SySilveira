/* global process */
process.env.TZ = 'America/Sao_Paulo';

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatStock, availableUnits, isLowStock } from './stockFormatter.js';
import { normalizeText, matchesQuery, searchProducts } from './search.js';
import { todayLocal, dayRange, localDayKey, datePresets } from './dates.js';
import { parseMoney, parseDecimal, formatBRL } from './money.js';
import {
  addToCart, updateLine, repriceCart, cartTotal, cartUnits, toSaleItems,
  lineFromSaleItem, maxUnitsFor, restoreCart, receiptLines,
} from './cart.js';
import { parseCsv, previewProducts, previewClients } from './csv.js';

const coca = { id: 1, sku: 'C2L', name: 'Coca-Cola 2L', units_per_bale: 6, base_price: '48.00', unit_price: '9.00', sell_by_unit: true, stock_quantity: '2.500', active: true };
const agua = { id: 2, sku: 'AG', name: 'Água Mineral 500ml', units_per_bale: 12, base_price: '50.00', unit_price: null, sell_by_unit: false, stock_quantity: '0.000', active: true };

test('formatStock usa um formato só', () => {
  assert.equal(formatStock('12.250', 12), '12 fardos e 3 un.');
  assert.equal(formatStock('1.000', 8), '1 fardo');
  assert.equal(formatStock('0.125', 8), '1 un.');
  assert.equal(formatStock('0', 8), 'Sem estoque');
  assert.equal(formatStock('2.500', 1), '2,5 fardos');
});

test('formatStock e availableUnits absorvem o arredondamento do fardo', () => {
  assert.equal(availableUnits({ stock_quantity: '0.165', units_per_bale: 6 }), 1);
  assert.equal(formatStock('0.999', 12), '1 fardo');
});

test('estoque baixo é menos de 1 fardo', () => {
  assert.equal(isLowStock({ stock_quantity: '0.875' }), true);
  assert.equal(isLowStock({ stock_quantity: '1.000' }), false);
});

test('busca ignora acento, caixa, pontuação e ordem', () => {
  assert.equal(normalizeText('Água-Mineral'), 'agua mineral');
  assert.ok(matchesQuery('Coca-Cola 2L', 'coca 2l'));
  assert.ok(matchesQuery('Coca-Cola 2L', '2l coca'));
  assert.ok(matchesQuery('Coca-Cola 2L', 'coca-cola'));
  assert.ok(matchesQuery('Água Mineral', 'agua'));
  assert.ok(!matchesQuery('Coca-Cola 2L', 'coca lata'));
});

test('SKU exato vem primeiro e produto sem estoque continua na lista por último', () => {
  const list = [
    { ...coca, id: 3, sku: 'X1', name: 'AG Energético', stock_quantity: '0' },
    { ...coca, id: 4, sku: 'X2', name: 'AG Tônica' },
    agua,
  ];
  assert.deepEqual(searchProducts(list, 'ag').map((p) => p.id), [2, 4, 3]);
});

test('datas usam o dia local depois das 21h', () => {
  const night = new Date('2026-11-24T00:30:00.000Z'); // 23/11 às 21h30 em Brasília
  assert.equal(todayLocal(night), '2026-11-23');
  assert.equal(localDayKey(night.toISOString()), '2026-11-23');
  const { startDate, endDate } = dayRange('2026-11-23');
  assert.equal(startDate, '2026-11-23T03:00:00.000Z');
  assert.equal(endDate, '2026-11-24T02:59:59.999Z');
});

test('atalhos de período', () => {
  const now = new Date('2026-11-23T15:00:00.000Z');
  const p = datePresets(now);
  assert.deepEqual([p.today.start, p.today.end], ['2026-11-23', '2026-11-23']);
  assert.deepEqual([p.yesterday.start, p.yesterday.end], ['2026-11-22', '2026-11-22']);
  assert.deepEqual([p.last7.start, p.last7.end], ['2026-11-17', '2026-11-23']);
  assert.deepEqual([p.month.start, p.month.end], ['2026-11-01', '2026-11-23']);
});

test('dinheiro aceita vírgula e milhar', () => {
  assert.equal(parseMoney('1.234,56'), 1234.56);
  assert.equal(parseMoney('12,5'), 12.5);
  assert.equal(parseMoney('120.00'), 120);
  assert.equal(parseMoney('1.234'), 1234);
  assert.equal(parseMoney('R$ 10,00'), 10);
  assert.equal(parseMoney(''), null);
  assert.equal(parseMoney('abc'), null);
  assert.equal(parseMoney('-5'), null);
  assert.equal(parseMoney('12,555'), 12.56); // dinheiro sempre com 2 casas
  assert.equal(parseDecimal('0,125'), 0.125);
  assert.equal(parseDecimal('0.125'), 0.125);
  assert.equal(formatBRL(1234.5).replace(/\s/g, ' '), 'R$ 1.234,50');
});

test('carrinho aplica preço do fardo, da unidade e o combinado', () => {
  const prices = [{ product_id: 1, agreed_price: '45.00' }];
  let cart = addToCart([], coca, 2, 'BALE', false, prices);
  assert.equal(cart[0].price, 45);
  assert.equal(cart[0].isSmartPrice, true);
  cart = addToCart(cart, coca, 3, 'UNIT', false, prices);
  assert.equal(cart[1].price, 9);
  assert.equal(cart[1].isSmartPrice, false);
  assert.equal(cartTotal(cart), 117);
  assert.equal(cartTotal(cart, true), 0);
  assert.equal(cartUnits(cart), 15);
});

test('mesmo produto, unidade e gelado somam na mesma linha', () => {
  let cart = addToCart([], coca, 1, 'BALE', false, []);
  cart = addToCart(cart, coca, 1, 'BALE', false, []);
  cart = addToCart(cart, coca, 1, 'BALE', true, []);
  assert.equal(cart.length, 2);
  assert.equal(cart[0].enteredQty, 2);
});

test('editar a linha troca gelado, quantidade e unidade sem apagar', () => {
  const prices = [{ product_id: 1, agreed_price: '45.00' }];
  let cart = addToCart([], coca, 1, 'BALE', false, prices);
  cart = updateLine(cart, 0, { isCold: true }, prices);
  assert.equal(cart[0].isCold, true);
  assert.equal(cart[0].price, 45);
  cart = updateLine(cart, 0, { enteredQty: 2 }, prices);
  assert.equal(cart[0].enteredQty, 2);
  cart = updateLine(cart, 0, { sellingUnit: 'UNIT' }, prices);
  assert.equal(cart[0].price, 9);
  assert.equal(cart[0].isSmartPrice, false);
  cart = updateLine(cart, 0, { sellingUnit: 'BALE' }, prices);
  assert.equal(cart[0].price, 45);
  assert.equal(cart[0].isSmartPrice, true);
});

test('trocar de cliente recalcula e informa o que mudou', () => {
  const cart = addToCart([], coca, 1, 'BALE', false, []);
  const { cart: next, changed } = repriceCart(cart, [{ product_id: 1, agreed_price: '40.00' }]);
  assert.equal(next[0].price, 40);
  assert.deepEqual(changed, ['Coca-Cola 2L']);
  assert.deepEqual(repriceCart(next, [{ product_id: 1, agreed_price: '40.00' }]).changed, []);
});

test('venda envia unidades, preço por unidade, fardo/unidade e preço digitado', () => {
  const cart = addToCart([], coca, 2, 'BALE', true, []);
  assert.deepEqual(toSaleItems(cart), [{
    product_id: 1, quantity: 12, override_price: 8, is_cold: true, selling_unit: 'BALE', entered_price: 48,
  }]);
});

test('limite de estoque considera outras linhas e o que já está na nota', () => {
  const cart = addToCart([], coca, 1, 'BALE', false, []);
  assert.equal(maxUnitsFor(coca, cart), 9); // 15 un. - 6 un.
  assert.equal(maxUnitsFor(coca, cart, 0), 15); // ignorando a própria linha
  assert.equal(maxUnitsFor(coca, cart, -1, { 1: 6 }), 15); // nota já tinha 6 un.
});

test('nota nova reabre com a unidade e o preço exatos', () => {
  const line = lineFromSaleItem({ product_id: 1, quantity: 6, price_sold: '8.33', is_cold: true, selling_unit: 'BALE', entered_price: '50.00', product: coca }, coca, []);
  assert.equal(line.sellingUnit, 'BALE');
  assert.equal(line.enteredQty, 1);
  assert.equal(line.price, 50);
  assert.equal(line.isCold, true);
});

test('12 unidades avulsas gravadas como unidade não viram 1 fardo', () => {
  const p = { ...coca, units_per_bale: 12 };
  const line = lineFromSaleItem({ product_id: 1, quantity: 12, price_sold: '9.00', selling_unit: 'UNIT', entered_price: '9.00', product: p }, p, []);
  assert.equal(line.sellingUnit, 'UNIT');
  assert.equal(line.enteredQty, 12);
});

test('nota antiga mantém a adivinhação sem mudar o total por centavos', () => {
  const p = { ...coca, units_per_bale: 12, base_price: '50.00' };
  const line = lineFromSaleItem({ product_id: 1, quantity: 24, price_sold: '4.17', product: p }, p, []);
  assert.equal(line.sellingUnit, 'BALE');
  assert.equal(line.enteredQty, 2);
  assert.equal(line.price, 50); // 4,17 x 12 daria 50,04
  const avulsa = lineFromSaleItem({ product_id: 1, quantity: 5, price_sold: '9.00', product: p }, p, []);
  assert.equal(avulsa.sellingUnit, 'UNIT');
  assert.equal(avulsa.price, 9);
});

test('carrinho salvo volta com os dados atuais e ignora produto que sumiu', () => {
  const saved = addToCart([], { ...coca, stock_quantity: '99' }, 1, 'BALE', false, []);
  saved.push({ ...saved[0], product: { id: 999 } });
  const restored = restoreCart(JSON.parse(JSON.stringify(saved)), [coca]);
  assert.equal(restored.length, 1);
  assert.equal(restored[0].product.stock_quantity, '2.500');
});

test('comprovante mostra fardo/unidade, preço e total da linha', () => {
  const lines = receiptLines([
    { quantity: 12, price_sold: '4.17', selling_unit: 'BALE', entered_price: '50.00', is_cold: true, product: { name: 'A', units_per_bale: 12 } },
    { quantity: 3, price: '9.00', selling_unit: 'UNIT', entered_price: '9.00', product: { name: 'B', units_per_bale: 12 } },
  ]);
  assert.deepEqual(lines[0], { qty: '1 fd', name: 'A', isCold: true, unitPrice: 50, total: 50 });
  assert.deepEqual(lines[1], { qty: '3 un', name: 'B', isCold: false, unitPrice: 9, total: 27 });
});

test('CSV trata aspas, ponto e vírgula, BOM e fim de linha do Windows', () => {
  assert.deepEqual(parseCsv('﻿Nome,Endereco\r\n"Bar do Zé, filial","Rua ""A"", 10"\r\n'), [
    ['Nome', 'Endereco'], ['Bar do Zé, filial', 'Rua "A", 10'],
  ]);
  assert.deepEqual(parseCsv('a;b\n1,5;2\n'), [['a', 'b'], ['1,5', '2']]);
});

test('prévia de produtos diz o que acontece com cada linha', () => {
  const rows = parseCsv('SKU;Nome;Estoque;Preco;Unidades\nC2L;Coca;2,5;48,00;6\nNOVO;Novo;1;10;12\n;Sem SKU;1;10;1\nX;Preço ruim;1;abc;1\n');
  const preview = previewProducts(rows, [coca]);
  assert.deepEqual(preview.map((r) => r.action), ['update', 'create', 'error', 'error']);
  assert.equal(preview[0].data.stock_quantity, 2.5);
  assert.equal(preview[0].data.base_price, 48);
  assert.ok(preview[2].reason.includes('SKU'));
  assert.ok(preview[3].reason.includes('Preço'));
});

test('prévia de clientes acha nome igual sem acento nem caixa', () => {
  const rows = parseCsv('Nome,Endereco\nBAR DO ZE,Rua B\nNovo Cliente,\n,Sem nome\n');
  const preview = previewClients(rows, [{ id: 1, name: 'Bar do Zé' }]);
  assert.deepEqual(preview.map((r) => r.action), ['update', 'create', 'error']);
  assert.equal(preview[0].data.name, 'Bar do Zé'); // mantém o nome salvo e não cria duplicado
});

test('modelo de clientes com Telefone não grava telefone no endereço', () => {
  const preview = previewClients(parseCsv('Nome,Telefone,Endereco\nEmpresa,11999998888,Rua das Flores 123\n'), []);
  assert.equal(preview[0].data.address, 'Rua das Flores 123');
});
