import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
  },
  { timestamps: true }
);

export const User = mongoose.model('User', userSchema);

/** Safe projection of a user for API responses (never leaks the password hash). */
export function publicUser(user) {
  return { id: String(user._id), username: user.username, role: user.role };
}
