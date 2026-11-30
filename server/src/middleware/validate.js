import { ApiError } from '../utils/ApiError.js';

/** Checks req.body against a zod schema and replaces it with the cleaned values. */
export function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      const details = {};
      for (const issue of result.error.issues) {
        const field = issue.path.join('.') || 'body';
        details[field] ??= issue.message;
      }
      throw new ApiError(400, 'VALIDATION_ERROR', 'Please check the highlighted fields.', details);
    }
    req.body = result.data;
    next();
  };
}
