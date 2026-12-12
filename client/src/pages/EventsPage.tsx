import { money, eventDate } from '../utils/format';
import { Link } from 'react-router-dom';
import { BookingDialog } from '../components/BookingDialog';
import { useClock } from '../hooks/useClock';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  CalendarDays,
  MapPin,
  Music2,
  Mic2,
  Trophy,
  Drama,
  Search,
  SlidersHorizontal,
  ArrowUpRight,
  RotateCcw,
} from 'lucide-react';
import { api, errorMessage } from '../api';
import { categories, type Event, type Category } from '../types';
const icons = {
  concert: Music2,
  conference: Mic2,
  sports: Trophy,
  theatre: Drama,
};
export function EventCard({
  event,
  now,
  onBook,
}: {
  event: Event;
  now: number;
  onBook: (event: Event) => void;
}) {
  const Icon = icons[event.category];
  const date = new Date(event.dateTime);
  return (
    <article className="event-card">
      <div className={`event-art art-${event.category}`}>
        <div className="art-orbit" />
        <Icon size={68} strokeWidth={1.1} />
        <span className="category-pill">{event.category}</span>
        <div className="date-badge">
          <strong>{date.getDate()}</strong>
          <span>{date.toLocaleString('en', { month: 'short' })}</span>
        </div>
      </div>
      <div className="event-body">
        <div className="event-meta">
          <span>{event.eventCode}</span>
          <span className={event.seatsAvailable ? 'availability' : 'sold-out'}>
            {event.seatsAvailable
              ? `${event.seatsAvailable.toLocaleString()} seats available`
              : 'Sold out'}
          </span>
        </div>
        <h3>{event.name}</h3>
        <p>
          <MapPin size={15} />
          {event.venue}
        </p>
        <p>
          <CalendarDays size={15} />
          {eventDate(event.dateTime)}
        </p>
        <div className="event-bottom">
          <div>
            <small>PER TICKET</small>
            <strong>
              {event.ticketPrice === 0 ? 'Free' : money(event.ticketPrice)}
            </strong>
          </div>
          <button
            className="primary book-button"
            disabled={event.seatsAvailable === 0 || date.getTime() <= now}
            onClick={() => onBook(event)}
            aria-label={`Book ${event.name}`}
          >
            {date.getTime() <= now
              ? 'Started'
              : event.seatsAvailable === 0
                ? 'Sold out'
                : 'Book tickets'}
            <ArrowUpRight size={16} />
          </button>
        </div>
      </div>
    </article>
  );
}
export function EventsPage() {
  const now = useClock();
  const [selected, setSelected] = useState<Event | null>(null);
  const [notice, setNotice] = useState('');
  const formRef = useRef<HTMLFormElement>(null);
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [category, setCategory] = useState<Category | ''>('');
  const [expanded, setExpanded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    api
      .get('/events/search', {
        params: { ...filters, ...(category && { category }) },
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
  }, [filters, category, attempt]);
  function search(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const entries = Object.fromEntries(new FormData(e.currentTarget)) as Record<
      string,
      string
    >;
    const next: Record<string, string> = {};
    for (const [key, value] of Object.entries(entries)) {
      if (!value.trim()) continue;
      if (key === 'dateFrom' || key === 'dateTo')
        next[key] = new Date(
          `${value}T${key === 'dateTo' ? '23:59:59.999' : '00:00:00'}`,
        ).toISOString();
      else next[key] = value.trim();
    }
    setFilters(next);
  }
  return (
    <main className="page-shell">
      <section className="explore-hero">
        <div>
          <span className="eyebrow">OUT THERE IS YOUR NEXT GREAT STORY</span>
          <h1>
            Find your kind
            <br />
            of <em>good time.</em>
          </h1>
          <p>
            From front-row moments to fresh perspectives.
            <br />
            Discover events that bring you closer.
          </p>
        </div>
        <div className="hero-graphic" aria-hidden="true">
          <div className="hero-circle" />
          <div className="hero-ticket">
            <span>THE BEST PLANS?</span>
            <strong>
              The ones
              <br />
              you show up for.
            </strong>
            <div className="ticket-line" />
            <span>EXPLORE · CONNECT · EXPERIENCE</span>
          </div>
          <span className="hero-star">✳</span>
        </div>
      </section>
      {notice && (
        <div className="alert success booking-notice" role="status">
          <span>{notice}</span>
          <Link to="/bookings">View my bookings →</Link>
        </div>
      )}
      <section className="discovery" aria-labelledby="events-title">
        <div className="section-heading">
          <div>
            <span className="eyebrow">YOUR CALENDAR, BUT BETTER</span>
            <h2 id="events-title">What’s happening next</h2>
          </div>
          <span className="count-label">
            {loading
              ? 'Finding events…'
              : `${events.length} experience${events.length === 1 ? '' : 's'}`}
          </span>
        </div>
        <form ref={formRef} className="search-panel" onSubmit={search}>
          <div className="search-row">
            <label className="search-field">
              <Search size={19} />
              <span className="sr-only">Search event name</span>
              <input name="name" placeholder="Search for an event…" />
            </label>
            <label className="search-field venue-field">
              <MapPin size={19} />
              <span className="sr-only">Venue</span>
              <input name="venue" placeholder="City or venue" />
            </label>
            <button
              type="button"
              className={`filter-button ${expanded ? 'selected' : ''}`}
              onClick={() => setExpanded(!expanded)}
              aria-expanded={expanded}
            >
              <SlidersHorizontal size={17} />
              Filters
            </button>
            <button className="primary">
              Search
              <ArrowUpRight size={16} />
            </button>
          </div>
          <div className="advanced-filters" hidden={!expanded}>
            <label>
              From date
              <input type="date" name="dateFrom" />
            </label>
            <label>
              To date
              <input type="date" name="dateTo" />
            </label>
            <label>
              Min price (₹)
              <input
                type="number"
                name="minPrice"
                min="0"
                step="0.01"
                placeholder="0"
              />
            </label>
            <label>
              Max price (₹)
              <input
                type="number"
                name="maxPrice"
                min="0"
                step="0.01"
                placeholder="Any"
              />
            </label>
          </div>
          <button
            type="reset"
            className="reset-button"
            onClick={() => {
              setFilters({});
              setCategory('');
            }}
          >
            <RotateCcw size={13} />
            Reset filters
          </button>
        </form>
        <div className="category-tabs" aria-label="Event categories">
          <button
            className={!category ? 'active' : ''}
            onClick={() => setCategory('')}
          >
            All experiences
          </button>
          {categories.map((c) => {
            const Icon = icons[c];
            return (
              <button
                key={c}
                className={category === c ? 'active' : ''}
                onClick={() => setCategory(c)}
              >
                <Icon size={16} />
                {c === 'theatre' ? 'Theatre' : c[0].toUpperCase() + c.slice(1)}
              </button>
            );
          })}
        </div>
        {error ? (
          <div className="empty-state" role="alert">
            <h3>We couldn’t load the events.</h3>
            <p>{error}</p>
            <button
              className="primary"
              onClick={() => setAttempt((a) => a + 1)}
            >
              Try again
            </button>
          </div>
        ) : loading ? (
          <div className="event-grid" role="status" aria-label="Loading events">
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton-card animate-pulse" />
            ))}
          </div>
        ) : events.length ? (
          <div className="event-grid">
            {events.map((event) => (
              <EventCard
                key={event._id}
                event={event}
                now={now}
                onBook={(event) => {
                  setNotice('');
                  setSelected(event);
                }}
              />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <CalendarDays size={38} />
            <h3>No events found just yet.</h3>
            <p>Try another search or check back for new experiences.</p>
            <button
              className="secondary"
              onClick={() => {
                formRef.current?.reset();
                setFilters({});
                setCategory('');
              }}
            >
              Show all upcoming events
            </button>
          </div>
        )}
      </section>
      {selected && (
        <BookingDialog
          event={selected}
          close={() => setSelected(null)}
          onSuccess={(tickets, total) => {
            setSelected(null);
            setNotice(
              `${tickets} ticket${tickets === 1 ? '' : 's'} confirmed for ${money(total)}.`,
            );
            setAttempt((a) => a + 1);
          }}
        />
      )}
    </main>
  );
}
