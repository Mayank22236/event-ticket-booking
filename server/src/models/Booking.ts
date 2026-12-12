import { Schema, model } from 'mongoose';
// Price snapshots remain unchanged when the event price changes.
const bookingSchema = new Schema(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    event: {
      type: Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    tickets: {
      type: Number,
      min: 1,
      required: true,
      validate: Number.isSafeInteger,
    },
    unitPrice: { type: Number, min: 0, required: true },
    totalPrice: { type: Number, min: 0, required: true },
    cancelledAt: { type: Date },
    bookedAt: { type: Date, default: Date.now, required: true },
    status: {
      type: String,
      enum: ['confirmed', 'cancelled'],
      default: 'confirmed',
      required: true,
    },
  },
  { timestamps: true },
);
export const Booking = model('Booking', bookingSchema);
