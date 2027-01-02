import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { ApproveButton, total, useApproval } from "@/components/admin/approval";
import { UnknownNames } from "@/components/admin/UnknownNames";
import { Page, useRefresh } from "@/components/page";
import { Card, Fold, Icon, ListState, MonthBar, Notice, Row, s, SelectField, Small, T } from "@/components/ui";
import { loadMissing, loadMonths, loadOpen, loadPeople, openingMonth, type Person, type PersonMonth } from "@/lib/payroll";
import type { Suggestion } from "@/lib/suggestions";
import { money, monthLabel, plural, toHours } from "@/lib/timesheet";

const details = (l: PersonMonth) =>
  [l.hours && plural(toHours(l.hours * 60), "hr"), l.jobs && plural(l.jobs, "job"), l.expense && `Exp ${money(l.expense)}`].filter((x): x is string => !!x).map((x) => x.replace(/ /g, "\u00a0")).join(" · ") || "$0";
const choose = (person: Person, month: string) => router.push({ pathname: "/person/[id]", params: { id: person.id, month } });

const Payroll = () => {
  const refresh = useRefresh();
  const { tick, done } = refresh;
  const [people, setPeople] = useState<Person[] | null>(null);
  const [month, setMonth] = useState(openingMonth);
  const [lines, setLines] = useState<PersonMonth[]>([]);
  const [open, setOpen] = useState<PersonMonth[]>([]);
  const [missing, setMissing] = useState<Suggestion[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const latest = useRef(0); // a slow answer for a month already left behind is ignored

  const load = useCallback(async () => {
    const ask = ++latest.current;
    try {
      const everyone = await loadPeople();
      const [now, earlier, notEntered] = await Promise.all([loadMonths(everyone, month), loadOpen(everyone), loadMissing(month).catch(() => [])]);
      if (ask !== latest.current) return;
      setPeople(everyone);
      setLines(now);
      setOpen(earlier);
      setMissing(notEntered);
      setState("ready");
    } catch (error) {
      console.warn("Error loading payroll:", error);
      if (ask === latest.current) setState("failed");
    }
    if (ask === latest.current) done();
  }, [month, done]);
  // Also reads again on the way back from a person's page.
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const first = useRef(tick);
  useEffect(() => { if (tick !== first.current) { first.current = tick; load(); } }, [tick, load]);
  const { busy, press } = useApproval(load);

  const changeMonth = (next: string) => {
    if (next === month) return;
    setState("loading");
    setLines([]);
    setMissing([]);
    setMonth(next);
  };

  const sum = lines.reduce((n, l) => n + total(l), 0);
  const waiting = lines.filter((l) => !l.approvedAt || l.lateCount).length;
  const earlier = open.filter((l) => l.month !== month);
  const late = (people || []).map((person) => ({ person, days: [...new Set(missing.filter((x) => x.user_id === person.id).map((x) => Number(x.date.slice(8))))].sort((a, b) => a - b) }))
    .filter((x) => x.days.length).sort((a, b) => b.days.length - a.days.length);
  const others = (people || []).filter((p) => !lines.some((l) => l.person.id === p.id));

  return (
    <Page title="Payroll" refresh={refresh}>
      {earlier.length > 0 && (
        <Fold tone="amber" title={`舊月份有 ${earlier.length} 項要睇`} note="未 approve，或者 approve 之後先入">
          {earlier.map((l) => (
            <Row key={l.person.id + l.month} onPress={() => choose(l.person, l.month)}>
              <View style={{ flexShrink: 1 }}><T bold>{l.person.full_name}</T><Small>{monthLabel(l.month)} · {l.approvedAt ? "approve 之後先入" : "未 approve"}</Small></View>
              <T>{money(l.approvedAt ? l.lateTotal : total(l))}</T>
            </Row>
          ))}
        </Fold>
      )}
      {people && <UnknownNames people={people} tick={tick} />}
      <MonthBar month={month} onChange={changeMonth}
        summary={state !== "ready" ? " " : lines.length ? `${lines.length} ${lines.length === 1 ? "person" : "people"} · ${money(sum)} · ${waiting ? `${waiting} to approve` : "All approved"}` : "$0"} />
      {state === "ready" && late.length > 0 && (
        <Fold tone="blue" title={`${late.length} 位同事有工未入數`} note="Calendar 有，Timesheet 未有">
          {late.map(({ person, days }) => (
            <Row key={person.id} onPress={() => choose(person, month)}>
              <T bold style={{ flexShrink: 1 }}>{person.full_name}</T>
              <T size={15} style={{ flexShrink: 1, textAlign: "right" }}>{days.join(", ")} {monthLabel(month).slice(0, 3)}</T>
            </Row>
          ))}
        </Fold>
      )}
      {state !== "ready" || !lines.length ? (
        <ListState failed={state === "failed"} loading={state === "loading"} empty="呢個月未有記錄。" onRetry={() => { setState("loading"); load(); }} />
      ) : (
        <Card>
          {lines.map((l, i) => (
            <View key={l.person.id} style={[s.row, s.between, i === 0 && { borderTopWidth: 0 }]}>
              <Pressable accessibilityRole="button" accessibilityLabel={`${l.person.full_name} ${money(total(l))}`} onPress={() => choose(l.person, month)} style={({ pressed }) => [{ flex: 1, minHeight: 52, justifyContent: "center", gap: 1 }, pressed && { opacity: 0.55 }]}>
                <View style={s.between}>
                  <T bold style={{ flexShrink: 1 }}>{l.person.full_name}</T>
                  <View style={{ flexDirection: "row", alignItems: "center" }}><T size={17} bold>{money(total(l))}</T><Icon name="chevron-forward" size={16} /></View>
                </View>
                <Small>{details(l)}</Small>
                {!!l.toCheck && <Notice>{l.toCheck} 項鐘數要核對</Notice>}
                {!!l.lateCount && <Notice>Approve 後先入 {money(l.lateTotal)}</Notice>}
              </Pressable>
              <ApproveButton line={l} busy={busy} onPress={() => press(l)} />
            </View>
          ))}
        </Card>
      )}
      {state === "ready" && others.length > 0 && (
        <SelectField label="Other staff" value={null} placeholder="呢個月未有記錄嘅同事" options={others.map((p) => ({ value: p.id, label: p.full_name }))}
          onChange={(id: string) => { const p = others.find((x) => x.id === id); if (p) choose(p, month); }} />
      )}
    </Page>
  );
};
export default Payroll;
