// ============================================================
// Jascube HMS — API Client
// Axios with JWT bearer, 401 auto-refresh, request queuing
// Type-safe API methods for every backend endpoint
// ============================================================

import axios, {
  AxiosInstance, AxiosRequestConfig, InternalAxiosRequestConfig,
  AxiosResponse, AxiosError,
} from 'axios';
import Cookies from 'js-cookie';

// ── Types ─────────────────────────────────────────────────────
export interface ApiResponse<T = any> {
  data: T;
  meta?: { total: number; page: number; limit: number; pages: number };
}

export interface PaginationParams {
  page?: number;
  limit?: number;
}

// ── Axios instance ────────────────────────────────────────────
const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';

export const apiClient: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  timeout: 15_000,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true, // include HTTP-only refresh cookie
});

// ── Token store (in-memory — not localStorage) ────────────────
let accessToken: string | null = null;
let isRefreshing = false;
let failedQueue: Array<{ resolve: (t: string) => void; reject: (e: any) => void }> = [];

export function setAccessToken(token: string) {
  accessToken = token;
}
export function clearAccessToken() {
  accessToken = null;
}

function processQueue(error: any, token: string | null) {
  failedQueue.forEach(({ resolve, reject }) =>
    error ? reject(error) : resolve(token!),
  );
  failedQueue = [];
}

// ── Request interceptor: attach Bearer token ──────────────────
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    if (accessToken) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }
    // Idempotency key for mutating requests
    if (['post', 'put', 'patch'].includes(config.method ?? '')) {
      config.headers['X-Idempotency-Key'] ??= crypto.randomUUID();
    }
    return config;
  },
);

// ── Response interceptor: refresh on 401 ─────────────────────
apiClient.interceptors.response.use(
  (response: AxiosResponse) => response,
  async (error: AxiosError) => {
    const original = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    if (error.response?.status !== 401 || original._retry) {
      return Promise.reject(error);
    }

    // Skip refresh loop for /auth routes
    if (original.url?.includes('/auth/')) {
      clearAccessToken();
      if (typeof window !== 'undefined') window.location.href = '/login';
      return Promise.reject(error);
    }

    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        failedQueue.push({
          resolve: (token) => {
            original.headers.Authorization = `Bearer ${token}`;
            resolve(apiClient(original));
          },
          reject,
        });
      });
    }

    original._retry = true;
    isRefreshing = true;

    try {
      const { data } = await apiClient.post<{ accessToken: string }>('/auth/refresh');
      setAccessToken(data.accessToken);
      processQueue(null, data.accessToken);
      original.headers.Authorization = `Bearer ${data.accessToken}`;
      return apiClient(original);
    } catch (refreshError) {
      processQueue(refreshError, null);
      clearAccessToken();
      if (typeof window !== 'undefined') window.location.href = '/login';
      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  },
);

// ── Auth API ──────────────────────────────────────────────────
export const authApi = {
  login: (email: string, password: string) =>
    apiClient.post<{ accessToken: string; role: string; userId: string; email: string }>(
      '/auth/login', { email, password },
    ),
  logout: () => apiClient.post('/auth/logout'),
  refresh: () => apiClient.post<{ accessToken: string }>('/auth/refresh'),
  me: () => apiClient.get<{ id: string; name: string; email: string; role: string }>('/users/me'),
};

// ── Bookings API ──────────────────────────────────────────────
export const bookingsApi = {
  list: (params?: PaginationParams & {
    status?: string; guestId?: string; roomId?: string;
    from?: string; to?: string; search?: string;
  }) => apiClient.get<ApiResponse<Booking[]>>('/bookings', { params }),

  get: (id: string) => apiClient.get<Booking>(`/bookings/${id}`),

  create: (data: CreateBookingPayload) =>
    apiClient.post<Booking>('/bookings', data),

  update: (id: string, data: Partial<CreateBookingPayload>) =>
    apiClient.patch<Booking>(`/bookings/${id}`, data),

  checkIn: (id: string, data?: { notes?: string }) =>
    apiClient.post<Booking>(`/bookings/${id}/check-in`, data ?? {}),

  checkOut: (id: string) =>
    apiClient.post<Booking>(`/bookings/${id}/check-out`),

  cancel: (id: string, reason: string) =>
    apiClient.post<Booking>(`/bookings/${id}/cancel`, { reason }),

  todayStats: () =>
    apiClient.get<{ arrivals: number; departures: number; inHouse: number; revenueToday: number }>(
      '/bookings/stats/today',
    ),
};

// ── Rooms API ─────────────────────────────────────────────────
export const roomsApi = {
  list: (params?: { status?: string; type?: string; floor?: number }) =>
    apiClient.get<ApiResponse<Room[]>>('/rooms', { params }),

  get: (id: string) => apiClient.get<Room>(`/rooms/${id}`),

  availability: (from: string, to: string) =>
    apiClient.get<Room[]>('/rooms/availability', { params: { from, to } }),

  updateStatus: (id: string, status: string, notes?: string) =>
    apiClient.patch<Room>(`/rooms/${id}/status`, { status, notes }),

  stats: () =>
    apiClient.get<RoomStats>('/rooms/stats'),
};

