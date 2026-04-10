// ============================================================
// Jascube HMS — Temporal Worker
// apps/worker/src/main.ts
// Registers: bookingWorkflow, housekeepingWorkflow
// Activities: BookingActivities, HousekeepingActivities
// ============================================================

import { NativeConnection, Worker } from '@temporalio/worker';
import * as dotenv from 'dotenv';

// Load env
dotenv.config({ path: '../../.env' });

// ── Activity implementations ──────────────────────────────────
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

// Inline activity implementations for the worker
// In production, inject via DI using NestJS worker module
const bookingActivities = {
  async sendBookingConfirmation(bookingId: string) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId }, include: { guest: true, room: true },
    });
    if (!booking) return;
    console.log(`[ACTIVITY] Sending booking confirmation for ${booking.bookingRef} to ${booking.guest.email}`);
    // TODO: call SendGrid / Twilio service
  },

  async sendCheckInReminder(bookingId: string, guestId: string) {
    console.log(`[ACTIVITY] Sending check-in reminder for booking ${bookingId}`);
  },

  async markNoShow(bookingId: string) {
    await prisma.booking.update({ where: { id: bookingId }, data: { status: 'NO_SHOW' } });
    console.log(`[ACTIVITY] Booking ${bookingId} marked NO_SHOW`);
  },

  async sendNoShowNotification(bookingId: string) {
    console.log(`[ACTIVITY] No-show notification for ${bookingId}`);
  },

  async unlockRoomForGuest(bookingId: string) {
    const booking = await prisma.booking.findUnique({ where: { id: bookingId }, include: { room: true } });
    if (!booking) return;
    console.log(`[ACTIVITY] Unlocking room ${booking.room.number} for check-in`);
    // TODO: publish MQTT UNLOCK command
  },

  async lockRoomAfterCheckout(bookingId: string) {
    const booking = await prisma.booking.findUnique({ where: { id: bookingId }, include: { room: true } });
    if (!booking) return;
    console.log(`[ACTIVITY] Locking room ${booking.room.number} after checkout`);
  },

  async triggerHousekeepingAfterCheckout(bookingId: string) {
    const booking = await prisma.booking.findUnique({ where: { id: bookingId }, include: { room: true } });
    if (!booking) return;
    await prisma.housekeepingTask.create({
      data: {
        roomId: booking.roomId, type: 'TURNOVER', status: 'OPEN', priority: 'HIGH',
        title: `Turnover clean — Room ${booking.room.number}`,
        scheduledFor: new Date(),
      },
    });
    console.log(`[ACTIVITY] Housekeeping task created for room ${booking.room.number}`);
  },

  async finalizeAndSendInvoice(bookingId: string) {
    console.log(`[ACTIVITY] Finalizing invoice for booking ${bookingId}`);
  },

  async sendCancellationConfirmation(bookingId: string) {
    console.log(`[ACTIVITY] Cancellation confirmation for booking ${bookingId}`);
  },

  async releaseRoomFromCancellation(bookingId: string) {
    const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking) return;
    await prisma.room.update({ where: { id: booking.roomId }, data: { status: 'AVAILABLE' } });
  },

  async sendReviewRequest(bookingId: string, guestId: string) {
    console.log(`[ACTIVITY] Review request for guest ${guestId}`);
  },

  async sendDailyUpsell(bookingId: string, day: number) {
    console.log(`[ACTIVITY] Day-${day} upsell for booking ${bookingId}`);
    return { bookingId, day };
  },
};

const housekeepingActivities = {
  async createHousekeepingTask(roomId: string, priority: string) {
    const room = await prisma.room.findUnique({ where: { id: roomId } });
    const task = await prisma.housekeepingTask.create({
      data: {
        roomId, type: 'TURNOVER', status: 'OPEN',
        priority: (priority.toUpperCase() as any),
        title: `Cleaning — Room ${room?.number ?? roomId}`,
      },
    });
    return task.id;
  },

  async findAvailableStaff() {
    const staff = await prisma.user.findFirst({
      where: { role: { in: ['ADMIN', 'CASHIER'] }, isActive: true },
    });
    return staff;
  },

  async assignTask(taskId: string, staffId: string) {
    await prisma.housekeepingTask.update({
      where: { id: taskId },
      data: { assignedToId: staffId, status: 'IN_PROGRESS', startedAt: new Date() },
    });
  },

  async sendTaskNotification(taskId: string) {
    console.log(`[ACTIVITY] Task notification sent for ${taskId}`);
  },

  async waitForTaskCompletion(taskId: string, timeout: string): Promise<boolean> {
    // In real implementation, this would use Temporal signals
    // For now, just check if it's done
    const task = await prisma.housekeepingTask.findUnique({ where: { id: taskId } });
    return task?.status === 'COMPLETED';
  },

  async escalateOverdueTask(taskId: string) {
    await prisma.housekeepingTask.update({
      where: { id: taskId }, data: { priority: 'URGENT' },
    });
    console.log(`[ACTIVITY] Task ${taskId} escalated to URGENT`);
  },

  async inspectAndMarkAvailable(roomId: string, taskId: string) {
    await Promise.all([
      prisma.room.update({ where: { id: roomId }, data: { status: 'AVAILABLE' } }),
      prisma.housekeepingTask.update({ where: { id: taskId }, data: { status: 'COMPLETED', completedAt: new Date() } }),
    ]);
    console.log(`[ACTIVITY] Room ${roomId} inspected and marked AVAILABLE`);
  },
};

// ── Worker startup ────────────────────────────────────────────
async function run() {
  const connection = await NativeConnection.connect({
    address: process.env.TEMPORAL_ADDRESS ?? 'localhost:7233',
  });

  const worker = await Worker.create({
    connection,
    namespace:    process.env.TEMPORAL_NAMESPACE ?? 'jascube-hms',
    taskQueue:    process.env.TEMPORAL_TASK_QUEUE ?? 'hms-main',
    workflowsPath: require.resolve('./workflows'),
    activities: {
      ...bookingActivities,
      ...housekeepingActivities,
    },
  });

  console.log('⚙️  Jascube HMS Temporal Worker started');
  console.log(`   Namespace: ${process.env.TEMPORAL_NAMESPACE ?? 'jascube-hms'}`);
  console.log(`   Task queue: ${process.env.TEMPORAL_TASK_QUEUE ?? 'hms-main'}`);

  await worker.run();
  await prisma.$disconnect();
}

run().catch(err => {
  console.error('[WORKER] Fatal error:', err);
  process.exit(1);
});
