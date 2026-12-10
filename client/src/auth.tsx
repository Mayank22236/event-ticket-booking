import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { api, errorMessage } from './api';
import type { User } from './types';
type Auth = {
  user: User | null;
  loading: boolean;
  signIn: (user: User, token: string) => void;
  logout: () => void;
};
const Context = createContext<Auth | null>(null);
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState('');
  const [attempt, setAttempt] = useState(0);
  const logout = () => {
    sessionStorage.removeItem('gather.token');
    setUser(null);
  };
  useEffect(() => {
    window.addEventListener('session-expired', logout);
    return () => window.removeEventListener('session-expired', logout);
  }, []);
  useEffect(() => {
    let active = true;
    setFailure('');
    setLoading(true);
    if (!sessionStorage.getItem('gather.token')) {
      setLoading(false);
      return;
    }
    api
      .get('/auth/me')
      .then(({ data }) => {
        if (active) setUser(data.user);
      })
      .catch((error) => {
        if (active && sessionStorage.getItem('gather.token'))
          setFailure(errorMessage(error));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  if (failure)
    return (
      <main className="center-screen">
        <div className="panel">
          <h1>Let’s reconnect</h1>
          <p role="alert">{failure}</p>
          <button className="primary" onClick={() => setAttempt((a) => a + 1)}>
            Try again
          </button>
          <button
            className="text-button"
            onClick={() => {
              logout();
              setFailure('');
            }}
          >
            Back to login
          </button>
        </div>
      </main>
    );
  return (
    <Context.Provider
      value={{
        user,
        loading,
        logout,
        signIn: (u, token) => {
          sessionStorage.setItem('gather.token', token);
          setUser(u);
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useAuth() {
  const value = useContext(Context);
  if (!value) throw new Error('AuthProvider missing');
  return value;
}
export function Protected({
  children,
  admin = false,
}: {
  children: ReactNode;
  admin?: boolean;
}) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading)
    return (
      <div className="center-screen" role="status">
        Loading your workspace…
      </div>
    );
  if (!user)
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (admin && user.role !== 'admin') return <Navigate to="/events" replace />;
  return children;
}
