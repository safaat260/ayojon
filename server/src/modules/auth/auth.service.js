import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { pool } from '../../db/pool.js';
import { ApiError } from '../../utils/ApiError.js';

const ROUNDS = 10;
const PUBLIC_FIELDS = 'id, name, email, phone, role, created_at';

// compared when the email is unknown, so both cases take the same time
const DUMMY_HASH = bcrypt.hashSync('no-such-user', ROUNDS);

function signToken(user) {
  return jwt.sign({ role: user.role }, env.jwtSecret, { subject: String(user.id), expiresIn: env.jwtExpiresIn });
}

export async function findUserById(id) {
  const [rows] = await pool.execute(`SELECT ${PUBLIC_FIELDS} FROM users WHERE id = ?`, [id]);
  return rows[0] || null;
}

export async function registerUser({ name, email, phone, password, role }) {
  const passwordHash = await bcrypt.hash(password, ROUNDS);
  try {
    const [result] = await pool.execute(
      'INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)',
      [name, email, phone, passwordHash, role],
    );
    const user = await findUserById(result.insertId);
    return { token: signToken(user), user };
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      // the message ends with the name of the key: ... for key 'users.phone'
      if (/key '[^']*phone'$/.test(error.sqlMessage)) {
        throw new ApiError(409, 'PHONE_TAKEN', 'This phone number is already used.');
      }
      throw new ApiError(409, 'EMAIL_TAKEN', 'This email is already used.');
    }
    throw error;
  }
}

export async function loginUser({ email, password }) {
  const [rows] = await pool.execute('SELECT id, password_hash FROM users WHERE email = ?', [email]);
  const account = rows[0];
  const matches = await bcrypt.compare(password, account ? account.password_hash : DUMMY_HASH);
  if (!account || !matches) {
    throw new ApiError(401, 'INVALID_LOGIN', 'Wrong email or password.');
  }
  const user = await findUserById(account.id);
  return { token: signToken(user), user };
}
