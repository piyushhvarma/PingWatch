const AppError = require('../utils/AppError');

// Validates req.body against a zod schema and replaces it with the parsed (trimmed, defaulted) value.
const validate = (schema) => (req, _res, next) => {
  const result = schema.safeParse(req.body ?? {});
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return next(new AppError(400, 'Validation failed', details));
  }
  req.body = result.data;
  next();
};

module.exports = validate;
