'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('cash_sessions', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      user_id: {
        type: Sequelize.INTEGER,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
        allowNull: true
      },
      opening_balance: { type: Sequelize.DECIMAL(10, 2), allowNull: false },
      closing_balance: { type: Sequelize.DECIMAL(10, 2), allowNull: true },
      declared_balance: { type: Sequelize.DECIMAL(10, 2), allowNull: true },
      status: { type: Sequelize.ENUM('OPEN', 'CLOSED'), defaultValue: 'OPEN', allowNull: false },
      opened_at: { type: Sequelize.DATE, allowNull: false },
      closed_at: { type: Sequelize.DATE, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false }
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable('cash_sessions');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_cash_sessions_status";');
  }
};
