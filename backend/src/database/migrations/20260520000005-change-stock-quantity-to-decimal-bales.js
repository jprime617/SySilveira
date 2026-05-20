'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // 1. Change stock_quantity in products to DECIMAL(10, 3)
    await queryInterface.changeColumn('products', 'stock_quantity', {
      type: Sequelize.DECIMAL(10, 3),
      allowNull: false,
      defaultValue: 0.000
    });

    // 2. Convert existing units stock to fardos: stock_quantity = stock_quantity / units_per_bale
    await queryInterface.sequelize.query(`
      UPDATE products 
      SET stock_quantity = stock_quantity / CAST(units_per_bale AS DECIMAL)
      WHERE units_per_bale > 0;
    `);

    // 3. Change quantity in stock_movements to DECIMAL(10, 3)
    await queryInterface.changeColumn('stock_movements', 'quantity', {
      type: Sequelize.DECIMAL(10, 3),
      allowNull: false
    });

    // 4. Convert existing stock_movements quantity to fardos by joining on products units_per_bale
    await queryInterface.sequelize.query(`
      UPDATE stock_movements sm
      SET quantity = sm.quantity / CAST(p.units_per_bale AS DECIMAL)
      FROM products p
      WHERE sm.product_id = p.id AND p.units_per_bale > 0;
    `);
  },

  down: async (queryInterface, Sequelize) => {
    // Revert stock movements back to units
    await queryInterface.sequelize.query(`
      UPDATE stock_movements sm
      SET quantity = ROUND(sm.quantity * CAST(p.units_per_bale AS DECIMAL))
      FROM products p
      WHERE sm.product_id = p.id AND p.units_per_bale > 0;
    `);

    // Revert products stock back to units
    await queryInterface.sequelize.query(`
      UPDATE products 
      SET stock_quantity = ROUND(stock_quantity * CAST(units_per_bale AS DECIMAL))
      WHERE units_per_bale > 0;
    `);

    // Revert column types
    await queryInterface.changeColumn('products', 'stock_quantity', {
      type: Sequelize.INTEGER,
      allowNull: false,
      defaultValue: 0
    });

    await queryInterface.changeColumn('stock_movements', 'quantity', {
      type: Sequelize.INTEGER,
      allowNull: false
    });
  }
};
