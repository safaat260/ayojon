import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { findUserById } from '../modules/auth/auth.service.js';

/** Puts the logged-in user on req.user, or answers 401. */
export async function requireAuth(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new ApiError(401, 'UNAUTHORIZED', 'Please log in first.');
  }
  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw new ApiError(401, 'UNAUTHORIZED', 'Your login has expired. Please log in again.');
  }
  const user = await findUserById(payload.sub);
  if (!user) throw new ApiError(401, 'UNAUTHORIZED', 'This account no longer exists.');
  req.user = user;
  next();
}

/** Use after requireAuth: requireRole('organizer') or requireRole('organizer', 'volunteer'). */
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to do this.');
    }
    next();
  };
}
