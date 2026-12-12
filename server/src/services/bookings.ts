import mongoose, { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { Event, MAX_SEATS } from '../models/Event.js';
import { Booking } from '../models/Booking.js';
import { HttpError } from '../errors.js';
const bookingInput = z
  .object({ tickets: z.number().int().min(1).max(MAX_SEATS) })
  .strict();
function validId(value: unknown, label: string): string {
  if (typeof value !== 'string' || !isValidObjectId(value))
    throw new HttpError(400, `Invalid ${label} ID`);
  return value;
}
export async function bookTickets(
  userId: string,
  eventId: unknown,
  input: unknown,
) {
  const id = validId(eventId, 'event');
  const { tickets } = bookingInput.parse(input);
  return mongoose.connection.transaction(async (session) => {
    // Every retry rechecks time and availability. This write also serializes deletion,
    // price edits, cancellation and seat additions against this event.
    const event = await Event.findOneAndUpdate(
      {
        _id: id,
        dateTime: { $gt: new Date() },
        seatsAvailable: { $gte: tickets },
      },
      {
        $inc: {
          seatsAvailable: -tickets,
          reservedSeats: tickets,
          bookingCount: 1,
        },
      },
      { session, returnDocument: 'after' },
    );
    if (!event) {
      const existing = await Event.findById(id).session(session);
      if (!existing) throw new HttpError(404, 'Event not found');
      if (existing.dateTime <= new Date())
        throw new HttpError(400, 'This event has already started');
      throw new HttpError(
        409,
        'Not enough seats available. Refresh and choose fewer tickets.',
      );
    }
    const totalPaise = Math.round(event.ticketPrice * 100) * tickets;
    if (!Number.isSafeInteger(totalPaise))
      throw new HttpError(
        400,
        'Booking total is too large. Choose fewer tickets.',
      );
    const [booking] = await Booking.create(
      [
        {
          user: userId,
          event: id,
          tickets,
          unitPrice: event.ticketPrice,
          totalPrice: totalPaise / 100,
          bookedAt: new Date(),
          status: 'confirmed',
        },
      ],
      { session },
    );
    return { booking, event };
  });
}
export async function cancelBooking(userId: string, bookingId: unknown) {
  const id = validId(bookingId, 'booking');
  return mongoose.connection.transaction(async (session) => {
    const existing = await Booking.findById(id).session(session);
    if (!existing) throw new HttpError(404, 'Booking not found');
    if (existing.user.toString() !== userId)
      throw new HttpError(403, 'You can only cancel your own bookings');
    if (existing.status !== 'confirmed')
      throw new HttpError(409, 'This booking is already cancelled');
    const booking = await Booking.findOneAndUpdate(
      { _id: id, user: userId, status: 'confirmed' },
      { $set: { status: 'cancelled', cancelledAt: new Date() } },
      { session, returnDocument: 'after' },
    );
    if (!booking) throw new HttpError(409, 'This booking is already cancelled');
    const event = await Event.findOneAndUpdate(
      { _id: existing.event, dateTime: { $gt: new Date() } },
      {
        $inc: {
          seatsAvailable: existing.tickets,
          reservedSeats: -existing.tickets,
        },
      },
      { session, returnDocument: 'after' },
    );
    if (!event)
      throw new HttpError(
        400,
        'Cancellation is only available before the event starts',
      );
    return { booking, event };
  });
}
