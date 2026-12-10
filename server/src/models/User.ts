import { Schema, model } from 'mongoose';
const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
      required: true,
    },
  },
  { timestamps: true },
);
export const User = model('User', userSchema);
export type PublicUser = {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
};
export function publicUser(user: {
  _id: { toString(): string };
  name: string;
  email: string;
  role: string;
}): PublicUser {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role as PublicUser['role'],
  };
}
