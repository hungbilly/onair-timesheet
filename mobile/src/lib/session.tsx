import type { Session } from "@supabase/supabase-js";
import { createContext, use, useCallback, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";

export type Role = "admin" | "manager" | "staff";
export type Me = { id: string; email: string; name: string; role: Role };
type Value = { state: "loading" | "out" | "in" | "failed"; me: Me | null; reload: () => void };
const SessionContext = createContext<Value>({ state: "loading", me: null, reload: () => {} });
export const useSession = () => use(SessionContext);

export const SessionProvider = ({ children }: { children: ReactNode }) => {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [me, setMe] = useState<Me | null>(null);
  const [failed, setFailed] = useState(false);
  const id = session?.user.id;
  const email = session?.user.email || "";

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  const load = useCallback(async () => {
    setFailed(false);
    if (!id) return setMe(null);
    const { data, error } = await supabase.from("profiles").select("full_name,role").eq("id", id).single();
    if (error || !data) return setFailed(true);
    setMe({ id, email, name: data.full_name || "", role: data.role as Role });
  }, [id, email]);
  useEffect(() => { load(); }, [load]);

  const state = session === undefined ? "loading" : !session ? "out" : me?.id === id ? "in" : failed ? "failed" : "loading";
  return <SessionContext value={{ state, me: state === "in" ? me : null, reload: load }}>{children}</SessionContext>;
};
/** For pages that only open after signing in. */
export function useMe() {
  const { me } = useSession();
  return me;
}
