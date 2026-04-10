'use client';
// ============================================================
// Jascube HMS — Housekeeping Page
// Kanban-style task board connected to /housekeeping/tasks
// Create, assign, update status · Staff workload view
// ============================================================

import { useState }                            from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm }                             from 'react-hook-form';
import { zodResolver }                         from '@hookform/resolvers/zod';
import { z }                                   from 'zod';
import { motion, AnimatePresence }             from 'framer-motion';
import { toast }                               from 'sonner';
import { housekeepingApi, roomsApi, usersApi, type HousekeepingTask } from '@/lib/api/client';
import { format, parseISO }                    from 'date-fns';

const PRIORITY = {
  LOW:    { label: 'Low',    color: '#3ecf8e', dot: '#3ecf8e' },
  MEDIUM: { label: 'Medium', color: '#f59e0b', dot: '#f59e0b' },
  HIGH:   { label: 'High',   color: '#ef4444', dot: '#ef4444' },
  URGENT: { label: 'Urgent', color: '#a78bfa', dot: '#a78bfa' },
};

const STATUS_COLS = [
  { key: 'OPEN',        label: 'Open',        color: 'var(--text-muted)' },
  { key: 'IN_PROGRESS', label: 'In Progress', color: 'var(--warning)'    },
  { key: 'COMPLETED',   label: 'Done',        color: 'var(--success)'    },
];

const TASK_TYPES = ['TURNOVER', 'DEEP_CLEAN', 'ROUTINE', 'LINEN_CHANGE', 'MINIBAR_RESTOCK', 'MAINTENANCE_FOLLOW_UP'];

const taskSchema = z.object({
  roomId:       z.string().min(1),
  type:         z.string().min(1),
  priority:     z.string().default('MEDIUM'),
  title:        z.string().min(3),
  notes:        z.string().optional(),
  estimatedMin: z.coerce.number().min(5).optional(),
  assignedToId: z.string().optional(),
});
type TaskForm = z.infer<typeof taskSchema>;

