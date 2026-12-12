import { beforeEach, describe, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
const events = vi.hoisted(() => ({
  findOneAndUpdate: vi.fn(),
  findById: vi.fn(),
}));
const bookings = vi.hoisted(() => ({
  create: vi.fn(),
  findById: vi.fn(),
  findOneAndUpdate: vi.fn(),
}));
vi.mock('../src/models/Event.js', () => ({
  Event: events,
  MAX_SEATS: 10000000,
}));
vi.mock('../src/models/Booking.js', () => ({ Booking: bookings }));
import { bookTickets, cancelBooking } from '../src/services/bookings.js';
const uid = '507f1f77bcf86cd799439011';
const eid = '507f1f77bcf86cd799439012';
const bid = '507f1f77bcf86cd799439013';
const session = { marker: 'transaction-session' };
const event = () => ({
  _id: eid,
  ticketPrice: 19.99,
  seatsAvailable: 8,
  dateTime: new Date(Date.now() + 86400000),
});
const booking = () => ({
  _id: bid,
  user: new mongoose.Types.ObjectId(uid),
  event: new mongoose.Types.ObjectId(eid),
  tickets: 2,
  totalPrice: 39.98,
  status: 'confirmed',
});
beforeEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
  vi.spyOn(mongoose.connection, 'transaction').mockImplementation(
    async (fn: any) => fn(session),
  );
  events.findOneAndUpdate.mockResolvedValue(event());
  events.findById.mockReturnValue({
    session: vi.fn().mockResolvedValue(event()),
  });
  bookings.create.mockImplementation(async (docs) =>
    docs.map((d: any) => ({ _id: bid, ...d })),
  );
  bookings.findById.mockReturnValue({
    session: vi.fn().mockResolvedValue(booking()),
  });
  bookings.findOneAndUpdate.mockResolvedValue({
    ...booking(),
    status: 'cancelled',
  });
});
describe('Booking service transaction behaviour (mocked persistence)', () => {
  it('reserves seats and saves immutable price using the same transaction', async () => {
    const result = await bookTickets(uid, eid, { tickets: 2 });
    expect(result.booking).toMatchObject({
      user: uid,
      event: eid,
      tickets: 2,
      unitPrice: 19.99,
      totalPrice: 39.98,
      status: 'confirmed',
    });
    expect(events.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        _id: eid,
        seatsAvailable: { $gte: 2 },
        dateTime: { $gt: expect.any(Date) },
      }),
      { $inc: { seatsAvailable: -2, reservedSeats: 2, bookingCount: 1 } },
      { session, returnDocument: 'after' },
    );
    expect(bookings.create.mock.calls[0][1]).toEqual({ session });
  });
  it.each([0, -1, 1.5, '2', null, undefined, 10000001])(
    'rejects invalid ticket counts %j before persistence',
    async (tickets) => {
      await expect(bookTickets(uid, eid, { tickets })).rejects.toBeDefined();
      expect(events.findOneAndUpdate).not.toHaveBeenCalled();
    },
  );
  it('rejects client-supplied prices and user IDs', async () => {
    await expect(
      bookTickets(uid, eid, { tickets: 1, totalPrice: 0, user: 'other' }),
    ).rejects.toBeDefined();
    expect(bookings.create).not.toHaveBeenCalled();
  });
  it('rejects malformed event IDs', async () => {
    await expect(bookTickets(uid, 'bad', { tickets: 1 })).rejects.toMatchObject(
      { status: 400 },
    );
  });
  it('reports insufficient seats without a booking', async () => {
    events.findOneAndUpdate.mockResolvedValue(null);
    await expect(bookTickets(uid, eid, { tickets: 10 })).rejects.toMatchObject({
      status: 409,
    });
    expect(bookings.create).not.toHaveBeenCalled();
  });
  it('reports a past event', async () => {
    events.findOneAndUpdate.mockResolvedValue(null);
    events.findById.mockReturnValue({
      session: vi.fn().mockResolvedValue({ ...event(), dateTime: new Date(0) }),
    });
    await expect(bookTickets(uid, eid, { tickets: 1 })).rejects.toMatchObject({
      status: 400,
    });
  });
  it('reports a missing event', async () => {
    events.findOneAndUpdate.mockResolvedValue(null);
    events.findById.mockReturnValue({
      session: vi.fn().mockResolvedValue(null),
    });
    await expect(bookTickets(uid, eid, { tickets: 1 })).rejects.toMatchObject({
      status: 404,
    });
  });
  it('propagates booking-save failures out of the transaction for rollback', async () => {
    bookings.create.mockRejectedValue(new Error('Write failed'));
    await expect(bookTickets(uid, eid, { tickets: 2 })).rejects.toThrow(
      'Write failed',
    );
  });
  it('supports free tickets', async () => {
    events.findOneAndUpdate.mockResolvedValue({ ...event(), ticketPrice: 0 });
    expect(
      (await bookTickets(uid, eid, { tickets: 2 })).booking.totalPrice,
    ).toBe(0);
  });
  it('rejects a total that cannot be represented safely in integer paise', async () => {
    events.findOneAndUpdate.mockResolvedValue({
      ...event(),
      ticketPrice: 10000000,
    });
    await expect(
      bookTickets(uid, eid, { tickets: 10000000 }),
    ).rejects.toMatchObject({ status: 400 });
    expect(bookings.create).not.toHaveBeenCalled();
  });
});
describe('Cancellation service transaction behaviour', () => {
  it('cancels only a confirmed owned booking and restores exactly its tickets', async () => {
    const result = await cancelBooking(uid, bid);
    expect(result.booking.status).toBe('cancelled');
    expect(bookings.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: bid, user: uid, status: 'confirmed' },
      { $set: { status: 'cancelled', cancelledAt: expect.any(Date) } },
      { session, returnDocument: 'after' },
    );
    expect(events.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        _id: booking().event,
        dateTime: { $gt: expect.any(Date) },
      }),
      { $inc: { seatsAvailable: 2, reservedSeats: -2 } },
      { session, returnDocument: 'after' },
    );
  });
  it('forbids another user including an admin with a different ID', async () => {
    await expect(cancelBooking(eid, bid)).rejects.toMatchObject({
      status: 403,
    });
    expect(events.findOneAndUpdate).not.toHaveBeenCalled();
  });
  it('rejects an already cancelled booking', async () => {
    bookings.findById.mockReturnValue({
      session: vi.fn().mockResolvedValue({ ...booking(), status: 'cancelled' }),
    });
    await expect(cancelBooking(uid, bid)).rejects.toMatchObject({
      status: 409,
    });
    expect(events.findOneAndUpdate).not.toHaveBeenCalled();
  });
  it('rejects concurrent cancellation if the status no longer matches', async () => {
    bookings.findOneAndUpdate.mockResolvedValue(null);
    await expect(cancelBooking(uid, bid)).rejects.toMatchObject({
      status: 409,
    });
    expect(events.findOneAndUpdate).not.toHaveBeenCalled();
  });
  it('rejects cancellation after start and aborts the transaction', async () => {
    events.findOneAndUpdate.mockResolvedValue(null);
    await expect(cancelBooking(uid, bid)).rejects.toMatchObject({
      status: 400,
    });
  });
  it('reports a missing booking', async () => {
    bookings.findById.mockReturnValue({
      session: vi.fn().mockResolvedValue(null),
    });
    await expect(cancelBooking(uid, bid)).rejects.toMatchObject({
      status: 404,
    });
  });
  it('rejects malformed booking IDs', async () => {
    await expect(cancelBooking(uid, 'bad')).rejects.toMatchObject({
      status: 400,
    });
  });
});
