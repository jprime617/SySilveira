const bcrypt = require('bcryptjs');
const User = require('../models/User');

const validPassword = (password) => typeof password === 'string' && password.length >= 6;

module.exports = {
  async store(req, res) {
    const { name, email, password } = req.body || {};

    if (!name?.trim() || !email?.trim() || !validPassword(password)) {
      return res.status(400).json({ error: 'Informe nome, e-mail e uma senha com pelo menos 6 caracteres.' });
    }

    const userExists = await User.findOne({ where: { email } });
    if (userExists) {
      return res.status(400).json({ error: 'Já existe uma conta com este e-mail.' });
    }

    const user = await User.create({
      name: name.trim(),
      email: email.trim(),
      password_hash: password, // will be hashed by the hook
      role: 'ADMIN',
    });

    return res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    });
  },

  async updatePassword(req, res) {
    const { current_password, new_password } = req.body || {};

    if (typeof current_password !== 'string' || !validPassword(new_password)) {
      return res.status(400).json({ error: 'A nova senha precisa ter pelo menos 6 caracteres.' });
    }

    const user = await User.findByPk(req.userId);
    if (!user || !(await bcrypt.compare(current_password, user.password_hash))) {
      return res.status(400).json({ error: 'A senha atual está incorreta.' });
    }

    await user.update({ password_hash: new_password }); // will be hashed by the hook
    return res.json({ success: true });
  },
};
