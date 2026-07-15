import { StaffRole, type StoreId } from '@xiyi/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { SESSION_EXPIRED_EVENT, SESSION_STORAGE_KEY, readStoredSession } from '../lib/session';
import { adminApi } from '../lib/api';
import type { AdminSession, LoginCredentials } from '../types/admin';

interface SessionContextValue {
  session: AdminSession | null;
  signIn: (credentials: LoginCredentials) => Promise<void>;
  signInAs: (role: StaffRole) => void;
  signOut: () => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

const storeId = (import.meta.env.VITE_STORE_ID || 'store-nanshan') as StoreId;

const developmentIdentities: Record<StaffRole, AdminSession> = {
  [StaffRole.ADMIN]: {
    id: 'staff-admin',
    name: '林知远',
    role: StaffRole.ADMIN,
    storeId,
    storeName: '希夷客栈·南山店',
    avatarColor: '#B8965A',
  },
  [StaffRole.STORE_OPERATOR]: {
    id: 'staff-operator',
    name: '顾清禾',
    role: StaffRole.STORE_OPERATOR,
    storeId,
    storeName: '希夷客栈·南山店',
    avatarColor: '#C94A32',
  },
};

export function SessionProvider({ children }: PropsWithChildren): JSX.Element {
  const [session, setSession] = useState<AdminSession | null>(() => readStoredSession());
  const queryClient = useQueryClient();

  useEffect(() => {
    const handleExpiredSession = (): void => {
      queryClient.clear();
      setSession(null);
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, handleExpiredSession);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleExpiredSession);
  }, [queryClient]);

  const value = useMemo<SessionContextValue>(
    () => ({
      session,
      async signIn(credentials) {
        const nextSession = await adminApi.login(credentials);
        queryClient.clear();
        window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(nextSession));
        setSession(nextSession);
      },
      signInAs(role) {
        const nextSession = developmentIdentities[role];
        queryClient.clear();
        window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(nextSession));
        setSession(nextSession);
      },
      signOut() {
        queryClient.clear();
        window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
        window.localStorage.removeItem(SESSION_STORAGE_KEY);
        setSession(null);
      },
    }),
    [queryClient, session],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);
  if (!context) throw new Error('useSession must be used inside SessionProvider.');
  return context;
}
