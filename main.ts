// ============================================================
// Jascube HMS — Prisma Service (shared lib)
// libs/prisma/src/prisma.service.ts
// ============================================================

import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super({
      log: process.env.NODE_ENV === 'development'
        ? [{ emit: 'event', level: 'query' }, 'warn', 'error']
        : ['warn', 'error'],
    });
  }

  async onModuleInit() {
    await this.$connect();
    this.logger.log('PostgreSQL connected');

    // Soft-delete middleware — automatically filter deletedAt on all queries
    this.$use(async (params, next) => {
      const SOFT_DELETE_MODELS = ['Booking', 'Room', 'Guest', 'User', 'HousekeepingTask'];
      if (SOFT_DELETE_MODELS.includes(params.model ?? '')) {
        if (params.action === 'findFirst' || params.action === 'findMany') {
          params.args.where = { ...params.args.where, deletedAt: null };
        }
        if (params.action === 'delete') {
          params.action   = 'update';
          params.args.data = { deletedAt: new Date() };
        }
        if (params.action === 'deleteMany') {
          params.action   = 'updateMany';
          params.args.data = { deletedAt: new Date() };
        }
      }
      return next(params);
    });
  }

  async onModuleDestroy() {
    await this.$disconnect();
    this.logger.log('PostgreSQL disconnected');
  }

  // Health check utility
  async isHealthy(): Promise<boolean> {
    try {
      await this.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}

// ── libs/prisma/src/prisma.module.ts ─────────────────────────
import { Module, Global } from '@nestjs/common';

@Global()
@Module({
  providers: [PrismaService],
  exports:   [PrismaService],
})
export class PrismaModule {}


// ============================================================
// Common — Transform Interceptor
// Wraps every response: { data, meta?, timestamp }
// ============================================================

import { Injectable as TI, NestInterceptor, ExecutionContext as EC, CallHandler } from '@nestjs/common';
import { Observable, map } from 'rxjs';

export interface ResponseEnvelope<T> {
  data: T;
  meta?: any;
  timestamp: string;
  path?: string;
}

@TI()
export class TransformInterceptor<T> implements NestInterceptor<T, ResponseEnvelope<T>> {
  intercept(_ctx: EC, next: CallHandler): Observable<ResponseEnvelope<T>> {
    return next.handle().pipe(
      map(value => {
        // If the value already has { data, meta } shape, keep it
        if (value && typeof value === 'object' && 'data' in value) {
          return { ...value, timestamp: new Date().toISOString() };
        }
        return { data: value, timestamp: new Date().toISOString() };
      }),
    );
  }
}


// ============================================================
// Common — All Exceptions Filter
// Unified error response shape
// ============================================================

import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus, Logger as EL } from '@nestjs/common';
import type { Response as ERes } from 'express';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new EL(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx  = host.switchToHttp();
    const res  = ctx.getResponse<ERes>();
    const req  = ctx.getRequest();

    const status = exception instanceof HttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    const message = exception instanceof HttpException
      ? (exception.getResponse() as any)?.message ?? exception.message
      : 'Internal server error';

    if (status >= 500) {
      this.logger.error(`[${req.method}] ${req.url} — ${status}`, exception instanceof Error ? exception.stack : String(exception));
    }

    res.status(status).json({
      statusCode: status,
      message,
      path:       req.url,
      timestamp:  new Date().toISOString(),
    });
  }
}


// ============================================================
// Jascube HMS — main.ts (API bootstrap)
// ============================================================

import { NestFactory }          from '@nestjs/core';
import { ValidationPipe }       from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule }            from './app.module';
import helmet                   from 'helmet';
import * as cookieParser        from 'cookie-parser';
import * as compression         from 'compression';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });

  // ── Security middleware ──────────────────────────────────
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc:  ["'self'"],
        connectSrc:  ["'self'", 'https://api.stripe.com'],
        scriptSrc:   ["'self'", "'unsafe-inline'", 'https://js.stripe.com'],
        frameSrc:    ["'self'", 'https://js.stripe.com'],
        imgSrc:      ["'self'", 'data:', 'https:'],
        styleSrc:    ["'self'", "'unsafe-inline'"],
      },
    },
    crossOriginEmbedderPolicy: false,
  }));

  app.use(cookieParser());
  app.use(compression());

  // ── CORS ─────────────────────────────────────────────────
  app.enableCors({
    origin:      process.env.FRONTEND_URL ?? 'http://localhost:3001',
    credentials: true,
    methods:     ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Idempotency-Key'],
  });

  // ── Global validation pipe ───────────────────────────────
  app.useGlobalPipes(new ValidationPipe({
    whitelist:        true,
    forbidNonWhitelisted: true,
    transform:        true,
    transformOptions: { enableImplicitConversion: true },
  }));

  app.setGlobalPrefix('');   // No prefix — routes are top-level

  // ── Swagger docs ─────────────────────────────────────────
  if (process.env.NODE_ENV !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('Jascube HMS API')
      .setDescription('Hotel Management System — Full API Reference')
      .setVersion('1.0')
      .addBearerAuth()
      .addServer('http://localhost:3000', 'Local')
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('docs', app, document, {
      customCssUrl: 'https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.0.0/swagger-ui.min.css',
      customSiteTitle: 'Jascube HMS API Docs',
    });
  }

  // ── WebSocket support ────────────────────────────────────
  app.useWebSocketAdapter(new (require('@nestjs/platform-socket.io').IoAdapter)(app));

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  console.log(`🏨 Jascube HMS API running on http://localhost:${port}`);
  console.log(`📚 API docs: http://localhost:${port}/docs`);
}

bootstrap();
