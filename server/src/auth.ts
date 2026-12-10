import { Router, type RequestHandler } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { User, publicUser, type PublicUser } from './models/User.js';
import { HttpError } from './errors.js';

declare global {
  namespace Express {
    interface Request {
      user?: PublicUser;
    }
  }
}
export function jwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32)
    throw new Error('JWT_SECRET must contain at least 32 characters');
  return secret;
}
const email = z.string().trim().toLowerCase().email().max(254);
const password = z
  .string()
  .min(8)
  .refine(
    (s) => Buffer.byteLength(s, 'utf8') <= 72,
    'Password must be at most 72 UTF-8 bytes',
  );
const registration = z.object({
  name: z.string().trim().min(1).max(80),
  email,
  password,
});
const credentials = z.object({ email, password: z.string().min(1).max(256) });
const tokenFor = (id: string) =>
  jwt.sign({ userId: id }, jwtSecret(), {
    expiresIn: '1d',
    algorithm: 'HS256',
  });
export const authenticate: RequestHandler = async (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer '))
    throw new HttpError(401, 'Login required');
  let id: string;
  try {
    const payload = jwt.verify(header.slice(7), jwtSecret(), {
      algorithms: ['HS256'],
    });
    if (
      typeof payload === 'string' ||
      typeof payload.userId !== 'string' ||
      !isValidObjectId(payload.userId)
    )
      throw new Error('Invalid subject');
    id = payload.userId;
  } catch {
    throw new HttpError(
      401,
      'Invalid or expired session. Please log in again.',
    );
  }
  const user = await User.findById(id);
  if (!user) throw new HttpError(401, 'Invalid session. Please log in again.');
  req.user = publicUser(user);
  next();
};
export const adminOnly: RequestHandler = (req, _res, next) => {
  if (req.user?.role !== 'admin')
    throw new HttpError(403, 'Admin access required');
  next();
};
export const authRouter = Router();
authRouter.post('/register', async (req, res) => {
  const input = registration.parse(req.body);
  await User.init();
  const user = await User.create({
    name: input.name,
    email: input.email,
    passwordHash: await bcrypt.hash(input.password, 12),
    role: 'user',
  });
  res.status(201).json({ user: publicUser(user), token: tokenFor(user.id) });
});
authRouter.post('/login', async (req, res) => {
  const input = credentials.parse(req.body);
  const user = await User.findOne({ email: input.email }).select(
    '+passwordHash',
  );
  // A fixed valid hash keeps unknown-account requests on the password-check path.
  const valid = await bcrypt.compare(
    input.password,
    user?.passwordHash ??
      '$2b$12$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy',
  );
  if (!user || !valid) throw new HttpError(401, 'Invalid email or password');
  res.json({ user: publicUser(user), token: tokenFor(user.id) });
});
authRouter.get('/me', authenticate, (req, res) => res.json({ user: req.user }));
