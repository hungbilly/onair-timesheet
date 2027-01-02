import { useRef, useState } from "react";
import { useToast } from "@/components/toast";
import { Button, color, confirm } from "@/components/ui";
import { approve, removeApproval, type PersonMonth } from "@/lib/payroll";
import { money, monthLabel } from "@/lib/timesheet";

export const total = (l: PersonMonth) => l.pay + l.expense;

// Approves a month or takes the approval back, then reads the page again.
export function useApproval(load: () => Promise<void>) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const acting = useRef(false); // stops the second of two quick taps, before the button is redrawn
  const act = async (work: () => Promise<void>, done: string) => {
    if (acting.current) return;
    acting.current = true;
    setBusy(true);
    try {
      await work();
      toast(done);
    } catch (error) {
      console.warn("Error changing approval:", error);
      toast("儲存唔到，請再試。", { failed: true });
    }
    await load();
    acting.current = false;
    setBusy(false);
  };
  const about = (l: PersonMonth) => `${l.person.full_name} · ${monthLabel(l.month)} · ${money(total(l))}`;
  const press = (l: PersonMonth) => {
    if (l.approvedAt && !l.lateCount) confirm("取消 Approve？", about(l), "Remove approval", () => act(() => removeApproval(l.person.id, l.month), "Approval removed"));
    else act(() => approve(l.person.id, l.month), `Approved: ${about(l)}`);
  };
  return { busy, press };
}

export const ApproveButton = ({ line, busy, onPress }: { line: PersonMonth; busy: boolean; onPress: () => void }) => {
  const done = !!line.approvedAt && !line.lateCount;
  return (
    <Button kind="outline" label={done ? "Approved" : "Approve"} icon={done ? "checkmark" : undefined} disabled={busy} accessibilityLabel={`${done ? "Approved" : "Approve"} ${line.person.full_name}`}
      onPress={onPress} style={[{ paddingHorizontal: 10, minWidth: 92, gap: 4 }, done && { backgroundColor: color.pale, borderColor: color.pale }]} />
  );
};
