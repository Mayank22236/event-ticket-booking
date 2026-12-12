import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
const repo = vi.hoisted(() => ({
  init: vi.fn(),
  create: vi.fn(),
  find: vi.fn(),
  findByIdAndUpdate: vi.fn(),
  findOneAndUpdate: vi.fn(),
  exists: vi.fn(),
  findOneAndDelete: vi.fn(),
}));
const users = vi.hoisted(() => ({ findById: vi.fn() }));
const bookings = vi.hoisted(() => ({ exists: vi.fn() }));
vi.mock('../src/models/Event.js', () => ({ Event: repo, MAX_SEATS: 10000000 }));
vi.mock('../src/models/Booking.js', () => ({ Booking: bookings }));
vi.mock('../src/models/User.js', () => ({
  User: users,
  publicUser: (u: any) => u,
}));
import { app } from '../src/app.js';
const secret = 'test-secret-that-is-at-least-32-characters-long';
const id = '507f1f77bcf86cd799439011';
const token = jwt.sign({ userId: id }, secret);
const input = {
  eventCode: 'MUSIC001',
  name: 'Live Music Night',
  venue: 'Indore Arena',
  category: 'concert',
  dateTime: '2030-01-01T12:00:00.000Z',
  ticketPrice: 500,
  seatsAvailable: 100,
};
const saved = { _id: id, ...input };
const post = (body: unknown = input) =>
  request(app)
    .post('/api/events')
    .auth(token, { type: 'bearer' })
    .send(body as object);
