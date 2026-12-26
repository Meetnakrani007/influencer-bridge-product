import { ZodError } from "zod";

/**
 * Validates req.body, req.query, and req.params against a Zod schema
 * structured as { body?, query?, params? }.
 */
export function validate(schema) {
  return (req, _res, next) => {
    try {
      const parsed = schema.parse({
        body: req.body,
        query: req.query,
        params: req.params,
      });

      if (parsed.body !== undefined) {
        req.body = parsed.body;
      }
      if (parsed.query !== undefined) {
        req.query = parsed.query;
      }
      if (parsed.params !== undefined) {
        req.params = parsed.params;
      }

      return next();
    } catch (err) {
      if (err instanceof ZodError) {
        return next(err);
      }
      return next(err);
    }
  };
}
