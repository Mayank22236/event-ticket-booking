export type User = {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
};
export const categories = [
  'concert',
  'conference',
  'sports',
  'theatre',
] as const;
export type Category = (typeof categories)[number];
export type Event = {
  _id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: Category;
  dateTime: string;
  ticketPrice: number;
  seatsAvailable: number;
};
export type EventInput = Omit<Event, '_id'>;

export type Booking = {
  _id: string;
  user: string;
  event: Event | null;
  tickets: number;
  unitPrice: number;
  totalPrice: number;
  bookedAt: string;
  status: 'confirmed' | 'cancelled';
  cancelledAt?: string;
};
