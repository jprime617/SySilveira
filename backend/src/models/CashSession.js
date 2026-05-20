const { Model, DataTypes } = require('sequelize');

class CashSession extends Model {
  static init(sequelize) {
    super.init({
      opening_balance: {
        type: DataTypes.DECIMAL(10, 2),
        allowNull: false,
      },
      closing_balance: {
        type: DataTypes.DECIMAL(10, 2),
        allowNull: true,
      },
      declared_balance: {
        type: DataTypes.DECIMAL(10, 2),
        allowNull: true,
      },
      status: {
        type: DataTypes.ENUM('OPEN', 'CLOSED'),
        defaultValue: 'OPEN',
        allowNull: false,
      },
      opened_at: {
        type: DataTypes.DATE,
        allowNull: false,
      },
      closed_at: {
        type: DataTypes.DATE,
        allowNull: true,
      }
    }, {
      sequelize,
      tableName: 'cash_sessions',
    });
  }

  static associate(models) {
    this.belongsTo(models.User, { foreignKey: 'user_id', as: 'user' });
  }
}

module.exports = CashSession;
