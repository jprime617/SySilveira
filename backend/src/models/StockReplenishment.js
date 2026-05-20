const { Model, DataTypes } = require('sequelize');

class StockReplenishment extends Model {
  static init(sequelize) {
    super.init({
      quantity: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      type: {
        type: DataTypes.ENUM('BALE', 'UNIT'),
        allowNull: false,
      },
      cost_price: {
        type: DataTypes.DECIMAL(10, 2),
        allowNull: false,
      },
      invoice_key: {
        type: DataTypes.STRING,
        allowNull: true,
      }
    }, {
      sequelize,
      tableName: 'stock_replenishments',
    });
  }

  static associate(models) {
    this.belongsTo(models.Product, { foreignKey: 'product_id', as: 'product' });
  }
}

module.exports = StockReplenishment;
