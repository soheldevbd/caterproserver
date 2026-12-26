import { Router } from 'express';
import { Booking } from '../models/Booking.js';
import { CateringPackage } from '../models/Package.js';
import { Transaction } from '../models/Transaction.js';
import { User } from '../models/User.js';
import {
  authenticate,
  allow,
  AuthRequest,
} from '../middleware/authenticate.js';
import { asyncHandler } from '../utils/http.js';
const r = Router();
r.use(authenticate);
r.get(
  '/',
  allow('admin', 'manager', 'customer'),
  asyncHandler(async (req: AuthRequest, res) => {
    const f =
      req.user.role === 'admin'
        ? {}
        : req.user.role === 'manager'
          ? { manager: req.user._id }
          : { customer: req.user._id };
    const [
      totalBookings,
      statuses,
      paid,
      awaiting,
      popular,
      monthly,
      customers,
      managers,
      packages,
    ] = await Promise.all([
      Booking.countDocuments(f),
      Booking.aggregate([
        { $match: f },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Transaction.aggregate([
        { $match: { ...f, status: 'Paid' } },
        {
          $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } },
        },
      ]),
      Booking.countDocuments({
        ...f,
        status: 'Completed',
        paymentStatus: { $ne: 'Paid' },
      }),
      Booking.aggregate([
        { $match: f },
        { $group: { _id: '$packageSnapshot.name', bookings: { $sum: 1 } } },
        { $sort: { bookings: -1 } },
        { $limit: 5 },
      ]),
      Transaction.aggregate([
        { $match: { ...f, status: 'Paid' } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
            revenue: { $sum: '$amount' },
          },
        },
        { $sort: { _id: 1 } },
        { $limit: 12 },
      ]),
      req.user.role === 'admin' ? User.countDocuments({ role: 'customer' }) : 0,
      req.user.role === 'admin' ? User.countDocuments({ role: 'manager' }) : 0,
      req.user.role === 'admin'
        ? CateringPackage.countDocuments()
        : req.user.role === 'manager'
          ? CateringPackage.countDocuments({ manager: req.user._id })
          : 0,
    ]);
    res.json({
      totalBookings,
      statuses,
      paid: paid[0] || { total: 0, count: 0 },
      awaiting,
      popular,
      monthly,
      customers,
      managers,
      packages,
    });
  }),
);
export default r;
