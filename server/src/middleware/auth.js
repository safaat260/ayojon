import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { findUserById } from '../modules/auth/auth.service.js';

async function userFromHeader(req) {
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
  return user;
}

/** Puts the logged-in user on req.user, or answers 401. */
export async function requireAuth(req, res, next) {
  req.user = await userFromHeader(req);
  next();
}

/** For public pages: sets req.user when somebody is logged in, otherwise continues as a guest. */
export async function optionalAuth(req, res, next) {
  try {
    req.user = await userFromHeader(req);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    req.user = null;
  }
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
