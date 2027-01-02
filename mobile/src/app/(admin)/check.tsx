import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Switch, View } from "react-native";
import { Page, useRefresh } from "@/components/page";
import { useToast } from "@/components/toast";
import { Card, color, Icon, ListState, Row, s, Segments, Small, T, type IconName } from "@/components/ui";
import { supabase } from "@/integrations/supabase/client";
import { loadChecked, loadSwitch, type CheckedJob, type Status } from "@/lib/checkJobs";
import { loadPeople } from "@/lib/payroll";
import { useMe } from "@/lib/session";
import { dayLabel, isoDay } from "@/lib/timesheet";

const DAYS = 30;
const LOOK: Record<Status, { text: string; icon: IconName; tint: string }> = {
  missing: { text: "未填", icon: "ellipse-outline", tint: color.amber },
  filled: { text: "已填", icon: "checkmark-circle", tint: color.navy },
  off: { text: "冇開工", icon: "remove-circle-outline", tint: color.grey },
};
const more = (job: CheckedJob) =>
  job.status !== "missing" ? "" : job.times && job.remindedAt ? `提咗 ${job.times} 次，最近 ${dayLabel(isoDay(new Date(job.remindedAt)))}` : job.phone ? "未提過" : "未有 app 或者未開 notification";

// Who worked, by the calendar, and whether the Timesheet was filled in.
const Check = () => {
  const me = useMe();
  const toast = useToast();
  const refresh = useRefresh();
  const { tick, done } = refresh;
  const [jobs, setJobs] = useState<CheckedJob[]>([]);
  const [auto, setAuto] = useState<{ enabled: boolean; start_date: string | null } | null>(null);
  const [show, setShow] = useState<"missing" | "all">("missing");
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const latest = useRef(0);

  const load = useCallback(async () => {
    const ask = ++latest.current;
    try {
      const [list, setting] = await Promise.all([loadPeople().then((people) => loadChecked(people, DAYS)), loadSwitch()]);
      if (ask !== latest.current) return;
      setJobs(list);
      setAuto(setting);
      setState("ready");
    } catch (error) {
      console.warn("Error checking jobs:", error);
      if (ask === latest.current) setState("failed");
    }
    if (ask === latest.current) done();
  }, [done]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const first = useRef(tick);
  useEffect(() => { if (tick !== first.current) { first.current = tick; load(); } }, [tick, load]);

  const change = async (on: boolean) => {
    const before = auto;
    setAuto((a) => a && { ...a, enabled: on });
    const { error } = await supabase.rpc("set_timesheet_reminders", { p_on: on });
    if (error) { setAuto(before); return toast("儲存唔到，請再試。", { failed: true }); }
    toast(on ? "自動提醒已開" : "自動提醒已關");
    load();
  };

  const count = (status: Status) => jobs.filter((j) => j.status === status).length;
  const shown = show === "all" ? jobs : jobs.filter((j) => j.status === "missing");
  const days = [...new Set(shown.map((j) => j.date))];
  return (
    <Page title="Check" refresh={refresh}>
      {auto && (
        <Card style={{ paddingVertical: 12 }}>
          <View style={s.between}>
            <T bold style={{ flexShrink: 1 }}>自動提醒</T>
            <Switch accessibilityLabel="自動提醒" value={auto.enabled} disabled={me?.role !== "admin"} onValueChange={change} trackColor={{ true: color.navy }} />
          </View>
          <Small>{auto.enabled && auto.start_date ? `由 ${dayLabel(auto.start_date)} 嘅工開始。開工翌日夜晚 8 點仲未填就提，最多提 3 次。結果會通知你。` : "而家冇提任何人。開咗之後，只會提當日或之後嘅工。"}</Small>
        </Card>
      )}
      <Segments value={show} options={[["missing", state === "ready" ? `未填 ${count("missing")}` : "未填"], ["all", state === "ready" ? `全部 ${jobs.length}` : "全部"]]} onChange={setShow} />
      <Small style={{ textAlign: "center" }}>最近 {DAYS} 日 · 跟 Calendar 對</Small>
      {state !== "ready" || !shown.length ? (
        <ListState failed={state === "failed"} loading={state === "loading"} empty={show === "missing" && jobs.length ? "全部都填晒。" : "未有工作記錄。"} onRetry={() => { setState("loading"); load(); }} />
      ) : days.map((day) => (
        <View key={day} style={{ gap: 6 }}>
          <T size={15} bold>{dayLabel(day)}</T>
          <Card>
            {shown.filter((j) => j.date === day).map((job, i) => {
              const look = LOOK[job.status];
              return (
                <View key={job.event_key + job.user_id} style={i === 0 && { marginTop: -1 }}>
                  <Row label={`${job.person} ${job.title} ${look.text}`} onPress={() => router.push({ pathname: "/person/[id]", params: { id: job.user_id, month: day.slice(0, 7) } })}>
                    <View style={{ flex: 1 }}>
                      <T bold>{job.person}</T>
                      <Small>{job.title}</Small>
                      {!!more(job) && <Small>{more(job)}</Small>}
                    </View>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><Icon name={look.icon} size={18} tint={look.tint} /><T size={15} tint={look.tint}>{look.text}</T></View>
                  </Row>
                </View>
              );
            })}
          </Card>
        </View>
      ))}
    </Page>
  );
};
export default Check;
