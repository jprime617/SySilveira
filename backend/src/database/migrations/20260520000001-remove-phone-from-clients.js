'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.removeColumn('clients', 'phone');
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('clients', 'phone', {
      type: Sequelize.STRING,
      allowNull: true
    });
  }
};
