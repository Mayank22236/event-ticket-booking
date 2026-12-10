import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    res
      .status(400)
      .json({
        message: 'Invalid input',
        errors: error.issues.map((i) => ({
          field: i.path.join('.'),
          message: i.message,
        })),
      });
    return;
  }
  if (error?.code === 11000) {
    const field = Object.keys(error.keyPattern ?? {})[0] ?? 'value';
    res
      .status(409)
      .json({
        message: `${field === 'eventCode' ? 'Event code' : 'Email'} already exists`,
      });
    return;
  }
  if (error instanceof HttpError) {
    res.status(error.status).json({ message: error.message });
    return;
  }
  if (error?.type === 'entity.parse.failed') {
    res.status(400).json({ message: 'Invalid JSON body' });
    return;
  }
  if (error?.type === 'entity.too.large') {
    res.status(413).json({ message: 'Request body too large' });
    return;
  }
  console.error(error);
  res.status(500).json({ message: 'Something went wrong. Please try again.' });
};
