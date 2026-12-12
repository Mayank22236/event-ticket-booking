import {
  Link,
  NavLink,
  Navigate,
  Outlet,
  Route,
  Routes,
  useNavigate,
} from 'react-router-dom';
import { ArrowUpRight, LogOut, Ticket } from 'lucide-react';
import { Protected, useAuth } from './auth';
import { AuthPage } from './pages/AuthPage';
import { EventsPage } from './pages/EventsPage';
import { BookingsPage } from './pages/BookingsPage';
import { AdminPage } from './pages/AdminPage';
export function Brand() {
  return (
    <span className="brand">
      <span className="brand-mark">
        <Ticket size={23} />
      </span>
      gather<span className="brand-dot">.</span>
    </span>
  );
}
function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  return (
    <>
      <header className="site-header">
        <Link to="/events" aria-label="Gather home">
          <Brand />
        </Link>
        <nav aria-label="Main navigation">
          <NavLink to="/events">Explore events</NavLink>
          <NavLink to="/bookings">My Bookings</NavLink>
          {user?.role === 'admin' && (
            <NavLink to="/admin/events">Manage events</NavLink>
          )}
        </nav>
        <div className="user-menu">
          <span className="avatar">{user?.name[0]?.toUpperCase()}</span>
          <span className="user-name">
            {user?.name}
            <small>
              {user?.role === 'admin'
                ? 'Administrator'
                : 'Your next experience awaits'}
            </small>
          </span>
          <button
            className="icon-button"
            aria-label="Log out"
            title="Log out"
            onClick={() => {
              logout();
              navigate('/login');
            }}
          >
            <LogOut size={18} />
          </button>
        </div>
      </header>
      <Outlet />
      <footer className="site-footer">
        <Brand />
        <span>Good experiences start with being there.</span>
        <span>
          Find your people <ArrowUpRight size={14} />
        </span>
      </footer>
    </>
  );
}
export function App() {
  return (
    <Routes>
      <Route path="/login" element={<AuthPage />} />
      <Route path="/register" element={<AuthPage register />} />
      <Route
        element={
          <Protected>
            <Layout />
          </Protected>
        }
      >
        <Route path="/events" element={<EventsPage />} />
        <Route path="/bookings" element={<BookingsPage />} />
        <Route
          path="/admin/events"
          element={
            <Protected admin>
              <AdminPage />
            </Protected>
          }
        />
      </Route>
      <Route path="/" element={<Navigate to="/events" replace />} />
      <Route
        path="*"
        element={
          <main className="center-screen">
            <div className="panel">
              <h1>Page not found</h1>
              <Link className="primary" to="/events">
                Explore events
              </Link>
            </div>
          </main>
        }
      />
    </Routes>
  );
}