beforeEach(() => {
  vi.resetAllMocks();
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = secret;
  users.findById.mockResolvedValue({ id, role: 'admin' });
  repo.init.mockResolvedValue(undefined);
  repo.create.mockResolvedValue(saved);
  repo.find.mockReturnValue({ sort: vi.fn().mockResolvedValue([saved]) });
  repo.findByIdAndUpdate.mockResolvedValue(saved);
  repo.findOneAndUpdate.mockResolvedValue(saved);
  repo.findOneAndDelete.mockResolvedValue(saved);
  bookings.exists.mockResolvedValue(null);
});
describe('Event API behaviour (repository mocked)', () => {
  it('requires authentication to list and search events', async () => {
    for (const path of ['/api/events', '/api/events/search'])
      expect((await request(app).get(path)).status).toBe(401);
  });
  it('allows admin creation and normalizes the event code', async () => {
    const res = await post({ ...input, eventCode: ' music001 ' });
    expect(res.status).toBe(201);
    expect(repo.create).toHaveBeenCalledWith({
      ...input,
      eventCode: 'MUSIC001',
      dateTime: new Date(input.dateTime),
    });
  });
  it('forbids normal users on every event mutation', async () => {
    users.findById.mockResolvedValue({ id, role: 'user' });
    const responses = await Promise.all([
      post(),
      request(app)
        .put(`/api/events/${id}`)
        .auth(token, { type: 'bearer' })
        .send({ name: 'Changed' }),
      request(app).delete(`/api/events/${id}`).auth(token, { type: 'bearer' }),
      request(app)
        .post(`/api/events/${id}/add-seats`)
        .auth(token, { type: 'bearer' })
        .send({ seats: 1 }),
    ]);
    expect(responses.map((r) => r.status)).toEqual([403, 403, 403, 403]);
    expect(repo.create).not.toHaveBeenCalled();
  });
  it.each([
    { ticketPrice: -1 },
    { ticketPrice: 1.001 },
    { seatsAvailable: 1.2 },
    { seatsAvailable: -1 },
    { name: '' },
    { category: 'other' },
    { dateTime: 'tomorrow' },
    { eventCode: 'bad code' },
  ])('rejects invalid event %j', async (patch) => {
    expect((await post({ ...input, ...patch })).status).toBe(400);
    expect(repo.create).not.toHaveBeenCalled();
  });
  it('handles duplicate code errors on create and update', async () => {
    const duplicate = { code: 11000, keyPattern: { eventCode: 1 } };
    repo.create.mockRejectedValue(duplicate);
    repo.findByIdAndUpdate.mockRejectedValue(duplicate);
    const created = await post();
    expect(created.status).toBe(409);
    expect(created.body.message).toMatch(/event code/i);
    expect(
      (
        await request(app)
          .put(`/api/events/${id}`)
          .auth(token, { type: 'bearer' })
          .send({ eventCode: 'DUP' })
      ).status,
    ).toBe(409);
  });
  it('limits public listings to future events', async () => {
    const res = await request(app)
      .get('/api/events')
      .auth(token, { type: 'bearer' });
    expect(res.status).toBe(200);
    expect(repo.find.mock.calls[0][0].dateTime.$gt).toBeInstanceOf(Date);
  });
  it('allows an admin to include past events but forbids a normal user', async () => {
    expect(
      (
        await request(app)
          .get('/api/events?includePast=true')
          .auth(token, { type: 'bearer' })
      ).status,
    ).toBe(200);
    expect(repo.find.mock.calls[0][0].dateTime).toBeUndefined();
    users.findById.mockResolvedValue({ id, role: 'user' });
    expect(
      (
        await request(app)
          .get('/api/events?includePast=true')
          .auth(token, { type: 'bearer' })
      ).status,
    ).toBe(403);
  });
  it('combines all filters and escapes regex metacharacters', async () => {
    const res = await request(app)
      .get('/api/events/search')
      .query({
        name: '.*',
        venue: 'Indore',
        category: 'concert',
        minPrice: 400,
        maxPrice: 600,
        dateFrom: '2030-01-01',
        dateTo: '2030-01-02',
      })
      .auth(token, { type: 'bearer' });
    expect(res.status).toBe(200);
    const filter = repo.find.mock.calls[0][0];
    expect(filter).toMatchObject({
      name: { $regex: '\\.\\*', $options: 'i' },
      venue: { $regex: 'Indore', $options: 'i' },
      category: 'concert',
      ticketPrice: { $gte: 400, $lte: 600 },
    });
    expect(filter.dateTime.$lte.toISOString()).toBe('2030-01-02T23:59:59.999Z');
  });
  it.each([
    'minPrice=500&maxPrice=100',
    'minPrice=abc',
    'dateFrom=bad',
    'dateFrom=2030-01-02&dateTo=2030-01-01',
    'category=other',
    'name[x]=bad',
  ])('rejects bad filters %s', async (query) => {
    expect(
      (
        await request(app)
          .get(`/api/events/search?${query}`)
          .auth(token, { type: 'bearer' })
      ).status,
    ).toBe(400);
    expect(repo.find).not.toHaveBeenCalled();
  });
  it('updates details using an allowlist', async () => {
    expect(
      (
        await request(app)
          .put(`/api/events/${id}`)
          .auth(token, { type: 'bearer' })
          .send({ name: 'Updated' })
      ).status,
    ).toBe(200);
    expect(repo.findByIdAndUpdate).toHaveBeenCalledWith(
      id,
      { $set: { name: 'Updated' } },
      { returnDocument: 'after', runValidators: true },
    );
  });
  it.each([{ seatsAvailable: 1 }, {}, { $set: { name: 'Injected' } }])(
    'rejects unsafe or empty updates %j',
    async (body) => {
      expect(
        (
          await request(app)
            .put(`/api/events/${id}`)
            .auth(token, { type: 'bearer' })
            .send(body)
        ).status,
      ).toBe(400);
      expect(repo.findByIdAndUpdate).not.toHaveBeenCalled();
    },
  );
  it('adds seats with a conditional atomic increment', async () => {
    const res = await request(app)
      .post(`/api/events/${id}/add-seats`)
      .auth(token, { type: 'bearer' })
      .send({ seats: 50 });
    expect(res.status).toBe(200);
    expect(repo.findOneAndUpdate).toHaveBeenCalledWith(
      {
        _id: id,
        $expr: {
          $lte: [
            { $add: ['$seatsAvailable', { $ifNull: ['$reservedSeats', 0] }] },
            9999950,
          ],
        },
      },
      { $inc: { seatsAvailable: 50 } },
      { returnDocument: 'after' },
    );
  });
  it.each([0, -1, 1.2, '2', 10000001])(
    'rejects invalid seat increments %j',
    async (seats) => {
      expect(
        (
          await request(app)
            .post(`/api/events/${id}/add-seats`)
            .auth(token, { type: 'bearer' })
            .send({ seats })
        ).status,
      ).toBe(400);
      expect(repo.findOneAndUpdate).not.toHaveBeenCalled();
    },
  );
  it('reports a seat limit violation and a missing event distinctly', async () => {
    repo.findOneAndUpdate.mockResolvedValue(null);
    repo.exists.mockResolvedValue({ _id: id });
    expect(
      (
        await request(app)
          .post(`/api/events/${id}/add-seats`)
          .auth(token, { type: 'bearer' })
          .send({ seats: 1 })
      ).status,
    ).toBe(400);
    repo.exists.mockResolvedValue(null);
    expect(
      (
        await request(app)
          .post(`/api/events/${id}/add-seats`)
          .auth(token, { type: 'bearer' })
          .send({ seats: 1 })
      ).status,
    ).toBe(404);
  });
  it('returns 404 on updating or deleting a missing event', async () => {
    repo.findByIdAndUpdate.mockResolvedValue(null);
    repo.findOneAndDelete.mockResolvedValue(null);
    expect(
      (
        await request(app)
          .put(`/api/events/${id}`)
          .auth(token, { type: 'bearer' })
          .send({ name: 'Updated' })
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .delete(`/api/events/${id}`)
          .auth(token, { type: 'bearer' })
      ).status,
    ).toBe(404);
  });
  it('rejects malformed IDs', async () => {
    expect(
      (
        await request(app)
          .put('/api/events/bad')
          .auth(token, { type: 'bearer' })
          .send({ name: 'Updated' })
      ).status,
    ).toBe(400);
  });
  it('deletes an event without booking history', async () => {
    expect(
      (
        await request(app)
          .delete(`/api/events/${id}`)
          .auth(token, { type: 'bearer' })
      ).status,
    ).toBe(204);
  });
  it('preserves events with booking history', async () => {
    bookings.exists.mockResolvedValue({ _id: id });
    expect(
      (
        await request(app)
          .delete(`/api/events/${id}`)
          .auth(token, { type: 'bearer' })
      ).status,
    ).toBe(409);
    expect(repo.findOneAndDelete).not.toHaveBeenCalled();
  });
});
