const { Model, DataTypes } = require('sequelize');

class SagDeliveryItem extends Model {
  static init(sequelize) {
    super.init({
      product: { type: DataTypes.STRING, allowNull: false },
      quantity: { type: DataTypes.INTEGER, allowNull: false },
      unit_price: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    }, {
      sequelize,
      tableName: 'sag_delivery_items',
    });
  }
}

module.exports = SagDeliveryItem;
