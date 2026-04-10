# Jascube HMS — Hotel Management System

> Enterprise-grade · Event-driven · Security-hardened · IoT-enabled

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│  CLIENT LAYER                                               │
│  Next.js 15 Dashboard · React Native / PWA · Self-Kiosk    │
└──────────────────────────┬──────────────────────────────────┘
                           │ HTTPS / WSS
┌──────────────────────────▼──────────────────────────────────┐
│  API GATEWAY — Kong / APISIX                                │
│  Rate Limit · JWT Validation · mTLS · WAF                   │
└──────────────────────────┬──────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────┐
│  NESTJS MODULAR MONOLITH  (apps/api)                        │
│  ├─ Auth (JWT + Keycloak OIDC)                              │
│  ├─ Bookings (Create/Check-in/Check-out)                    │
│  ├─ Billing (Folio, Invoice, Stripe, Manual)                │
│  ├─ Rooms (Inventory, Availability)                         │
│  ├─ Guests (PII-encrypted, GDPR)                            │
│  ├─ Housekeeping (Tasks, Staff assignment)                  │
│  ├─ IoT (MQTT Mosquitto → Smart Locks/HVAC)                 │
│  ├─ Notifications (Email, SMS, In-App)                      │
│  └─ Audit (SHA-256 chained immutable log)                   │
└──────┬───────────────────┬───────────────────┬─────────────┘
       │                   │                   │
┌──────▼─────┐  ┌──────────▼──────┐  ┌────────▼────────────┐
│ PostgreSQL │  │ Redis 7         │  │ Temporal.io         │
│ 16 Primary │  │ Cache·Sessions  │  │ Durable Workflows   │
│ + Replica  │  │ Pub/Sub·BullMQ │  │ Booking lifecycle   │
└────────────┘  └─────────────────┘  └─────────────────────┘
       │
┌──────▼──────────────────────────────────────────────────────┐
│  INFRASTRUCTURE                                             │
│  Docker · Kubernetes/EKS · Terraform · GitHub Actions CI   │
│  Prometheus + Grafana · Sentry · OpenTelemetry             │
│  MinIO/S3 · RabbitMQ/Kafka · Mosquitto MQTT                │
└─────────────────────────────────────────────────────────────┘
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Backend** | NestJS 10 (TypeScript), Prisma ORM, OpenTelemetry |
| **Frontend** | Next.js 15 (App Router), TailwindCSS, shadcn/ui |
| **Auth & RBAC** | Keycloak OIDC + CASL + JWT (15m access / 7d refresh) |
| **Automation** | Temporal.io (durable workflows), BullMQ (jobs) |
| **Payments** | Stripe Connect (PCI-DSS SAQ-A) |
| **IoT** | MQTT Mosquitto, ESP32 / Smart Lock APIs |
| **Infra** | Docker, Kubernetes/EKS, Terraform, GitHub Actions |
| **Monitoring** | Prometheus + Grafana, Sentry, OpenTelemetry |

---

## Module Structure

```
jascube-hms/
├── apps/
│   ├── api/                    # NestJS API server
│   │   └── src/modules/
│   │       ├── auth/           # JWT, refresh rotation, guards
│   │       ├── bookings/       # Full lifecycle CRUD
│   │       ├── billing/        # Folio, invoice, Stripe
│   │       ├── rooms/          # Inventory management
│   │       ├── guests/         # PII-encrypted guest records
│   │       ├── housekeeping/   # Task management
│   │       ├── maintenance/    # Issue tracking
│   │       ├── iot/            # MQTT + WebSocket gateway
│   │       ├── temporal/       # Durable workflow integration
│   │       ├── notifications/  # Email/SMS/push via Twilio+SendGrid
│   │       ├── audit/          # SHA-256 chained audit log
│   │       ├── reports/        # RevPAR, occupancy, revenue
│   │       └── health/         # Liveness + readiness probes
│   └── worker/                 # Temporal.io workflow worker
├── libs/
│   ├── prisma/                 # Shared Prisma client + schema
│   └── common/                 # Shared DTOs, decorators, utils
├── infra/
│   ├── docker/                 # Docker Compose (dev + staging)
│   ├── k8s/                    # Kubernetes manifests
│   └── terraform/              # AWS EKS, RDS, ElastiCache IaC
└── .github/workflows/          # CI/CD pipeline
```

