'use strict';

/**
 * Uma entrega do SAG passa a ter vários produtos (ex.: 2 águas e 1 gás).
 * Só acrescenta: cria a tabela de itens e copia para ela o produto de cada entrega já lançada.
 * As colunas antigas (product, quantity, unit_price) ficam em sag_deliveries com o que já tinham,
 * sem uso; só deixam de ser obrigatórias.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable('sag_delivery_items', {
        id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
        delivery_id: {
          type: Sequelize.INTEGER,
          allowNull: false,
          references: { model: 'sag_deliveries', key: 'id' },
          onUpdate: 'CASCADE',
          onDelete: 'RESTRICT',
        },
        product: {
          type: Sequelize.STRING,
          allowNull: false,
          references: { model: 'sag_products', key: 'name' },
          onUpdate: 'CASCADE',
          onDelete: 'RESTRICT',
        },
        quantity: { type: Sequelize.INTEGER, allowNull: false },
        unit_price: { type: Sequelize.DECIMAL(10, 2), allowNull: false },
        created_at: { type: Sequelize.DATE, allowNull: false },
        updated_at: { type: Sequelize.DATE, allowNull: false },
      }, { transaction });
      await queryInterface.addIndex('sag_delivery_items', ['delivery_id'], { transaction });
      await queryInterface.sequelize.query(
        `INSERT INTO sag_delivery_items (delivery_id, product, quantity, unit_price, created_at, updated_at)
         SELECT id, product, quantity, unit_price, created_at, updated_at FROM sag_deliveries ORDER BY id`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE sag_deliveries
           ALTER COLUMN product DROP NOT NULL,
           ALTER COLUMN unit_price DROP NOT NULL,
           ALTER COLUMN quantity DROP NOT NULL,
           ALTER COLUMN quantity DROP DEFAULT`,
        { transaction },
      );
    });
  },

  async down() {
    throw new Error('Esta migração não tem down: desfazer apagaria os produtos das entregas de água e gás.');
  },
};
