const Sale = require('../models/Sale');
const SaleItem = require('../models/SaleItem');
const SaleRevision = require('../models/SaleRevision');
const Product = require('../models/Product');
const Client = require('../models/Client');
const ClientPrice = require('../models/ClientPrice');
const StockMovement = require('../models/StockMovement');
const connection = require('../database');
const { Op } = require('sequelize');

const saleInclude = [
  { association: 'client', attributes: ['id', 'name', 'address', 'is_internal'] },
  { association: 'delivery_person', attributes: ['id', 'name'] },
  {
    association: 'items',
    include: [{ association: 'product', attributes: ['id', 'name', 'sku', 'units_per_bale', 'base_price', 'unit_price', 'sell_by_unit', 'active'] }],
  },
];

const unitsPerBale = (product) => Number(product.units_per_bale) || 1;
// O estoque tem 3 casas decimais de fardo: arredonda para a mesma unidade que a tela mostra.
const availableUnits = (product) => Math.round(Number(product.stock_quantity) * unitsPerBale(product));

async function lockAndCheckStock(lines, transaction) {
  const ids = [...new Set(lines.map((line) => Number(line.product_id)))];
  const products = await Product.findAll({
    where: { id: ids },
    order: [['id', 'ASC']],
    lock: transaction.LOCK.UPDATE,
    transaction,
  });
  const byId = new Map(products.map((product) => [product.id, product]));
  const needed = new Map();

  for (const line of lines) {
    const product = byId.get(Number(line.product_id));
    if (!product) throw new Error(`Produto ${line.product_id} não encontrado.`);
    const total = (needed.get(product.id) || 0) + Number(line.quantity);
    needed.set(product.id, total);
    if (availableUnits(product) < total) {
      throw new Error(`Estoque insuficiente para o produto: ${product.name}`);
    }
  }
  return byId;
}

async function moveStock(productId, units, type, description, transaction) {
  const product = await Product.findByPk(productId, { transaction, lock: transaction.LOCK.UPDATE });
  if (!product) return;

  const bales = Number(units) / unitsPerBale(product);
  const next = Number(product.stock_quantity) + (type === 'IN' ? bales : -bales);
  // Resto negativo menor que meia unidade é só arredondamento do fardo decimal.
  const stock_quantity = next < 0 && next * unitsPerBale(product) > -0.5 ? 0 : next;

  await product.update({ stock_quantity }, { transaction });
  await StockMovement.create({ product_id: product.id, quantity: bales, type, description }, { transaction });
}

async function priceItems(items, client, transaction, keepProductIds = new Set()) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('A nota precisa ter pelo menos um item.');
  }
  for (const item of items) {
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new Error('Quantidade inválida.');
    }
  }

  const products = await lockAndCheckStock(items, transaction);
  let total_price = 0;
  const lines = [];

  for (const item of items) {
    const product = products.get(Number(item.product_id));
    if (!product.active && !keepProductIds.has(product.id)) {
      throw new Error(`O produto ${product.name} está inativo.`);
    }

    let price_sold;
    if (client.is_internal) {
      price_sold = 0;
    } else if (item.override_price !== undefined && item.override_price !== null) {
      price_sold = item.override_price;
    } else {
      const clientPrice = await ClientPrice.findOne({
        where: { client_id: client.id, product_id: product.id, active: true },
        transaction,
      });
      price_sold = clientPrice ? clientPrice.agreed_price : product.base_price;
    }

    total_price += Number(price_sold) * item.quantity;
    lines.push({
      product_id: product.id,
      quantity: item.quantity,
      price_sold,
      is_cold: item.is_cold || false,
      selling_unit: ['BALE', 'UNIT'].includes(item.selling_unit) ? item.selling_unit : null,
      entered_price: client.is_internal ? 0 : (item.entered_price ?? null),
    });
  }

  return { total_price, lines };
}

const snapshotOf = (sale) => ({
  client_id: sale.client_id,
  client_name: sale.client?.name,
  delivery_type: sale.delivery_type,
  delivery_person_id: sale.delivery_person_id,
  delivery_person_name: sale.delivery_person?.name || null,
  total_price: sale.total_price,
  date: sale.date,
  items: sale.items.map((item) => ({
    product_id: item.product_id,
    product_name: item.product?.name,
    quantity: item.quantity,
    price_sold: item.price_sold,
    is_cold: item.is_cold,
    selling_unit: item.selling_unit,
    entered_price: item.entered_price,
  })),
});

// Trava a nota antes de ler os itens: FOR UPDATE não funciona junto do LEFT JOIN.
async function lockSale(id, transaction) {
  const locked = await Sale.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
  if (!locked) return null;
  return Sale.findByPk(id, { include: saleInclude, transaction });
}

const validId = (id) => /^\d+$/.test(String(id));

