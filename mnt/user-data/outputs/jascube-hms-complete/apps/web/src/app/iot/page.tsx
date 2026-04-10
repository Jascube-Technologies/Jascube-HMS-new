'use client';
// ============================================================
// Jascube HMS — IoT & Smart Rooms Page
// Connected to GET /iot/devices · GET /iot/rooms/:num · POST /iot/command
// WebSocket real-time updates · HVAC/lock/light controls
// ============================================================

import { useState, useEffect, useRef }         from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence }              from 'framer-motion';
import { toast }                               from 'sonner';
import { iotApi, type IotDevice }              from '@/lib/api/client';

const METRIC_DISPLAY: Record<string, { label: string; unit: string; icon: string; good: (v: number) => boolean }> = {
  temperature:  { label: 'Temperature',  unit: '°C',  icon: '🌡', good: v => v >= 18 && v <= 28 },
  humidity:     { label: 'Humidity',     unit: '%',   icon: '💧', good: v => v >= 30 && v <= 60 },
  brightness:   { label: 'Brightness',   unit: '%',   icon: '💡', good: _ => true },
  lock_state:   { label: 'Lock',         unit: '',    icon: '🔐', good: v => v === 1 },
  motion:       { label: 'Motion',       unit: '',    icon: '👁',  good: _ => true },
  door_open:    { label: 'Door',         unit: '',    icon: '🚪', good: v => v === 0 },
};

function DeviceCard({ device, onCommand }: {
  device: IotDevice;
  onCommand: (roomNumber: string, type: string, cmd: string, params?: any) => void;
}) {
  const roomNumber = device.mqttTopic.split('/')[1];
  const latest     = device.readings?.[0];
  const meta       = latest ? METRIC_DISPLAY[latest.metric] : null;
  const isGood     = meta && latest ? meta.good(Number(latest.value)) : true;
  const isFault    = !device.isOnline;

  return (
    <motion.div
      layout
      whileHover={{ y: -2 }}
      transition={{ duration: 0.15 }}
      style={{
        background: isFault ? 'rgba(239,68,68,0.06)' : 'var(--surface-2)',
        border: `1px solid ${isFault ? 'rgba(239,68,68,0.3)' : (isGood ? 'var(--border-soft)' : 'rgba(245,158,11,0.3)')}`,
        borderRadius: 'var(--r-lg)', padding: '18px 20px', cursor: 'default',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
        <div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: 3 }}>Room {roomNumber}</div>
          <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)' }}>{device.label}</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: isFault ? 'var(--danger)' : 'var(--success)', fontWeight: 500 }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'currentColor', animation: device.isOnline ? 'pulse-gold 2s infinite' : 'none' }} />
          {isFault ? 'Offline' : 'Live'}
        </div>
      </div>

      {/* Value display */}
      {latest && meta ? (
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 32, fontWeight: 400, color: isGood ? 'var(--text-primary)' : 'var(--warning)', letterSpacing: '-0.04em', lineHeight: 1 }}>
            {latest.metric === 'lock_state'
              ? (Number(latest.value) === 1 ? 'Locked' : 'Unlocked')
              : latest.metric === 'motion' || latest.metric === 'door_open'
                ? (Number(latest.value) === 1 ? 'Active' : 'Clear')
                : Number(latest.value).toFixed(1)
            }
            {meta.unit && <span style={{ fontSize: 14, fontWeight: 400, color: 'var(--text-muted)', marginLeft: 3 }}>{meta.unit}</span>}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
            {meta.icon} {meta.label}
          </div>
        </div>
      ) : (
        <div style={{ marginBottom: 12, fontSize: 13, color: 'var(--text-muted)', fontStyle: 'italic' }}>
          {isFault ? 'Device offline — no data' : 'Awaiting data…'}
        </div>
      )}

      {/* Quick controls */}
      {device.type === 'hvac' && device.isOnline && (
        <div style={{ display: 'flex', gap: 5 }}>
          {[18, 22, 24, 26].map(t => (
            <button key={t} className="btn btn-sm"
              style={{ padding: '3px 8px', fontSize: 11, background: 'var(--surface-3)', border: '1px solid var(--border-soft)', color: 'var(--text-secondary)', flex: 1 }}
              onClick={() => onCommand(roomNumber, 'hvac', 'SET_SETPOINT', { temperature: t })}>
              {t}°
            </button>
          ))}
        </div>
      )}
      {device.type === 'lock' && device.isOnline && (
        <div style={{ display: 'flex', gap: 6 }}>
          <button className="btn btn-sm" style={{ flex: 1, justifyContent: 'center', padding: '5px', fontSize: 11, background: 'rgba(62,207,142,0.1)', color: 'var(--success)', border: '1px solid rgba(62,207,142,0.25)' }}
            onClick={() => onCommand(roomNumber, 'lock', 'LOCK')}>Lock</button>
          <button className="btn btn-sm" style={{ flex: 1, justifyContent: 'center', padding: '5px', fontSize: 11, background: 'rgba(239,68,68,0.1)', color: 'var(--danger)', border: '1px solid rgba(239,68,68,0.25)' }}
            onClick={() => onCommand(roomNumber, 'lock', 'UNLOCK')}>Unlock</button>
        </div>
      )}
      {device.type === 'light' && device.isOnline && (
        <div style={{ display: 'flex', gap: 5 }}>
          {[0, 25, 50, 75, 100].map(b => (
            <button key={b} className="btn btn-sm"
              style={{ padding: '3px 7px', fontSize: 11, background: b === 0 ? 'var(--surface-3)' : `rgba(201,168,76,${b / 400})`, border: '1px solid var(--border-soft)', color: b === 0 ? 'var(--text-muted)' : 'var(--gold)', flex: 1 }}
              onClick={() => onCommand(roomNumber, 'light', 'SET_BRIGHTNESS', { brightness: b })}>
              {b === 0 ? 'Off' : `${b}%`}
            </button>
          ))}
        </div>
      )}
    </motion.div>
  );
}

