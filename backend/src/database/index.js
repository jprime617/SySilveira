const Sequelize = require('sequelize');
const dbConfig = require('../../config/database');

// Import models here
const User = require('../models/User');
const Product = require('../models/Product');
const Client = require('../models/Client');
const ClientPrice = require('../models/ClientPrice');
const DeliveryPerson = require('../models/DeliveryPerson');
const Sale = require('../models/Sale');
const SaleItem = require('../models/SaleItem');
const StockMovement = require('../models/StockMovement');
const AuditLog = require('../models/AuditLog');
const CashSession = require('../models/CashSession');
const StockReplenishment = require('../models/StockReplenishment');
const SaleRevision = require('../models/SaleRevision');
const SagDelivery = require('../models/SagDelivery');
const SagDeliveryItem = require('../models/SagDeliveryItem');
const { SagClient, SagClientPrice, SagDeliveryPerson, SagProduct } = require('../models/SagRegisters');

const connection = new Sequelize(dbConfig);

// Init models
const models = [
  User,
  Product,
  Client,
  ClientPrice,
  DeliveryPerson,
  Sale,
  SaleItem,
  StockMovement,
  AuditLog,
  CashSession,
  StockReplenishment,
  SaleRevision,
  SagDelivery,
  SagDeliveryItem,
  SagClient,
  SagDeliveryPerson,
  SagProduct,
  SagClientPrice,
];

models.forEach(model => model.init(connection));
models.forEach(model => model.associate && model.associate(connection.models));

module.exports = connection;