// ── Guests API ────────────────────────────────────────────────
export const guestsApi = {
  list: (params?: PaginationParams & { search?: string }) =>
    apiClient.get<ApiResponse<Guest[]>>('/guests', { params }),

  get: (id: string) => apiClient.get<Guest>(`/guests/${id}`),

  create: (data: CreateGuestPayload) =>
    apiClient.post<Guest>('/guests', data),

  update: (id: string, data: Partial<CreateGuestPayload>) =>
    apiClient.patch<Guest>(`/guests/${id}`, data),
};

// ── Billing API ───────────────────────────────────────────────
export const billingApi = {
  getFolio: (bookingId: string) =>
    apiClient.get<FolioResponse>(`/billing/${bookingId}/folio`),

  addFolioItem: (bookingId: string, data: AddFolioItemPayload) =>
    apiClient.post(`/billing/${bookingId}/folio-item`, data),

  voidFolioItem: (itemId: string, reason: string) =>
    apiClient.patch(`/billing/folio-item/${itemId}/void`, { reason }),

  generateInvoice: (bookingId: string) =>
    apiClient.post<Invoice>(`/billing/invoice/${bookingId}`),

  getInvoices: (params?: PaginationParams & { status?: string }) =>
    apiClient.get<ApiResponse<Invoice[]>>('/billing/invoices', { params }),

  createStripeIntent: (invoiceId: string) =>
    apiClient.post<{ clientSecret: string; intentId: string }>(
      '/billing/stripe/intent', { invoiceId },
    ),

  recordPayment: (data: RecordPaymentPayload) =>
    apiClient.post<Payment>('/billing/payment', data),

  dailyRevenue: (date?: string) =>
    apiClient.get<DailyRevenue>('/billing/revenue/daily', { params: { date } }),
};

// ── Housekeeping API ──────────────────────────────────────────
export const housekeepingApi = {
  listTasks: (params?: { status?: string; roomId?: string; assignedToId?: string }) =>
    apiClient.get<ApiResponse<HousekeepingTask[]>>('/housekeeping/tasks', { params }),

  createTask: (data: CreateTaskPayload) =>
    apiClient.post<HousekeepingTask>('/housekeeping/tasks', data),

  updateTask: (id: string, data: Partial<CreateTaskPayload> & { status?: string }) =>
    apiClient.patch<HousekeepingTask>(`/housekeeping/tasks/${id}`, data),

  assignTask: (taskId: string, staffId: string) =>
    apiClient.post(`/housekeeping/tasks/${taskId}/assign`, { staffId }),
};

// ── IoT API ───────────────────────────────────────────────────
export const iotApi = {
  getAllDevices: () => apiClient.get<IotDevice[]>('/iot/devices'),

  getRoomTelemetry: (roomNumber: string) =>
    apiClient.get<RoomTelemetry>(`/iot/rooms/${roomNumber}`),

  sendCommand: (roomNumber: string, deviceType: string, command: string, params?: any) =>
    apiClient.post('/iot/command', { roomNumber, deviceType, command, params }),

  setHvac: (roomNumber: string, temperature: number) =>
    apiClient.post('/iot/hvac', { roomNumber, temperature }),
};

// ── Users API ─────────────────────────────────────────────────
export const usersApi = {
  list: () => apiClient.get<ApiResponse<User[]>>('/users'),
  me: () => apiClient.get<User>('/users/me'),
  create: (data: CreateUserPayload) => apiClient.post<User>('/users', data),
  update: (id: string, data: Partial<CreateUserPayload>) =>
    apiClient.patch<User>(`/users/${id}`, data),
  deactivate: (id: string) => apiClient.patch(`/users/${id}/deactivate`),
};

// ── Audit API ─────────────────────────────────────────────────
export const auditApi = {
  list: (params?: PaginationParams & { actorId?: string; entity?: string; from?: string; to?: string }) =>
    apiClient.get<ApiResponse<AuditLogEntry[]>>('/audit', { params }),
  verifyChain: () => apiClient.get<{ valid: boolean; checkedCount: number; brokenAt?: string }>('/audit/verify'),
};

// ── Reports API ───────────────────────────────────────────────
export const reportsApi = {
  occupancy: (from: string, to: string) =>
    apiClient.get<OccupancyReport>('/reports/occupancy', { params: { from, to } }),
  revenue: (period: 'day' | 'week' | 'month') =>
    apiClient.get<RevenueReport>('/reports/revenue', { params: { period } }),
  dashboard: () =>
    apiClient.get<DashboardStats>('/reports/dashboard'),
};

