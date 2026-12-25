const express = require('express');
const routes = express.Router();

const authMiddleware = require('./middlewares/auth');
const adminMiddleware = require('./middlewares/admin');
const auditAccess = require('./middlewares/auditAccess');

const UserController = require('./controllers/UserController');
const SessionController = require('./controllers/SessionController');
const ProductController = require('./controllers/ProductController');
const ClientController = require('./controllers/ClientController');
const ClientPriceController = require('./controllers/ClientPriceController');
const SaleController = require('./controllers/SaleController');
const DeliveryPersonController = require('./controllers/DeliveryPersonController');
const DeliveryReportController = require('./controllers/DeliveryReportController');
const AuditLogController = require('./controllers/AuditLogController');
const CashSessionController = require('./controllers/CashSessionController');
const ReplenishmentController = require('./controllers/ReplenishmentController');
const SagController = require('./controllers/SagController');
const SagRegisterController = require('./controllers/SagRegisterController');
const auditMiddleware = require('./middlewares/auditMiddleware');

// Health Check
routes.get('/health', (req, res) => res.json({ status: 'ok' }));

// Auth
routes.post('/sessions', SessionController.store);

// Authenticated routes require JWT
routes.use(authMiddleware);

// Audit logging middleware - must come after authMiddleware to have req.userId
routes.use(auditMiddleware);

routes.put('/users/me/password', UserController.updatePassword);

// Clients & Prices
routes.get('/clients', ClientController.index);
routes.post('/clients/bulk', ClientController.bulkStore);
routes.post('/clients', ClientController.store);
routes.put('/clients/:id', ClientController.update);

routes.get('/clients/:client_id/prices', ClientPriceController.index);

// Sales
routes.get('/sales', SaleController.index);
routes.get('/sales/:id', SaleController.show);
routes.post('/sales', SaleController.store);
routes.put('/sales/:id', SaleController.update);
routes.post('/sales/:id/cancel', SaleController.cancel);
routes.post('/sales/:id/reopen', SaleController.reopen);
routes.get('/products', ProductController.index); // Move products index here so users can fetch products to sell

// Cash sessions (shifts)
routes.get('/cash/current', CashSessionController.current);
routes.post('/cash/open', CashSessionController.open);
routes.post('/cash/close', CashSessionController.close);
routes.get('/cash', CashSessionController.index);

// Stock Replenishments
routes.get('/replenishments', ReplenishmentController.index);
routes.post('/replenishments', ReplenishmentController.store);

// Delivery / Logistics
routes.get('/delivery_people', DeliveryPersonController.index);
routes.post('/delivery_people', DeliveryPersonController.store);
routes.get('/delivery/reports', DeliveryReportController.index);

// SAG: controle de entregas de água e gás, separado de vendas e estoque
routes.get('/sag/deliveries', SagController.index);
routes.get('/sag/suggestions', SagController.suggestions);
routes.post('/sag/deliveries', SagController.store);
routes.put('/sag/deliveries/:id', SagController.update);
routes.put('/sag/deliveries/:id/canceled', SagController.setCanceled);
routes.get('/sag/client-prices', SagRegisterController.prices);
routes.put('/sag/client-prices', SagRegisterController.savePrice);
for (const key of Object.keys(SagRegisterController.REGISTERS)) {
  routes.get(`/sag/${key}`, SagRegisterController.index(key));
  routes.post(`/sag/${key}`, SagRegisterController.save(key));
  routes.put(`/sag/${key}/:id`, SagRegisterController.save(key));
}

// Admins only routes
routes.use(adminMiddleware);
routes.post('/users', UserController.store);
routes.put('/delivery_people/:id', DeliveryPersonController.update);

routes.get('/client_prices', ClientPriceController.all);
routes.post('/clients/:client_id/prices', ClientPriceController.store);
routes.put('/clients/:client_id/prices/:product_id', ClientPriceController.update);

routes.post('/products/bulk', ProductController.bulkStore);
routes.post('/products', ProductController.store);
routes.put('/products/:id', ProductController.update);
routes.post('/products/:id/stock-adjustments', ProductController.adjustStock);

routes.get('/audit_logs', auditAccess, AuditLogController.index);

module.exports = routes;
