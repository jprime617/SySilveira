const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const User = require('../models/User');

const LOGIN_ERROR = 'E-mail ou senha incorretos';
// Compara mesmo sem usuário para o tempo de resposta não revelar se o e-mail existe.
const DUMMY_HASH = bcrypt.hashSync('senha-inexistente', 8);

module.exports = {
  async store(req, res) {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(401).json({ error: LOGIN_ERROR });
    }

    const user = await User.findOne({ where: { email } });
    const checkPassword = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
    if (!user || !checkPassword) {
      return res.status(401).json({ error: LOGIN_ERROR });
    }

    const { id, name, role } = user;

    return res.json({
      user: {
        id,
        name,
        email,
        role,
      },
      token: jwt.sign({ id, role }, process.env.JWT_SECRET, {
        expiresIn: '24h',
      }),
    });
  }
};
