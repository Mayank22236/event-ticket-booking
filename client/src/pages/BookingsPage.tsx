import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, MapPin, Ticket, RefreshCw } from 'lucide-react';
import { api, errorMessage } from '../api';
import { Modal } from '../components/Modal';
import { useClock } from '../hooks/useClock';
import { money, eventDate } from '../utils/format';
import type { Booking } from '../types';
export function BookingsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<Booking | null>(null);
  const [busy, setBusy] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const [notice, setNotice] = useState('');
  const now = useClock();
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    api
      .get('/bookings/me', { signal: controller.signal })
      .then(({ data }) => setBookings(data.bookings))
      .catch((err) => {
        if (!controller.signal.aborted) setError(errorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);
  const canCancel = (booking: Booking) =>
    booking.status === 'confirmed' &&
    !!booking.event &&
    new Date(booking.event.dateTime).getTime() > now;
  async function cancel() {
    if (!selected || !canCancel(selected) || busy) return;
    setBusy(true);
    setCancelError('');
    try {
      await api.post(`/bookings/${selected._id}/cancel`);
      setNotice(
        `Booking cancelled. ${selected.tickets} ticket${selected.tickets === 1 ? '' : 's'} returned to availability.`,
      );
      setSelected(null);
      setAttempt((n) => n + 1);
    } catch (err) {
      setCancelError(errorMessage(err));
      setAttempt((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="page-shell bookings-page">
      <div className="admin-heading">
        <div>
          <span className="eyebrow">YOUR NEXT GREAT MEMORIES</span>
          <h1>Plans to look forward to.</h1>
          <p className="muted">
            Your tickets, all in one place. Cancel anytime before the event
            starts.
          </p>
        </div>
        <button
          className="secondary"
          disabled={loading}
          onClick={() => setAttempt((n) => n + 1)}
        >
          <RefreshCw size={16} />
          Refresh bookings
        </button>
      </div>
      {notice && (
        <div className="alert success" role="status">
          {notice}
        </div>
      )}
      {error ? (
        <div className="empty-state" role="alert">
          <p>{error}</p>
          <button className="primary" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </div>
      ) : loading ? (
        <div className="empty-state" role="status">
          Loading your bookings…
        </div>
      ) : !bookings.length ? (
        <div className="empty-state">
          <Ticket size={40} />
          <h3>Your next experience is waiting.</h3>
          <p>Book an event and your tickets will appear here.</p>
          <Link to="/events" className="primary">
            Explore events
          </Link>
        </div>
      ) : (
        <div className="bookings-list">
          {bookings.map((booking) => (
            <article className="booking-card" key={booking._id}>
              <div className="booking-icon">
                <Ticket size={28} />
              </div>
              <div className="booking-details">
                <div className="booking-top">
                  <span className="eyebrow">
                    {booking.event?.eventCode ?? 'EVENT UNAVAILABLE'}
                  </span>
                  <span
                    className={`status-badge ${booking.status === 'cancelled' ? 'past' : ''}`}
                  >
                    {booking.status === 'cancelled' ? 'Cancelled' : 'Confirmed'}
                  </span>
                </div>
                <h2>{booking.event?.name ?? 'Event unavailable'}</h2>
                {booking.event && (
                  <>
                    <p>
                      <MapPin size={15} />
                      {booking.event.venue}
                    </p>
                    <p>
                      <CalendarDays size={15} />
                      {eventDate(booking.event.dateTime)}
                    </p>
                  </>
                )}
                <small className="booking-reference">
                  Booking #{booking._id.slice(-8).toUpperCase()} · Booked{' '}
                  {eventDate(booking.bookedAt)}
                </small>
              </div>
              <div className="booking-price">
                <small>
                  {booking.tickets} ticket{booking.tickets === 1 ? '' : 's'} ×{' '}
                  {money(booking.unitPrice)}
                </small>
                <strong>{money(booking.totalPrice)}</strong>
                {canCancel(booking) ? (
                  <button
                    className="secondary"
                    onClick={() => {
                      setCancelError('');
                      setSelected(booking);
                    }}
                  >
                    Cancel booking
                  </button>
                ) : (
                  <span className="field-note">
                    {booking.status === 'cancelled'
                      ? 'Tickets returned'
                      : 'Cancellation closed'}
                  </span>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      {selected && (
        <Modal
          title="Cancel this booking?"
          busy={busy}
          close={() => setSelected(null)}
        >
          <p className="modal-description">
            Cancel {selected.tickets} ticket{selected.tickets === 1 ? '' : 's'}{' '}
            for <strong>{selected.event?.name}</strong>? The tickets will become
            available to others.
          </p>
          {cancelError && (
            <div className="alert error" role="alert">
              {cancelError}
            </div>
          )}
          {!canCancel(selected) && (
            <div className="alert error" role="alert">
              This event has started. Cancellation is closed.
            </div>
          )}
          <div className="modal-footer">
            <button
              className="secondary"
              onClick={() => setSelected(null)}
              disabled={busy}
            >
              Keep booking
            </button>
            <button
              className="primary destructive"
              onClick={cancel}
              disabled={busy || !canCancel(selected)}
            >
              {busy ? 'Cancelling…' : 'Yes, cancel booking'}
            </button>
          </div>
        </Modal>
      )}
    </main>
  );
}
