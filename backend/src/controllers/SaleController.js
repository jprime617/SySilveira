const Sale = require('../models/Sale');
const SaleItem = require('../models/SaleItem');
const Product = require('../models/Product');
const Client = require('../models/Client');
const ClientPrice = require('../models/ClientPrice');
const DeliveryPerson = require('../models/DeliveryPerson');
const StockMovement = require('../models/StockMovement');
const connection = require('../database');
const { Op } = require('sequelize');

module.exports = {
  async index(req, res) {
    const { startDate, endDate } = req.query;
    const where = {};

    if (startDate && endDate) {
      where.date = {
        [Op.between]: [new Date(startDate), new Date(endDate)]
      };
    }

    const sales = await Sale.findAll({
      where,
      include: [
        { association: 'client', attributes: ['name'] },
        { association: 'delivery_person', attributes: ['name'] },
        { association: 'items', include: [{ association: 'product', attributes: ['id', 'name', 'sku'] }] }
      ],
      order: [['date', 'DESC']]
    });
    return res.json(sales);
  },

  async store(req, res) {
    const { client_id, delivery_person_id, items, delivery_type, frontend_total } = req.body; // items: [{product_id, quantity}]

    const transaction = await connection.transaction();

    try {
      const client = await Client.findByPk(client_id, { transaction });
      const isTransfer = client && (client.name.toLowerCase() === 'mercado' || client.name.toLowerCase() === 'mercadinho');

      let total_price = 0;
      const saleItemsData = [];

      for (let item of items) {
        const product = await Product.findByPk(item.product_id, { transaction });
        if (!product) throw new Error(`Product ${item.product_id} not found`);
        if (product.stock_quantity < item.quantity) {
          throw new Error(`Insufficient stock for Product ${product.name}`);
        }

        // Resolve price (Override vs ClientPrice vs Base Price)
        let price_sold;
        if (isTransfer) {
          price_sold = 0;
        } else if (item.override_price !== undefined && item.override_price !== null) {
          price_sold = item.override_price;
        } else {
          const clientPrice = await ClientPrice.findOne({
            where: { client_id, product_id: item.product_id },
            transaction
          });
          price_sold = clientPrice ? clientPrice.agreed_price : product.base_price;
        }

        total_price += Number(price_sold) * item.quantity;

        saleItemsData.push({
          product,
          product_id: item.product_id,
          quantity: item.quantity,
          price_sold,
          is_cold: item.is_cold || false,
        });
      }

      // Validação Estrita de Preços Front vs Backend
      if (!isTransfer && frontend_total !== undefined && Number(total_price).toFixed(2) !== Number(frontend_total).toFixed(2)) {
         throw new Error(`Divergência de valores detectada. Frontend enviou R$ ${Number(frontend_total).toFixed(2)} mas o Backend validou R$ ${Number(total_price).toFixed(2)}.`);
      }

      const sale = await Sale.create({
        client_id,
        delivery_person_id: delivery_type === 'PICKUP' ? null : delivery_person_id,
        delivery_type: delivery_type || 'DELIVERY',
        total_price,
        date: new Date(),
      }, { transaction });

      for (let item of saleItemsData) {
        const { product, quantity } = item;
        const unitsPerBale = Number(product.units_per_bale) || 1;
        const old_loose = product.stock_quantity % unitsPerBale;

        // Subtract stock
        await product.update({ stock_quantity: product.stock_quantity - quantity }, { transaction });

        // Record stock movement
        await StockMovement.create({
          product_id: product.id,
          quantity,
          type: 'OUT',
          description: `Venda no POS (Nota #${sale.id})`
        }, { transaction });

        // If a fardo was opened physically during this unit sale
        if (unitsPerBale > 1 && quantity > old_loose) {
          const fardos_opened = Math.ceil((quantity - old_loose) / unitsPerBale);
          await StockMovement.create({
            product_id: product.id,
            quantity: 0,
            type: 'IN',
            description: `Desmembramento Automático: ${fardos_opened} Fardo(s) aberto(s) para atender venda.`
          }, { transaction });
        }
      }

      const itemsToCreate = saleItemsData.map(i => ({
        sale_id: sale.id,
        product_id: i.product_id,
        quantity: i.quantity,
        price_sold: i.price_sold,
        is_cold: i.is_cold
      }));
      await SaleItem.bulkCreate(itemsToCreate, { transaction });

      await transaction.commit();

      return res.json(sale);
    } catch (error) {
      await transaction.rollback();
      return res.status(400).json({ error: error.message });
    }
  },

  async update(req, res) {
    const { id } = req.params;
    const { client_id, delivery_person_id, items, delivery_type, frontend_total } = req.body;

    const transaction = await connection.transaction();

    try {
      const sale = await Sale.findByPk(id, {
        include: [{ association: 'items' }],
        transaction
      });

      if (!sale) {
        throw new Error('Venda não encontrada');
      }

      const client = await Client.findByPk(client_id, { transaction });
      const isTransfer = client && (client.name.toLowerCase() === 'mercado' || client.name.toLowerCase() === 'mercadinho');

      // Step 1: Restore stock from old items
      if (sale.items && sale.items.length > 0) {
        for (let oldItem of sale.items) {
          const product = await Product.findByPk(oldItem.product_id, { transaction });
          if (product) {
            await product.update(
              { stock_quantity: product.stock_quantity + oldItem.quantity },
              { transaction }
            );
          }
        }
        // Destroy old items
        await SaleItem.destroy({ where: { sale_id: sale.id }, transaction });
      }

      // Step 2: Calculate new total and deduct new stock (Exactly like store)
      let total_price = 0;
      const saleItemsData = [];

      for (let item of items) {
        const product = await Product.findByPk(item.product_id, { transaction });
        if (!product) throw new Error(`Product ${item.product_id} not found`);
        if (product.stock_quantity < item.quantity) {
          throw new Error(`Estoque insuficiente para o Produto: ${product.name}`);
        }

        // Resolve price
        let price_sold;
        if (isTransfer) {
          price_sold = 0;
        } else if (item.override_price !== undefined && item.override_price !== null) {
          price_sold = item.override_price;
        } else {
          const clientPrice = await ClientPrice.findOne({
            where: { client_id, product_id: item.product_id },
            transaction
          });
          price_sold = clientPrice ? clientPrice.agreed_price : product.base_price;
        }

        total_price += Number(price_sold) * item.quantity;

        saleItemsData.push({
          product,
          product_id: item.product_id,
          quantity: item.quantity,
          price_sold,
          is_cold: item.is_cold || false,
          sale_id: sale.id
        });
      }

      // Update the Sale header
      await sale.update({
        client_id,
        delivery_person_id: delivery_type === 'PICKUP' ? null : delivery_person_id,
        delivery_type: delivery_type || 'DELIVERY',
        total_price
      }, { transaction });

      for (let item of saleItemsData) {
        const { product, quantity } = item;
        const unitsPerBale = Number(product.units_per_bale) || 1;
        const old_loose = product.stock_quantity % unitsPerBale;

        // Subtract stock
        await product.update({ stock_quantity: product.stock_quantity - quantity }, { transaction });

        // Record stock movement
        await StockMovement.create({
          product_id: product.id,
          quantity,
          type: 'OUT',
          description: `Venda Editada (Nota #${sale.id})`
        }, { transaction });

        // If a fardo was opened physically during this unit sale
        if (unitsPerBale > 1 && quantity > old_loose) {
          const fardos_opened = Math.ceil((quantity - old_loose) / unitsPerBale);
          await StockMovement.create({
            product_id: product.id,
            quantity: 0,
            type: 'IN',
            description: `Desmembramento Automático: ${fardos_opened} Fardo(s) aberto(s) para atender alteração de venda.`
          }, { transaction });
        }
      }

      const itemsToCreate = saleItemsData.map(i => ({
        sale_id: i.sale_id,
        product_id: i.product_id,
        quantity: i.quantity,
        price_sold: i.price_sold,
        is_cold: i.is_cold
      }));
      // Create new items
      await SaleItem.bulkCreate(itemsToCreate, { transaction });

      await transaction.commit();

      // Return updated sale
      const updatedSale = await Sale.findByPk(sale.id, {
        include: [
          { association: 'client', attributes: ['name'] },
          { association: 'delivery_person', attributes: ['name'] },
          { association: 'items', include: [{ association: 'product', attributes: ['id', 'name', 'sku'] }] }
        ]
      });

      return res.json(updatedSale);
    } catch (error) {
      await transaction.rollback();
      return res.status(400).json({ error: error.message });
    }
  }
};
