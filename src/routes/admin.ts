import { Router } from 'express';
import { User } from '../models/User.js';
import { Category } from '../models/Category.js';
import {
  authenticate,
  allow,
  AuthRequest,
} from '../middleware/authenticate.js';
import { asyncHandler } from '../utils/http.js';
import { z } from 'zod';
const r = Router();
r.use(authenticate, allow('admin'));
r.get(
  '/users',
  asyncHandler(async (req, res) => {
    const q = String(req.query.search || '');
    res.json(
      await User.find(
        q
          ? {
              $or: [
                { name: { $regex: q, $options: 'i' } },
                { email: { $regex: q, $options: 'i' } },
              ],
            }
          : {},
      )
        .select('-password')
        .limit(200)
        .lean(),
    );
  }),
);
r.patch(
  '/users/:id/role',
  asyncHandler(async (req, res) => {
    const role = z.enum(['customer', 'manager', 'admin']).parse(req.body.role);
    const u = await User.findByIdAndUpdate(
      req.params.id,
      { role },
      { new: true },
    ).select('-password');
    if (!u) return res.status(404).json({ message: 'User not found' });
    res.json(u);
  }),
);
r.patch(
  '/users/:id/active',
  asyncHandler(async (req, res) => {
    const u = await User.findByIdAndUpdate(
      req.params.id,
      { isActive: Boolean(req.body.active) },
      { new: true },
    ).select('-password');
    if (!u) return res.status(404).json({ message: 'User not found' });
    res.json(u);
  }),
);
r.get(
  '/categories',
  asyncHandler(async (_req, res) =>
    res.json(await Category.find().sort({ name: 1 }).lean()),
  ),
);
r.post(
  '/categories',
  asyncHandler(async (req, res) =>
    res
      .status(201)
      .json(
        await Category.create(
          z
            .object({
              name: z.string().min(2),
              description: z.string().optional(),
              image: z.string().optional(),
              icon: z.string().optional(),
            })
            .parse(req.body),
        ),
      ),
  ),
);
r.patch(
  '/categories/:id',
  asyncHandler(async (req, res) =>
    res.json(
      await Category.findByIdAndUpdate(
        req.params.id,
        z
          .object({
            name: z.string().min(2).optional(),
            description: z.string().optional(),
            active: z.boolean().optional(),
            image: z.string().optional(),
          })
          .parse(req.body),
        { new: true },
      ),
    ),
  ),
);
r.delete(
  '/categories/:id',
  asyncHandler(async (req, res) => {
    await Category.findByIdAndUpdate(req.params.id, { active: false });
    res.json({ message: 'Category deactivated' });
  }),
);
export default r;
