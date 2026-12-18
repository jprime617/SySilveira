require('dotenv').config();
const express = require('express');
const cors = require('cors');
const routes = require('./routes');

const connection = require('./database');

const app = express();

const allowedOrigins = (process.env.FRONTEND_URL || '')
  .split(',')
  .map((origin) => origin.trim().replace(/\/$/, ''))
  .filter(Boolean);
const isLocalOrigin = (origin) => process.env.NODE_ENV !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);

app.use(cors({
  origin: (origin, callback) => callback(null, !origin || allowedOrigins.includes(origin) || isLocalOrigin(origin)),
  credentials: true,
}));
app.use(express.json());
app.use(routes);

const PORT = process.env.PORT || 3333;

// Na Vercel o app roda como função serverless: a própria Vercel recebe as requisições,
// então não abrimos porta nem ficamos tentando conectar em loop. O Sequelize conecta
// no banco na primeira consulta de cada instância.
const isVercel = Boolean(process.env.VERCEL);

async function bootstrap() {
  try {
    await connection.authenticate();
    console.log('Database connected (WAL enabled natively).');

    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Server started on port ${PORT}`);
    });
  } catch (error) {
    console.error('Database connection failed, retrying in 5 seconds...', error);
    setTimeout(bootstrap, 5000);
  }
}

if (!isVercel) bootstrap();

module.exports = app;
