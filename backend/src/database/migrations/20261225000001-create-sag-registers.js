'use strict';

/**
 * Cadastros do SAG (água e gás), separados dos do DDB. Só acrescenta tabelas.
 * Os nomes já lançados viram cadastro; a ligação é pelo nome, com ON UPDATE CASCADE:
 * renomear um cadastro acerta as entregas antigas e não divide o relatório.
 */
const REGISTERS = [
  { table: 'sag_clients', field: 'client_name' },
  { table: 'sag_delivery_people', field: 'delivery_person' },
  { table: 'sag_products', field: 'product' },
];

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const extra = {
        sag_clients: { address: { type: Sequelize.STRING, allowNull: true } },
        sag_products: { unit_price: { type: Sequelize.DECIMAL(10, 2), allowNull: false, defaultValue: 0 } },
      };
      for (const { table, field } of REGISTERS) {
        await queryInterface.createTable(table, {
          id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
          name: { type: Sequelize.STRING, allowNull: false, unique: true },
          ...extra[table],
          active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
          created_at: { type: Sequelize.DATE, allowNull: false },
          updated_at: { type: Sequelize.DATE, allowNull: false },
        }, { transaction });

        // Produto entra com o último valor cobrado.
        const price = table === 'sag_products' ? ', unit_price' : '';
        await queryInterface.sequelize.query(
          `INSERT INTO ${table} (name${price}, created_at, updated_at)
           SELECT DISTINCT ON (${field}) ${field}${price}, now(), now() FROM sag_deliveries ORDER BY ${field}, id DESC`,
          { transaction },
        );
        await queryInterface.addConstraint('sag_deliveries', {
          fields: [field],
          type: 'foreign key',
          name: `sag_deliveries_${field}_fkey`,
          references: { table, field: 'name' },
          onUpdate: 'CASCADE',
          onDelete: 'RESTRICT',
          transaction,
        });
      }
    });
  },

  async down() {
    throw new Error('Esta migração não tem down: desfazer apagaria os cadastros de água e gás.');
  },
};
