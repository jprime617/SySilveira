const ClientPrice = require('../models/ClientPrice');
const Client = require('../models/Client');
const Product = require('../models/Product');

const validPrice = (value) => value !== '' && value !== null && Number.isFinite(Number(value)) && Number(value) >= 0;

module.exports = {
  async index(req, res) {
    const { client_id } = req.params;
    const where = { client_id };
    if (req.query.include_ended !== 'true') where.active = true;

    const prices = await ClientPrice.findAll({
      where,
      include: [{ model: Product, as: 'product' }],
      order: [['active', 'DESC'], ['updated_at', 'DESC']],
    });
    return res.json(prices);
  },

  async all(req, res) {
    const prices = await ClientPrice.findAll({
      where: { active: true },
      attributes: ['id', 'client_id', 'product_id', 'agreed_price'],
      include: [{ model: Client, as: 'client', attributes: ['id', 'name'] }],
    });
    return res.json(prices);
  },

  async store(req, res) {
    const { client_id } = req.params;
    const { product_id, agreed_price } = req.body;

    if (!validPrice(agreed_price)) {
      return res.status(400).json({ error: 'Preço inválido.' });
    }

    const client = await Client.findByPk(client_id);
    const product = await Product.findByPk(product_id);

    if (!client || !product) {
      return res.status(404).json({ error: 'Cliente ou produto não encontrado.' });
    }

    let clientPrice = await ClientPrice.findOne({ where: { client_id, product_id } });
    if (clientPrice) {
      clientPrice = await clientPrice.update({ agreed_price, active: true });
    } else {
      clientPrice = await ClientPrice.create({ client_id, product_id, agreed_price });
    }

    return res.json(clientPrice);
  },

  async update(req, res) {
    const { client_id, product_id } = req.params;
    const { agreed_price, active } = req.body || {};

    const clientPrice = await ClientPrice.findOne({ where: { client_id, product_id } });
    if (!clientPrice) {
      return res.status(404).json({ error: 'Preço combinado não encontrado.' });
    }

    const patch = {};
    if (agreed_price !== undefined) {
      if (!validPrice(agreed_price)) return res.status(400).json({ error: 'Preço inválido.' });
      patch.agreed_price = agreed_price;
    }
    if (active !== undefined) patch.active = Boolean(active);

    await clientPrice.update(patch);
    return res.json(clientPrice);
  },
};
