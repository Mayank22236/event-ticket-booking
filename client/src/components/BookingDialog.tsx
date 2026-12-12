import { useState, type FormEvent } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import { CalendarDays, MapPin } from 'lucide-react';
import { Modal } from './Modal';
import { useClock } from '../hooks/useClock';
import { api, errorMessage } from '../api';
import type { Event } from '../types';
import { money, eventDate } from '../utils/format';
export function BookingDialog({
  event,
  close,
  onSuccess,
}: {
  event: Event;
  close: () => void;
  onSuccess: (tickets: number, total: number) => void;
}) {
  const [quantity, setQuantity] = useState('1');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [uncertain, setUncertain] = useState(false);
  const now = useClock();
  const tickets = Number(quantity);
  const valid =
    Number.isInteger(tickets) &&
    tickets >= 1 &&
    tickets <= event.seatsAvailable;
  const started = new Date(event.dateTime).getTime() <= now;
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid || started || busy || uncertain) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post(`/events/${event._id}/book`, { tickets });
      onSuccess(data.booking.tickets, data.booking.totalPrice);
    } catch (err) {
      setError(errorMessage(err));
      // A lost response is not proof that a transaction failed. Avoid a blind retry.
      if (axios.isAxiosError(err) && !err.response) setUncertain(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title="Make it a plan." busy={busy} close={close}>
      <div className="booking-event">
        <span className="eyebrow">
          {event.category} · {event.eventCode}
        </span>
        <h3>{event.name}</h3>
        <p>
          <MapPin size={15} />
          {event.venue}
        </p>
        <p>
          <CalendarDays size={15} />
          {eventDate(event.dateTime)}
        </p>
      </div>
      <form onSubmit={submit}>
        <label>
          Number of tickets
          <input
            type="number"
            min="1"
            max={event.seatsAvailable}
            step="1"
            required
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            autoFocus
            disabled={busy || uncertain}
          />
        </label>
        <p className="field-note quantity-note">
          {event.seatsAvailable} seats available · {money(event.ticketPrice)}{' '}
          per ticket
        </p>
        <div className="booking-total">
          <span>Estimated total</span>
          <strong>
            {valid
              ? money((Math.round(event.ticketPrice * 100) * tickets) / 100)
              : '—'}
          </strong>
        </div>
        <p className="field-note">
          The current event price is saved when your booking is confirmed. You
          can cancel before the event starts.
        </p>
        {started && (
          <div className="alert error" role="alert">
            This event has started. Booking is closed.
          </div>
        )}
        {error && (
          <div className="alert error" role="alert">
            {error}
          </div>
        )}
        {uncertain && (
          <p className="alert error">
            We couldn’t confirm the result.{' '}
            <Link to="/bookings">Check My Bookings</Link> before making another
            booking.
          </p>
        )}
        <div className="modal-footer">
          <button
            className="secondary"
            type="button"
            onClick={close}
            disabled={busy}
          >
            Back
          </button>
          <button
            className="primary"
            disabled={busy || !valid || started || uncertain}
          >
            {busy ? 'Confirming…' : 'Confirm booking'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
