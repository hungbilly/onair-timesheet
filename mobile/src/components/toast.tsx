import { createContext, use, useCallback, useRef, useState, type ReactNode } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { color, T, TextButton } from "./ui";

type Action = { label: string; onPress: () => void };
type Show = (text: string, options?: { failed?: boolean; action?: Action }) => void;
const ToastContext = createContext<Show>(() => {});
export const useToast = () => use(ToastContext);

// A short message above the tabs, over every page except one that has slid up.
export const ToastProvider = ({ children }: { children: ReactNode }) => {
  const [now, setNow] = useState<{ text: string; failed?: boolean; action?: Action } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const { bottom } = useSafeAreaInsets();
  const show = useCallback<Show>((text, options) => {
    clearTimeout(timer.current);
    setNow({ text, ...options });
    timer.current = setTimeout(() => setNow(null), options?.failed || options?.action ? 7000 : 3000);
  }, []);
  return (
    <ToastContext value={show}>
      {children}
      {now && (
        <View pointerEvents="box-none" style={{ position: "absolute", bottom: bottom + 64, left: 16, right: 16 }}>
          <View accessibilityLiveRegion="polite" accessibilityRole="alert"
            style={{ minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: 12, paddingHorizontal: 16, paddingVertical: 6, backgroundColor: now.failed ? color.red : color.navy }}>
            <T size={15} tint={color.white} style={{ flexShrink: 1 }}>{now.text}</T>
            {now.action && <TextButton label={now.action.label} tint={color.white} onPress={() => { setNow(null); now.action?.onPress(); }} />}
          </View>
        </View>
      )}
    </ToastContext>
  );
};
