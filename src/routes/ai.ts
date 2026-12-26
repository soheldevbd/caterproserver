import { Router } from 'express';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { env } from '../config/env.js';
import { CateringPackage } from '../models/Package.js';
import { asyncHandler } from '../utils/http.js';
import { z } from 'zod';
const r = Router();
r.post(
  '/assistant',
  asyncHandler(async (req, res) => {
    const { message } = z
      .object({ message: z.string().min(2).max(2000) })
      .parse(req.body);
    if (!env.GEMINI_API_KEY)
      return res
        .status(503)
        .json({ message: 'AI assistant is not configured' });
    const packages = await CateringPackage.find({ published: true })
      .select(
        'name shortDescription categoryName pricePerPerson minGuests menuItems',
      )
      .limit(80)
      .lean();
    const context = packages.map(p => ({
      name: p.name,
      category: p.categoryName,
      pricePerPerson: p.pricePerPerson,
      minGuests: p.minGuests,
      menuItems: p.menuItems.map((m: any) => m.name),
    }));
    const genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({
      model: env.GEMINI_MODEL,
      systemInstruction:
        'You are CaterPro Assistant. Recommend only packages in the supplied live catalog. Never invent a package, price, menu item, availability, or booking status. Calculate budget fit transparently. If no package fits, say so. Answer in the language used by the customer.',
    });
    const result = await model.generateContent(`LIVE CATALOG JSON:
${JSON.stringify(context)}

Customer question: ${message}`);
    res.json({ answer: result.response.text() });
  }),
);
export default r;
