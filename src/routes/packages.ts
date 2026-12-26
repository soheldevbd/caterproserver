import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { CateringPackage } from '../models/Package.js';
import { Category } from '../models/Category.js';
import {
  authenticate,
  allow,
  AuthRequest,
} from '../middleware/authenticate.js';
import { asyncHandler } from '../utils/http.js';
const r = Router();
const menu = z.array(
  z.object({
    name: z.string().min(1),
    description: z.string().optional(),
    category: z
      .enum(['Appetizer', 'Main Course', 'Dessert', 'Beverage', 'Other'])
      .optional(),
    image: z.string().url().optional().or(z.literal('')),
  }),
);
const body = z.object({
  name: z.string().min(3),
  description: z.string().min(10),
  shortDescription: z.string().min(5),
  category: z.string(),
  image: z.string().url(),
  images: z.array(z.string().url()).optional(),
  pricePerPerson: z.number().positive(),
  minGuests: z.number().int().positive(),
  menuItems: menu,
  additionalInfo: z.string().optional(),
  published: z.boolean().optional(),
  featured: z.boolean().optional(),
});
r.get(
  '/',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1),
      limit = Math.min(24, Math.max(1, Number(req.query.limit) || 9));
    const filter: any = { published: true };
    if (req.query.search)
      filter.name = { $regex: String(req.query.search), $options: 'i' };
    if (req.query.category) filter.category = req.query.category;
    if (req.query.minPrice || req.query.maxPrice)
      filter.pricePerPerson = {
        $gte: Number(req.query.minPrice) || 0,
        $lte: Number(req.query.maxPrice) || Number.MAX_SAFE_INTEGER,
      };
    const sort = req.query.sort === 'high' ? -1 : 1;
    const [items, total] = await Promise.all([
      CateringPackage.find(filter)
        .sort({ pricePerPerson: sort, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('manager', 'name image business')
        .lean(),
      CateringPackage.countDocuments(filter),
    ]);
    res.json({ items, total, page, limit, pages: Math.ceil(total / limit) });
  }),
);
r.get(
  '/categories',
  asyncHandler(async (_req, res) =>
    res.json(await Category.find({ active: true }).sort({ name: 1 }).lean()),
  ),
);
r.get(
  '/featured',
  asyncHandler(async (_req, res) =>
    res.json(
      await CateringPackage.find({ published: true, featured: true })
        .limit(6)
        .lean(),
    ),
  ),
);
r.get(
  '/mine',
  authenticate,
  allow('manager', 'admin'),
  asyncHandler(async (req: AuthRequest, res) =>
    res.json(
      await CateringPackage.find(
        req.user.role === 'admin' ? {} : { manager: req.user._id },
      )
        .sort({ createdAt: -1 })
        .lean(),
    ),
  ),
);
r.get(
  '/:id',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(400).json({ message: 'Invalid package id' });
    const p = await CateringPackage.findOne({
      _id: req.params.id,
      published: true,
    })
      .populate('manager', 'name image business')
      .lean();
    if (!p) return res.status(404).json({ message: 'Package not found' });
    res.json(p);
  }),
);
r.post(
  '/',
  authenticate,
  allow('manager'),
  asyncHandler(async (req: AuthRequest, res) => {
    const data = body.parse(req.body);
    const category = await Category.findById(data.category);
    if (!category || !category.active)
      return res.status(400).json({ message: 'Select an active category' });
    const p = await CateringPackage.create({
      ...data,
      category: category._id,
      categoryName: category.name,
      manager: req.user._id,
    });
    res.status(201).json(p);
  }),
);
r.patch(
  '/:id',
  authenticate,
  allow('manager', 'admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const data = body.partial().parse(req.body);
    const p = await CateringPackage.findById(req.params.id);
    if (!p) return res.status(404).json({ message: 'Package not found' });
    if (req.user.role !== 'admin' && String(p.manager) !== String(req.user._id))
      return res.status(403).json({ message: 'Not your package' });
    if (data.category) {
      const c = await Category.findById(data.category);
      if (!c) return res.status(400).json({ message: 'Invalid category' });
      (data as any).categoryName = c.name;
    }
    Object.assign(p, data);
    await p.save();
    res.json(p);
  }),
);
r.delete(
  '/:id',
  authenticate,
  allow('manager', 'admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const p = await CateringPackage.findById(req.params.id);
    if (!p) return res.status(404).json({ message: 'Package not found' });
    if (req.user.role !== 'admin' && String(p.manager) !== String(req.user._id))
      return res.status(403).json({ message: 'Not your package' });
    p.published = false;
    await p.save();
    res.json({ message: 'Package archived; booking history preserved' });
  }),
);
export default r;
