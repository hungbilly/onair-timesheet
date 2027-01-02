import { Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { ApproveButton, total, useApproval } from "@/components/admin/approval";
import { Page, useRefresh } from "@/components/page";
import { ExpensesPane } from "@/components/staff/ExpensesPane";
import { HoursPane } from "@/components/staff/HoursPane";
import { color, ListState, MonthBar, Notice, s, Small, T } from "@/components/ui";
import { loadMonths, loadPeople, openingMonth, type Person, type PersonMonth } from "@/lib/payroll";
import { money } from "@/lib/timesheet";

// One person's month, for checking and approving.
const PersonPage = () => {
  const params = useLocalSearchParams<{ id: string; month?: string }>();
  const refresh = useRefresh();
  const { tick } = refresh;
  const [month, setMonth] = useState(params.month || openingMonth());
  const [person, setPerson] = useState<Person | null>(null);
  const [mine, setMine] = useState<PersonMonth | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const latest = useRef(0);

  const load = useCallback(async () => {
    const ask = ++latest.current;
    try {
      const people = await loadPeople();
      const lines = await loadMonths(people, month);
      if (ask !== latest.current) return;
      setPerson(people.find((p) => p.id === params.id) || null);
      setMine(lines.find((l) => l.person.id === params.id) || null);
      setState("ready");
    } catch (error) {
      console.warn("Error loading a person's month:", error);
      if (ask === latest.current) setState("failed");
    }
  }, [month, params.id]);
  useEffect(() => { load(); }, [load, tick]);
  const { busy, press } = useApproval(load);

  const changeMonth = (next: string) => { if (next !== month) { setState("loading"); setMine(null); setMonth(next); } };
  const review = { month, onMonth: changeMonth, approvedAt: mine?.approvedAt ?? null, onChanged: load };
  return (
    <Page refresh={refresh} inStack>
      <Stack.Screen options={{ title: person?.full_name || "" }} />
      <MonthBar month={month} summary={state !== "ready" ? " " : money(mine ? total(mine) : 0)} onChange={changeMonth} />
      {state === "failed" ? <ListState failed loading={false} empty="" onRetry={() => { setState("loading"); load(); }} /> : person && (
        <>
          <View style={s.between}>
            <View style={{ flexShrink: 1 }}><T size={20} bold>{person.full_name}</T><Small>{person.email}</Small></View>
            {mine && <ApproveButton line={mine} busy={busy} onPress={() => press(mine)} />}
          </View>
          {!!mine?.lateCount && <Notice>Approve 之後先入咗 {mine.lateCount} 項，合共 {money(mine.lateTotal)}。核對完再撳 Approve。</Notice>}
          <HoursPane userId={person.id} review={review} refresh={refresh} />
          <View style={{ height: 1, backgroundColor: color.line }} />
          <ExpensesPane userId={person.id} review={review} refresh={refresh} />
        </>
      )}
    </Page>
  );
};
export default PersonPage;
