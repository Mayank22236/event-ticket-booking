import { beforeAll, afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import jwt from 'jsonwebtoken';
import { app } from '../src/app.js';
let mongo: MongoMemoryReplSet;
const account = {
  name: 'Mayank',
  email: 'mayank@example.test',
  password: 'StrongPass123!',
};
beforeAll(async () => {
  process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters-long';
  process.env.NODE_ENV = 'test';
  if (!process.env.TEST_MONGODB_URI)
    mongo = await MongoMemoryReplSet.create({
      binary: { version: '7.0.24' },
      replSet: { count: 1, storageEngine: 'wiredTiger' },
    });
  await mongoose.connect(process.env.TEST_MONGODB_URI ?? mongo.getUri(), {
    dbName: 'ticket_auth_test',
  });
  await mongoose.connection.db!.collection('users').deleteMany({});
});
beforeEach(async () => {
  await mongoose.connection.db!.collection('users').deleteMany({});
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});
describe('Authentication and role boundaries', () => {
  it('registers a user, returns a token, hashes the password and excludes secrets', async () => {
    const res = await request(app).post('/api/auth/register').send(account);
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({
      name: 'Mayank',
      email: account.email,
      role: 'user',
    });
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user.password).toBeUndefined();
    expect(res.body.user.passwordHash).toBeUndefined();
    const saved = await mongoose.connection
      .db!.collection('users')
      .findOne({ email: account.email });
    expect(saved!.passwordHash).not.toBe(account.password);
    expect(saved!.passwordHash).toMatch(/^\$2[aby]\$/);
  });
  it('does not accept admin privileges from registration input', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...account, role: 'admin' });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('user');
  });
  it('normalizes emails and rejects duplicate registration', async () => {
    await request(app).post('/api/auth/register').send(account);
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...account, email: ' MAYANK@EXAMPLE.TEST ' });
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/email/i);
  });
  it.each([
    { email: 'invalid' },
    { password: 'short' },
    { name: '' },
    { password: 'a'.repeat(73) },
  ])('rejects invalid registration %j', async (change) => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...account, ...change });
    expect(res.status).toBe(400);
  });
  it('logs in and reads the current user', async () => {
    await request(app).post('/api/auth/register').send(account);
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: account.email, password: account.password });
    expect(login.status).toBe(200);
    const me = await request(app)
      .get('/api/auth/me')
      .auth(login.body.token, { type: 'bearer' });
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(account.email);
  });
  it('rejects wrong credentials without disclosing whether the email exists', async () => {
    await request(app).post('/api/auth/register').send(account);
    const wrong = await request(app)
      .post('/api/auth/login')
      .send({ ...account, password: 'WrongPassword123' });
    const missing = await request(app)
      .post('/api/auth/login')
      .send({ ...account, email: 'unknown@example.test' });
    expect(wrong.status).toBe(401);
    expect(missing.status).toBe(401);
    expect(wrong.body.message).toBe(missing.body.message);
  });
  it('rejects missing, invalid and expired tokens', async () => {
    for (const token of [
      '',
      'invalid',
      jwt.sign(
        { userId: new mongoose.Types.ObjectId().toString() },
        process.env.JWT_SECRET!,
        { expiresIn: -1 },
      ),
    ]) {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(401);
    }
  });
  it('uses the current database role, and rejects a deleted user', async () => {
    const reg = await request(app).post('/api/auth/register').send(account);
    const users = mongoose.connection.db!.collection('users');
    await users.updateOne(
      { email: account.email },
      { $set: { role: 'admin' } },
    );
    const me = await request(app)
      .get('/api/auth/me')
      .auth(reg.body.token, { type: 'bearer' });
    expect(me.body.user.role).toBe('admin');
    await users.deleteMany({});
    expect(
      (
        await request(app)
          .get('/api/auth/me')
          .auth(reg.body.token, { type: 'bearer' })
      ).status,
    ).toBe(401);
  });
});
