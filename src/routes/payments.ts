import { Router } from 'express';
// @ts-ignore SSLCommerz package ships JavaScript without TypeScript declarations
import SSLCommerzPayment from 'sslcommerz-lts';
import crypto from 'node:crypto';
import {
  authenticate,
  allow,
  AuthRequest,
} from '../middleware/authenticate.js';
import { Booking } from '../models/Booking.js';
import { Transaction } from '../models/Transaction.js';
import { env } from '../config/env.js';
import { asyncHandler } from '../utils/http.js';
const r = Router();
r.post(
  '/init',
  authenticate,
  allow('customer'),
  asyncHandler(async (req: AuthRequest, res) => {
    const b = await Booking.findOne({
      _id: req.body.bookingId,
      customer: req.user._id,
    });
    if (!b) return res.status(404).json({ message: 'Booking not found' });
    if (b.status !== 'Completed')
      return res
        .status(409)
        .json({
          message: 'Payment is available only after service completion',
        });
    if (b.paymentStatus === 'Paid')
      return res.status(409).json({ message: 'Booking already paid' });
    const existing = await Transaction.findOne({
      booking: b._id,
      status: 'Pending',
    });
    if (existing)
      return res
        .status(409)
        .json({ message: 'A payment attempt is already pending' });
    if (!env.SSLCommerz_store_id || !env.SSLCommerz_store_passwd)
      return res
        .status(503)
        .json({ message: 'Payment gateway is not configured' });
    const tranId = `CP-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const tx = await Transaction.create({
      booking: b._id,
      customer: b.customer,
      manager: b.manager,
      tranId,
      amount: b.totalAmount,
      status: 'Pending',
      method: 'SSLCommerz',
    });
    b.paymentStatus = 'Pending';
    await b.save();
    const ssl = new (SSLCommerzPayment as any)(
      env.SSLCommerz_store_id,
      env.SSLCommerz_store_passwd,
      env.SSLCommerz_is_live === 'true',
    );
    try {
      const data = {
        total_amount: b.totalAmount,
        currency: 'BDT',
        tran_id: tranId,
        success_url: `${env.SERVER_URL}/api/payments/success`,
        fail_url: `${env.SERVER_URL}/api/payments/fail`,
        cancel_url: `${env.SERVER_URL}/api/payments/cancel`,
        ipn_url: `${env.SERVER_URL}/api/payments/ipn`,
        cus_name: req.user.name || 'CaterPro Customer',
        cus_email: req.user.email,
        cus_add1: b.location,
        cus_city: 'Bangladesh',
        cus_country: 'Bangladesh',
        cus_phone: req.user.phone || '01700000000',
        shipping_method: 'NO',
        product_name: b.packageSnapshot.name,
        product_category: 'Catering',
        product_profile: 'non-physical-goods',
      };
      const gateway = await ssl.init(data);
      res.json({ url: gateway.GatewayPageURL, transactionId: tranId });
    } catch (e) {
      tx.status = 'Failed';
      await tx.save();
      b.paymentStatus = 'Failed';
      await b.save();
      throw e;
    }
  }),
);
async function verify(data: any) {
  const ssl = new (SSLCommerzPayment as any)(
    env.SSLCommerz_store_id,
    env.SSLCommerz_store_passwd,
    env.SSLCommerz_is_live === 'true',
  );
  return ssl.validate({
    val_id: data.val_id,
    tran_id: data.tran_id,
    amount: data.amount,
    currency: data.currency,
  });
}
async function settle(req: any, res: any) {
  const tx = await Transaction.findOne({ tranId: req.body.tran_id });
  if (!tx) return res.status(404).send('Unknown transaction');
  if (tx.status === 'Paid')
    return res.redirect(
      `${env.CLIENT_URL}/dashboard/customer/bookings?payment=success`,
    );
  try {
    const result = await verify(req.body);
    if (
      result.status === 'VALID' &&
      Number(result.amount) === Number(tx.amount)
    ) {
      tx.status = 'Paid';
      tx.gatewayResponse = result;
      tx.validatedAt = new Date();
      await tx.save();
      await Booking.findByIdAndUpdate(tx.booking, { paymentStatus: 'Paid' });
      return res.redirect(
        `${env.CLIENT_URL}/dashboard/customer/bookings?payment=success`,
      );
    }
    tx.status = 'Failed';
    tx.gatewayResponse = result;
    await tx.save();
    await Booking.findByIdAndUpdate(tx.booking, { paymentStatus: 'Failed' });
    return res.redirect(
      `${env.CLIENT_URL}/dashboard/customer/bookings?payment=failed`,
    );
  } catch {
    tx.status = 'Failed';
    await tx.save();
    await Booking.findByIdAndUpdate(tx.booking, { paymentStatus: 'Failed' });
    return res.redirect(
      `${env.CLIENT_URL}/dashboard/customer/bookings?payment=failed`,
    );
  }
}
r.post('/success', asyncHandler(settle));
r.post(
  '/ipn',
  asyncHandler(async (req, res) => {
    await settle(req, res);
  }),
);
r.post(
  '/fail',
  asyncHandler(async (req, res) => {
    await Transaction.findOneAndUpdate(
      { tranId: req.body.tran_id },
      { status: 'Failed', gatewayResponse: req.body },
    );
    await Booking.findOneAndUpdate(
      {
        _id: (await Transaction.findOne({ tranId: req.body.tran_id }))?.booking,
      },
      { paymentStatus: 'Failed' },
    );
    res.redirect(
      `${env.CLIENT_URL}/dashboard/customer/bookings?payment=failed`,
    );
  }),
);
r.post(
  '/cancel',
  asyncHandler(async (req, res) => {
    await Transaction.findOneAndUpdate(
      { tranId: req.body.tran_id },
      { status: 'Failed' },
    );
    res.redirect(
      `${env.CLIENT_URL}/dashboard/customer/bookings?payment=cancelled`,
    );
  }),
);
r.get(
  '/mine',
  authenticate,
  allow('customer', 'manager', 'admin'),
  asyncHandler(async (req: AuthRequest, res) => {
    const f =
      req.user.role === 'customer'
        ? { customer: req.user._id }
        : req.user.role === 'manager'
          ? { manager: req.user._id }
          : {};
    res.json(await Transaction.find(f).sort({ createdAt: -1 }).lean());
  }),
);
export default r;