function TaskCard({ task, onUpdate }: { task: HousekeepingTask; onUpdate: (id: string, status: string) => void }) {
  const p = PRIORITY[task.priority as keyof typeof PRIORITY] ?? PRIORITY.MEDIUM;
  const fmtTime = (d?: string) => { try { return d ? format(parseISO(d), 'HH:mm') : null; } catch { return null; } };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      style={{
        background: 'var(--surface-2)',
        border: '1px solid var(--border-soft)',
        borderLeft: `3px solid ${p.color}`,
        borderRadius: 'var(--r-md)', padding: '12px 14px',
        marginBottom: 8, cursor: 'default',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
        <div style={{ fontWeight: 500, fontSize: 13.5, color: 'var(--text-primary)', flex: 1, marginRight: 8, lineHeight: 1.3 }}>{task.title}</div>
        <div style={{ display: 'flex', gap: 4 }}>
          {task.status === 'OPEN' && (
            <button className="btn btn-sm" style={{ padding: '3px 8px', fontSize: 11, background: 'rgba(245,158,11,0.15)', color: 'var(--warning)', border: '1px solid rgba(245,158,11,0.25)' }}
              onClick={() => onUpdate(task.id, 'IN_PROGRESS')}>Start</button>
          )}
          {task.status === 'IN_PROGRESS' && (
            <button className="btn btn-sm" style={{ padding: '3px 8px', fontSize: 11, background: 'rgba(62,207,142,0.15)', color: 'var(--success)', border: '1px solid rgba(62,207,142,0.25)' }}
              onClick={() => onUpdate(task.id, 'COMPLETED')}>Done</button>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
        <span style={{ fontSize: 11, color: 'var(--text-muted)', background: 'var(--surface-3)', padding: '2px 8px', borderRadius: 4 }}>
          Rm {task.room?.number ?? task.roomId.slice(0, 6)}
        </span>
        <span style={{ fontSize: 11, color: p.color, display: 'flex', alignItems: 'center', gap: 3 }}>
          <span style={{ width: 5, height: 5, borderRadius: '50%', background: p.color }} />
          {p.label}
        </span>
        {task.estimatedMin && (
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>~{task.estimatedMin}min</span>
        )}
      </div>

      {task.notes && (
        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6, lineHeight: 1.4 }}>{task.notes}</div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
        {task.assignedTo ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <div style={{ width: 18, height: 18, borderRadius: '50%', background: 'var(--surface-4)', border: '1px solid var(--border-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 8, fontWeight: 700, color: 'var(--text-muted)' }}>
              {task.assignedTo.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
            </div>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{task.assignedTo.name}</span>
          </div>
        ) : (
          <span style={{ fontSize: 11, color: 'var(--text-muted)', fontStyle: 'italic' }}>Unassigned</span>
        )}
        {fmtTime(task.completedAt) && (
          <span style={{ fontSize: 10, color: 'var(--success)', fontFamily: 'var(--font-mono)' }}>✓ {fmtTime(task.completedAt)}</span>
        )}
      </div>
    </motion.div>
  );
}

export default function HousekeepingPage() {
  const qc = useQueryClient();
  const [showNew, setShowNew] = useState(false);
  const [filterPriority, setFilterPriority] = useState('');

  const { data: tasks, isLoading } = useQuery({
    queryKey: ['housekeeping-tasks'],
    queryFn: () => housekeepingApi.listTasks({ limit: 100 } as any).then(r => r.data.data),
    refetchInterval: 15_000,
  });

  const { data: rooms }  = useQuery({ queryKey: ['rooms-all'], queryFn: () => roomsApi.list().then(r => r.data.data) });
  const { data: staffList } = useQuery({ queryKey: ['users-list'], queryFn: () => usersApi.list().then(r => r.data.data) });

  const updateMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => housekeepingApi.updateTask(id, { status }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['housekeeping-tasks'] }); },
    onError: (e: any) => toast.error(e?.response?.data?.message ?? 'Update failed'),
  });

  const createMut = useMutation({
    mutationFn: housekeepingApi.createTask,
    onSuccess: () => { toast.success('Task created'); qc.invalidateQueries({ queryKey: ['housekeeping-tasks'] }); setShowNew(false); reset(); },
    onError: (e: any) => toast.error(e?.response?.data?.message ?? 'Failed to create task'),
  });

  const { register, handleSubmit, reset, formState: { errors } } = useForm<TaskForm>({
    resolver: zodResolver(taskSchema),
    defaultValues: { priority: 'MEDIUM', estimatedMin: 30 },
  });

  const filteredTasks = (tasks ?? []).filter(t => !filterPriority || t.priority === filterPriority);

  // Summary stats
  const stats = {
    open:       (tasks ?? []).filter(t => t.status === 'OPEN').length,
    inProgress: (tasks ?? []).filter(t => t.status === 'IN_PROGRESS').length,
    done:       (tasks ?? []).filter(t => t.status === 'COMPLETED').length,
    urgent:     (tasks ?? []).filter(t => t.priority === 'URGENT').length,
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 24 }}>
        <div>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 400, margin: 0, letterSpacing: '-0.02em' }}>Housekeeping</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 3 }}>Task management and staff assignments</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowNew(true)}>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M7 1v12M1 7h12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>
          Assign Task
        </button>
      </div>

      {/* Summary */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 24 }}>
        {[
          { label: 'Open',        value: stats.open,       color: 'var(--text-secondary)' },
          { label: 'In Progress', value: stats.inProgress, color: 'var(--warning)'        },
          { label: 'Completed',   value: stats.done,       color: 'var(--success)'        },
          { label: 'Urgent',      value: stats.urgent,     color: '#a78bfa'               },
        ].map(s => (
          <div key={s.label} className="card" style={{ padding: '14px 18px' }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.7px', marginBottom: 6 }}>{s.label}</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 400, color: s.color, letterSpacing: '-0.04em', lineHeight: 1 }}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* Filter */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <select className="input" style={{ maxWidth: 160 }} value={filterPriority} onChange={e => setFilterPriority(e.target.value)}>
          <option value="">All priorities</option>
          {Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </div>

      {/* Kanban board */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16 }}>
        {STATUS_COLS.map(col => {
          const colTasks = filteredTasks.filter(t => t.status === col.key);
          return (
            <div key={col.key}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, paddingBottom: 10, borderBottom: '1px solid var(--border-soft)' }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: col.color }} />
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.7px' }}>{col.label}</span>
                <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--text-muted)', background: 'var(--surface-3)', padding: '2px 8px', borderRadius: 10 }}>{colTasks.length}</span>
              </div>
              <AnimatePresence>
                {isLoading
                  ? Array(3).fill(0).map((_, i) => <div key={i} className="skeleton" style={{ height: 80, marginBottom: 8, borderRadius: 'var(--r-md)' }} />)
                  : colTasks.length === 0
                    ? <div style={{ padding: '20px 0', textAlign: 'center', fontSize: 13, color: 'var(--text-muted)', fontStyle: 'italic' }}>No tasks</div>
                    : colTasks.map(t => (
                      <TaskCard key={t.id} task={t} onUpdate={(id, status) => updateMut.mutate({ id, status })} />
                    ))
                }
              </AnimatePresence>
            </div>
          );
        })}
      </div>

      {/* New Task modal */}
      <AnimatePresence>
        {showNew && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}
            onClick={e => e.target === e.currentTarget && setShowNew(false)}
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }} transition={{ duration: 0.2 }}
              className="card" style={{ width: '100%', maxWidth: 480, padding: 28 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20 }}>
                <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 400, margin: 0 }}>New Task</h3>
                <button className="btn btn-ghost btn-sm" onClick={() => { setShowNew(false); reset(); }}>✕</button>
              </div>
              <form onSubmit={handleSubmit(d => createMut.mutate(d as any))}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.7px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>Title *</label>
                    <input {...register('title')} className="input" placeholder="e.g. Turnover clean — Room 204" />
                    {errors.title && <p style={{ color: 'var(--danger)', fontSize: 12, marginTop: 4 }}>{errors.title.message}</p>}
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.7px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>Room *</label>
                    <select {...register('roomId')} className="input">
                      <option value="">Select room…</option>
                      {rooms?.map(r => <option key={r.id} value={r.id}>Room {r.number} ({r.status})</option>)}
                    </select>
                    {errors.roomId && <p style={{ color: 'var(--danger)', fontSize: 12, marginTop: 4 }}>Required</p>}
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.7px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>Type</label>
                    <select {...register('type')} className="input">
                      {TASK_TYPES.map(t => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.7px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>Priority</label>
                    <select {...register('priority')} className="input">
                      {Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.7px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>Est. Minutes</label>
                    <input {...register('estimatedMin')} type="number" className="input" min={5} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.7px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>Assign To</label>
                    <select {...register('assignedToId')} className="input">
                      <option value="">Unassigned</option>
                      {staffList?.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                    </select>
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.7px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>Notes</label>
                    <textarea {...register('notes')} className="input" rows={2} style={{ resize: 'none' }} placeholder="Special instructions…" />
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 10, marginTop: 20, justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-ghost" onClick={() => { setShowNew(false); reset(); }}>Cancel</button>
                  <button type="submit" className="btn btn-primary" disabled={createMut.isPending}>
                    {createMut.isPending ? <span className="spinner" style={{ width: 14, height: 14 }} /> : 'Create Task'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
