'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('stock_replenishments', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      product_id: {
        type: Sequelize.INTEGER,
        references: { model: 'products', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
        allowNull: false
      },
      quantity: { type: Sequelize.INTEGER, allowNull: false },
      type: { type: Sequelize.ENUM('BALE', 'UNIT'), allowNull: false },
      cost_price: { type: Sequelize.DECIMAL(10, 2), allowNull: false },
      invoice_key: { type: Sequelize.STRING, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false }
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable('stock_replenishments');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_stock_replenishments_type";');
  }
};
