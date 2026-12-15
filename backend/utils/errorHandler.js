class AppError extends Error {
  constructor(message, statusCode, errors) {
    super(message);
    this.statusCode = statusCode;
    if (errors) this.errors = errors;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

const errorHandler = (err, req, res, next) => {
  if (err.name === 'CastError') {
    err = new AppError(`Invalid ${err.path}: ${err.value}`, 400);
  } else if (err.name === 'ValidationError' && err.errors) {
    // Only field paths and validator messages reach the client, no stack or internals.
    // Keys hold the full path (members.0.email); e.path is only the leaf name.
    const errors = Object.entries(err.errors).map(([field, e]) => ({
      field,
      // Nested cast failures carry type names and raw values in their message.
      message: e.name === 'CastError' ? `Invalid ${field}.` : e.message
    }));
    err = new AppError(errors.map((e) => e.message).join(' '), 400, errors);
  }

  err.statusCode = err.statusCode || 500;
  err.status = err.status || 'error';

  if (process.env.NODE_ENV === 'development') {
    return res.status(err.statusCode).json({
      success: false,
      status: err.status,
      message: err.message,
      stack: err.stack,
      error: err
    });
  }

  // Production environment response
  if (err.isOperational) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      ...(err.errors && { errors: err.errors })
    });
  }

  // Programming or unknown errors: log and send generic response
  console.error('ERROR 💥:', err);
  return res.status(500).json({
    success: false,
    message: 'Something went wrong on our end. Please try again later.'
  });
};

module.exports = {
  AppError,
  errorHandler
};
