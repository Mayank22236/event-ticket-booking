import { beforeAll, afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { app } from '../src/app.js';
let mongo: MongoMemoryReplSet;
let admin: string;
let user: string;
const future = () => new Date(Date.now() + 86400000 * 10).toISOString();
const event = () => ({
  eventCode: 'MUSIC001',
  name: 'Live Music Night',
  venue: 'Indore Arena',
  category: 'concert',
  dateTime: future(),
  ticketPrice: 500,
  seatsAvailable: 100,
});
const add = (data = event()) =>
  request(app).post('/api/events').auth(admin, { type: 'bearer' }).send(data);
beforeAll(async () => {
  process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters-long';
  process.env.NODE_ENV = 'test';
  if (!process.env.TEST_MONGODB_URI)
    mongo = await MongoMemoryReplSet.create({
      binary: { version: '7.0.24' },
      replSet: { count: 1, storageEngine: 'wiredTiger' },
    });
  await mongoose.connect(process.env.TEST_MONGODB_URI ?? mongo.getUri(), {
    dbName: 'ticket_events_test',
  });
  await mongoose.connection.db!.collection('users').deleteMany({});
  const a = await request(app)
    .post('/api/auth/register')
    .send({
      name: 'Admin',
      email: 'admin@example.test',
      password: 'StrongPass123!',
    });
  admin = a.body.token;
  await mongoose.connection
    .db!.collection('users')
    .updateOne({ email: 'admin@example.test' }, { $set: { role: 'admin' } });
  const u = await request(app)
    .post('/api/auth/register')
    .send({
      name: 'User',
      email: 'user@example.test',
      password: 'StrongPass123!',
    });
  user = u.body.token;
});
beforeEach(async () => {
  await mongoose.connection.db!.collection('events').deleteMany({});
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});
describe('Events and admin permissions', () => {
  it('protects event listing and searching', async () => {
    expect((await request(app).get('/api/events')).status).toBe(401);
    expect((await request(app).get('/api/events/search')).status).toBe(401);
  });
  it('allows an admin to create an event', async () => {
    const res = await add();
    expect(res.status).toBe(201);
    expect(res.body.event).toMatchObject({
      eventCode: 'MUSIC001',
      seatsAvailable: 100,
      ticketPrice: 500,
    });
    expect(res.body.event._id).toEqual(expect.any(String));
  });
  it('blocks a normal user from all write endpoints', async () => {
    const created = await add();
    const id = created.body.event._id;
    expect(
      (
        await request(app)
          .post('/api/events')
          .auth(user, { type: 'bearer' })
          .send(event())
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .put(`/api/events/${id}`)
          .auth(user, { type: 'bearer' })
          .send({ name: 'Changed' })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .delete(`/api/events/${id}`)
          .auth(user, { type: 'bearer' })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .post(`/api/events/${id}/add-seats`)
          .auth(user, { type: 'bearer' })
          .send({ seats: 1 })
      ).status,
    ).toBe(403);
  });
  it('rejects duplicate event codes including different casing', async () => {
    await add();
    const res = await add({ ...event(), eventCode: ' music001 ' });
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/event code/i);
    expect(
      await mongoose.connection.db!.collection('events').countDocuments(),
    ).toBe(1);
  });
  it('enforces uniqueness on concurrent creation', async () => {
    const results = await Promise.all([add(), add()]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  });
  it('rejects a duplicate code on update but allows its own code', async () => {
    await add();
    const second = await add({ ...event(), eventCode: 'SECOND' });
    const id = second.body.event._id;
    expect(
      (
        await request(app)
          .put(`/api/events/${id}`)
          .auth(admin, { type: 'bearer' })
          .send({ eventCode: 'MUSIC001' })
      ).status,
    ).toBe(409);
    expect(
      (
        await request(app)
          .put(`/api/events/${id}`)
          .auth(admin, { type: 'bearer' })
          .send({ eventCode: 'SECOND', name: 'Updated' })
      ).status,
    ).toBe(200);
  });
  it.each([
    { ticketPrice: -1 },
    { ticketPrice: 10.001 },
    { seatsAvailable: -1 },
    { seatsAvailable: 1.5 },
    { name: '' },
    { dateTime: 'tomorrow' },
    { category: 'invalid' },
    { eventCode: '' },
  ])('rejects invalid event %j', async (patch) => {
    const res = await add({ ...event(), ...patch } as ReturnType<typeof event>);
    expect(res.status).toBe(400);
  });
  it('lists only upcoming events for users and all events in admin view', async () => {
    await add();
    await add({
      ...event(),
      eventCode: 'PAST',
      dateTime: '2020-01-01T00:00:00.000Z',
    });
    const res = await request(app)
      .get('/api/events')
      .auth(user, { type: 'bearer' });
    expect(res.status).toBe(200);
    expect(res.body.events).toHaveLength(1);
    expect(
      (
        await request(app)
          .get('/api/events?includePast=true')
          .auth(user, { type: 'bearer' })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .get('/api/events?includePast=true')
          .auth(admin, { type: 'bearer' })
      ).body.events,
    ).toHaveLength(2);
  });
  it('combines name, venue, category, date and price filters', async () => {
    await add();
    await add({
      ...event(),
      eventCode: 'OTHER',
      name: 'Tech Summit',
      category: 'conference',
      ticketPrice: 1000,
    });
    const res = await request(app)
      .get('/api/events/search')
      .query({
        name: 'music',
        venue: 'indore',
        category: 'concert',
        dateFrom: new Date().toISOString(),
        dateTo: new Date(Date.now() + 86400000 * 20).toISOString(),
        minPrice: 400,
        maxPrice: 600,
      })
      .auth(user, { type: 'bearer' });
    expect(res.status).toBe(200);
    expect(res.body.events).toHaveLength(1);
    expect(res.body.events[0].eventCode).toBe('MUSIC001');
  });
  it('treats search text literally rather than as a regex', async () => {
    await add();
    const res = await request(app)
      .get('/api/events/search?name=.*')
      .auth(user, { type: 'bearer' });
    expect(res.status).toBe(200);
    expect(res.body.events).toEqual([]);
  });
  it.each([
    'minPrice=500&maxPrice=100',
    'dateFrom=2030-01-02&dateTo=2030-01-01',
    'minPrice=abc',
    'category=invalid',
    'dateFrom=bad',
    'name[x]=test',
  ])('rejects invalid filters %s', async (query) => {
    expect(
      (
        await request(app)
          .get(`/api/events/search?${query}`)
          .auth(user, { type: 'bearer' })
      ).status,
    ).toBe(400);
  });
  it('adds seats atomically and rejects invalid quantities without mutation', async () => {
    const created = await add();
    const id = created.body.event._id;
    const result = await Promise.all(
      [10, 20].map((seats) =>
        request(app)
          .post(`/api/events/${id}/add-seats`)
          .auth(admin, { type: 'bearer' })
          .send({ seats }),
      ),
    );
    expect(result.every((r) => r.status === 200)).toBe(true);
    for (const seats of [0, -1, 1.5, '2'])
      expect(
        (
          await request(app)
            .post(`/api/events/${id}/add-seats`)
            .auth(admin, { type: 'bearer' })
            .send({ seats })
        ).status,
      ).toBe(400);
    const saved = await mongoose.connection
      .db!.collection('events')
      .findOne({ eventCode: 'MUSIC001' });
    expect(saved!.seatsAvailable).toBe(130);
  });
  it('does not allow seats to be overwritten through event editing', async () => {
    const created = await add();
    const res = await request(app)
      .put(`/api/events/${created.body.event._id}`)
      .auth(admin, { type: 'bearer' })
      .send({ seatsAvailable: 1 });
    expect(res.status).toBe(400);
  });
  it('deletes events and reports missing or malformed IDs', async () => {
    const created = await add();
    const id = created.body.event._id;
    expect(
      (
        await request(app)
          .delete(`/api/events/${id}`)
          .auth(admin, { type: 'bearer' })
      ).status,
    ).toBe(204);
    expect(
      (
        await request(app)
          .delete(`/api/events/${id}`)
          .auth(admin, { type: 'bearer' })
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .put('/api/events/bad-id')
          .auth(admin, { type: 'bearer' })
          .send({ name: 'Test' })
      ).status,
    ).toBe(400);
  });
});
