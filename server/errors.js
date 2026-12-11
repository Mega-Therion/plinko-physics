export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const errors = {
  badRequest: (message, details) => new AppError(400, 'bad_request', message, details),
  unauthorized: (message = 'Authentication required.') => new AppError(401, 'unauthorized', message),
  forbidden: (message = 'You do not have access to this resource.') => new AppError(403, 'forbidden', message),
  notFound: (message = 'Not found.') => new AppError(404, 'not_found', message),
  conflict: (message, details) => new AppError(409, 'conflict', message, details),
  tooMany: (message = 'Too many requests. Try again shortly.') => new AppError(429, 'rate_limited', message),
  payloadTooLarge: (message = 'Payload too large.') => new AppError(413, 'payload_too_large', message),
  internal: (message = 'Internal server error.') => new AppError(500, 'internal_error', message),
  unavailable: (message = 'Service temporarily unavailable.') => new AppError(503, 'unavailable', message),
};

// Wrap async route handlers so rejected promises reach the error middleware.
export function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

// Parse and validate a request body/query with a zod schema, throwing a 400
// with field-level details instead of leaking the raw error.
export function parse(schema, value) {
  const result = schema.safeParse(value ?? {});
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    throw errors.badRequest('Request validation failed.', details);
  }
  return result.data;
}
