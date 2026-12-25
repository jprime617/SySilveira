'use strict';

/**
 * Preço combinado do SAG: valor de um produto para um cliente. Só acrescenta tabela.
 * Encerrar um preço é active = false, como no DDB.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const link = (model) => ({
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model, key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      });
      await queryInterface.createTable('sag_client_prices', {
        id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
        client_id: link('sag_clients'),
        product_id: link('sag_products'),
        agreed_price: { type: Sequelize.DECIMAL(10, 2), allowNull: false },
        active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
        created_at: { type: Sequelize.DATE, allowNull: false },
        updated_at: { type: Sequelize.DATE, allowNull: false },
      }, { transaction });
      await queryInterface.addIndex('sag_client_prices', ['client_id', 'product_id'], { unique: true, transaction });
    });
  },

  async down() {
    throw new Error('Esta migração não tem down: desfazer apagaria os preços combinados de água e gás.');
  },
};
