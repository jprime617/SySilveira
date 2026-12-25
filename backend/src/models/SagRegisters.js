const { Model, DataTypes } = require('sequelize');

// Cadastros do SAG: nada aqui se liga aos clientes, produtos e entregadores do DDB.
const register = (modelName, tableName, extra = {}) => {
  const SagRegister = { [modelName]: class extends Model {} }[modelName];
  const init = SagRegister.init.bind(SagRegister);
  SagRegister.init = (sequelize) => init({
    name: { type: DataTypes.STRING, allowNull: false, unique: true },
    ...extra,
    active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  }, { sequelize, tableName, modelName });
  return SagRegister;
};

class SagClientPrice extends Model {
  static init(sequelize) {
    super.init({
      client_id: { type: DataTypes.INTEGER, allowNull: false },
      product_id: { type: DataTypes.INTEGER, allowNull: false },
      agreed_price: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
      active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    }, { sequelize, tableName: 'sag_client_prices' });
  }
}

module.exports = {
  SagClientPrice,
  SagClient: register('SagClient', 'sag_clients', { address: { type: DataTypes.STRING, allowNull: true } }),
  SagDeliveryPerson: register('SagDeliveryPerson', 'sag_delivery_people'),
  SagProduct: register('SagProduct', 'sag_products', { unit_price: { type: DataTypes.DECIMAL(10, 2), allowNull: false, defaultValue: 0 } }),
};
