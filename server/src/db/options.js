import { readFileSync } from 'node:fs';
import { env } from '../config/env.js';

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '::1'];

/** Connection options shared by the API and the database scripts. */
export function connectionOptions() {
  const { host, port, user, password, ssl, sslCa } = env.db;
  return {
    host,
    port,
    user,
    password,
    charset: 'utf8mb4',
    // MySQL 8 asks for this to check passwords without TLS. It is only safe on this computer;
    // for a database on another machine set DB_SSL=true.
    allowPublicKeyRetrieval: LOCAL_HOSTS.includes(host),
    ...(ssl && { ssl: { rejectUnauthorized: true, ...(sslCa && { ca: readFileSync(sslCa, 'utf8') }) } }),
  };
}
