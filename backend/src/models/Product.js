const { Model, DataTypes } = require('sequelize');

class Product extends Model {
  static init(sequelize) {
    super.init({
      sku: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
      },
      name: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      stock_quantity: {
        type: DataTypes.DECIMAL(10, 3),
        allowNull: false,
        defaultValue: 0.000,
      },
      base_price: {
        type: DataTypes.DECIMAL(10, 2),
        allowNull: false,
      },
      units_per_bale: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1,
      },
      sell_by_unit: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      unit_price: {
        type: DataTypes.DECIMAL(10, 2),
        allowNull: true,
      },
      cost_price: {
        type: DataTypes.DECIMAL(10, 2),
        allowNull: false,
        defaultValue: 0.00,
      },
      active: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
    }, {
      sequelize,
      tableName: 'products',
    });
  }

  static associate(models) {
    this.hasMany(models.ClientPrice, { foreignKey: 'product_id', as: 'special_prices' });
    this.hasMany(models.SaleItem, { foreignKey: 'product_id', as: 'sale_items' });
    this.hasMany(models.StockMovement, { foreignKey: 'product_id', as: 'stock_movements' });
  }
}

module.exports = Product;
