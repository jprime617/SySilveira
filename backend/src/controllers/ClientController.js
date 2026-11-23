const Client = require('../models/Client');
const connection = require('../database');
const { Sequelize, Op } = require('sequelize');

module.exports = {
  async index(req, res) {
    const clients = await Client.findAll({
      attributes: {
        include: [[
          Sequelize.literal(`(SELECT max(s.date) FROM sales s WHERE s.client_id = "Client".id AND s.status = 'ACTIVE')`),
          'last_sale_at',
        ]],
      },
      order: [['id', 'DESC']],
    });
    return res.json(clients);
  },

  async bulkStore(req, res) {
    const { clients } = req.body;
    if (!clients || !Array.isArray(clients)) {
      return res.status(400).json({ error: 'Lista de clientes inválida.' });
    }

    const transaction = await connection.transaction();
    try {
      const results = { created: 0, updated: 0, errors: [] };

      for (let item of clients) {
        let { name, address } = item;
        
        if (!name) {
          results.errors.push('Ignorado: Falta nome para cliente');
          continue;
        }

        const cleanName = name.trim();
        const existingClient = await Client.findOne({ 
          where: Sequelize.where(Sequelize.fn('lower', Sequelize.fn('trim', Sequelize.col('name'))), cleanName.toLowerCase()), 
          transaction 
        });

        if (existingClient) {
          await existingClient.update({
            name: cleanName,
            address: address || existingClient.address
          }, { transaction });
          results.updated += 1;
        } else {
          await Client.create({
            name: cleanName,
            address: address || null
          }, { transaction });
          results.created += 1;
        }
      }

      await transaction.commit();
      return res.json({ success: true, results });

    } catch (error) {
      await transaction.rollback();
      console.error('Erro na importação em lote de clientes:', error);
      return res.status(500).json({ error: 'Falha durante importação de clientes. Nada foi salvo.' });
    }
  },

  async store(req, res) {
    const { name, address, is_internal } = req.body;

    const cleanName = String(name || '').trim();
    if (!cleanName) {
      return res.status(400).json({ error: 'Informe o nome do cliente.' });
    }

    const existing = await Client.findOne({
       where: Sequelize.where(Sequelize.fn('lower', Sequelize.fn('trim', Sequelize.col('name'))), cleanName.toLowerCase())
    });

    if (existing) {
       return res.status(400).json({ error: 'Um cliente com este nome já existe.' });
    }

    const client = await Client.create({
      name: cleanName,
      address,
      is_internal: req.userRole === 'ADMIN' && Boolean(is_internal),
    });
    return res.json(client);
  },

  async update(req, res) {
    const { id } = req.params;
    const { name, address, is_internal, active } = req.body || {};

    const client = await Client.findByPk(id);
    if (!client) {
      return res.status(404).json({ error: 'Cliente não encontrado.' });
    }

    const patch = {};
    if (name !== undefined) {
      const cleanName = String(name).trim();
      if (!cleanName) return res.status(400).json({ error: 'Informe o nome do cliente.' });

      const existing = await Client.findOne({
         where: {
           id: { [Op.ne]: id },
           [Op.and]: Sequelize.where(Sequelize.fn('lower', Sequelize.fn('trim', Sequelize.col('name'))), cleanName.toLowerCase())
         }
      });
      if (existing) {
         return res.status(400).json({ error: 'Outro cliente com este nome já existe.' });
      }
      patch.name = cleanName;
    }
    if (address !== undefined) patch.address = address;
    if (req.userRole === 'ADMIN') {
      if (is_internal !== undefined) patch.is_internal = Boolean(is_internal);
      if (active !== undefined) patch.active = Boolean(active);
    }

    await client.update(patch);
    return res.json(client);
  }
};
