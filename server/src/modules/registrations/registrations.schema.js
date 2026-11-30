import { z } from 'zod';
import { wholeNumber } from '../../utils/fields.js';

const PICK = 'Pick at least one session.';

export const pickSchema = z.object({
  sessionIds: z
    .array(wholeNumber(PICK, 2147483647), PICK)
    .min(1, PICK)
    .max(100, 'Too many sessions.')
    .transform((ids) => [...new Set(ids)]),
});
