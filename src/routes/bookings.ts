import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { Booking } from '../models/Booking.js';
import { CateringPackage } from '../models/Package.js';
import {
  authenticate,
  allow,
  AuthRequest,
} from '../middleware/authenticate.js';
import { asyncHandler } from '../utils/http.js';
const r = Router();
const create = z.object({
  packageId: z.string(),
  eventType: z.string().min(2),
  eventDate: z.coerce.date(),
  location: z.string().min(5),
  guestCount: z.number().int().positive(),
  specialRequirements: z.string().max(2000).optional(),
});
r.use(authenticate);
r.post(
  '/',
  allow('customer'),
  asyncHandler(async (req: AuthRequest, res) => {
    const d = create.parse(req.body);
    if (d.eventDate <= new Date())
      return res
        .status(400)
        .json({ message: 'Event date must be in the future' });
    const p = await CateringPackage.findOne({
      _id: d.packageId,
      published: true,
    });
    if (!p) return res.status(404).json({ message: 'Package unavailable' });
    if (d.guestCount < p.minGuests)
      return res
        .status(400)
        .json({ message: `Minimum guests: ${p.minGuests}` });
    const totalAmount = p.pricePerPerson * d.guestCount;
    const b = await Booking.create({
      customer: req.user._id,
      manager: p.manager,
      package: p._id,
      packageSnapshot: {
        name: p.name,
        image: p.image,
        pricePerPerson: p.pricePerPerson,
        menuItems: p.menuItems,
      },
      ...d,
      unitPrice: p.pricePerPerson,
      totalAmount,
    });
    res.status(201).json(b);
  }),
);
r.get(
  '/mine',
  allow('customer'),
  asyncHandler(async (req: AuthRequest, res) =>
    res.json(
      await Booking.find({ customer: req.user._id })
        .sort({ createdAt: -1 })
        .lean(),
    ),
  ),
);
r.get(
  '/manager',
  allow('manager'),
  asyncHandler(async (req: AuthRequest, res) =>
    res.json(
      await Booking.find({ manager: req.user._id })
        .sort({ eventDate: 1 })
        .populate('customer', 'name email phone')
        .lean(),
    ),
  ),
);
r.get(
  '/admin/all',
  allow('admin'),
  asyncHandler(async (_req, res) =>
    res.json(
      await Booking.find()
        .sort({ createdAt: -1 })
        .limit(500)
        .populate('customer manager', 'name email')
        .lean(),
    ),
  ),
);
r.get(
  '/:id',
  asyncHandler(async (req: AuthRequest, res) => {
    const b = await Booking.findById(req.params.id).populate(
      'customer manager',
      'name email phone',
    );
    if (!b) return res.status(404).json({ message: 'Booking not found' });
    const own = String(b.customer._id) === String(req.user._id),
      manager = String(b.manager._id) === String(req.user._id);
    if (!own && !manager && req.user.role !== 'admin')
      return res.status(403).json({ message: 'Forbidden' });
    res.json(b);
  }),
);
r.patch(
  '/:id/status',
  allow('manager', 'admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const status = z
      .enum([
        'Confirmed',
        'Rejected',
        'Preparation',
        'In Progress',
        'Completed',
      ])
      .parse(req.body.status);
    const b = await Booking.findById(req.params.id);
    if (!b) return res.status(404).json({ message: 'Booking not found' });
    if (req.user.role !== 'admin' && String(b.manager) !== String(req.user._id))
      return res.status(403).json({ message: 'Not your booking' });
    const transitions: any = {
      Pending: ['Confirmed', 'Rejected'],
      Confirmed: ['Preparation'],
      Preparation: ['In Progress'],
      'In Progress': ['Completed'],
    };
    if (!transitions[b.status]?.includes(status))
      return res
        .status(409)
        .json({ message: `Invalid transition ${b.status} → ${status}` });
    b.status = status;
    if (status === 'Completed') b.completedAt = new Date();
    await b.save();
    res.json(b);
  }),
);
r.patch(
  '/:id/cancel',
  allow('customer'),
  asyncHandler(async (req: AuthRequest, res) => {
    const b = await Booking.findOne({
      _id: req.params.id,
      customer: req.user._id,
    });
    if (!b) return res.status(404).json({ message: 'Booking not found' });
    if (b.status !== 'Pending')
      return res
        .status(409)
        .json({ message: 'Only pending requests can be cancelled' });
    b.status = 'Cancelled';
    await b.save();
    res.json(b);
  }),
);
export default r;
