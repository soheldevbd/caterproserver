import mongoose, { Schema } from 'mongoose';
const schema = new Schema(
  {
    customer: { type: String, ref: 'User', required: true, index: true },
    manager: { type: String, ref: 'User', required: true, index: true },
    package: {
      type: Schema.Types.ObjectId,
      ref: 'CateringPackage',
      required: true,
    },
    packageSnapshot: {
      name: String,
      image: String,
      pricePerPerson: Number,
      menuItems: [Schema.Types.Mixed],
    },
    eventType: { type: String, required: true },
    eventDate: { type: Date, required: true, index: true },
    location: { type: String, required: true },
    guestCount: { type: Number, min: 1, required: true },
    specialRequirements: String,
    unitPrice: { type: Number, required: true },
    totalAmount: { type: Number, required: true },
    status: {
      type: String,
      enum: [
        'Pending',
        'Confirmed',
        'Rejected',
        'Preparation',
        'In Progress',
        'Completed',
        'Cancelled',
      ],
      default: 'Pending',
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: ['Unpaid', 'Pending', 'Paid', 'Failed', 'Refunded'],
      default: 'Unpaid',
      index: true,
    },
    completedAt: Date,
  },
  { timestamps: true },
);
schema.index({ manager: 1, eventDate: 1, status: 1 });
export const Booking =
  mongoose.models.Booking || mongoose.model('Booking', schema);
