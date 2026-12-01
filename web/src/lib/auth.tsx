import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '../api';
import type { OrgSignupInput, YouthSignupInput } from '../api/types';
import type { Organization, OrgMember, Session, User } from '../data/types';

interface AuthState {
  session: Session | null;
  ready: boolean;
  loginYouth(email: string, password: string): Promise<Session>;
  loginOrg(email: string, password: string): Promise<Session>;
  loginAdmin(loginId: string, password: string): Promise<Session>;
  signupYouth(input: YouthSignupInput): Promise<Session>;
  signupOrg(input: OrgSignupInput): Promise<Session>;
  logout(): Promise<void>;
  /** 회원 탈퇴 (비밀번호 확인) — 성공하면 로그아웃 상태 */
  withdraw(password: string): Promise<void>;
  setOrg(org: Organization): void;
  setUser(user: User): void;
  setMember(member: OrgMember): void;
  /** 다른 창에서 바뀐 회원 정보를 다시 불러옴 (새 창 저장 후) */
  refresh(): Promise<void>;
  /** 다른 창에서 탈퇴했을 때 이 창의 세션만 비움 */
  clear(): void;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    api.auth
      .restore()
      .then(setSession)
      .finally(() => setReady(true));
  }, []);

  const wrap = useCallback(
    <A extends unknown[]>(fn: (...a: A) => Promise<Session>) =>
      async (...a: A) => {
        const s = await fn(...a);
        setSession(s);
        return s;
      },
    [],
  );

  const value = useMemo<AuthState>(
    () => ({
      session,
      ready,
      loginYouth: wrap(api.auth.loginYouth),
      loginOrg: wrap(api.auth.loginOrg),
      loginAdmin: wrap(api.auth.loginAdmin),
      signupYouth: wrap(api.auth.signupYouth),
      signupOrg: wrap(api.auth.signupOrg),
      logout: async () => {
        await api.auth.logout();
        setSession(null);
      },
      withdraw: async (password) => {
        await api.auth.withdraw(password);
        setSession(null);
      },
      setOrg: (org) => setSession((s) => (s ? { ...s, org } : s)),
      setUser: (user) => setSession((s) => (s ? { ...s, user } : s)),
      setMember: (member) => setSession((s) => (s ? { ...s, member } : s)),
      refresh: async () => {
        setSession(await api.auth.restore());
      },
      clear: () => setSession(null),
    }),
    [session, ready, wrap],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('AuthProvider 안에서 사용하세요');
  return v;
}
