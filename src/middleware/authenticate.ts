import type { Request, Response, NextFunction } from "express";
import { createRemoteJWKSet, jwtVerify } from "jose";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { User } from "../models/User.js";

const jwks = createRemoteJWKSet(new URL(env.AUTH_JWKS_URL));
export interface AuthRequest extends Request { user?: any }

async function findAuthUser(id: string) {
  const conditions: any[] = [{ _id: id }, { id }];
  if (mongoose.isValidObjectId(id)) conditions.push({ _id: new mongoose.Types.ObjectId(id) });
  // Use the native collection so Mongoose's _id casting cannot hide a Better Auth user.
  const raw = await User.collection.findOne({ $or: conditions });
  if (!raw) return null;
  return { ...raw, _id: String(raw._id ?? raw.id), role: raw.role || "customer", isActive: raw.isActive !== false };
}

export async function authenticate(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) return res.status(401).json({ message: "Authentication required" });
    const { payload } = await jwtVerify(header.slice(7), jwks);
    const id = String(payload.sub || "");
    if (!id) return res.status(401).json({ message: "Invalid token subject" });
    const user = await findAuthUser(id);
    if (!user || !user.isActive) {
      return res.status(403).json({ message: "Authenticated user record was not found or this account is inactive. Confirm Better Auth and API use the same MongoDB database." });
    }
    req.user = user;
    return next();
  } catch (error) {
    console.error("Authentication middleware:", error);
    return res.status(401).json({ message: "Invalid or expired access token" });
  }
}

export const allow = (...roles: string[]) => (req: AuthRequest, res: Response, next: NextFunction) => {
  if (!req.user) return res.status(401).json({ message: "Authentication required" });
  if (!roles.includes(req.user.role)) return res.status(403).json({ message: "Insufficient permissions" });
  return next();
};
