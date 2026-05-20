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
        
        // Calculate how many fardos (bales) are being added
        const addedBales = type === 'BALE' ? Number(quantity) : Number(quantity) / unitsPerBale;
        
        // Calculate Weighted Average Cost per fardo
        const currentStock = Number(product.stock_quantity) || 0;
        const currentCostPerBale = Number(product.cost_price) || 0;
        const totalReplenishmentCost = Number(cost_price);

        let newCostPricePerBale = addedBales > 0 ? (totalReplenishmentCost / addedBales) : 0;
        
        if (currentStock > 0 && (currentStock + addedBales) > 0) {
          newCostPricePerBale = ((currentStock * currentCostPerBale) + totalReplenishmentCost) / (currentStock + addedBales);
        }

        // Update Product stock and cost price
        await product.update({
          stock_quantity: currentStock + addedBales,
          cost_price: Number(newCostPricePerBale).toFixed(2)
        }, { transaction });

        // Record StockReplenishment
        const replenishment = await StockReplenishment.create({
          product_id,
          quantity,
          type,
          cost_price,
          invoice_key
        }, { transaction });

        // Record StockMovement (in fardos)
        await StockMovement.create({
          product_id,
          quantity: addedBales,
          type: 'IN',
          description: type === 'BALE' 
            ? `Reposição de ${quantity} Fardos (Custo: R$ ${(totalReplenishmentCost / addedBales).toFixed(2)}/fd)` 
            : `Reposição de ${quantity} Unidades (${addedBales.toFixed(3).replace(/\.?0+$/, '')} fd) (Custo: R$ ${(totalReplenishmentCost / addedBales).toFixed(2)}/fd)`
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
