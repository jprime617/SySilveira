const express = require('express');
const routes = express.Router();

const authMiddleware = require('./middlewares/auth');
const adminMiddleware = require('./middlewares/admin');

const UserController = require('./controllers/UserController');
const SessionController = require('./controllers/SessionController');
const ProductController = require('./controllers/ProductController');
const ClientController = require('./controllers/ClientController');
const ClientPriceController = require('./controllers/ClientPriceController');
const SaleController = require('./controllers/SaleController');
const DeliveryPersonController = require('./controllers/DeliveryPersonController');
const DeliveryReportController = require('./controllers/DeliveryReportController');
const SystemController = require('./controllers/SystemController');
const AuditLogController = require('./controllers/AuditLogController');
const CashSessionController = require('./controllers/CashSessionController');
const ReplenishmentController = require('./controllers/ReplenishmentController');
const auditMiddleware = require('./middlewares/auditMiddleware');

// Health Check
routes.get('/health', (req, res) => res.json({ status: 'ok' }));

// Auth
routes.post('/users', UserController.store); // Create first admin/user
routes.post('/sessions', SessionController.store);

// Authenticated routes require JWT
routes.use(authMiddleware);

// Audit logging middleware - must come after authMiddleware to have req.userId
routes.use(auditMiddleware);

// Clients & Prices
routes.get('/clients', ClientController.index);
routes.post('/clients/bulk', ClientController.bulkStore);
routes.post('/clients', ClientController.store);
routes.put('/clients/:id', ClientController.update);
routes.delete('/clients/:id', ClientController.destroy);

routes.get('/clients/:client_id/prices', ClientPriceController.index);

// Sales
routes.get('/sales', SaleController.index);
routes.post('/sales', SaleController.store);
routes.put('/sales/:id', SaleController.update);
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

// Admins only routes
routes.use(adminMiddleware);
routes.post('/clients/:client_id/prices', ClientPriceController.store);

routes.post('/products/bulk', ProductController.bulkStore);
routes.post('/products', ProductController.store);
routes.put('/products/:id', ProductController.update);
routes.delete('/products/:id', ProductController.destroy);

routes.get('/audit_logs', AuditLogController.index);

routes.delete('/system/cleanup', SystemController.cleanup);

module.exports = routes;
