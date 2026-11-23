// A auditoria abre só para as contas listadas em AUDIT_USER_IDS. Sem a variável, ninguém abre.
module.exports = (req, res, next) => {
  const allowed = (process.env.AUDIT_USER_IDS || '').split(',').map((id) => Number(id.trim())).filter(Boolean);
  if (!allowed.includes(Number(req.userId))) {
    return res.status(403).json({ error: 'Acesso negado.' });
  }
  return next();
};
