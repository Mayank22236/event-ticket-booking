import 'dotenv/config';
import mongoose from 'mongoose';
import { app } from './app.js';
import { jwtSecret } from './auth.js';
import { Booking } from './models/Booking.js';
import { Event } from './models/Event.js';
import { User } from './models/User.js';
async function main() {
  jwtSecret();
  if (!process.env.MONGODB_URI)
    throw new Error(
      'MONGODB_URI is required. Copy server/.env.example to server/.env',
    );
  await mongoose.connect(process.env.MONGODB_URI);
  await Promise.all([User.init(), Event.init(), Booking.init()]);
  const port = Number(process.env.PORT ?? 5003);
  const server = app.listen(port, () =>
    console.log(`API listening on http://localhost:${port}`),
  );
  const shutdown = () => {
    server.close(() => {
      void mongoose.disconnect().then(() => process.exit(0));
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
