import 'dotenv/config';
import mongoose from 'mongoose';
import { User } from './models/User.js';
async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email || !process.env.MONGODB_URI)
    throw new Error(
      'Usage: npm run admin -w server -- registered@email.com (requires server/.env)',
    );
  await mongoose.connect(process.env.MONGODB_URI);
  const user = await User.findOneAndUpdate(
    { email },
    { $set: { role: 'admin' } },
    { returnDocument: 'after' },
  );
  if (!user)
    throw new Error(
      'Account not found. Register through the application first.',
    );
  console.log(
    `Promoted ${user.email} to admin. Refresh the app to update the navigation.`,
  );
}
main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
