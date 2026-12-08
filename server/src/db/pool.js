import mysql from 'mysql2/promise';
import { env } from '../config/env.js';
import { connectionOptions } from './options.js';

// Dates come back as plain strings in Bangladesh time (+06:00), so no silent timezone shifts.
export const pool = mysql.createPool({
  ...connectionOptions(),
  database: env.db.name,
  timezone: '+06:00',
  dateStrings: true,
  connectionLimit: 10,
});

pool.pool.on('connection', (connection) => {
  connection.query("SET time_zone = '+06:00'");
});

/**
 * Run work(connection) inside a transaction. Rolls back if it throws.
 * READ COMMITTED: after a row lock is taken, every later read sees the newest saved data. MySQL already
 * reads that way after a lock; TiDB (the online database) needs it, or seat counts would be out of date.
 */
export async function withTransaction(work) {
  const connection = await pool.getConnection();
  try {
    await connection.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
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
