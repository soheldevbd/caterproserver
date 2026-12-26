import mongoose, { Schema } from 'mongoose';
const schema = new Schema(
  {
    name: { type: String, required: true, unique: true },
    description: String,
    image: String,
    icon: String,
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);
export const Category =
  mongoose.models.Category || mongoose.model('Category', schema);
