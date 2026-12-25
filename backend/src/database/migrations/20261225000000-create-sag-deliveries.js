'use strict';

/**
 * SAG (água e gás): tabela isolada, sem ligação com vendas, clientes ou estoque.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable('sag_deliveries', {
        id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
        client_name: { type: Sequelize.STRING, allowNull: false },
        delivery_person: { type: Sequelize.STRING, allowNull: false },
        product: { type: Sequelize.STRING, allowNull: false },
        quantity: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 1 },
        unit_price: { type: Sequelize.DECIMAL(10, 2), allowNull: false },
        delivered_at: { type: Sequelize.DATE, allowNull: false },
        canceled_at: { type: Sequelize.DATE, allowNull: true },
        created_at: { type: Sequelize.DATE, allowNull: false },
        updated_at: { type: Sequelize.DATE, allowNull: false },
      }, { transaction });
      await queryInterface.addIndex('sag_deliveries', ['delivered_at'], { transaction });
    });
  },

  async down() {
    throw new Error('Esta migração não tem down: desfazer apagaria as entregas de água e gás.');
  },
};
