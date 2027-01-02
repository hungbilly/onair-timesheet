import Ionicons from "@expo/vector-icons/Ionicons";
import { useState, type ComponentProps, type ReactNode } from "react";
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { dayLabel, daysAgo, isoDay, monthLabel, shiftMonth, today } from "@/lib/timesheet";

export const color = {
  navy: "#1B3A6B", pale: "#EAF0F9", ink: "#14202E", grey: "#5B6675", line: "#DDE3EA", back: "#F6F8FA", white: "#FFFFFF",
  red: "#B42318", amber: "#8A4B08", amberPale: "#FFF8EB", amberLine: "#F3D19B",
};
export type IconName = ComponentProps<typeof Ionicons>["name"];
export const Icon = ({ name, size = 20, tint = color.navy }: { name: IconName; size?: number; tint?: string }) => <Ionicons name={name} size={size} color={tint} />;

/* ---------- text ---------- */
type TProps = TextProps & { size?: number; bold?: boolean; tint?: string; style?: StyleProp<TextStyle> };
export const T = ({ size = 16, bold, tint = color.ink, style, ...rest }: TProps) => (
  <Text maxFontSizeMultiplier={1.5} {...rest} style={[{ fontSize: size, color: tint, fontWeight: bold ? "600" : "400" }, style]} />
);
export const Small = (props: TProps) => <T size={14} tint={color.grey} {...props} />;
export const Notice = ({ children }: { children: ReactNode }) => <T size={14} tint={color.amber}>{children}</T>;

/* ---------- buttons ---------- */
interface ButtonProps { label: string; onPress: () => void; kind?: "main" | "outline" | "plain"; icon?: IconName; disabled?: boolean; busy?: boolean; tint?: string; style?: StyleProp<ViewStyle>; accessibilityLabel?: string }
export const Button = ({ label, onPress, kind = "main", icon, disabled, busy, tint = color.navy, style, accessibilityLabel }: ButtonProps) => {
  const front = kind === "main" ? color.white : tint;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        s.button, kind === "main" && { backgroundColor: color.navy }, kind === "outline" && { borderWidth: 1, borderColor: tint, backgroundColor: color.white },
        (pressed || disabled) && { opacity: 0.55 }, style,
      ]}
    >
      {busy ? <ActivityIndicator color={front} /> : icon && <Icon name={icon} tint={front} />}
      <T bold tint={front} style={{ flexShrink: 1 }}>{label}</T>
    </Pressable>
  );
};
export const TextButton = ({ label, onPress, tint = color.navy, disabled }: { label: string; onPress: () => void; tint?: string; disabled?: boolean }) => (
  <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} hitSlop={4} style={({ pressed }) => [s.textButton, (pressed || disabled) && { opacity: 0.5 }]}>
    <T size={15} tint={tint}>{label}</T>
  </Pressable>
);

