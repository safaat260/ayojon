import { z } from 'zod';

/** "+880 1712-345678", "+880 01712-345678", "8801712345678" and "01712345678" all become "01712345678". */
export function normalizePhone(value) {
  const digits = String(value).replace(/\D/g, '');
  const local = digits.replace(/^(?:0*880)+0*/, '');
  if (local !== digits) return `0${local}`;
  if (digits.length === 10 && digits.startsWith('1')) return `0${digits}`;
  return digits;
}

const email = z.string('Enter your email.').trim().toLowerCase().max(150, 'Email is too long.').pipe(z.email('Enter a valid email.'));

export const registerSchema = z.object({
  name: z.string('Enter your name.').trim().min(2, 'Enter your full name.').max(100, 'Name is too long.'),
  email,
  phone: z
    .string('Enter your phone number.')
    .transform(normalizePhone)
    .pipe(z.string().regex(/^01[3-9]\d{8}$/, 'Enter a valid Bangladeshi mobile number.')),
  // bcrypt only uses the first 72 bytes, so longer passwords are refused
  password: z
    .string('Enter a password.')
    .min(8, 'Use at least 8 characters.')
    .refine((p) => Buffer.byteLength(p) <= 72, 'Password is too long.')
    .refine((p) => /\d/.test(p), 'Add at least one number.'),
  role: z.enum(['organizer', 'attendee', 'volunteer'], 'Choose a role.'),
});

export const loginSchema = z.object({
  email,
  password: z.string('Enter your password.').min(1, 'Enter your password.').max(200),
});
