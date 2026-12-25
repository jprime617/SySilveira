const { UniqueConstraintError } = require('sequelize');
const { SagClient, SagClientPrice, SagDeliveryPerson, SagProduct } = require('../models/SagRegisters');

const clean = (value) => (typeof value === 'string' ? value : '').trim().replace(/\s+/g, ' ');
const plain = (value) => clean(value).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const parsePrice = (value) => {
  if (typeof value !== 'number' || !(value >= 0 && value < 1e6)) throw new Error('Informe o valor.');
  return value;
};
const parseText = (value) => {
  if (value.length > 255) throw new Error('Texto muito longo.');
  return value;
};

const REGISTERS = {
  clients: {
    model: SagClient,
    noName: 'Informe o nome do cliente.',
    extra: { address: (value) => parseText(clean(value)) || null },
  },
  'delivery-people': { model: SagDeliveryPerson, noName: 'Informe o entregador.', extra: {} },
  products: { model: SagProduct, noName: 'Informe o produto.', extra: { unit_price: parsePrice } },
};

const parseName = (key, value) => {
  const name = parseText(clean(value));
  if (!name) throw new Error(REGISTERS[key].noName);
  return name;
};

// "flavio" e "Flávio" são o mesmo cadastro.
async function findByName(key, name, transaction) {
  const rows = await REGISTERS[key].model.findAll({ transaction });
  return rows.find((row) => plain(row.name) === plain(name));
}

// Nome usado numa entrega: aproveita o cadastro que existe ou cria na hora, para não travar o lançamento.
// `current` é o nome (ou os nomes) que a entrega já tinha: continua valendo mesmo se foi inativado depois.
async function resolveName(key, name, { current, defaults, transaction }) {
  const found = await findByName(key, name, transaction);
  if (!found) return (await REGISTERS[key].model.create({ name, ...defaults }, { transaction })).name;
  if (!found.active && ![].concat(current).includes(found.name)) throw new Error(`${found.name} está inativo. Reative em Cadastros para usar.`);
  return found.name;
}

const fail = (res, error) => res.status(400).json({
  error: error instanceof UniqueConstraintError ? 'Já existe um cadastro com esse nome.' : error.message,
});

module.exports = {
  REGISTERS,
  parseName,
  parsePrice,
  resolveName,
  fail,

  index: (key) => async (req, res) => res.json(await REGISTERS[key].model.findAll({ order: [['name', 'ASC']] })),

  // Preços combinados de todos os clientes, com os encerrados.
  prices: async (req, res) => res.json(await SagClientPrice.findAll({ order: [['active', 'DESC'], ['updated_at', 'DESC']] })),

  // Cria ou altera o preço combinado; active: false encerra e guarda o valor.
  savePrice: async (req, res) => {
    const { client_id, product_id, agreed_price, active } = req.body || {};
    try {
      const ids = [client_id, product_id].every((id) => Number.isInteger(id) && id > 0 && id < 2 ** 31);
      if (!ids || !(await SagClient.findByPk(client_id)) || !(await SagProduct.findByPk(product_id))) {
        return res.status(404).json({ error: 'Cliente ou produto não encontrado.' });
      }
      const row = await SagClientPrice.findOne({ where: { client_id, product_id } });
      const data = { active: active !== false };
      if (!row || agreed_price !== undefined) data.agreed_price = parsePrice(agreed_price);
      return res.json(row ? await row.update(data) : await SagClientPrice.create({ client_id, product_id, ...data }));
    } catch (error) {
      return fail(res, error);
    }
  },

  // POST cria; PUT com :id altera só os campos enviados.
  save: (key) => async (req, res) => {
    const { model, extra } = REGISTERS[key];
    const body = req.body || {};
    try {
      let row = null;
      if (req.params.id) {
        row = /^\d{1,9}$/.test(req.params.id) ? await model.findByPk(req.params.id) : null;
        if (!row) return res.status(404).json({ error: 'Cadastro não encontrado.' });
      }

      const data = {};
      if (!row || body.name !== undefined) data.name = parseName(key, body.name);
      for (const [field, parse] of Object.entries(extra)) {
        if (!row || body[field] !== undefined) data[field] = parse(body[field]);
      }
      if (row && body.active !== undefined) data.active = Boolean(body.active);

      const same = data.name && await findByName(key, data.name);
      if (same && same.id !== row?.id) {
        throw new Error(`Já existe o cadastro ${same.name}${same.active ? '' : ' (inativo)'}.`);
      }
      return res.json(row ? await row.update(data) : await model.create(data));
    } catch (error) {
      return fail(res, error);
    }
  },
};
