'use strict';

/**
 * Só acrescenta colunas e uma tabela. O único UPDATE grava na coluna nova is_internal.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const add = (table, column, definition) => queryInterface.addColumn(table, column, definition, { transaction });
      const activeColumn = { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true };

      await add('clients', 'is_internal', { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false });
      await add('clients', 'active', activeColumn);
      await add('products', 'active', activeColumn);
      await add('delivery_people', 'active', activeColumn);
      await add('client_prices', 'active', activeColumn);

      await add('sales', 'status', { type: Sequelize.ENUM('ACTIVE', 'CANCELED'), allowNull: false, defaultValue: 'ACTIVE' });
      await add('sales', 'canceled_at', { type: Sequelize.DATE, allowNull: true });
      await add('sales', 'cancel_reason', { type: Sequelize.STRING, allowNull: true });

      await add('sale_items', 'selling_unit', { type: Sequelize.ENUM('BALE', 'UNIT'), allowNull: true });
      await add('sale_items', 'entered_price', { type: Sequelize.DECIMAL(10, 2), allowNull: true });

      await queryInterface.createTable('sale_revisions', {
        id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
        sale_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'sales', key: 'id' }, onUpdate: 'CASCADE', onDelete: 'RESTRICT' },
        user_id: { type: Sequelize.INTEGER, allowNull: true, references: { model: 'users', key: 'id' }, onUpdate: 'CASCADE', onDelete: 'SET NULL' },
        snapshot: { type: Sequelize.JSONB, allowNull: false },
        created_at: { type: Sequelize.DATE, allowNull: false },
        updated_at: { type: Sequelize.DATE, allowNull: false },
      }, { transaction });
      await queryInterface.addIndex('sale_revisions', ['sale_id'], { transaction });

      await queryInterface.sequelize.query(
        "UPDATE clients SET is_internal = true WHERE lower(trim(name)) IN ('mercado', 'mercadinho')",
        { transaction },
      );
    });
  },

  async down() {
    throw new Error('Esta migração não tem down: desfazer apagaria dados (ver PLANO_ATUALIZACAO_SISTEMA, seção 0.1).');
  },
};
