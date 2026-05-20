require('dotenv').config();

let config = {
  dialect: 'postgres',
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  username: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  define: {
    timestamps: true,
    underscored: true,
  },
  // Aquecedores e proteção contra timeout do Render / Neon:
  pool: {
    max: 10,       // Máximo de conexões (ideal para tier free)
    min: 0,        // Mínimo de conexões
    acquire: 60000, // Tempo máximo que tenta reconectar antes de falhar (60 segundos)
    idle: 10000    // Remove do pool conexões inativas por mais de 10 seg
  },
  dialectOptions: {}
};

if (process.env.DATABASE_URL) {
  try {
    const dbUrl = new URL(process.env.DATABASE_URL);
    config.host = dbUrl.hostname;
    config.port = dbUrl.port || 5432;
    config.username = decodeURIComponent(dbUrl.username);
    config.password = decodeURIComponent(dbUrl.password);
    config.database = decodeURIComponent(dbUrl.pathname.slice(1));
  } catch (err) {
    console.error('Error parsing DATABASE_URL:', err);
  }
}

const isNeon = (config.host && config.host.includes('neon.tech')) || 
               (process.env.DATABASE_URL && process.env.DATABASE_URL.includes('neon.tech'));

if (isNeon) {
  config.dialectOptions = {
    ssl: {
      require: true,
      rejectUnauthorized: false
    },
    keepAlive: true // Mantém socket TCP vivo contra cortes do Render
  };
}

module.exports = config;
