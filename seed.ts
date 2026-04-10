// ============================================================
// Jascube HMS — Prisma Seed Script
// libs/prisma/seed.ts
// Creates: 3 demo users, 24 rooms, 6 guests, 5 bookings
// ============================================================

import { PrismaClient, RoomType, RoomStatus, BookingStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding Jascube HMS database…');

  // ── Users ─────────────────────────────────────────────────
  const passwordHash = await bcrypt.hash('Jascube123!', 12);

  const [superadmin, admin, cashier] = await Promise.all([
    prisma.user.upsert({
      where:  { email: 'superadmin@jascube.com' },
      update: {},
      create: {
        name: 'Jasper Odunuga', email: 'superadmin@jascube.com',
        role: 'SUPERADMIN', passwordHash, emailVerified: true, isActive: true, mfaEnabled: false,
      },
    }),
    prisma.user.upsert({
      where:  { email: 'admin@jascube.com' },
      update: {},
      create: {
        name: 'Ngozi Achebe', email: 'admin@jascube.com',
        role: 'ADMIN', passwordHash, emailVerified: true, isActive: true, mfaEnabled: false,
      },
    }),
    prisma.user.upsert({
      where:  { email: 'cashier@jascube.com' },
      update: {},
      create: {
        name: 'Emeka Duru', email: 'cashier@jascube.com',
        role: 'CASHIER', passwordHash, emailVerified: true, isActive: true, mfaEnabled: false,
      },
    }),
  ]);
  console.log('✓ Users seeded:', superadmin.email, admin.email, cashier.email);

  // ── Rooms ─────────────────────────────────────────────────
  const roomDefs = [
    // Floor 1
    { number: '101', floor: 1, type: RoomType.DELUXE,    baseRateNgn: 140_000, amenities: ['WiFi', 'AC', 'MiniBar', 'SmartTV'] },
    { number: '102', floor: 1, type: RoomType.STANDARD,  baseRateNgn: 85_000,  amenities: ['WiFi', 'AC'] },
    { number: '103', floor: 1, type: RoomType.SUITE,     baseRateNgn: 240_000, amenities: ['WiFi', 'AC', 'MiniBar', 'Jacuzzi', 'SmartTV', 'Butler'] },
    { number: '104', floor: 1, type: RoomType.STANDARD,  baseRateNgn: 85_000,  amenities: ['WiFi', 'AC'] },
    { number: '105', floor: 1, type: RoomType.STANDARD,  baseRateNgn: 85_000,  amenities: ['WiFi', 'AC'] },
    { number: '106', floor: 1, type: RoomType.DELUXE,    baseRateNgn: 140_000, amenities: ['WiFi', 'AC', 'MiniBar'] },
    // Floor 2
    { number: '201', floor: 2, type: RoomType.DELUXE,    baseRateNgn: 140_000, amenities: ['WiFi', 'AC', 'MiniBar'] },
    { number: '202', floor: 2, type: RoomType.SUITE,     baseRateNgn: 240_000, amenities: ['WiFi', 'AC', 'MiniBar', 'Jacuzzi', 'SmartTV'] },
    { number: '203', floor: 2, type: RoomType.STANDARD,  baseRateNgn: 85_000,  amenities: ['WiFi', 'AC'], status: RoomStatus.MAINTENANCE },
    { number: '204', floor: 2, type: RoomType.DELUXE,    baseRateNgn: 140_000, amenities: ['WiFi', 'AC', 'MiniBar', 'SmartTV'] },
    { number: '205', floor: 2, type: RoomType.SUITE,     baseRateNgn: 240_000, amenities: ['WiFi', 'AC', 'MiniBar', 'Jacuzzi'] },
    { number: '206', floor: 2, type: RoomType.STANDARD,  baseRateNgn: 85_000,  amenities: ['WiFi', 'AC'] },
    // Floor 3
    { number: '301', floor: 3, type: RoomType.PENTHOUSE,  baseRateNgn: 480_000, amenities: ['WiFi', 'AC', 'MiniBar', 'Jacuzzi', 'SmartTV', 'Butler', 'Terrace', 'Kitchen'] },
    { number: '302', floor: 3, type: RoomType.SUITE,      baseRateNgn: 240_000, amenities: ['WiFi', 'AC', 'MiniBar', 'Jacuzzi'] },
    { number: '303', floor: 3, type: RoomType.DELUXE,     baseRateNgn: 140_000, amenities: ['WiFi', 'AC', 'MiniBar'] },
    { number: '304', floor: 3, type: RoomType.STANDARD,   baseRateNgn: 85_000,  amenities: ['WiFi', 'AC'] },
    { number: '305', floor: 3, type: RoomType.DELUXE,     baseRateNgn: 140_000, amenities: ['WiFi', 'AC', 'SmartTV'] },
    { number: '306', floor: 3, type: RoomType.STANDARD,   baseRateNgn: 85_000,  amenities: ['WiFi', 'AC'] },
    // Floor 4
    { number: '401', floor: 4, type: RoomType.SUITE,      baseRateNgn: 240_000, amenities: ['WiFi', 'AC', 'MiniBar', 'Jacuzzi'] },
    { number: '402', floor: 4, type: RoomType.DELUXE,     baseRateNgn: 140_000, amenities: ['WiFi', 'AC', 'MiniBar'] },
    { number: '403', floor: 4, type: RoomType.STANDARD,   baseRateNgn: 85_000,  amenities: ['WiFi', 'AC'] },
    { number: '404', floor: 4, type: RoomType.STANDARD,   baseRateNgn: 85_000,  amenities: ['WiFi', 'AC'] },
    { number: '405', floor: 4, type: RoomType.DELUXE,     baseRateNgn: 140_000, amenities: ['WiFi', 'AC', 'SmartTV'] },
    { number: '406', floor: 4, type: RoomType.SUITE,      baseRateNgn: 240_000, amenities: ['WiFi', 'AC', 'MiniBar', 'Jacuzzi', 'SmartTV'] },
  ];

  for (const r of roomDefs) {
    await prisma.room.upsert({
      where:  { number: r.number },
      update: {},
      create: {
        number: r.number, floor: r.floor, type: r.type,
        status: (r as any).status ?? RoomStatus.AVAILABLE,
        baseRateNgn: r.baseRateNgn,
        maxOccupancy: r.type === 'PENTHOUSE' ? 4 : r.type === 'SUITE' ? 3 : 2,
        amenities: r.amenities,
        isActive: true,
        iotDeviceIds: [`${r.number}-hvac`, `${r.number}-lock`, `${r.number}-light`],
      },
    });
  }
  console.log(`✓ ${roomDefs.length} rooms seeded`);

  // ── Guests ────────────────────────────────────────────────
  const guestDefs = [
    { firstName: 'James',   lastName: 'Adeyemi',  email: 'j.adeyemi@email.com',   phone: '+2348012345678', nationality: 'NG' },
    { firstName: 'Mary',    lastName: 'Okonkwo',  email: 'm.okonkwo@email.com',   phone: '+2348023456789', nationality: 'NG' },
    { firstName: 'Bola',    lastName: 'Nwosu',    email: 'b.nwosu@email.com',     phone: '+2348034567890', nationality: 'NG' },
    { firstName: 'Amina',   lastName: 'Ibrahim',  email: 'a.ibrahim@email.com',   phone: '+2348045678901', nationality: 'NG' },
    { firstName: 'Felix',   lastName: 'Eze',      email: 'f.eze@email.com',       phone: '+2348056789012', nationality: 'NG' },
    { firstName: 'Ngozi',   lastName: 'Peters',   email: 'n.peters@email.com',    phone: '+2348067890123', nationality: 'NG' },
  ];

  const guests: any[] = [];
  for (const g of guestDefs) {
    const guest = await prisma.guest.upsert({
      where:  { email: g.email } as any,
      update: {},
      create: { ...g, gdprConsent: true, gdprConsentAt: new Date() },
    });
    guests.push(guest);
  }
  console.log(`✓ ${guests.length} guests seeded`);

  // ── IoT Devices ───────────────────────────────────────────
  const iotDefs = ['101', '202', '301'].flatMap(room => [
    { mqttTopic: `hotel/${room}/hvac`,   type: 'hvac',   label: `Room ${room} HVAC`,  isOnline: true },
    { mqttTopic: `hotel/${room}/lock`,   type: 'lock',   label: `Room ${room} Lock`,  isOnline: true },
    { mqttTopic: `hotel/${room}/light`,  type: 'light',  label: `Room ${room} Light`, isOnline: true },
  ]);
  // Add fault device
  iotDefs.push({ mqttTopic: 'hotel/203/hvac', type: 'hvac', label: 'Room 203 HVAC', isOnline: false });

  for (const d of iotDefs) {
    await prisma.iotDevice.upsert({
      where:  { mqttTopic: d.mqttTopic },
      update: { isOnline: d.isOnline, lastSeen: new Date() },
      create: { ...d, lastSeen: new Date() },
    });
  }
  console.log(`✓ ${iotDefs.length} IoT devices seeded`);

  // ── System Config ─────────────────────────────────────────
  const configs = [
    { key: 'hotel.name',       value: 'Jascube Grand Hotel',    description: 'Hotel display name' },
    { key: 'hotel.code',       value: 'JGH-LGS-001',            description: 'Property code' },
    { key: 'hotel.currency',   value: 'NGN',                    description: 'Default currency' },
    { key: 'hotel.timezone',   value: 'Africa/Lagos',           description: 'System timezone' },
    { key: 'hotel.vat_rate',   value: '0.075',                  description: 'VAT rate (7.5%)' },
    { key: 'security.mfa',     value: 'false',                  description: 'MFA required (dev off)' },
    { key: 'security.session_timeout', value: '15',             description: 'Session timeout (minutes)' },
  ];

  for (const c of configs) {
    await prisma.systemConfig.upsert({
      where: { key: c.key }, update: { value: c.value }, create: c,
    });
  }
  console.log(`✓ ${configs.length} system config entries seeded`);

  console.log('\n✅ Database seeded successfully!');
  console.log('\nLogin credentials:');
  console.log('  superadmin@jascube.com / Jascube123!  (SUPERADMIN)');
  console.log('  admin@jascube.com      / Jascube123!  (ADMIN)');
  console.log('  cashier@jascube.com    / Jascube123!  (CASHIER)');
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