export default function IotPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState('');
  const [alerts, setAlerts] = useState<Array<{ id: string; message: string; ts: Date }>>([]);
  const wsRef = useRef<any>(null);

  const { data: devices, isLoading } = useQuery({
    queryKey: ['iot-devices'],
    queryFn: () => iotApi.getAllDevices().then(r => r.data),
    refetchInterval: 10_000,
  });

  // WebSocket real-time feed
  useEffect(() => {
    import('socket.io-client').then(({ io }) => {
      const url = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';
      const socket = io(`${url}/iot`, { transports: ['websocket'], reconnection: true });

      socket.on('connect', () => console.log('IoT WS connected'));

      socket.on('iot:reading', () => {
        qc.invalidateQueries({ queryKey: ['iot-devices'] });
      });

      socket.on('iot:alert', (data: any) => {
        const alert = { id: Date.now().toString(), message: data.message, ts: new Date() };
        setAlerts(prev => [alert, ...prev].slice(0, 10));
        toast.warning(`IoT: ${data.message}`, { duration: 8000 });
      });

      wsRef.current = socket;
    }).catch(() => {});
    return () => { wsRef.current?.disconnect(); };
  }, [qc]);

  const commandMut = useMutation({
    mutationFn: ({ roomNumber, deviceType, command, params }: any) =>
      iotApi.sendCommand(roomNumber, deviceType, command, params),
    onSuccess: (_, vars) => {
      toast.success(`Command sent: ${vars.command} → Room ${vars.roomNumber}`);
      setTimeout(() => qc.invalidateQueries({ queryKey: ['iot-devices'] }), 1500);
    },
    onError: (e: any) => toast.error(e?.response?.data?.message ?? 'Command failed'),
  });

  const filteredDevices = (devices ?? []).filter(d =>
    !filter || d.type === filter
  );

  const online  = (devices ?? []).filter(d => d.isOnline).length;
  const offline = (devices ?? []).filter(d => !d.isOnline).length;

  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 400, margin: 0, letterSpacing: '-0.02em' }}>IoT & Smart Rooms</h2>
        <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 3 }}>Real-time MQTT telemetry · HVAC · Smart locks · Lighting</p>
      </div>

      {/* Broker status + summary */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr auto', gap: 12, marginBottom: 24 }}>
        <div className="card" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.7px', marginBottom: 6 }}>Devices Online</div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 400, color: 'var(--success)', letterSpacing: '-0.04em' }}>{online}</div>
        </div>
        <div className="card" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.7px', marginBottom: 6 }}>Offline / Fault</div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 400, color: offline > 0 ? 'var(--danger)' : 'var(--text-muted)', letterSpacing: '-0.04em' }}>{offline}</div>
        </div>
        <div className="card" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.7px', marginBottom: 6 }}>Active Alerts</div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 400, color: alerts.length > 0 ? 'var(--warning)' : 'var(--text-muted)', letterSpacing: '-0.04em' }}>{alerts.length}</div>
        </div>
        <div className="card" style={{ padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--success)' }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'currentColor', animation: 'pulse-gold 2s infinite' }} />
            MQTT broker live
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>mqtt://10.0.1.5:1883</div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>WebSocket: {wsRef.current?.connected ? '🟢 Connected' : '🔴 Connecting…'}</div>
        </div>
      </div>

      {/* Alerts feed */}
      {alerts.length > 0 && (
        <div style={{ marginBottom: 20, background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.2)', borderRadius: 'var(--r-lg)', padding: '14px 18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--warning)', textTransform: 'uppercase', letterSpacing: '0.7px' }}>⚠ Recent Alerts</div>
            <button className="btn btn-ghost btn-sm" onClick={() => setAlerts([])}>Clear</button>
          </div>
          {alerts.slice(0, 3).map(a => (
            <div key={a.id} style={{ fontSize: 13, color: 'var(--text-secondary)', display: 'flex', gap: 10, padding: '4px 0', borderBottom: '1px solid rgba(245,158,11,0.1)' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-muted)', flexShrink: 0 }}>
                {a.ts.toLocaleTimeString()}
              </span>
              {a.message}
            </div>
          ))}
        </div>
      )}

      {/* Filters */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 18 }}>
        {['', 'hvac', 'lock', 'light', 'sensor'].map(t => (
          <button key={t} className={`btn btn-sm ${filter === t ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setFilter(t)}>
            {t === '' ? 'All' : t.toUpperCase()}
          </button>
        ))}
      </div>

      {/* Device grid */}
      {isLoading ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 14 }}>
          {Array(9).fill(0).map((_, i) => <div key={i} className="skeleton" style={{ height: 140, borderRadius: 'var(--r-lg)' }} />)}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 14 }}>
          <AnimatePresence>
            {filteredDevices.map(d => (
              <DeviceCard key={d.id} device={d}
                onCommand={(roomNumber, deviceType, command, params) =>
                  commandMut.mutate({ roomNumber, deviceType, command, params })
                }
              />
            ))}
          </AnimatePresence>
        </div>
      )}

      {filteredDevices.length === 0 && !isLoading && (
        <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-muted)', fontSize: 14 }}>
          No {filter || ''} devices found — check MQTT broker connection
        </div>
      )}
    </div>
  );
}