---

## Quick Start (Development)

```bash
# 1. Clone and install
git clone https://github.com/your-org/jascube-hms
cd jascube-hms
npm install

# 2. Configure environment
cp .env.template .env
# Edit .env with your values

# 3. Start infrastructure
docker compose -f infra/docker/docker-compose.yml up -d \
  postgres redis mosquitto temporal

# 4. Run migrations + seed
npx prisma migrate dev --schema=libs/prisma/schema.prisma
npx prisma db seed

# 5. Start API
npm run dev:api

# 6. Start Temporal worker (separate terminal)
npm run dev:worker

# Access:
#   API:            http://localhost:3000
#   API Docs:       http://localhost:3000/docs   (Swagger)
#   Temporal UI:    http://localhost:8088
#   Grafana:        http://localhost:4000
#   MinIO Console:  http://localhost:9001
#   Keycloak:       http://localhost:8080
```

---

## Security Posture

| Layer | Implementation |
|---|---|
| **Auth** | JWT (15m) + HTTP-only refresh cookies (7d), rotation on use |
| **API** | Helmet, CSP, CORS strict, rate limiting (100/min/IP), idempotency keys |
| **Data** | AES-256 PII encryption at rest, field-level masking, soft deletes |
| **Payments** | Stripe Elements (zero PCI scope), webhook signature validation |
| **Audit** | SHA-256 chained immutable logs, IP/device fingerprint, tamper-evident |
| **Infra** | mTLS between services, Vault for secrets, WAF + Cloudflare, daily backups |
| **Compliance** | SOC2 Type II ready, PCI-DSS SAQ-A, GDPR/CCPA data mapping |

---

## Preconfigured Roles

| Role | Access |
|---|---|
| **Superadmin** | Full system access — settings, users, RBAC, all modules |
| **Admin** | Reservations, rooms, housekeeping, billing, reports, IoT |
| **Cashier** | View bookings, process check-in/out, billing, folio |

---

## API Endpoints (summary)

```
POST   /auth/login            Login (local)
POST   /auth/refresh          Rotate refresh token
POST   /auth/logout           Revoke session

GET    /bookings              List bookings (paginated)
POST   /bookings              Create booking
GET    /bookings/:id          Get booking + folio
PATCH  /bookings/:id          Update booking
POST   /bookings/:id/check-in Process check-in
POST   /bookings/:id/check-out Process check-out
POST   /bookings/:id/cancel   Cancel booking

GET    /rooms                 Room inventory
GET    /rooms/availability    Check availability by date range
PATCH  /rooms/:id/status      Update room status

GET    /billing/:bookingId/folio  Get full folio
POST   /billing/folio-item        Add charge to folio
POST   /billing/invoice/:bookingId Generate invoice
POST   /billing/payment           Record manual payment
POST   /billing/stripe/intent     Create Stripe PaymentIntent
POST   /billing/stripe/webhook    Stripe webhook receiver

GET    /housekeeping/tasks    List tasks
POST   /housekeeping/tasks    Create task

GET    /iot/devices           All device status
GET    /iot/rooms/:number     Room telemetry
POST   /iot/command           Send device command

GET    /audit                 Audit log (paginated)
GET    /audit/verify          Verify chain integrity

GET    /reports/occupancy     Occupancy report
GET    /reports/revenue       Revenue report (RevPAR, ADR)
```

Full interactive docs at `/docs` (Swagger UI) when running.

---

## License

Proprietary — Jascube Systems Ltd. All rights reserved.
