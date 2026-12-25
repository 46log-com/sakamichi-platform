import { atom } from 'nanostores';
import {
  login as apiLogin,
  register as apiRegister,
  logout as apiLogout,
  fetchMe,
  type AuthUser,
  type LoginRequest,
  type RegisterRequest,
} from '../utils/auth-api.ts';

export type UserRole = 'guest' | 'member' | 'verified' | 'translator' | 'admin';

export interface AuthState {
  isLoggedIn: boolean;
  userId: string | null;
  email: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  role: UserRole;
  isFirstLogin: boolean;
  oshiMember: string | null;
  verificationStatus: 'none' | 'pending' | 'approved' | 'rejected';
  geoStatus: string | null;
  paymentStatus: string | null;
  loading: boolean;
  /** True once the server has given a definite answer (signed in or signed out) at least once. */
  initialized: boolean;
  /** True when the last check could not reach the server and no definite answer has arrived yet. */
  unreachable: boolean;
}

const defaultAuth: AuthState = {
  isLoggedIn: false,
  userId: null,
  email: null,
  displayName: null,
  avatarUrl: null,
  role: 'guest',
  isFirstLogin: false,
  oshiMember: null,
  verificationStatus: 'none',
  geoStatus: null,
  paymentStatus: null,
  loading: false,
  initialized: false,
  unreachable: false,
};

export const $auth = atom<AuthState>(defaultAuth);

// ── Helpers ──

function userToState(user: AuthUser): AuthState {
  return {
    isLoggedIn: true,
    userId: user.id,
    email: user.email,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    role: user.role,
    isFirstLogin: user.isFirstLogin,
    oshiMember: user.oshiMember,
    verificationStatus: user.verificationStatus,
    geoStatus: user.geoStatus,
    paymentStatus: user.paymentStatus,
    loading: false,
    initialized: true,
    unreachable: false,
  };
}

export function setAuth(state: Partial<AuthState>) {
  $auth.set({ ...$auth.get(), ...state });
}

// ── Actions ──

// Several islands call initAuth() on the same page; they share one /me request so that answers cannot arrive out of order.
let pendingInit: Promise<void> | null = null;

/** Initialize auth state from server (call on app load) */
export function initAuth(): Promise<void> {
  if (!pendingInit) {
    pendingInit = runInitAuth().finally(() => { pendingInit = null; });
  }
  return pendingInit;
}

async function runInitAuth(): Promise<void> {
  // A user who is already signed in is revalidated silently, so the UI does not flash its loading state on each navigation.
  if (!$auth.get().isLoggedIn) setAuth({ loading: true, unreachable: false });
  const res = await fetchMe();
  if (res.success && res.data?.user) {
    $auth.set(userToState(res.data.user));
  } else if (res.httpStatus === 401 || res.error === 'user_not_found') {
    $auth.set({ ...defaultAuth, initialized: true });
  } else {
    // Network error, timeout or server fault: the session is unknown, so keep what we had.
    setAuth({ loading: false, unreachable: !$auth.get().initialized });
  }
}

/** Email + password login */
export async function login(req: LoginRequest): Promise<{ success: boolean; error?: string; isFirstLogin?: boolean }> {
  const res = await apiLogin(req);
  if (res.success && res.data?.user) {
    $auth.set(userToState(res.data.user));
    return { success: true, isFirstLogin: res.data.user.isFirstLogin };
  }
  return { success: false, error: res.message || res.error || '登录失败' };
}

/** Email registration */
export async function register(req: RegisterRequest): Promise<{ success: boolean; message?: string; error?: string }> {
  const res = await apiRegister(req);
  if (res.success) {
    return { success: true, message: res.data?.message || res.message };
  }
  return { success: false, error: res.message || res.error || '注册失败' };
}

/** Logout */
export async function logout(): Promise<void> {
  await apiLogout();
  // 活跃度: a signed-out browser starts as a new visitor, so the next person's visits are not counted as this account's.
  try { localStorage.removeItem('46log-vid'); } catch { /* storage blocked */ }
  $auth.set({ ...defaultAuth, initialized: true });
}
