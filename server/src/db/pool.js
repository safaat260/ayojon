import mysql from 'mysql2/promise';
import { env } from '../config/env.js';

// Dates come back as plain strings in Bangladesh time (+06:00), so no silent timezone shifts.
export const pool = mysql.createPool({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.name,
  charset: 'utf8mb4',
  timezone: '+06:00',
  dateStrings: true,
  connectionLimit: 10,
});

pool.pool.on('connection', (connection) => {
  connection.query("SET time_zone = '+06:00'");
});

/** Run work(connection) inside a transaction. Rolls back if it throws. */
export async function withTransaction(work) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
