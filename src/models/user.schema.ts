import mongoose, { Schema, Document } from 'mongoose';

export interface UserDoc extends Document {
  email: string;
  passwordHash: string;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<UserDoc>({
  email: { type: String, required: true, unique: true, lowercase: true, index: true },
  passwordHash: { type: String, required: true },
}, { timestamps: true });

const User = mongoose.model<UserDoc>('User', userSchema);
export default User;
