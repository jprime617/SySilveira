import { localDayKey, toDateInput } from './dates.js';
import { normalizeText } from './search.js';

const cents = (value) => Math.round(Number(value) * 100);
const itemCents = (item) => cents(item.unit_price) * item.quantity;
const totals = (items) => ({
  quantity: items.reduce((sum, item) => sum + item.quantity, 0),
  value: items.reduce((sum, item) => sum + itemCents(item), 0),
});

export const deliveryTotal = (d) => totals(d.items).value / 100;
export const describeItems = (d) => d.items.map((item) => `${item.quantity} x ${item.product}`).join(', ');

const byName = (a, b) => a.name.localeCompare(b.name, 'pt-BR');

const productList = (map) => [...map.values()].sort(byName).map((p) => ({ ...p, total: p.total / 100 }));

// Relatório do período: total de cada entregador, aberto por produto. Canceladas ficam de fora.
export const summarize = (deliveries) => {
  const people = new Map();
  const products = new Map();
  let count = 0;
  let quantity = 0;
  let total = 0;

  for (const d of deliveries) {
    if (d.canceled_at) continue;
    const sum = totals(d.items);
    count += 1;
    quantity += sum.quantity;
    total += sum.value;

    if (!people.has(d.delivery_person)) people.set(d.delivery_person, { name: d.delivery_person, quantity: 0, total: 0, products: new Map(), deliveries: [] });
    const person = people.get(d.delivery_person);
    person.quantity += sum.quantity;
    person.total += sum.value;
    person.deliveries.push(d);

    for (const item of d.items) {
      for (const list of [person.products, products]) {
        const product = list.get(item.product) || { name: item.product, quantity: 0, total: 0 };
        product.quantity += item.quantity;
        product.total += itemCents(item);
        list.set(item.product, product);
      }
    }
  }

  return {
    count,
    quantity,
    total: total / 100,
    products: productList(products),
    people: [...people.values()].sort(byName).map((p) => ({
      ...p,
      total: p.total / 100,
      products: productList(p.products),
    })),
  };
};

export const findByName = (rows, name) => rows.find((row) => normalizeText(row.name) === normalizeText(name));

// Valor do produto para o cliente: o combinado, se houver, ou o do cadastro. null = produto ainda sem cadastro.
export const priceFor = ({ clients, products, prices }, clientName, productName) => {
  const product = findByName(products, productName);
  if (!product) return null;
  const client = findByName(clients, clientName);
  const rule = client && prices.find((p) => p.client_id === client.id && p.product_id === product.id);
  const normal = Number(product.unit_price);
  return { price: rule ? Number(rule.agreed_price) : normal, normal, agreed: Boolean(rule) };
};

// Trocar o cliente acerta os valores que vieram do cadastro; o que foi digitado à mão fica.
export const repriceItems = (suggestions, items, fromClient, toClient) => items.map((item) => {
  const before = priceFor(suggestions, fromClient, item.product);
  if (!before || (item.unit_price !== null && item.unit_price !== before.price)) return item;
  return { ...item, unit_price: priceFor(suggestions, toClient, item.product).price };
});

// Últimos 7 dias para os gráficos do Início, sem as canceladas.
export const lastSevenDays = (deliveries, now = new Date()) => {
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - i));
    return { key: toDateInput(day), label: day.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), Valor: 0, Entregas: 0 };
  });
  for (const d of deliveries) {
    const day = !d.canceled_at && days.find((x) => x.key === localDayKey(d.delivered_at));
    if (!day) continue;
    day.Valor = (cents(day.Valor) + cents(deliveryTotal(d))) / 100;
    day.Entregas += 1;
  }
  return days;
};
