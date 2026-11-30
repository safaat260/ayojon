/*
 * npm run db:setup   create the database and tables, add demo data if the tables are empty
 * npm run db:reset   delete every Ayojon table first, then do the same (local use only)
 */
import { readFile } from 'node:fs/promises';
import mysql from 'mysql2/promise';
import { env } from '../src/config/env.js';
import { seed } from './seed.js';

const TABLES = ['event_volunteers', 'registration_sessions', 'registrations', 'sessions', 'rooms', 'events', 'users'];
const reset = process.argv.includes('--reset');

if (reset && env.nodeEnv === 'production') {
  console.error('db:reset deletes all data, so it is blocked when NODE_ENV=production.');
  process.exit(1);
}

const { host, port, user, password, name } = env.db;
let connection;
try {
  connection = await mysql.createConnection({ host, port, user, password, charset: 'utf8mb4', multipleStatements: true });
  await connection.query("SET time_zone = '+06:00'");
  const database = mysql.escapeId(name);
  await connection.query(`CREATE DATABASE IF NOT EXISTS ${database} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await connection.query(`USE ${database}`);

  if (reset) {
    await connection.query(TABLES.map((table) => `DROP TABLE IF EXISTS ${table};`).join('\n'));
    console.log('Old tables deleted.');
  }

  const [existing] = await connection.query("SHOW TABLES LIKE 'users'");
  if (existing.length === 0) {
    await connection.query(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'));
    console.log('Tables created.');
  } else {
    console.log('Tables already exist.');
  }

  const [[{ total }]] = await connection.query('SELECT COUNT(*) AS total FROM users');
  if (total === 0) {
    await seed(connection);
    console.log('Demo data added. Demo accounts are listed in the README.');
  } else {
    console.log('Demo data skipped because the database already has users.');
  }
} catch (error) {
  console.error(`Database setup failed: ${error.message || error.code}`);
  if (error.code === 'ECONNREFUSED') console.error('Is MySQL running? Check DB_HOST and DB_PORT in server/.env.');
  if (error.code === 'ER_ACCESS_DENIED_ERROR') console.error('Check DB_USER and DB_PASSWORD in server/.env.');
  process.exitCode = 1;
} finally {
  await connection?.end();
}
