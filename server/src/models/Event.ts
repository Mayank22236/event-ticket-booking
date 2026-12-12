import { Schema, model } from 'mongoose';
export const MAX_SEATS = 10000000;
const eventSchema = new Schema(
  {
    eventCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    name: { type: String, required: true, trim: true },
    venue: { type: String, required: true, trim: true },
    category: {
      type: String,
      required: true,
      enum: ['concert', 'conference', 'sports', 'theatre'],
    },
    dateTime: { type: Date, required: true, index: true },
    ticketPrice: { type: Number, required: true, min: 0 },
    // Optional on Phase 1 documents; $inc and $ifNull preserve existing data.
    reservedSeats: { type: Number, default: 0, min: 0 },
    bookingCount: { type: Number, default: 0, min: 0 },
    seatsAvailable: { type: Number, required: true, min: 0, max: MAX_SEATS },
  },
  { timestamps: true },
);
export const Event = model('Event', eventSchema);
