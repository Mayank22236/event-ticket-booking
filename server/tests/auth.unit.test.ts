import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
const repo = vi.hoisted(() => ({
  init: vi.fn(),
  create: vi.fn(),
  findOne: vi.fn(),
  findById: vi.fn(),
}));
vi.mock('../src/models/User.js', () => ({
  User: repo,
  publicUser: (u: any) => ({
    id: u._id.toString(),
    name: u.name,
    email: u.email,
    role: u.role,
  }),
}));
import { app } from '../src/app.js';
const id = '507f1f77bcf86cd799439011';
const account = {
  name: 'Mayank',
  email: 'mayank@example.test',
  password: 'StrongPass123!',
};
const saved = {
  _id: id,
  id,
  name: account.name,
  email: account.email,
  role: 'user',
};
const secret = 'test-secret-that-is-at-least-32-characters-long';
beforeEach(() => {
  vi.resetAllMocks();
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = secret;
  repo.init.mockResolvedValue(undefined);
  repo.create.mockResolvedValue(saved);
  repo.findById.mockResolvedValue(saved);
});
describe('Auth HTTP behaviour (repository mocked; integration suite tests MongoDB separately)', () => {
  it('registers a user, hashes the password and never returns the hash', async () => {
    const res = await request(app).post('/api/auth/register').send(account);
    expect(res.status).toBe(201);
    expect(res.body.user).toEqual(
      saved && { id, name: account.name, email: account.email, role: 'user' },
    );
    expect(jwt.verify(res.body.token, secret)).toMatchObject({ userId: id });
    const input = repo.create.mock.calls[0][0];
    expect(await bcrypt.compare(account.password, input.passwordHash)).toBe(
      true,
    );
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(input.password).toBeUndefined();
  });
  it('ignores an injected admin role and normalizes email', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...account, email: ' MAYANK@EXAMPLE.TEST ', role: 'admin' });
    expect(res.status).toBe(201);
    expect(repo.create.mock.calls[0][0]).toMatchObject({
      role: 'user',
      email: account.email,
    });
  });
  it.each([
    { name: '' },
    { email: 'bad' },
    { password: 'short' },
    { password: 'a'.repeat(73) },
    { password: '💚'.repeat(19) },
  ])('rejects invalid input %j', async (patch) => {
    expect(
      (
        await request(app)
          .post('/api/auth/register')
          .send({ ...account, ...patch })
      ).status,
    ).toBe(400);
    expect(repo.create).not.toHaveBeenCalled();
  });
  it('translates duplicate email database errors to 409', async () => {
    repo.create.mockRejectedValue({ code: 11000, keyPattern: { email: 1 } });
    const res = await request(app).post('/api/auth/register').send(account);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/email/i);
  });
  it('logs in with valid credentials', async () => {
    repo.findOne.mockReturnValue({
      select: vi
        .fn()
        .mockResolvedValue({
          ...saved,
          passwordHash: await bcrypt.hash(account.password, 4),
        }),
    });
    const res = await request(app).post('/api/auth/login').send(account);
    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user.passwordHash).toBeUndefined();
  });
  it('uses a generic error for incorrect password and unknown email', async () => {
    repo.findOne.mockReturnValue({
      select: vi
        .fn()
        .mockResolvedValue({
          ...saved,
          passwordHash: await bcrypt.hash('wrong-password', 4),
        }),
    });
    const wrong = await request(app).post('/api/auth/login').send(account);
    repo.findOne.mockReturnValue({ select: vi.fn().mockResolvedValue(null) });
    const unknown = await request(app).post('/api/auth/login').send(account);
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.message).toBe(unknown.body.message);
  });
  it.each([
    '',
    'bad-token',
    jwt.sign({ userId: id }, secret, { expiresIn: -1 }),
    jwt.sign({ userId: 'invalid' }, secret),
  ])('rejects invalid authentication', async (token) => {
    expect(
      (
        await request(app)
          .get('/api/auth/me')
          .set('Authorization', `Bearer ${token}`)
      ).status,
    ).toBe(401);
  });
  it('loads the current database role instead of a token role', async () => {
    repo.findById.mockResolvedValue({ ...saved, role: 'admin' });
    const token = jwt.sign({ userId: id, role: 'user' }, secret);
    const res = await request(app)
      .get('/api/auth/me')
      .auth(token, { type: 'bearer' });
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('admin');
  });
  it('rejects deleted accounts', async () => {
    repo.findById.mockResolvedValue(null);
    expect(
      (
        await request(app)
          .get('/api/auth/me')
          .auth(jwt.sign({ userId: id }, secret), { type: 'bearer' })
      ).status,
    ).toBe(401);
  });
});
