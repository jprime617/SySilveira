const { Op } = require('sequelize');
const SagDelivery = require('../models/SagDelivery');
const SagDeliveryItem = require('../models/SagDeliveryItem');
const { SagClientPrice } = require('../models/SagRegisters');
const connection = require('../database');
const { REGISTERS, parseName, parsePrice, resolveName, fail } = require('./SagRegisterController');

const MAX_ITEMS = 50;
const ITEMS = { association: 'items' };
const ITEM_ORDER = [ITEMS, 'id', 'ASC'];

function parseItem(item) {
  const quantity = item?.quantity ?? 1;
  const product = parseName('products', item?.product);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 9999) throw new Error('Quantidade inválida.');
  return { product, quantity, unit_price: parsePrice(item.unit_price) };
}

function parse(body) {
  const data = {
    client_name: parseName('clients', body.client_name),
    delivery_person: parseName('delivery-people', body.delivery_person),
    delivered_at: new Date(body.delivered_at ?? Date.now()),
  };
  if (Number.isNaN(data.delivered_at.getTime())) throw new Error('Data e hora inválidas.');
  if (!Array.isArray(body.items) || body.items.length === 0) throw new Error('Informe o produto.');
  if (body.items.length > MAX_ITEMS) throw new Error('Produtos demais em uma entrega só.');
  return { data, items: body.items.map(parseItem) };
}

// Cadastros novos, entrega e produtos entram juntos: se algo falhar, não sobra nada pela metade.
async function save(body, id) {
  const { data, items } = parse(body);
  return connection.transaction(async (transaction) => {
    // A trava evita que duas edições ao mesmo tempo dobrem os produtos.
    const delivery = id ? await SagDelivery.findByPk(id, { transaction, lock: true }) : null;
    const oldItems = delivery ? await SagDeliveryItem.findAll({ where: { delivery_id: id }, transaction }) : [];

    data.client_name = await resolveName('clients', data.client_name, { current: delivery?.client_name, transaction });
    data.delivery_person = await resolveName('delivery-people', data.delivery_person, { current: delivery?.delivery_person, transaction });
    for (const item of items) {
      item.product = await resolveName('products', item.product, {
        current: oldItems.map((old) => old.product),
        defaults: { unit_price: item.unit_price },
        transaction,
      });
    }

    const saved = delivery ? await delivery.update(data, { transaction }) : await SagDelivery.create(data, { transaction });
    await SagDeliveryItem.destroy({ where: { delivery_id: saved.id }, transaction });
    await SagDeliveryItem.bulkCreate(items.map((item) => ({ ...item, delivery_id: saved.id })), { transaction });
    return SagDelivery.findByPk(saved.id, { include: [ITEMS], order: [ITEM_ORDER], transaction });
  });
}

const find = (id) => (/^\d{1,9}$/.test(id) ? SagDelivery.findByPk(id) : null);

module.exports = {
  async index(req, res) {
    const start = new Date(req.query.startDate);
    const end = new Date(req.query.endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return res.status(400).json({ error: 'Informe o período.' });
    }
    return res.json(await SagDelivery.findAll({
      where: { delivered_at: { [Op.between]: [start, end] } },
      include: [ITEMS],
      order: [['delivered_at', 'ASC'], ['id', 'ASC'], ITEM_ORDER],
    }));
  },

  // Cadastros ativos para o lançamento, dos mais usados (nas últimas entregas) aos menos usados.
  async suggestions(req, res) {
    const recent = await SagDelivery.findAll({
      include: [ITEMS],
      where: { canceled_at: null },
      order: [['id', 'DESC']],
      limit: 2000,
    });
    const byUse = async (key, names) => {
      const count = new Map();
      names.forEach((name) => count.set(name, (count.get(name) || 0) + 1));
      const rows = await REGISTERS[key].model.findAll({ where: { active: true }, order: [['name', 'ASC']], raw: true });
      return rows.sort((a, b) => (count.get(b.name) || 0) - (count.get(a.name) || 0));
    };
    return res.json({
      clients: await byUse('clients', recent.map((d) => d.client_name)),
      people: await byUse('delivery-people', recent.map((d) => d.delivery_person)),
      products: await byUse('products', recent.flatMap((d) => d.items.map((item) => item.product))),
      prices: await SagClientPrice.findAll({ where: { active: true }, attributes: ['client_id', 'product_id', 'agreed_price'] }),
    });
  },

  async store(req, res) {
    try {
      return res.json(await save(req.body || {}));
    } catch (error) {
      return fail(res, error);
    }
  },

  async update(req, res) {
    const delivery = await find(req.params.id);
    if (!delivery) return res.status(404).json({ error: 'Entrega não encontrada.' });
    if (delivery.canceled_at) return res.status(400).json({ error: 'Reative a entrega antes de editar.' });
    try {
      return res.json(await save(req.body || {}, delivery.id));
    } catch (error) {
      return fail(res, error);
    }
  },

  async setCanceled(req, res) {
    const delivery = await find(req.params.id);
    if (!delivery) return res.status(404).json({ error: 'Entrega não encontrada.' });
    return res.json(await delivery.update({ canceled_at: req.body?.canceled === false ? null : new Date() }));
  },
};
