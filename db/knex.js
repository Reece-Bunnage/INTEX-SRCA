const fs = require('node:fs');
const knexFactory = require('knex');

const sslEnabled = process.env.DB_SSL === 'true';
const ssl = sslEnabled
  ? {
      rejectUnauthorized: true,
      ...(process.env.DB_SSL_SERVERNAME
        ? { servername: process.env.DB_SSL_SERVERNAME }
        : {}),
      ...(process.env.DB_SSL_CA_FILE
        ? { ca: fs.readFileSync(process.env.DB_SSL_CA_FILE, 'utf8') }
        : {}),
    }
  : undefined;

const connection = process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL, ssl }
  : {
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 5432),
      database: process.env.DB_NAME,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      ssl,
    };

module.exports = knexFactory({
  client: 'pg',
  connection,
  pool: {
    min: 0,
    max: Number(process.env.DB_POOL_MAX || 5),
  },
});
