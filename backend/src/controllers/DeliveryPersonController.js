const DeliveryPerson = require('../models/DeliveryPerson');

module.exports = {
  async index(req, res) {
    const deliveryPeople = await DeliveryPerson.findAll({ order: [['name', 'ASC']] });
    return res.json(deliveryPeople);
  },

  async store(req, res) {
    const name = req.body?.name?.trim();
    if (!name) {
      return res.status(400).json({ error: 'Informe o nome do entregador.' });
    }
    const person = await DeliveryPerson.create({ name });
    return res.json(person);
  },

  async update(req, res) {
    const person = await DeliveryPerson.findByPk(req.params.id);
    if (!person) {
      return res.status(404).json({ error: 'Entregador não encontrado.' });
    }

    const { name, active } = req.body || {};
    const patch = {};
    if (name !== undefined) {
      patch.name = String(name).trim();
      if (!patch.name) return res.status(400).json({ error: 'Informe o nome do entregador.' });
    }
    if (active !== undefined) patch.active = Boolean(active);

    await person.update(patch);
    return res.json(person);
  },
};
