const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');
const connection = require('../database');

module.exports = {
  async index(req, res) {
    const products = await Product.findAll({ order: [['id', 'DESC']] });
    return res.json(products);
  },

  async bulkStore(req, res) {
    const { products } = req.body;
    if (!products || !Array.isArray(products)) {
      return res.status(400).json({ error: 'Lista de produtos inválida.' });
    }

    const transaction = await connection.transaction();

    try {
      const results = { created: 0, updated: 0, errors: [] };

      for (let item of products) {
        const { sku, name, stock_quantity, base_price, units_per_bale, sell_by_unit, unit_price } = item;
        if (!sku || !name || base_price === undefined || stock_quantity === undefined) {
          results.errors.push(`Ignorado: Faltam colunas obrigatórias para SKU: ${sku || '?'}`);
          continue;
        }

        const existingProduct = await Product.findOne({ where: { sku }, transaction });
        
        if (existingProduct) {
          const oldStock = existingProduct.stock_quantity;
          const newStock = Number(oldStock) + Number(stock_quantity);
          
          await existingProduct.update({
            name,
            base_price: Number(base_price),
            stock_quantity: newStock,
            units_per_bale: Number(units_per_bale) || existingProduct.units_per_bale || 1,
            sell_by_unit: sell_by_unit !== undefined ? Boolean(sell_by_unit) : existingProduct.sell_by_unit,
            unit_price: unit_price !== undefined && unit_price !== null && unit_price !== '' ? Number(unit_price) : existingProduct.unit_price
          }, { transaction });

          if (Number(stock_quantity) > 0) {
            await StockMovement.create({
              product_id: existingProduct.id,
              quantity: Number(stock_quantity),
              type: 'IN',
              description: 'Importação CSV: Soma de Estoque'
            }, { transaction });
          }
          results.updated += 1;
        } else {
          const newProduct = await Product.create({
            sku,
            name,
            stock_quantity: Number(stock_quantity),
            base_price: Number(base_price),
            units_per_bale: Number(units_per_bale) || 1,
            sell_by_unit: Boolean(sell_by_unit),
            unit_price: unit_price ? Number(unit_price) : null
          }, { transaction });

          if (Number(stock_quantity) > 0) {
            await StockMovement.create({
              product_id: newProduct.id,
              quantity: Number(stock_quantity),
              type: 'INITIAL',
              description: 'Importação CSV: Cadastro Inicial'
            }, { transaction });
          }
          results.created += 1;
        }
      }

      await transaction.commit();
      return res.json({ success: true, results });

    } catch (error) {
      await transaction.rollback();
      console.error(error);
      return res.status(500).json({ error: 'Falha na importação. Nenhuma linha foi salva.' });
    }
  },

  async store(req, res) {
    const { sku, name, stock_quantity, base_price, units_per_bale, sell_by_unit, unit_price } = req.body;

    const productExists = await Product.findOne({ where: { sku } });
    if (productExists) {
      return res.status(400).json({ error: 'Product SKU already exists' });
    }

    const product = await Product.create({ 
      sku, 
      name, 
      stock_quantity, 
      base_price, 
      units_per_bale: Number(units_per_bale) || 1,
      sell_by_unit: Boolean(sell_by_unit),
      unit_price: unit_price ? Number(unit_price) : null
    });

    // Log initial stock movement
    if (stock_quantity > 0) {
      await StockMovement.create({
        product_id: product.id,
        quantity: stock_quantity,
        type: 'INITIAL',
        description: 'Cadastro inicial do produto'
      });
    }

    return res.json(product);
  },

  async update(req, res) {
    const { id } = req.params;
    const body = req.body || {};

    const product = await Product.findByPk(id);
    if (!product) {
      return res.status(404).json({ error: 'Produto não encontrado.' });
    }

    // Só altera o que foi enviado: campo ausente nunca apaga valor salvo.
    const patch = {};
    if (body.name !== undefined) patch.name = body.name;
    if (body.base_price !== undefined) patch.base_price = body.base_price;
    if (body.units_per_bale !== undefined) patch.units_per_bale = Number(body.units_per_bale) || 1;
    if (body.sell_by_unit !== undefined) patch.sell_by_unit = Boolean(body.sell_by_unit);
    if (body.unit_price !== undefined) patch.unit_price = body.unit_price ? Number(body.unit_price) : null;
    if (body.active !== undefined) patch.active = Boolean(body.active);

    const oldStock = Number(product.stock_quantity);
    const stockDiff = body.stock_quantity === undefined ? 0 : Number(body.stock_quantity) - oldStock;
    if (stockDiff) patch.stock_quantity = Number(body.stock_quantity);

    await product.update(patch);

    if (stockDiff) {
      await StockMovement.create({
        product_id: product.id,
        quantity: Math.abs(stockDiff),
        type: stockDiff > 0 ? 'IN' : 'OUT',
        description: 'Ajuste manual na edição do produto'
      });
    }

    return res.json(product);
  },

  async adjustStock(req, res) {
    const quantity = Number(req.body?.quantity);
    const reason = String(req.body?.reason || '').trim();

    if (!Number.isFinite(quantity) || quantity === 0 || !reason) {
      return res.status(400).json({ error: 'Informe a quantidade e o motivo do ajuste.' });
    }

    const transaction = await connection.transaction();
    try {
      const product = await Product.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!product) {
        await transaction.rollback();
        return res.status(404).json({ error: 'Produto não encontrado.' });
      }

      const newStock = Number(product.stock_quantity) + quantity;
      if (newStock < 0) {
        await transaction.rollback();
        return res.status(400).json({ error: 'O ajuste deixaria o estoque negativo.' });
      }

      await product.update({ stock_quantity: newStock }, { transaction });
      await StockMovement.create({
        product_id: product.id,
        quantity: Math.abs(quantity),
        type: quantity > 0 ? 'IN' : 'OUT',
        description: `Ajuste de estoque: ${reason}`
      }, { transaction });

      await transaction.commit();
      return res.json(product);
    } catch (error) {
      await transaction.rollback();
      return res.status(500).json({ error: error.message });
    }
  }
};
