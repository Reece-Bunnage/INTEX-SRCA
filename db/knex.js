const fs = require('node:fs');
const knexFactory = require('knex');
const { types } = require('pg');

// Values come back in the shapes the app already uses:
// - timestamps as ISO strings in UTC. Columns without a time zone hold UTC
//   (each connection's time zone is set to UTC below), so they are read as
//   UTC too, not as the Node process's local time.
// - dates as 'YYYY-MM-DD' strings, never shifted by a time zone.
// - bigint ids as numbers (ids stay far below 2^53).
const parseTimestamptz = types.getTypeParser(1184);
types.setTypeParser(1184, (value) => parseTimestamptz(value).toISOString());
types.setTypeParser(1114, (value) => parseTimestamptz(`${value}+00`).toISOString());
types.setTypeParser(1082, (value) => value);
types.setTypeParser(20, (value) => Number(value));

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
    afterCreate: (connection, done) => connection.query("SET TIME ZONE 'UTC'", (error) => done(error, connection)),
  },
});
