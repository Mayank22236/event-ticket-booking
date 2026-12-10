import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  CalendarDays,
  Users,
  X,
  RefreshCw,
} from 'lucide-react';
import { api, errorMessage } from '../api';
import { categories, type Event } from '../types';
import { eventDate, money } from './EventsPage';
function Modal({
  title,
  close,
  busy,
  children,
}: {
  title: string;
  close: () => void;
  busy: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="modal"
      aria-labelledby="modal-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="modal-header">
        <h2 id="modal-title">{title}</h2>
        <button
          className="icon-button"
          aria-label="Close dialog"
          onClick={close}
          disabled={busy}
        >
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
function localDate(iso: string) {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
type Action =
  { kind: 'create' } | { kind: 'edit' | 'seats' | 'delete'; event: Event };
export function AdminPage() {
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [action, setAction] = useState<Action | null>(null);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    api
      .get('/events', {
        params: { includePast: 'true' },
        signal: controller.signal,
      })
      .then(({ data }) => setEvents(data.events))
      .catch((err) => {
        if (!controller.signal.aborted) setError(errorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [revision]);
  function open(next: Action) {
    setFormError('');
    setNotice('');
    setAction(next);
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!action) return;
    setBusy(true);
    setFormError('');
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      if (action.kind === 'delete')
        await api.delete(`/events/${action.event._id}`);
      else if (action.kind === 'seats')
        await api.post(`/events/${action.event._id}/add-seats`, {
          seats: Number(data.seats),
        });
      else {
        const payload = {
          ...data,
          dateTime: new Date(String(data.dateTime)).toISOString(),
          ticketPrice: Number(data.ticketPrice),
          ...(action.kind === 'create' && {
            seatsAvailable: Number(data.seatsAvailable),
          }),
        };
        if (action.kind === 'create') await api.post('/events', payload);
        else await api.put(`/events/${action.event._id}`, payload);
      }
      setNotice(
        action.kind === 'delete'
          ? 'Event deleted.'
          : action.kind === 'seats'
            ? 'Seats added successfully.'
            : action.kind === 'create'
              ? 'Your event is ready to discover.'
              : 'Event updated successfully.',
      );
      setAction(null);
      setRevision((v) => v + 1);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  const current = action && action.kind !== 'create' ? action.event : undefined;
  return (
    <main className="page-shell admin-page">
      <div className="admin-heading">
        <div>
          <span className="eyebrow">ADMIN WORKSPACE</span>
          <h1>Make good things happen.</h1>
          <p className="muted">
            Create experiences, keep details fresh, and make room for more.
          </p>
        </div>
        <button className="primary" onClick={() => open({ kind: 'create' })}>
          <Plus size={18} />
          Create event
        </button>
      </div>
      <div className="stats-grid">
        <div className="stat">
          <CalendarDays />
          <div>
            <small>TOTAL EVENTS</small>
            <strong>{loading ? '—' : events.length}</strong>
          </div>
        </div>
        <div className="stat">
          <CalendarDays />
          <div>
            <small>UPCOMING</small>
            <strong>
              {loading
                ? '—'
                : events.filter((e) => new Date(e.dateTime) > new Date())
                    .length}
            </strong>
          </div>
        </div>
        <div className="stat">
          <Users />
          <div>
            <small>UPCOMING SEATS AVAILABLE</small>
            <strong>
              {loading
                ? '—'
                : events
                    .filter((e) => new Date(e.dateTime) > new Date())
                    .reduce((sum, e) => sum + e.seatsAvailable, 0)
                    .toLocaleString()}
            </strong>
          </div>
        </div>
      </div>
      {notice && (
        <div className="alert success" role="status">
          {notice}
        </div>
      )}
      <section className="admin-list">
        <div className="table-heading">
          <h2>Your events</h2>
          <button
            className="secondary"
            disabled={loading}
            onClick={() => setRevision((v) => v + 1)}
          >
            <RefreshCw size={15} />
            Refresh
          </button>
        </div>
        {error ? (
          <div className="empty-state" role="alert">
            <p>{error}</p>
          </div>
        ) : loading ? (
          <div className="empty-state" role="status">
            Loading events…
          </div>
        ) : !events.length ? (
          <div className="empty-state">
            <CalendarDays size={38} />
            <h3>Start with your first event.</h3>
            <p>Give people something to look forward to.</p>
            <button
              className="primary"
              onClick={() => open({ kind: 'create' })}
            >
              <Plus size={17} />
              Create event
            </button>
          </div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Date & venue</th>
                  <th>Price</th>
                  <th>Seats</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => (
                  <tr key={event._id}>
                    <td>
                      <strong>{event.name}</strong>
                      <small>
                        {event.eventCode} · {event.category}
                      </small>
                    </td>
                    <td>
                      {eventDate(event.dateTime)}
                      <small>{event.venue}</small>
                    </td>
                    <td>{money(event.ticketPrice)}</td>
                    <td>{event.seatsAvailable.toLocaleString()}</td>
                    <td>
                      <span
                        className={`status-badge ${new Date(event.dateTime) <= new Date() ? 'past' : ''}`}
                      >
                        {new Date(event.dateTime) <= new Date()
                          ? 'Started / past'
                          : 'Upcoming'}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          className="icon-button"
                          aria-label={`Edit ${event.name}`}
                          title="Edit event"
                          onClick={() => open({ kind: 'edit', event })}
                        >
                          <Pencil size={17} />
                        </button>
                        <button
                          className="icon-button"
                          aria-label={`Add seats to ${event.name}`}
                          title="Add seats"
                          onClick={() => open({ kind: 'seats', event })}
                        >
                          <Plus size={18} />
                        </button>
                        <button
                          className="icon-button danger"
                          aria-label={`Delete ${event.name}`}
                          title="Delete event"
                          onClick={() => open({ kind: 'delete', event })}
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {action && (
        <Modal
          busy={busy}
          close={() => setAction(null)}
          title={
            action.kind === 'create'
              ? 'Create an experience'
              : action.kind === 'edit'
                ? 'Edit event'
                : action.kind === 'seats'
                  ? 'Make room for more'
                  : 'Delete this event?'
          }
        >
          <form onSubmit={submit}>
            {action.kind === 'delete' ? (
              <p className="modal-description">
                Delete <strong>{current!.name}</strong>? This action cannot be
                undone.
              </p>
            ) : action.kind === 'seats' ? (
              <>
                <p className="modal-description">
                  {current!.name} currently has{' '}
                  <strong>{current!.seatsAvailable}</strong> seats available.
                </p>
                <label>
                  Seats to add
                  <input
                    type="number"
                    name="seats"
                    min="1"
                    max="10000000"
                    step="1"
                    required
                    autoFocus
                    placeholder="e.g. 50"
                  />
                </label>
              </>
            ) : (
              <div className="form-grid">
                <label className="span-two">
                  Event name
                  <input
                    name="name"
                    required
                    maxLength={120}
                    defaultValue={current?.name}
                    placeholder="Live Music Night"
                    autoFocus
                  />
                </label>
                <label>
                  Event code
                  <input
                    name="eventCode"
                    required
                    maxLength={40}
                    pattern="[A-Za-z0-9_-]+"
                    defaultValue={current?.eventCode}
                    placeholder="MUSIC001"
                  />
                </label>
                <label>
                  Category
                  <select
                    name="category"
                    defaultValue={current?.category ?? 'concert'}
                  >
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c[0].toUpperCase() + c.slice(1)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="span-two">
                  Venue
                  <input
                    name="venue"
                    required
                    maxLength={200}
                    defaultValue={current?.venue}
                    placeholder="Venue name, city"
                  />
                </label>
                <label className="span-two">
                  Date and time (your local timezone)
                  <input
                    type="datetime-local"
                    name="dateTime"
                    required
                    defaultValue={
                      current ? localDate(current.dateTime) : undefined
                    }
                  />
                </label>
                <label>
                  Ticket price (₹)
                  <input
                    type="number"
                    name="ticketPrice"
                    min="0"
                    max="10000000"
                    step="0.01"
                    required
                    defaultValue={current?.ticketPrice}
                    placeholder="500"
                  />
                </label>
                {action.kind === 'create' ? (
                  <label>
                    Available seats
                    <input
                      type="number"
                      name="seatsAvailable"
                      min="0"
                      max="10000000"
                      step="1"
                      required
                      placeholder="100"
                    />
                  </label>
                ) : (
                  <p className="field-note">
                    Use “Add seats” to increase availability safely.
                  </p>
                )}
              </div>
            )}
            {formError && (
              <div className="alert error" role="alert">
                {formError}
              </div>
            )}
            <div className="modal-footer">
              <button
                type="button"
                className="secondary"
                onClick={() => setAction(null)}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                className={
                  action.kind === 'delete' ? 'primary destructive' : 'primary'
                }
                disabled={busy}
              >
                {busy
                  ? 'Saving…'
                  : action.kind === 'delete'
                    ? 'Delete event'
                    : action.kind === 'seats'
                      ? 'Add seats'
                      : 'Save event'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </main>
  );
}
