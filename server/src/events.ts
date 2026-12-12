import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { authenticate, adminOnly } from './auth.js';
import { HttpError } from './errors.js';
import { Event, MAX_SEATS } from './models/Event.js';
import { bookTickets } from './services/bookings.js';
import { Booking } from './models/Booking.js';
import {
  eventInput,
  eventUpdate,
  seatsInput,
  searchInput,
} from './event-validation.js';
export const eventRouter = Router();
eventRouter.use(authenticate);
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function objectId(id: unknown) {
  if (typeof id !== 'string' || !isValidObjectId(id))
    throw new HttpError(400, 'Invalid event ID');
  return id;
}
eventRouter.get(['/', '/search'], async (req, res) => {
  const q = searchInput.parse(req.query);
  if (q.includePast === 'true' && req.user!.role !== 'admin')
    throw new HttpError(403, 'Admin access required');
  const filter: Record<string, unknown> = {};
  const date: Record<string, Date> = {};
  if (q.includePast !== 'true') date.$gt = new Date();
  if (q.dateFrom) date.$gte = new Date(q.dateFrom);
  if (q.dateTo)
    date.$lte = new Date(
      q.dateTo.length === 10 ? q.dateTo + 'T23:59:59.999Z' : q.dateTo,
    );
  if (Object.keys(date).length) filter.dateTime = date;
  if (q.name) filter.name = { $regex: escapeRegex(q.name), $options: 'i' };
  if (q.venue) filter.venue = { $regex: escapeRegex(q.venue), $options: 'i' };
  if (q.category) filter.category = q.category;
  if (q.minPrice !== undefined || q.maxPrice !== undefined)
    filter.ticketPrice = {
      ...(q.minPrice !== undefined && { $gte: q.minPrice }),
      ...(q.maxPrice !== undefined && { $lte: q.maxPrice }),
    };
  const events = await Event.find(filter).sort({ dateTime: 1, _id: 1 });
  res.json({ events });
});
eventRouter.post('/:id/book', async (req, res) => {
  res
    .status(201)
    .json(await bookTickets(req.user!.id, req.params.id, req.body));
});
eventRouter.post('/', adminOnly, async (req, res) => {
  const input = eventInput.parse(req.body);
  await Event.init();
  const event = await Event.create(input);
  res.status(201).json({ event });
});
eventRouter.put('/:id', adminOnly, async (req, res) => {
  const id = objectId(req.params.id);
  const input = eventUpdate.parse(req.body);
  const event = await Event.findByIdAndUpdate(
    id,
    { $set: input },
    { returnDocument: 'after', runValidators: true },
  );
  if (!event) throw new HttpError(404, 'Event not found');
  res.json({ event });
});
eventRouter.post('/:id/add-seats', adminOnly, async (req, res) => {
  const id = objectId(req.params.id);
  const { seats } = seatsInput.parse(req.body);
  // Conditional $inc prevents lost updates and enforces the capacity bound atomically.
  const event = await Event.findOneAndUpdate(
    {
      _id: id,
      $expr: {
        $lte: [
          { $add: ['$seatsAvailable', { $ifNull: ['$reservedSeats', 0] }] },
          MAX_SEATS - seats,
        ],
      },
    },
    { $inc: { seatsAvailable: seats } },
    { returnDocument: 'after' },
  );
  if (!event) {
    if (!(await Event.exists({ _id: id })))
      throw new HttpError(404, 'Event not found');
    throw new HttpError(
      400,
      `Total capacity including reserved seats cannot exceed ${MAX_SEATS}`,
    );
  }
  res.json({ event });
});
eventRouter.delete('/:id', adminOnly, async (req, res) => {
  const id = objectId(req.params.id);
  if (await Booking.exists({ event: id }))
    throw new HttpError(409, 'Events with booking history cannot be deleted');
  // The same event document is written by booking transactions. If a booking
  // commits first this predicate fails; if deletion wins, booking cannot commit.
  const event = await Event.findOneAndDelete({
    _id: id,
    $or: [{ bookingCount: 0 }, { bookingCount: { $exists: false } }],
  });
  if (!event) {
    if (await Event.exists({ _id: id }))
      throw new HttpError(409, 'Events with booking history cannot be deleted');
    throw new HttpError(404, 'Event not found');
  }
  res.status(204).send();
});
