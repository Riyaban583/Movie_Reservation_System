
import prisma from "../lib/prisma";
import { getIO } from "../lib/socket";
import { emailQueue } from "../lib/queue";
import { generateQRCode } from "../lib/qr";

interface CreateReservationData {
  userId: string;
  showtimeId: string;
  seatIds: string[];
}

export class ReservationService {
  async createReservation(data: CreateReservationData) {
    const reservation = await prisma.$transaction(async (tx) => {
      await tx.reservationSeat.deleteMany({
        where: {
          showtimeId: data.showtimeId,
          seatId: { in: data.seatIds },
          reservation: {
            OR: [
              { status: "CANCELLED" },
              {
                status: "HELD",
                expiresAt: { lt: new Date() },
              },
            ],
          },
        },
      });

      return await tx.reservation.create({
        data: {
          userId: data.userId,
          showtimeId: data.showtimeId,
          status: "HELD",
          expiresAt: new Date(Date.now() + 10 * 60 * 1000),
          seats: {
            create: data.seatIds.map((seatId) => ({
              seatId,
              showtimeId: data.showtimeId,
            })),
          },
        },
        include: { seats: true },
      });
    });

    getIO().emit("seatAvailabilityUpdated", {
      showtimeId: data.showtimeId,
    });

    return reservation;
  }

  async processDemoPayment(
    reservationId: string,
    userId: string,
    success: boolean
  ) {
    const reservation = await prisma.reservation.findFirst({
      where: {
        id: reservationId,
        userId,
      },
      include: {
        seats: true,
      },
    });

    if (!reservation) {
      throw new Error("Reservation not found");
    }

    if (reservation.status !== "HELD") {
      throw new Error("Reservation is no longer active");
    }

    if (!reservation.expiresAt || reservation.expiresAt <= new Date()) {
      await prisma.reservation.update({
        where: { id: reservationId },
        data: { status: "CANCELLED" },
      });

      throw new Error("Reservation has expired. Please book again.");
    }

    if (!success) {
      return {
        success: false,
        message: "Demo payment failed. Please try again.",
      };
    }

    const confirmedReservation = await prisma.reservation.update({
      where: { id: reservationId },
      data: {
        status: "CONFIRMED",
        expiresAt: null,
      },
      include: {
        seats: true,
      },
    });

    const qrCode = await generateQRCode(reservationId);

    getIO().emit("reservationStatusUpdated", {
      reservationId,
      status: "CONFIRMED",
    });

    await emailQueue.add("booking-confirmation", {
      userId,
      reservationId,
      showtimeId: reservation.showtimeId,
      seatIds: reservation.seats.map((seat) => seat.seatId),
    });

    return {
      success: true,
      message: "Demo payment successful! Reservation confirmed.",
      reservation: confirmedReservation,
      qrCode,
    };
  }

  async getUserReservations(userId: string) {
    return await prisma.reservation.findMany({
      where: { userId },
      include: { seats: true },
      orderBy: { createdAt: "desc" },
    });
  }

  async cancelReservation(reservationId: string, userId: string) {
    const reservation = await prisma.reservation.findFirst({
      where: { id: reservationId, userId },
      include: { showtime: true },
    });

    if (!reservation) {
      throw new Error("Reservation not found");
    }

    if (reservation.status === "CANCELLED") {
      throw new Error("Reservation is already cancelled");
    }

    if (reservation.showtime.startTime <= new Date()) {
      throw new Error("Only upcoming reservations can be cancelled");
    }

    const cancelledReservation = await prisma.reservation.update({
      where: { id: reservationId },
      data: { status: "CANCELLED" },
    });

    getIO().emit("reservationStatusUpdated", {
      reservationId: cancelledReservation.id,
      status: cancelledReservation.status,
    });

    return cancelledReservation;
  }

  async getAllReservations() {
    return await prisma.reservation.findMany({
      include: { seats: true },
      orderBy: { createdAt: "desc" },
    });
  }

  async expireHeldReservations() {
    return await prisma.reservation.updateMany({
      where: {
        status: "HELD",
        expiresAt: { lt: new Date() },
      },
      data: { status: "CANCELLED" },
    });
  }
}
