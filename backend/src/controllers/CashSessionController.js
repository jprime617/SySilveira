const CashSession = require('../models/CashSession');
const Sale = require('../models/Sale');
const { Op } = require('sequelize');

module.exports = {
  async index(req, res) {
    try {
      const sessions = await CashSession.findAll({
        include: [{ association: 'user', attributes: ['name', 'email'] }],
        order: [['opened_at', 'DESC']]
      });
      return res.json(sessions);
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  },

  async current(req, res) {
    try {
      const session = await CashSession.findOne({
        where: { status: 'OPEN' },
        include: [{ association: 'user', attributes: ['name', 'email'] }]
      });

      if (!session) {
        return res.json(null);
      }

      // Calculate temporary closing_balance based on sales made so far
      const sales = await Sale.findAll({
        where: {
          status: 'ACTIVE',
          date: {
            [Op.between]: [session.opened_at, new Date()]
          }
        }
      });

      const salesTotal = sales.reduce((acc, sale) => acc + Number(sale.total_price), 0);
      const current_balance = Number(session.opening_balance) + salesTotal;

      return res.json({
        ...session.toJSON(),
        current_balance,
        sales_count: sales.length,
        sales_total: salesTotal
      });
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  },

  async open(req, res) {
    try {
      const { opening_balance } = req.body;

      if (opening_balance === undefined || opening_balance === null) {
        return res.status(400).json({ error: 'Opening balance is required.' });
      }

      // Check if there is already an open session
      const openSession = await CashSession.findOne({ where: { status: 'OPEN' } });
      if (openSession) {
        return res.status(400).json({ error: 'There is already an open cash session.' });
      }

      const session = await CashSession.create({
        user_id: req.userId,
        opening_balance,
        status: 'OPEN',
        opened_at: new Date()
      });

      return res.json(session);
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
  },

  async close(req, res) {
    try {
      const { declared_balance } = req.body;

      if (declared_balance === undefined || declared_balance === null) {
        return res.status(400).json({ error: 'Declared balance is required.' });
      }

      const session = await CashSession.findOne({ where: { status: 'OPEN' } });
      if (!session) {
        return res.status(400).json({ error: 'No open cash session found.' });
      }

      const closedAt = new Date();

      // Calculate closing_balance by summing all sales made in this period
      const sales = await Sale.findAll({
        where: {
          status: 'ACTIVE',
          date: {
            [Op.between]: [session.opened_at, closedAt]
          }
        }
      });

      const salesTotal = sales.reduce((acc, sale) => acc + Number(sale.total_price), 0);
      const closing_balance = Number(session.opening_balance) + salesTotal;

      await session.update({
        closing_balance,
        declared_balance,
        status: 'CLOSED',
        closed_at: closedAt
      });

      return res.json(session);
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
  }
};
