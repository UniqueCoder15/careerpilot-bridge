/**
 * Middleware to handle malformed JSON and standard Express errors safely.
 */
export function errorHandler(err, req, res, next) {
  // Check for JSON body parse error (e.g., malformed JSON payload or payload too large)
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      error: 'Bad Request',
      message: 'Malformed JSON payload'
    });
  }

  if (err.type === 'entity.too.large') {
    return res.status(413).json({
      error: 'Payload Too Large',
      message: 'Request payload exceeds the maximum allowed size limit of 1MB'
    });
  }

  // Generic server errors: log error message without dumping full request secrets
  console.error(`[Error] Unhandled server error on ${req.method} ${req.path}:`, err.message || err);

  return res.status(err.status || 500).json({
    error: 'Internal Server Error',
    message: 'An unexpected internal error occurred'
  });
}

/**
 * 404 Not Found handler for undefined routes.
 */
export function notFoundHandler(req, res) {
  res.status(404).json({
    error: 'Not Found',
    message: `Cannot ${req.method} ${req.path}`
  });
}
