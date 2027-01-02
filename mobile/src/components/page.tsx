import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState, RefreshControl, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { color, T } from "./ui";

/** `tick` goes up when the lists should be read again; call `done` when they have been. */
export type Refresh = { tick: number; done: () => void };

// Reads again when pulled down, and when the app is opened again after being in the background.
export function useRefresh() {
  const [tick, setTick] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const done = useCallback(() => setRefreshing(false), []);
  const before = useRef(AppState.currentState);
  useEffect(() => {
    const listener = AppState.addEventListener("change", (next) => {
      if (before.current === "background" && next === "active") setTick((t) => t + 1);
      if (next !== "inactive") before.current = next;
    });
    return () => listener.remove();
  }, []);
  return { tick, done, refreshing, pull: () => { setRefreshing(true); setTick((t) => t + 1); } };
}

export const Page = ({ title, refresh, children, inStack }: { title?: string; refresh?: ReturnType<typeof useRefresh>; children: ReactNode; inStack?: boolean }) => (
  <SafeAreaView edges={inStack ? [] : ["top"]} style={{ flex: 1, backgroundColor: color.back }}>
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 40 }}
      refreshControl={refresh && <RefreshControl refreshing={refresh.refreshing} onRefresh={refresh.pull} tintColor={color.navy} />}
    >
      {!!title && <T size={26} bold accessibilityRole="header">{title}</T>}
      {children}
    </ScrollView>
  </SafeAreaView>
);
