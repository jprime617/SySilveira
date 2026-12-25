const { Model, DataTypes } = require('sequelize');

// Só se liga aos próprios itens: nada de vendas, clientes ou estoque do DDB.
class SagDelivery extends Model {
  static init(sequelize) {
    super.init({
      client_name: { type: DataTypes.STRING, allowNull: false },
      delivery_person: { type: DataTypes.STRING, allowNull: false },
      delivered_at: { type: DataTypes.DATE, allowNull: false },
      canceled_at: { type: DataTypes.DATE, allowNull: true },
    }, {
      sequelize,
      tableName: 'sag_deliveries',
    });
  }

  static associate(models) {
    this.hasMany(models.SagDeliveryItem, { foreignKey: 'delivery_id', as: 'items' });
  }
}

module.exports = SagDelivery;
