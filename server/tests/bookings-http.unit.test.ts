import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
const users = vi.hoisted(() => ({ findById: vi.fn() }));
const service = vi.hoisted(() => ({
  bookTickets: vi.fn(),
  cancelBooking: vi.fn(),
}));
const bookingRepo = vi.hoisted(() => ({ find: vi.fn() }));
vi.mock('../src/models/User.js', () => ({
  User: users,
  publicUser: (u: any) => u,
}));
vi.mock('../src/services/bookings.js', () => service);
vi.mock('../src/models/Booking.js', () => ({ Booking: bookingRepo }));
import { app } from '../src/app.js';
const userId = '507f1f77bcf86cd799439011';
const secret = 'test-secret-that-is-at-least-32-characters-long';
const token = jwt.sign({ userId }, secret);
beforeEach(() => {
  vi.resetAllMocks();
  process.env.JWT_SECRET = secret;
  process.env.NODE_ENV = 'test';
  users.findById.mockResolvedValue({ id: userId, role: 'user' });
});
describe('Booking endpoint wiring and ownership', () => {
  it.each([
    ['post', '/api/events/event-id/book'],
    ['get', '/api/bookings/me'],
    ['post', '/api/bookings/booking-id/cancel'],
  ])('protects %s %s', async (method, path) => {
    const req =
      method === 'get' ? request(app).get(path) : request(app).post(path);
    expect((await req).status).toBe(401);
    expect(service.bookTickets).not.toHaveBeenCalled();
    expect(service.cancelBooking).not.toHaveBeenCalled();
  });
  it('passes authenticated identity to the booking service and returns 201', async () => {
    service.bookTickets.mockResolvedValue({
      booking: { tickets: 2, totalPrice: 100 },
      event: {},
    });
    const res = await request(app)
      .post('/api/events/event-id/book')
      .auth(token, { type: 'bearer' })
      .send({ tickets: 2 });
    expect(res.status).toBe(201);
    expect(service.bookTickets).toHaveBeenCalledWith(userId, 'event-id', {
      tickets: 2,
    });
  });
  it('passes authenticated identity to cancellation', async () => {
    service.cancelBooking.mockResolvedValue({
      booking: { status: 'cancelled' },
      event: {},
    });
    const res = await request(app)
      .post('/api/bookings/booking-id/cancel')
      .auth(token, { type: 'bearer' });
    expect(res.status).toBe(200);
    expect(service.cancelBooking).toHaveBeenCalledWith(userId, 'booking-id');
  });
  it('scopes My Bookings to the token user and ignores another user in the query', async () => {
    const populate = vi.fn().mockResolvedValue([{ _id: 'owned-booking' }]);
    const sort = vi.fn().mockReturnValue({ populate });
    bookingRepo.find.mockReturnValue({ sort });
    const res = await request(app)
      .get('/api/bookings/me?user=someone-else')
      .auth(token, { type: 'bearer' });
    expect(res.status).toBe(200);
    expect(res.body.bookings).toEqual([{ _id: 'owned-booking' }]);
    expect(bookingRepo.find).toHaveBeenCalledWith({ user: userId });
    expect(sort).toHaveBeenCalledWith({ bookedAt: -1, _id: -1 });
  });
});
