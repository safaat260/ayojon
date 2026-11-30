import { z } from 'zod';
import { ApiError } from './ApiError.js';

function isRealDate(value) {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** "2026-12-12" */
export const dateField = z
  .string('Choose a date.')
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date.')
  .refine(isRealDate, 'This date does not exist.');

/** "2026-12-12T09:00" or "2026-12-12 09:00", saved as "2026-12-12 09:00:00" */
export const dateTimeField = z
  .string('Choose a date and time.')
  .transform((value) => value.trim().replace('T', ' ').slice(0, 16))
  .pipe(
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2} ([01]\d|2[0-3]):[0-5]\d$/, 'Choose a date and time.')
      .refine((value) => isRealDate(value.slice(0, 10)), 'This date does not exist.'),
  )
  .transform((value) => `${value}:00`);

export const textField = (label, min, max) =>
  z.string(`Enter the ${label}.`).trim().min(min, `Enter the ${label}.`).max(max, `The ${label} is too long.`);

/** Empty text becomes null. */
export const optionalText = (label, max) =>
  z
    .string()
    .trim()
    .max(max, `The ${label} is too long.`)
    .nullish()
    .transform((value) => value || null);

export const wholeNumber = (message, max = 100000) => z.coerce.number(message).int(message).min(1, message).max(max, message);

/** Reads a numeric id from the URL. A wrong id is the same as "not found". */
export function idParam(req, name = 'id') {
  const value = req.params[name];
  if (!/^[1-9]\d{0,9}$/.test(value)) throw new ApiError(404, 'NOT_FOUND', 'Not found.');
  return Number(value);
}
