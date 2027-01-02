import type { Session } from "@supabase/supabase-js";
import { createContext, use, useCallback, useEffect, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { supabase } from "@/integrations/supabase/client";
import { followTaps, startPush, type PushState } from "./push";

export type Role = "admin" | "manager" | "staff";
export type Me = { id: string; email: string; name: string; role: Role };
type Value = { state: "loading" | "out" | "in" | "failed"; me: Me | null; push: PushState | null; reload: () => void };
const SessionContext = createContext<Value>({ state: "loading", me: null, push: null, reload: () => {} });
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

  const ready = me?.id === id && !!id;
  const [push, setPush] = useState<PushState | null>(null);
  useEffect(() => {
    if (!ready) return setPush(null);
    let current = true;
    const start = () => startPush().then((now) => { if (current) setPush(now); });
    start();
    // Coming back from the phone's own settings, where notifications may have been allowed.
    const listener = AppState.addEventListener("change", (next) => { if (next === "active") setPush((now) => { if (now === "denied" || now === "failed") start(); return now; }); });
    const stopTaps = followTaps();
    return () => { current = false; listener.remove(); stopTaps(); };
  }, [ready, id]);

  const state = session === undefined ? "loading" : !session ? "out" : me?.id === id ? "in" : failed ? "failed" : "loading";
  return <SessionContext value={{ state, me: state === "in" ? me : null, push, reload: load }}>{children}</SessionContext>;
};
/** For pages that only open after signing in. */
export function useMe() {
  const { me } = useSession();
  return me;
}
