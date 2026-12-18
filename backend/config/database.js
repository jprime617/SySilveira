require('dotenv').config();

const isVercel = Boolean(process.env.VERCEL);

let config = {
  dialect: 'postgres',
  // Passar o módulo direto garante que a Vercel inclua o 'pg' no pacote da função
  // (o Sequelize carrega o driver de forma dinâmica e o empacotador não enxerga).
  dialectModule: require('pg'),
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  username: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  define: {
    timestamps: true,
    underscored: true,
  },
  // Na Vercel cada instância da função tem seu próprio pool: poucas conexões e soltas
  // rápido, para não esgotar o limite do Neon. Fora dela (local/Render) fica como era.
  pool: isVercel ? {
    max: 3,
    min: 0,
    acquire: 30000,
    idle: 5000,
  } : {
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
