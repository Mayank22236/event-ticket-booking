import { Router } from 'express';
import { authenticate } from './auth.js';
import { Booking } from './models/Booking.js';
import { cancelBooking } from './services/bookings.js';
export const bookingRouter = Router();
bookingRouter.use(authenticate);
bookingRouter.get('/me', async (req, res) => {
  const bookings = await Booking.find({ user: req.user!.id })
    .sort({ bookedAt: -1, _id: -1 })
    .populate(
      'event',
      'eventCode name venue category dateTime ticketPrice seatsAvailable',
    );
  res.json({ bookings });
});
bookingRouter.post('/:id/cancel', async (req, res) => {
  res.json(await cancelBooking(req.user!.id, req.params.id));
});
