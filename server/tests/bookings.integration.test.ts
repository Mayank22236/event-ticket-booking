import {
  beforeAll,
  beforeEach,
  afterAll,
  afterEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { app } from '../src/app.js';
import { Booking } from '../src/models/Booking.js';
import { Event } from '../src/models/Event.js';
import { User } from '../src/models/User.js';
let mongo: MongoMemoryReplSet | undefined;
let token: string;
let other: string;
let admin: string;
let eventId: string;
const auth = (req: request.Test, t = token) => req.auth(t, { type: 'bearer' });
const book = (tickets: unknown = 2) =>
  auth(request(app).post(`/api/events/${eventId}/book`)).send({ tickets });
const cancel = (id: string, t = token) =>
  auth(request(app).post(`/api/bookings/${id}/cancel`), t);
beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET =
    'integration-secret-longer-than-thirty-two-characters';
  if (!process.env.TEST_MONGODB_URI)
    mongo = await MongoMemoryReplSet.create({
      binary: { version: '7.0.24' },
      replSet: { count: 1, storageEngine: 'wiredTiger' },
    });
  await mongoose.connect(process.env.TEST_MONGODB_URI ?? mongo!.getUri(), {
    dbName: 'ticket_bookings_test',
  });
  await User.deleteMany({});
  await Promise.all([User.init(), Event.init(), Booking.init()]);
  async function register(name: string) {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name,
        email: name + '@example.test',
        password: 'StrongPass123!',
      });
    expect(res.status).toBe(201);
    return res.body.token;
  }
  token = await register('owner');
  other = await register('other');
  admin = await register('admin');
  await User.updateOne(
    { email: 'admin@example.test' },
    { $set: { role: 'admin' } },
  );
});
beforeEach(async () => {
  await Booking.deleteMany({});
  await Event.deleteMany({});
  const event = await Event.create({
    eventCode: 'BOOK001',
    name: 'Booking Test',
    venue: 'Indore',
    category: 'concert',
    dateTime: new Date(Date.now() + 86400000),
    ticketPrice: 19.99,
    seatsAvailable: 5,
  });
  eventId = event.id;
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});
describe('Real replica-set booking and cancellation', () => {
  it('books and persists price, user, event, timestamp and seats', async () => {
    const res = await book();
    expect(res.status).toBe(201);
    expect(res.body.booking).toMatchObject({
      tickets: 2,
      unitPrice: 19.99,
      totalPrice: 39.98,
      status: 'confirmed',
      event: eventId,
    });
    expect(res.body.booking.user).toBeTruthy();
    expect(res.body.booking.bookedAt).toBeTruthy();
    expect((await Event.findById(eventId))!.seatsAvailable).toBe(3);
    expect(await Booking.countDocuments()).toBe(1);
  });
  it.each([0, -1, 1.5, '2', null])(
    'rejects invalid tickets %j without mutation',
    async (tickets) => {
      expect((await book(tickets)).status).toBe(400);
      expect((await Event.findById(eventId))!.seatsAvailable).toBe(5);
      expect(await Booking.countDocuments()).toBe(0);
    },
  );
  it('rejects insufficient seats and started events', async () => {
    expect((await book(6)).status).toBe(409);
    await Event.updateOne(
      { _id: eventId },
      { $set: { dateTime: new Date(0) } },
    );
    expect((await book(1)).status).toBe(400);
    expect((await Event.findById(eventId))!.seatsAvailable).toBe(5);
  });
  it('protects all booking endpoints', async () => {
    expect(
      (
        await request(app)
          .post(`/api/events/${eventId}/book`)
          .send({ tickets: 1 })
      ).status,
    ).toBe(401);
    expect((await request(app).get('/api/bookings/me')).status).toBe(401);
    expect(
      (
        await request(app).post(
          `/api/bookings/${new mongoose.Types.ObjectId()}/cancel`,
        )
      ).status,
    ).toBe(401);
  });
  it('returns only the current users bookings and keeps totals after a price change', async () => {
    await book();
    await Event.updateOne({ _id: eventId }, { $set: { ticketPrice: 999 } });
    const mine = await auth(request(app).get('/api/bookings/me'));
    const theirs = await auth(request(app).get('/api/bookings/me'), other);
    expect(mine.body.bookings).toHaveLength(1);
    expect(mine.body.bookings[0].totalPrice).toBe(39.98);
    expect(mine.body.bookings[0].event.name).toBe('Booking Test');
    expect(theirs.body.bookings).toEqual([]);
  });
  it('cancels, restores seats and prevents a second cancellation', async () => {
    const res = await book();
    const id = res.body.booking._id;
    expect((await cancel(id)).status).toBe(200);
    expect((await cancel(id)).status).toBe(409);
    expect((await Event.findById(eventId))!.seatsAvailable).toBe(5);
    expect((await Booking.findById(id))!.status).toBe('cancelled');
  });
  it('forbids cancellation by other users and admins', async () => {
    const res = await book();
    const id = res.body.booking._id;
    expect((await cancel(id, other)).status).toBe(403);
    expect((await cancel(id, admin)).status).toBe(403);
    expect((await Event.findById(eventId))!.seatsAvailable).toBe(3);
  });
  it('rejects late cancellation and rolls back status', async () => {
    const res = await book();
    const id = res.body.booking._id;
    await Event.updateOne(
      { _id: eventId },
      { $set: { dateTime: new Date(0) } },
    );
    expect((await cancel(id)).status).toBe(400);
    expect((await Booking.findById(id))!.status).toBe('confirmed');
    expect((await Event.findById(eventId))!.seatsAvailable).toBe(3);
  });
  it('does not oversell when two buyers race for the last seats', async () => {
    await Event.updateOne({ _id: eventId }, { $set: { seatsAvailable: 2 } });
    const responses = await Promise.all([book(2), book(2)]);
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await Event.findById(eventId))!.seatsAvailable).toBe(0);
    expect(await Booking.countDocuments()).toBe(1);
  });
  it('restores seats once when cancellation requests race', async () => {
    const res = await book();
    const id = res.body.booking._id;
    const responses = await Promise.all([cancel(id), cancel(id)]);
    expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await Event.findById(eventId))!.seatsAvailable).toBe(5);
  });
  it('rolls back the seat deduction when storing the booking fails', async () => {
    vi.spyOn(Booking, 'create').mockRejectedValueOnce(
      new Error('Simulated persistence failure'),
    );
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await book()).status).toBe(500);
    expect((await Event.findById(eventId))!.seatsAvailable).toBe(5);
    expect(await Booking.countDocuments()).toBe(0);
    log.mockRestore();
  });
  it('preserves capacity across concurrent add-seats and booking', async () => {
    const responses = await Promise.all([
      book(2),
      auth(request(app).post(`/api/events/${eventId}/add-seats`), admin).send({
        seats: 10,
      }),
    ]);
    expect(responses.map((r) => r.status).sort()).toEqual([200, 201]);
    expect((await Event.findById(eventId))!.seatsAvailable).toBe(13);
  });
  it('protects events with cancelled booking history from deletion', async () => {
    const res = await book();
    await cancel(res.body.booking._id);
    expect(
      (await auth(request(app).delete(`/api/events/${eventId}`), admin)).status,
    ).toBe(409);
  });
  it('cannot create orphaned bookings when deletion and booking race', async () => {
    const [booked, deleted] = await Promise.all([
      book(1),
      auth(request(app).delete(`/api/events/${eventId}`), admin),
    ]);
    if (booked.status === 201) {
      expect(deleted.status).toBe(409);
      expect(await Event.exists({ _id: eventId })).toBeTruthy();
    } else {
      expect(booked.status).toBe(404);
      expect(deleted.status).toBe(204);
      expect(await Booking.countDocuments()).toBe(0);
    }
  });
  it('reserves capacity for cancellations when an admin adds seats', async () => {
    await Event.updateOne(
      { _id: eventId },
      { $set: { seatsAvailable: 10000000 } },
    );
    const res = await book(2);
    expect(
      (
        await auth(
          request(app).post(`/api/events/${eventId}/add-seats`),
          admin,
        ).send({ seats: 1 })
      ).status,
    ).toBe(400);
    expect((await cancel(res.body.booking._id)).status).toBe(200);
    expect((await Event.findById(eventId))!.seatsAvailable).toBe(10000000);
  });
});