module.exports = {
  async index(req, res) {
    const { startDate, endDate, include_canceled } = req.query;
    const where = include_canceled === 'true' ? {} : { status: 'ACTIVE' };

    if (startDate && endDate) {
      where.date = {
        [Op.between]: [new Date(startDate), new Date(endDate)]
      };
    }

    const sales = await Sale.findAll({
      where,
      include: saleInclude,
      order: [['date', 'DESC']]
    });
    return res.json(sales);
  },

  async show(req, res) {
    if (!validId(req.params.id)) {
      return res.status(404).json({ error: 'Venda não encontrada' });
    }
    const sale = await Sale.findByPk(req.params.id, {
      include: [
        ...saleInclude,
        { model: SaleRevision, as: 'revisions', include: [{ association: 'user', attributes: ['id', 'name'] }] },
      ],
      order: [[{ model: SaleRevision, as: 'revisions' }, 'created_at', 'DESC']],
    });
    if (!sale) {
      return res.status(404).json({ error: 'Venda não encontrada' });
    }
    return res.json(sale);
  },

  async store(req, res) {
    const { client_id, delivery_person_id, items, delivery_type, frontend_total } = req.body;

    const transaction = await connection.transaction();

    try {
      const client = await Client.findByPk(client_id, { transaction });
      if (!client) throw new Error('Cliente não encontrado.');
      if (!client.active) throw new Error(`O cliente ${client.name} está inativo.`);

      const { total_price, lines } = await priceItems(items, client, transaction);

      // Validação Estrita de Preços Front vs Backend
      if (!client.is_internal && frontend_total !== undefined && Number(total_price).toFixed(2) !== Number(frontend_total).toFixed(2)) {
         throw new Error(`Divergência de valores detectada. A tela enviou R$ ${Number(frontend_total).toFixed(2)} mas o servidor calculou R$ ${Number(total_price).toFixed(2)}.`);
      }

      const sale = await Sale.create({
        client_id,
        delivery_person_id: delivery_type === 'PICKUP' ? null : delivery_person_id,
        delivery_type: delivery_type || 'DELIVERY',
        total_price,
        date: new Date(),
      }, { transaction });

      for (const line of lines) {
        await moveStock(line.product_id, line.quantity, 'OUT', `Venda no POS (Nota #${sale.id}) - ${line.quantity} un`, transaction);
      }
      await SaleItem.bulkCreate(lines.map((line) => ({ ...line, sale_id: sale.id })), { transaction });

      await transaction.commit();

      return res.json(sale);
    } catch (error) {
      await transaction.rollback();
      return res.status(400).json({ error: error.message });
    }
  },

  async update(req, res) {
    const { id } = req.params;
    const { client_id, delivery_person_id, items, delivery_type } = req.body;

    const transaction = await connection.transaction();

    try {
      const sale = await lockSale(id, transaction);
      if (!sale) throw new Error('Venda não encontrada');
      if (sale.status === 'CANCELED') throw new Error('Reabra a nota antes de editar.');

      const client = await Client.findByPk(client_id, { transaction });
      if (!client) throw new Error('Cliente não encontrado.');
      if (!client.active && client.id !== sale.client_id) {
        throw new Error(`O cliente ${client.name} está inativo.`);
      }

      await SaleRevision.create({ sale_id: sale.id, user_id: req.userId, snapshot: snapshotOf(sale) }, { transaction });

      // Devolve o estoque dos itens antigos antes de conferir os novos.
      for (const oldItem of sale.items) {
        await moveStock(oldItem.product_id, oldItem.quantity, 'IN', `Estorno por edição (Nota #${sale.id}) - ${oldItem.quantity} un`, transaction);
      }
      await SaleItem.destroy({ where: { sale_id: sale.id }, transaction });

      const keepProductIds = new Set(sale.items.map((item) => item.product_id));
      const { total_price, lines } = await priceItems(items, client, transaction, keepProductIds);

      await sale.update({
        client_id,
        delivery_person_id: delivery_type === 'PICKUP' ? null : delivery_person_id,
        delivery_type: delivery_type || 'DELIVERY',
        total_price
      }, { transaction });

      for (const line of lines) {
        await moveStock(line.product_id, line.quantity, 'OUT', `Venda Editada (Nota #${sale.id}) - ${line.quantity} un`, transaction);
      }
      await SaleItem.bulkCreate(lines.map((line) => ({ ...line, sale_id: sale.id })), { transaction });

      await transaction.commit();

      return res.json(await Sale.findByPk(sale.id, { include: saleInclude }));
    } catch (error) {
      await transaction.rollback();
      return res.status(400).json({ error: error.message });
    }
  },

  async cancel(req, res) {
    const reason = String(req.body?.reason || '').trim();
    if (!reason) {
      return res.status(400).json({ error: 'Informe o motivo do cancelamento.' });
    }

    const transaction = await connection.transaction();
    try {
      const sale = await lockSale(req.params.id, transaction);
      if (!sale) throw new Error('Venda não encontrada');
      if (sale.status === 'CANCELED') throw new Error('Esta nota já está cancelada.');

      for (const item of sale.items) {
        await moveStock(item.product_id, item.quantity, 'IN', `Nota #${sale.id} cancelada - ${item.quantity} un`, transaction);
      }
      await sale.update({ status: 'CANCELED', canceled_at: new Date(), cancel_reason: reason }, { transaction });

      await transaction.commit();
      return res.json(await Sale.findByPk(sale.id, { include: saleInclude }));
    } catch (error) {
      await transaction.rollback();
      return res.status(400).json({ error: error.message });
    }
  },

  async reopen(req, res) {
    const transaction = await connection.transaction();
    try {
      const sale = await lockSale(req.params.id, transaction);
      if (!sale) throw new Error('Venda não encontrada');
      if (sale.status !== 'CANCELED') throw new Error('Esta nota não está cancelada.');

      await lockAndCheckStock(sale.items, transaction);
      for (const item of sale.items) {
        await moveStock(item.product_id, item.quantity, 'OUT', `Nota #${sale.id} reaberta - ${item.quantity} un`, transaction);
      }
      await sale.update({ status: 'ACTIVE', canceled_at: null, cancel_reason: null }, { transaction });

      await transaction.commit();
      return res.json(await Sale.findByPk(sale.id, { include: saleInclude }));
    } catch (error) {
      await transaction.rollback();
      return res.status(400).json({ error: error.message });
    }
  },
};
