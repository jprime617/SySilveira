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

async function bootstrap() {
  try {
    await connection.authenticate();
    console.log('Database connected (WAL enabled natively).');
    
    // Only start the server if not running on Vercel
    if (process.env.NODE_ENV !== 'production' || process.env.VERCEL !== '1') {
        app.listen(PORT, '0.0.0.0', () => {
        console.log(`Server started on port ${PORT}`);
        });
    }
  } catch (error) {
    console.error('Database connection failed, retrying in 5 seconds...', error);
    setTimeout(bootstrap, 5000);
  }
}

bootstrap();

module.exports = app;
