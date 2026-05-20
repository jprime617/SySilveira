'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('products', 'cost_price', {
      type: Sequelize.DECIMAL(10, 2),
      defaultValue: '0.00',
      allowNull: false
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeColumn('products', 'cost_price');
  }
};
