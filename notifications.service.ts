// ============================================================
// Jascube HMS — Notifications Service
// Email via SendGrid · SMS via Twilio · In-app via DB
// Event-driven: listens to domain events and dispatches
// ============================================================

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService }      from '@nestjs/config';
import { OnEvent }            from '@nestjs/event-emitter';
import { PrismaService }      from '@jascube/prisma';
import { NotificationType }   from '@prisma/client';

interface SendPayload {
  guestId?:  string;
  userId?:   string;
  type:      NotificationType;
  channel:   'email' | 'sms' | 'in-app' | 'push';
  title:     string;
  body:      string;
  metadata?: Record<string, any>;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma:  PrismaService,
    private readonly cfg:     ConfigService,
  ) {}

  async send(payload: SendPayload): Promise<void> {
    // Persist notification record
    await this.prisma.notification.create({
      data: {
        guestId:  payload.guestId,
        userId:   payload.userId,
        type:     payload.type,
        channel:  payload.channel,
        title:    payload.title,
        body:     payload.body,
        metadata: payload.metadata as any,
        sentAt:   new Date(),
      },
    });

    // Dispatch to channel
    switch (payload.channel) {
      case 'email':   await this.sendEmail(payload);   break;
      case 'sms':     await this.sendSms(payload);     break;
      case 'in-app':  /* stored in DB, polled by FE */ break;
    }
  }

  async sendSystemAlert(message: string, type: NotificationType): Promise<void> {
    // Notify all admins
    const admins = await this.prisma.user.findMany({
      where: { role: { in: ['SUPERADMIN', 'ADMIN'] }, isActive: true },
      select: { id: true },
    });
    await Promise.all(admins.map(a =>
      this.send({ userId: a.id, type, channel: 'in-app', title: 'System Alert', body: message }),
    ));
  }

  // ── Email (SendGrid) ───────────────────────────────────────
  private async sendEmail(payload: SendPayload) {
    const apiKey = this.cfg.get('SENDGRID_API_KEY');
    const from   = this.cfg.get('SENDGRID_FROM_EMAIL');
    if (!apiKey || !from) {
      this.logger.warn('SendGrid not configured — skipping email');
      return;
    }

    // Get recipient email
    let toEmail: string | null = null;
    if (payload.guestId) {
      const g = await this.prisma.guest.findUnique({ where: { id: payload.guestId }, select: { email: true } });
      toEmail = g?.email ?? null;
    } else if (payload.userId) {
      const u = await this.prisma.user.findUnique({ where: { id: payload.userId }, select: { email: true } });
      toEmail = u?.email ?? null;
    }

    if (!toEmail) {
      this.logger.warn(`No email for notification ${payload.type}`);
      return;
    }

    try {
      const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: toEmail }] }],
          from: { email: from, name: this.cfg.get('SENDGRID_FROM_NAME', 'Jascube Grand Hotel') },
          subject: payload.title,
          content: [{ type: 'text/plain', value: payload.body }],
        }),
      });
      if (!response.ok) this.logger.error(`SendGrid error: ${response.status}`);
    } catch (err) {
      this.logger.error('Failed to send email', err);
    }
  }

  // ── SMS (Twilio) ───────────────────────────────────────────
  private async sendSms(payload: SendPayload) {
    const sid  = this.cfg.get('TWILIO_ACCOUNT_SID');
    const auth = this.cfg.get('TWILIO_AUTH_TOKEN');
    const from = this.cfg.get('TWILIO_FROM_NUMBER');
    if (!sid || !auth || !from) {
      this.logger.warn('Twilio not configured — skipping SMS');
      return;
    }

    let toPhone: string | null = null;
    if (payload.guestId) {
      const g = await this.prisma.guest.findUnique({ where: { id: payload.guestId }, select: { phone: true } });
      toPhone = g?.phone ?? null;
    }

    if (!toPhone) return;

    try {
      const response = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
        {
          method: 'POST',
          headers: {
            'Authorization': 'Basic ' + Buffer.from(`${sid}:${auth}`).toString('base64'),
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({ To: toPhone, From: from, Body: `${payload.title}: ${payload.body}` }).toString(),
        },
      );
      if (!response.ok) this.logger.error(`Twilio error: ${response.status}`);
    } catch (err) {
      this.logger.error('Failed to send SMS', err);
    }
  }

  // ── Event listeners ────────────────────────────────────────
  @OnEvent('booking.created')
  async onBookingCreated(booking: any) {
    if (!booking?.guestId) return;
    await this.send({
      guestId: booking.guestId,
      type:    'BOOKING_CONFIRMED',
      channel: 'email',
      title:   'Booking Confirmed — Jascube Grand Hotel',
      body:    `Your reservation ${booking.bookingRef} is confirmed. Check-in: ${booking.checkInDate}.`,
    });
  }

  @OnEvent('booking.cancelled')
  async onBookingCancelled({ booking, reason }: any) {
    if (!booking?.guestId) return;
    await this.send({
      guestId: booking.guestId,
      type:    'BOOKING_CONFIRMED',
      channel: 'email',
      title:   'Booking Cancelled',
      body:    `Your booking ${booking.bookingRef} has been cancelled. Reason: ${reason}.`,
    });
  }

  @OnEvent('invoice.generated')
  async onInvoiceGenerated({ invoice, booking }: any) {
    if (!booking?.guestId) return;
    await this.send({
      guestId: booking.guestId,
      type:    'INVOICE_ISSUED',
      channel: 'email',
      title:   `Invoice ${invoice.invoiceNumber} — Jascube Grand Hotel`,
      body:    `Your invoice ${invoice.invoiceNumber} for ₦${Number(invoice.totalNgn).toLocaleString()} is ready.`,
    });
  }

  @OnEvent('iot.alert')
  async onIotAlert(alert: any) {
    await this.sendSystemAlert(`IoT Alert: ${alert.message}`, 'SYSTEM_ALERT');
  }

  // ── Get user notifications ─────────────────────────────────
  async getForUser(userId: string, unreadOnly = false) {
    return this.prisma.notification.findMany({
      where: {
        userId,
        ...(unreadOnly ? { isRead: false } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async markRead(notificationId: string) {
    return this.prisma.notification.update({
      where: { id: notificationId },
      data: { isRead: true, readAt: new Date() },
    });
  }
}