/* ---------- form fields ---------- */
export const Field = ({ label, error, children }: { label: string; error?: string; children: ReactNode }) => (
  <View style={{ gap: 6 }}>
    <Small>{label}</Small>
    {children}
    {!!error && <T size={14} tint={color.red} accessibilityLiveRegion="polite">{error}</T>}
  </View>
);
export const Input = ({ label, error, ...rest }: TextInputProps & { label: string; error?: string }) => (
  <Field label={label} error={error}>
    <TextInput accessibilityLabel={label} placeholderTextColor="#8A94A1" maxFontSizeMultiplier={1.5} {...rest}
      style={[s.control, rest.multiline && { height: 88, paddingTop: 12, textAlignVertical: "top" }, !!error && { borderColor: color.red }]} />
  </Field>
);
const Picker = ({ label, text, empty, error, disabled, onPress, icon }: { label: string; text: string; empty?: boolean; error?: string; disabled?: boolean; onPress: () => void; icon: IconName }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${text}`} disabled={disabled} onPress={onPress}
    style={[s.control, s.between, !!error && { borderColor: color.red }, disabled && { backgroundColor: color.back }]}>
    <T tint={empty ? "#6F7986" : color.ink} numberOfLines={1} style={{ flexShrink: 1 }}>{text}</T>
    <Icon name={icon} size={18} tint={color.grey} />
  </Pressable>
);

export const Chips = ({ label, items, onPick }: { label: string; items: { key: string; title: string; note?: string; on: boolean }[]; onPick: (index: number) => void }) =>
  items.length ? (
    <View style={{ gap: 6 }}>
      <Small>{label}</Small>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {items.map((item, i) => (
          <Pressable key={item.key} accessibilityRole="button" accessibilityState={{ selected: item.on }} onPress={() => onPick(i)}
            style={[s.chip, item.on && s.chosen]}>
            <T size={14} bold tint={item.on ? color.navy : color.ink} numberOfLines={2}>{item.title}</T>
            {!!item.note && <T size={13} tint={color.grey}>{item.note}</T>}
          </Pressable>
        ))}
      </View>
    </View>
  ) : null;

export const Segments = <V extends string>({ value, options, onChange }: { value: V; options: [V, string][]; onChange: (v: V) => void }) => (
  <View style={s.segments}>
    {options.map(([v, name]) => (
      <Pressable key={v} accessibilityRole="button" accessibilityState={{ selected: v === value }} onPress={() => onChange(v)} style={[s.segment, v === value && { backgroundColor: color.white }]}>
        <T size={15} bold={v === value} tint={v === value ? color.navy : color.grey}>{name}</T>
      </Pressable>
    ))}
  </View>
);

/* ---------- pages that slide up ---------- */
export const Sheet = ({ open, title, onClose, children, fixed }: { open: boolean; title: string; onClose: () => void; children: ReactNode; fixed?: boolean }) => (
  <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
    <SafeAreaProvider>
      <SafeAreaView edges={Platform.OS === "android" ? ["top", "bottom"] : ["bottom"]} style={{ flex: 1, backgroundColor: color.white }}>
        <View style={s.sheetHead}>
          <T size={18} bold style={{ flexShrink: 1 }} accessibilityRole="header">{title}</T>
          <TextButton label="Cancel" onPress={onClose} />
        </View>
        {fixed ? children : (
          // iPhone moves the page above the keyboard by itself; Android needs the padding.
          <KeyboardAvoidingView behavior="padding" enabled={Platform.OS === "android"} style={{ flex: 1 }}>
            <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 40 }}>
              {children}
            </ScrollView>
          </KeyboardAvoidingView>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  </Modal>
);

export type Option<V> = { value: V; label: string; note?: string };
// A list to choose from. With `columns` the choices are shown side by side, which suits times.
export const SelectField = <V extends string | number>({ label, value, options, usual = [], placeholder = "Select", error, disabled, columns = 1, onChange }: {
  label: string; value: V | null; options: Option<V>[]; usual?: Option<V>[]; placeholder?: string; error?: string; disabled?: boolean; columns?: number; onChange: (v: V) => void;
}) => {
  const [open, setOpen] = useState(false);
  const chosen = options.find((o) => o.value === value) || usual.find((o) => o.value === value);
  const choices = (list: Option<V>[]) => (
    <View style={columns > 1 ? { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -4 } : { gap: 8 }}>
      {list.map((o) => (
        <View key={o.value} style={columns > 1 && { width: `${100 / columns}%`, padding: 4 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={[o.label, o.note].filter(Boolean).join(" ")} accessibilityState={{ selected: o.value === value }}
            onPress={() => { setOpen(false); onChange(o.value); }} style={[s.choice, columns > 1 && { alignItems: "center", paddingHorizontal: 4 }, o.value === value && s.chosen]}>
            <T tint={o.value === value ? color.navy : color.ink} bold={o.value === value}>{o.label}</T>
            {!!o.note && <T size={13} tint={color.grey}>{o.note}</T>}
          </Pressable>
        </View>
      ))}
    </View>
  );
  return (
    <Field label={label} error={error}>
      <Picker label={label} text={chosen ? chosen.label : placeholder} empty={!chosen} error={error} disabled={disabled} icon="chevron-down" onPress={() => setOpen(true)} />
      <Sheet open={open} title={label} onClose={() => setOpen(false)}>
        {usual.length > 0 && <View style={{ gap: 6 }}><Small>Usual</Small>{choices(usual)}</View>}
        {usual.length > 0 && <Small style={{ marginBottom: -10 }}>All</Small>}
        {choices(options)}
      </Sheet>
    </Field>
  );
};

const Calendar = ({ value, onPick }: { value: string; onPick: (day: string) => void }) => {
  const [month, setMonth] = useState((value || today()).slice(0, 7));
  const [y, m] = month.split("-").map(Number);
  const blanks = new Date(y, m - 1, 1).getDay();
  const days = new Date(y, m, 0).getDate();
  return (
    <View style={{ padding: 12, gap: 8 }}>
      <MonthBar month={month} onChange={setMonth} />
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <View key={i} style={s.day}><Small>{d}</Small></View>)}
        {Array.from({ length: blanks }, (_, i) => <View key={"b" + i} style={s.day} />)}
        {Array.from({ length: days }, (_, i) => {
          const day = isoDay(new Date(y, m - 1, i + 1));
          const on = day === value;
          return (
            <Pressable key={day} accessibilityRole="button" accessibilityLabel={dayLabel(day)} accessibilityState={{ selected: on }} onPress={() => onPick(day)} style={s.day}>
              <View style={[s.dayMark, day === today() && { borderWidth: 1, borderColor: color.navy }, on && { backgroundColor: color.navy }]}>
                <T size={17} tint={on ? color.white : day > today() ? color.grey : color.ink}>{i + 1}</T>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};
export const DateField = ({ value, error, onChange }: { value: string; error?: string; onChange: (day: string) => void }) => {
  const [open, setOpen] = useState(false);
  return (
    <Field label="Date" error={error}>
      <Picker label="Date" text={value ? dayLabel(value) : "Select"} empty={!value} error={error} icon="calendar-outline" onPress={() => setOpen(true)} />
      <View style={{ flexDirection: "row", gap: 8 }}>
        {[["Today", today()], ["Yesterday", daysAgo(1)]].map(([name, day]) => (
          <Pressable key={name} accessibilityRole="button" accessibilityState={{ selected: value === day }} onPress={() => onChange(day)} style={[s.quick, value === day && s.chosen]}>
            <T size={15} tint={value === day ? color.navy : color.ink}>{name}</T>
          </Pressable>
        ))}
      </View>
      {value > today() && <Notice>留意：呢日未到。</Notice>}
      <Sheet open={open} title="Date" onClose={() => setOpen(false)} fixed>
        <Calendar value={value} onPick={(day) => { setOpen(false); onChange(day); }} />
      </Sheet>
    </Field>
  );
};

/* ---------- lists ---------- */
export const MonthBar = ({ month, summary, onChange }: { month: string; summary?: string; onChange: (month: string) => void }) => (
  <View style={s.between}>
    <Pressable accessibilityRole="button" accessibilityLabel="Previous month" onPress={() => onChange(shiftMonth(month, -1))} style={s.arrow}><Icon name="chevron-back" size={24} /></Pressable>
    <View style={{ alignItems: "center", flexShrink: 1 }}>
      <T size={17} bold>{monthLabel(month)}</T>
      {summary != null && <Small style={{ textAlign: "center" }}>{summary}</Small>}
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel="Next month" onPress={() => onChange(shiftMonth(month, 1))} style={s.arrow}><Icon name="chevron-forward" size={24} /></Pressable>
  </View>
);
export const Card = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[s.card, style]}>{children}</View>;
// A box that opens to show more.
export const Fold = ({ title, note, tone, children }: { title: string; note: string; tone: "amber" | "blue"; children: ReactNode }) => {
  const [open, setOpen] = useState(false);
  return (
    <View style={[s.card, tone === "amber" ? { backgroundColor: color.amberPale, borderColor: color.amberLine } : { backgroundColor: color.pale, borderColor: "#BFCDE2" }]}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={[s.between, { paddingVertical: 12 }]}>
        <View style={{ flexShrink: 1 }}><T bold tint={tone === "blue" ? color.navy : color.ink}>{title}</T><Small>{note}</Small></View>
        <Icon name={open ? "chevron-up" : "chevron-down"} />
      </Pressable>
      {open && children}
    </View>
  );
};
export const Row = ({ onPress, children, label }: { onPress: () => void; children: ReactNode; label?: string }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [s.row, s.between, pressed && { opacity: 0.55 }]}>{children}</Pressable>
);
export const ListState = ({ failed, loading, empty, onRetry }: { failed: boolean; loading: boolean; empty: string; onRetry: () => void }) => (
  <View style={{ alignItems: "center", paddingVertical: 32, gap: 8 }}>
    {failed ? <><T tint={color.grey}>載入唔到，請檢查網絡。</T><Button kind="outline" label="Try again" onPress={onRetry} /></>
      : loading ? <ActivityIndicator color={color.navy} /> : <T tint={color.grey}>{empty}</T>}
  </View>
);

/* ---------- are you sure ---------- */
export function confirm(title: string, message: string, action: string, onYes: () => void) {
  if (Platform.OS === "web") { if (window.confirm(`${title}\n${message}`)) onYes(); return; }
  Alert.alert(title, message, [{ text: "Cancel", style: "cancel" }, { text: action, style: "destructive", onPress: onYes }]);
}

export const s = StyleSheet.create({
  button: { minHeight: 48, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 10, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center" },
  textButton: { minHeight: 44, paddingHorizontal: 10, justifyContent: "center" },
  control: { minHeight: 48, borderWidth: 1, borderColor: color.line, borderRadius: 10, paddingHorizontal: 12, fontSize: 16, color: color.ink, backgroundColor: color.white },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  chip: { width: "48%", flexGrow: 1, minHeight: 48, justifyContent: "center", borderWidth: 1, borderColor: color.line, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: color.white },
  chosen: { borderColor: color.navy, backgroundColor: color.pale },
  segments: { flexDirection: "row", backgroundColor: "#EDF1F5", borderRadius: 10, padding: 4, gap: 4 },
  segment: { flex: 1, minHeight: 42, borderRadius: 7, alignItems: "center", justifyContent: "center" },
  sheetHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: 16, paddingRight: 8, minHeight: 56, borderBottomWidth: 1, borderColor: color.line },
  choice: { minHeight: 48, justifyContent: "center", borderWidth: 1, borderColor: color.line, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 6, backgroundColor: color.white },
  day: { width: `${100 / 7}%`, height: 48, alignItems: "center", justifyContent: "center" },
  dayMark: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  quick: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: color.line, borderRadius: 10, backgroundColor: color.white },
  arrow: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  card: { backgroundColor: color.white, borderWidth: 1, borderColor: color.line, borderRadius: 14, paddingHorizontal: 14 },
  row: { minHeight: 52, paddingVertical: 8, borderTopWidth: 1, borderColor: "rgba(27,58,107,0.12)" },
});
