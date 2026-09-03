import type { Request, Response } from "express";
import * as bookingService from "./booking.service";
import { createBookingSchema } from "./booking.validation";

export async function createBookingHandler(req: Request, res: Response) {
  const input = createBookingSchema.parse(req.body);
  const booking = await bookingService.createBooking(req.user!.userId, input);
  res.status(201).json({ booking });
}

export async function listMyBookingsHandler(req: Request, res: Response) {
  const bookings = await bookingService.listMyBookings(req.user!.userId, req.user!.role);
  res.status(200).json({ bookings });
}

export async function confirmBookingHandler(req: Request, res: Response) {
  const booking = await bookingService.confirmBooking(req.user!.userId, req.params.id);
  res.status(200).json({ booking });
}

export async function completeBookingHandler(req: Request, res: Response) {
  const booking = await bookingService.completeBooking(req.user!.userId, req.params.id);
  res.status(200).json({ booking });
}

export async function cancelBookingHandler(req: Request, res: Response) {
  const booking = await bookingService.cancelBooking(req.user!.userId, req.params.id);
  res.status(200).json({ booking });
}
