import { z } from 'zod';
import { MAX_SEATS } from './models/Event.js';
const money = z
  .number()
  .finite()
  .min(0)
  .max(10000000)
  .refine(
    (n) => Math.abs(n * 100 - Math.round(n * 100)) < 0.000001,
    'Use at most two decimal places',
  );
export const eventInput = z
  .object({
    eventCode: z
      .string()
      .trim()
      .toUpperCase()
      .min(1)
      .max(40)
      .regex(/^[A-Z0-9_-]+$/, 'Use letters, numbers, underscores or hyphens'),
    name: z.string().trim().min(1).max(120),
    venue: z.string().trim().min(1).max(200),
    category: z.enum(['concert', 'conference', 'sports', 'theatre']),
    dateTime: z.iso.datetime({ offset: true }).transform((s) => new Date(s)),
    ticketPrice: money,
    seatsAvailable: z.number().int().min(0).max(MAX_SEATS),
  })
  .strict();
export const eventUpdate = eventInput
  .omit({ seatsAvailable: true })
  .partial()
  .refine(
    (o) => Object.keys(o).length > 0,
    'Provide at least one editable field',
  );
export const seatsInput = z
  .object({ seats: z.number().int().min(1).max(MAX_SEATS) })
  .strict();
const queryDate = z.union([z.iso.datetime({ offset: true }), z.iso.date()]);
const queryMoney = z
  .string()
  .regex(/^\d+(\.\d{1,2})?$/)
  .transform(Number)
  .pipe(money)
  .optional();
export const searchInput = z
  .object({
    name: z.string().trim().max(120).optional(),
    venue: z.string().trim().max(200).optional(),
    category: z.enum(['concert', 'conference', 'sports', 'theatre']).optional(),
    dateFrom: queryDate.optional(),
    dateTo: queryDate.optional(),
    minPrice: queryMoney,
    maxPrice: queryMoney,
    includePast: z.enum(['true', 'false']).optional(),
  })
  .strict()
  .refine(
    (q) =>
      q.minPrice === undefined ||
      q.maxPrice === undefined ||
      q.minPrice <= q.maxPrice,
    'Minimum price must not exceed maximum price',
  )
  .refine(
    (q) =>
      !q.dateFrom || !q.dateTo || new Date(q.dateFrom) <= new Date(q.dateTo),
    'Start date must not follow end date',
  );
