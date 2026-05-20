const Product = require('../models/Product');
const StockReplenishment = require('../models/StockReplenishment');
const StockMovement = require('../models/StockMovement');
const connection = require('../database');

module.exports = {
  async index(req, res) {
    try {
      const replenishments = await StockReplenishment.findAll({
        include: [{ association: 'product', attributes: ['id', 'name', 'sku', 'units_per_bale'] }],
        order: [['created_at', 'DESC']]
      });
      return res.json(replenishments);
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  },

  async store(req, res) {
    const { replenishments } = req.body; // Array of { product_id, quantity, type, cost_price, invoice_key }

    if (!replenishments || !Array.isArray(replenishments) || replenishments.length === 0) {
      return res.status(400).json({ error: 'Replenishments list is required.' });
    }

    const transaction = await connection.transaction();

    try {
      const createdReplenishments = [];

      for (let item of replenishments) {
        const { product_id, quantity, type, cost_price, invoice_key } = item;

        const product = await Product.findByPk(product_id, { transaction });
        if (!product) {
          throw new Error(`Product with ID ${product_id} not found.`);
        }

        const unitsPerBale = Number(product.units_per_bale) || 1;
        const addedUnits = Number(quantity) * (type === 'BALE' ? unitsPerBale : 1);
        
        // Normalize cost to unit price (since base_price and cost_price are per unit in the DB)
        const unitCostPrice = Number(cost_price) / (type === 'BALE' ? unitsPerBale : 1);

        // Calculate Weighted Average Cost
        const currentStock = Number(product.stock_quantity);
        const currentCost = Number(product.cost_price) || 0;

        let newCostPrice = unitCostPrice;
        if (currentStock > 0) {
          newCostPrice = ((currentStock * currentCost) + (addedUnits * unitCostPrice)) / (currentStock + addedUnits);
        }

        // Update Product stock and cost price
        await product.update({
          stock_quantity: currentStock + addedUnits,
          cost_price: Number(newCostPrice).toFixed(2)
        }, { transaction });

        // Record StockReplenishment
        const replenishment = await StockReplenishment.create({
          product_id,
          quantity,
          type,
          cost_price,
          invoice_key
        }, { transaction });

        // Record StockMovement
        await StockMovement.create({
          product_id,
          quantity: addedUnits,
          type: 'IN',
          description: type === 'BALE' 
            ? `Reposição de ${quantity} Fardos (Custo: R$ ${Number(cost_price).toFixed(2)}/fd)` 
            : `Reposição de ${quantity} Unidades (Custo: R$ ${Number(cost_price).toFixed(2)}/un)`
        }, { transaction });

        createdReplenishments.push(replenishment);
      }

      await transaction.commit();
      return res.json(createdReplenishments);
    } catch (error) {
      await transaction.rollback();
      return res.status(400).json({ error: error.message });
    }
  }
};
