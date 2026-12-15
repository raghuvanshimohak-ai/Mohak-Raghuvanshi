import { AccountSlot, RememberedAccountSummary } from '../../shared/types';
import { auth } from '../firebase';

export interface PhoneSession {
  uid: string;
  phoneNumber: string;
  token: string; // Stored strictly in JS memory; server restores via HttpOnly cookie on reload
  slot: AccountSlot;
}

export interface RememberedAccountsMap {
  seeker: RememberedAccountSummary | null;
  host: RememberedAccountSummary | null;
}

export interface SessionSnapshot {
  activeSession: PhoneSession | null;
  remembered: RememberedAccountsMap;
}

let activePhoneSession: PhoneSession | null = null;
let rememberedAccounts: RememberedAccountsMap = { seeker: null, host: null };
const listeners = new Set<(snapshot: SessionSnapshot) => void>();

function emitSnapshot() {
  const snapshot: SessionSnapshot = {
    activeSession: activePhoneSession,
    remembered: { ...rememberedAccounts },
  };
  for (const listener of listeners) {
    listener(snapshot);
  }
}

export function getPhoneSession(): PhoneSession | null {
  return activePhoneSession;
}

export function getRememberedAccounts(): RememberedAccountsMap {
  return { ...rememberedAccounts };
}

export function setPhoneSession(
  session: PhoneSession | null,
  remembered?: RememberedAccountsMap,
): void {
  activePhoneSession = session;
  if (remembered) {
    rememberedAccounts = { ...remembered };
  }
  emitSnapshot();
}

export function setRememberedAccounts(remembered: RememberedAccountsMap): void {
  rememberedAccounts = { ...remembered };
  emitSnapshot();
}

export function subscribePhoneSession(listener: (snapshot: SessionSnapshot) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function isPhoneSessionActive(): boolean {
  return activePhoneSession !== null && auth.currentUser === null;
}

export async function getActiveAuthToken(): Promise<string | null> {
  if (auth.currentUser) {
    return auth.currentUser.getIdToken();
  }
  return activePhoneSession?.token ?? null;
}

export async function hydrateRememberedSession(): Promise<SessionSnapshot> {
  try {
    const res = await fetch('/api/auth/session', {
      method: 'GET',
      credentials: 'include',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });
    if (!res.ok) {
      return { activeSession: activePhoneSession, remembered: { ...rememberedAccounts } };
    }
    const data = (await res.json()) as {
      activeSession?: PhoneSession | null;
      remembered?: RememberedAccountsMap;
    };
    activePhoneSession = data.activeSession ?? null;
    rememberedAccounts = data.remembered ?? { seeker: null, host: null };
    emitSnapshot();
    return { activeSession: activePhoneSession, remembered: { ...rememberedAccounts } };
  } catch {
    return { activeSession: activePhoneSession, remembered: { ...rememberedAccounts } };
  }
}

export async function loginWithDemoAccount(role: AccountSlot): Promise<PhoneSession> {
  const res = await fetch('/api/auth/demo-login', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: JSON.stringify({ role }),
  });
  const data = await res.json().catch(() => null);
  if (!data) {
    throw new Error(
      'Demo & OTP login require the backend server. On static hosting like GitHub Pages, please use "Continue with Google" or browse rooms directly.',
    );
  }
  if (!res.ok || !data.token) {
    throw new Error(data.error || 'Could not sign in to demo account.');
  }
  const session: PhoneSession = {
    uid: data.uid,
    phoneNumber: data.phoneNumber,
    token: data.token,
    slot: data.slot,
  };
  setPhoneSession(session, data.remembered);
  return session;
}

export async function switchAccountSlot(
  slot: AccountSlot,
  useDemoIfMissing = true,
): Promise<{ session: PhoneSession | null; requiresLogin?: boolean }> {
  const res = await fetch('/api/auth/switch-account', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: JSON.stringify({ slot, useDemoIfMissing }),
  });
  const data = await res.json().catch(() => null);
  if (!data) {
    throw new Error(
      'Switching demo accounts requires the backend server. On static hosting, please use "Continue with Google".',
    );
  }
  if (!res.ok) {
    throw new Error(data.error || 'Could not switch accounts.');
  }
  if (data.requiresLogin) {
    return { session: null, requiresLogin: true };
  }
  const session: PhoneSession = {
    uid: data.uid,
    phoneNumber: data.phoneNumber,
    token: data.token,
    slot: data.slot,
  };
  setPhoneSession(session, data.remembered);
  return { session };
}

export async function logoutPhoneSession(scope: 'current' | 'all' = 'current'): Promise<void> {
  try {
    const res = await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ scope }),
    });
    const data = await res.json().catch(() => ({}));
    setPhoneSession(null, data.remembered ?? { seeker: null, host: null });
  } catch {
    setPhoneSession(null, { seeker: null, host: null });
  }
}
