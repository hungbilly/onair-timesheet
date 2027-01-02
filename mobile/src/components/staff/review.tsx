import type { ReactNode } from "react";
import { View } from "react-native";
import { Button, s, Small, T } from "@/components/ui";

/** Set by the admin page, which shows one person and chooses the month itself. */
export type Review = { month: string; onMonth: (month: string) => void; approvedAt: string | null; onChanged: () => void };

export const SectionHead = ({ title, summary, onAdd }: { title: string; summary: string; onAdd: () => void }) => (
  <View style={s.between}>
    <View style={{ flexShrink: 1 }}><T size={18} bold>{title}</T><Small>{summary}</Small></View>
    <Button kind="outline" icon="add" label="Add" accessibilityLabel={`Add ${title}`} onPress={onAdd} />
  </View>
);
export const EntryCard = ({ top, actions }: { top: ReactNode; actions: ReactNode }) => (
  <View style={[s.card, { paddingTop: 12, paddingBottom: 2 }]}>
    {top}
    <View style={{ flexDirection: "row", alignItems: "center", marginHorizontal: -10 }}>{actions}</View>
  </View>
);
