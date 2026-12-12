import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, Sparkles } from 'lucide-react';
import { Brand } from '../App';
import { api, errorMessage } from '../api';
import { useAuth } from '../auth';
export function AuthPage({ register = false }: { register?: boolean }) {
  const { user, loading, signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [show, setShow] = useState(false);
  if (loading)
    return (
      <div className="center-screen" role="status">
        Loading…
      </div>
    );
  if (user)
    return (
      <Navigate
        to={
          location.state?.from === '/admin/events' && user.role === 'admin'
            ? '/admin/events'
            : location.state?.from === '/bookings'
              ? '/bookings'
              : '/events'
        }
        replace
      />
    );
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(e.currentTarget);
    try {
      const { data } = await api.post(
        `/auth/${register ? 'register' : 'login'}`,
        Object.fromEntries(form),
      );
      signIn(data.user, data.token);
      navigate(
        location.state?.from === '/admin/events' && data.user.role === 'admin'
          ? '/admin/events'
          : location.state?.from === '/bookings'
            ? '/bookings'
            : '/events',
        { replace: true },
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-layout">
      <section className="auth-story">
        <Brand />
        <div className="story-content">
          <span className="eyebrow light">
            <Sparkles size={15} /> MAKE ROOM FOR SOMETHING GOOD
          </span>
          <h1>
            Less scrolling.
            <br />
            More <em>being there.</em>
          </h1>
          <p>
            Live music. Big ideas. Unforgettable nights.
            <br />
            Your next favourite memory starts here.
          </p>
          <div className="ticket-art" aria-hidden="true">
            <span>YOUR NEXT EXPERIENCE</span>
            <strong>
              Admit one.
              <br />
              Possibilities, endless.
            </strong>
            <div className="ticket-line" />
            <small>CONCERTS · CONFERENCES · SPORTS · THEATRE</small>
          </div>
        </div>
        <p className="story-foot">
          A little discovery. A lot to look forward to.
        </p>
      </section>
      <section className="auth-form-area">
        <div className="auth-form">
          <span className="eyebrow">WELCOME TO GATHER</span>
          <h2>
            {register ? 'Make yourself at home.' : 'Good to see you again.'}
          </h2>
          <p className="muted">
            {register
              ? 'Create an account to discover what’s happening next.'
              : 'Log in to find your next experience.'}
          </p>
          <form onSubmit={submit} key={register ? 'register' : 'login'}>
            {register && (
              <label>
                Full name
                <input
                  name="name"
                  autoComplete="name"
                  required
                  maxLength={80}
                  placeholder="Mayank Gupta"
                />
              </label>
            )}
            <label>
              Email address
              <input
                name="email"
                type="email"
                autoComplete="email"
                required
                placeholder="you@example.com"
                maxLength={254}
              />
            </label>
            <label>
              Password
              <div className="password-field">
                <input
                  name="password"
                  type={show ? 'text' : 'password'}
                  autoComplete={register ? 'new-password' : 'current-password'}
                  required
                  minLength={register ? 8 : undefined}
                  maxLength={72}
                  placeholder={
                    register ? 'At least 8 characters' : 'Enter your password'
                  }
                />
                <button
                  type="button"
                  className="icon-button"
                  aria-label={show ? 'Hide password' : 'Show password'}
                  onClick={() => setShow(!show)}
                >
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </label>
            {error && (
              <div role="alert" className="alert error">
                {error}
              </div>
            )}
            <button className="primary full" disabled={busy}>
              {busy ? 'Please wait…' : register ? 'Create account' : 'Log in'}
              <ArrowRight size={18} />
            </button>
          </form>
          <p className="auth-switch">
            {register ? 'Already have an account?' : 'New around here?'}{' '}
            <Link
              to={register ? '/login' : '/register'}
              onClick={() => setError('')}
            >
              {register ? 'Log in' : 'Create an account'}
            </Link>
          </p>
          <div className="auth-note">
            Discover the moments worth showing up for.
          </div>
        </div>
      </section>
    </main>
  );
}