// ── TypeScript Interfaces ─────────────────────────────────────
export interface Booking {
  id: string; bookingRef: string; status: string;
  checkInDate: string; checkOutDate: string; totalNights: number;
  baseAmountNgn: number; totalAmountNgn: number; vatNgn: number;
  adults: number; children: number; specialRequests?: string;
  source?: string; actualCheckIn?: string; actualCheckOut?: string;
  createdAt: string; updatedAt: string;
  guest: Guest; room: Pick<Room, 'id' | 'number' | 'type'>;
  folioItems?: FolioItem[]; invoices?: Invoice[]; payments?: Payment[];
}
export interface CreateBookingPayload {
  guestId: string; roomId: string;
  checkInDate: string; checkOutDate: string;
  adults: number; children?: number;
  specialRequests?: string; source?: string;
  discountNgn?: number; depositNgn?: number;
}
export interface Room {
  id: string; number: string; floor: number;
  type: 'STANDARD' | 'DELUXE' | 'SUITE' | 'PENTHOUSE';
  status: 'AVAILABLE' | 'OCCUPIED' | 'CLEANING' | 'MAINTENANCE' | 'OUT_OF_ORDER';
  baseRateNgn: number; maxOccupancy: number;
  amenities: string[]; isActive: boolean;
}
export interface RoomStats {
  total: number; available: number; occupied: number;
  cleaning: number; maintenance: number; occupancyRate: number;
}
export interface Guest {
  id: string; firstName: string; lastName: string;
  email?: string; phone?: string; nationalId?: string;
  nationality?: string; vipTier?: string;
  gdprConsent: boolean; blacklisted: boolean;
  createdAt: string;
}
export interface CreateGuestPayload {
  firstName: string; lastName: string; email?: string;
  phone?: string; nationalId?: string; nationality?: string;
  gdprConsent: boolean;
}
export interface FolioItem {
  id: string; category: string; description: string;
  quantity: number; unitPrice: number; totalPrice: number;
  vatAmount: number; postedAt: string; voidedAt?: string;
}
export interface Invoice {
  id: string; invoiceNumber: string; status: string;
  subtotalNgn: number; vatNgn: number; totalNgn: number;
  amountPaidNgn: number; balanceNgn: number;
  issuedAt: string; paidAt?: string;
}
export interface Payment {
  id: string; method: string; amountNgn: number;
  reference?: string; processedAt: string; status: string;
}
export interface FolioResponse {
  booking: Booking; subtotal: number; vatTotal: number;
  total: number; paid: number; balance: number;
}
export interface AddFolioItemPayload {
  category: string; description: string;
  quantity?: number; unitPrice: number;
}
export interface RecordPaymentPayload {
  invoiceId: string; amountNgn: number; method: string;
  reference?: string; idempotencyKey?: string; notes?: string;
}
export interface DailyRevenue {
  date: string;
  byMethod: Array<{ method: string; _sum: { amountNgn: number }; _count: number }>;
  totalNgn: number;
}
export interface HousekeepingTask {
  id: string; type: string; status: string; priority: string;
  title: string; notes?: string; estimatedMin?: number;
  startedAt?: string; completedAt?: string;
  roomId: string; assignedToId?: string;
  room?: { number: string }; assignedTo?: { name: string };
}
export interface CreateTaskPayload {
  roomId: string; type: string; priority: string;
  title: string; notes?: string; estimatedMin?: number;
  assignedToId?: string; scheduledFor?: string;
}
export interface IotDevice {
  id: string; mqttTopic: string; type: string; label: string;
  isOnline: boolean; lastSeen?: string;
  readings?: Array<{ metric: string; value: number; unit?: string; recordedAt: string }>;
}
export interface RoomTelemetry {
  roomNumber: string;
  readings: Array<{ metric: string; value: number; unit?: string; device: { type: string } }>;
}
export interface User {
  id: string; name: string; email: string; role: string;
  isActive: boolean; mfaEnabled: boolean; lastLoginAt?: string;
}
export interface CreateUserPayload {
  name: string; email: string; role: string; password?: string;
}
export interface AuditLogEntry {
  id: string; action: string; entity: string; entityId?: string;
  actorEmail?: string; ipAddress?: string; hash: string;
  timestamp: string; actor?: { name: string; email: string };
}
export interface DashboardStats {
  occupancyRate: number; occupiedRooms: number; totalRooms: number;
  revPAR: number; arrivalsToday: number; departuresToday: number;
  revenueToday: number; revenueThisWeek: number;
  pendingTasks: number; iotAlerts: number;
  revenueChart: Array<{ date: string; amount: number }>;
  occupancyByType: Array<{ type: string; rate: number }>;
}
export interface OccupancyReport {
  from: string; to: string; averageOccupancy: number;
  byDay: Array<{ date: string; rate: number; rooms: number }>;
  byType: Array<{ type: string; rate: number }>;
}
export interface RevenueReport {
  period: string; totalNgn: number; revPAR: number; adr: number;
  byDay: Array<{ date: string; amount: number }>;
  byCategory: Array<{ category: string; amount: number }>;
}
