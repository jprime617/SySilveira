const { Model, DataTypes } = require('sequelize');

class SaleRevision extends Model {
  static init(sequelize) {
    super.init({
      sale_id: { type: DataTypes.INTEGER, allowNull: false },
      user_id: { type: DataTypes.INTEGER, allowNull: true },
      snapshot: { type: DataTypes.JSONB, allowNull: false },
    }, {
      sequelize,
      tableName: 'sale_revisions',
    });
  }

  static associate(models) {
    this.belongsTo(models.Sale, { foreignKey: 'sale_id', as: 'sale' });
    this.belongsTo(models.User, { foreignKey: 'user_id', as: 'user' });
  }
}

module.exports = SaleRevision;
