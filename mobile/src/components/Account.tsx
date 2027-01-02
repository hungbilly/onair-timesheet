import Constants from "expo-constants";
import { useRef, useState } from "react";
import { Linking, View } from "react-native";
import { supabase } from "@/integrations/supabase/client";
import { sendTest, stopPush } from "@/lib/push";
import { useSession } from "@/lib/session";
import { useToast } from "./toast";
import { Button, Card, color, Icon, Input, Row, Sheet, Small, T } from "./ui";

const Line = ({ label, onPress }: { label: string; onPress: () => void }) => <Row onPress={onPress} label={label}><T>{label}</T><Icon name="chevron-forward" size={18} tint={color.grey} /></Row>;

export const Account = () => {
  const { me, push, reload } = useSession();
  const toast = useToast();
  const [open, setOpen] = useState<"name" | "password" | null>(null);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [failed, setFailed] = useState("");
  const [busy, setBusy] = useState(false);
  const acting = useRef(false);

  const show = (which: "name" | "password") => { setName(me?.name || ""); setPassword(""); setAgain(""); setFailed(""); setOpen(which); };
  const save = async () => {
    if (acting.current || !me) return;
    if (open === "name" && !name.trim()) return setFailed("請填名");
    if (open === "password" && password.length < 6) return setFailed("Password 最少要 6 個字");
    if (open === "password" && password !== again) return setFailed("兩次打嘅 password 唔同");
    acting.current = true;
    setBusy(true);
    setFailed("");
    const { error } = open === "name"
      ? await supabase.from("profiles").update({ full_name: name.trim(), updated_at: new Date().toISOString() }).eq("id", me.id)
      : await supabase.auth.updateUser({ password });
    acting.current = false;
    setBusy(false);
    if (error) return setFailed((error as { code?: string }).code === "same_password" ? "新 password 要同而家嗰個唔同。" : "改唔到，請再試。");
    toast(open === "name" ? "Name updated" : "Password changed");
    if (open === "name") reload();
    setOpen(null);
  };
  const tryPush = async () => toast(await sendTest() ? "已發送，幾秒內會收到" : "發送唔到，請再試。");
  const signOut = async () => {
    await stopPush();
    const { error } = await supabase.auth.signOut({ scope: "local" }); // only this phone
    if (error) toast("Sign out 唔到，請再試。", { failed: true });
  };

  return (
    <>
      <View><T size={18} bold>{me?.name}</T><Small>{me?.email}</Small></View>
      <Card>
        <Line label="Edit name" onPress={() => show("name")} />
        <Line label="Change password" onPress={() => show("password")} />
      </Card>
      <Card style={{ paddingVertical: 12, gap: 8 }}>
        <T bold>Notification</T>
        <Small>{push === "on" ? "已開。有工未填會提你。" : push === "denied" ? "未開，所以有工未填都提唔到你。" : push === "not-here" ? "要用正式安裝嘅 app 先收到，Expo Go 收唔到。" : push === "failed" ? "暫時開唔到，請檢查網絡，再開過個 app。" : "檢查緊…"}</Small>
        {push === "denied" && <Button label="去設定開啟" onPress={() => Linking.openSettings()} />}
        {push === "on" && <Button kind="outline" label="發送測試" onPress={tryPush} />}
      </Card>
      <Button kind="outline" label="Sign out" onPress={signOut} />
      <Small style={{ textAlign: "center" }}>Version {Constants.expoConfig?.version}</Small>
      <Sheet open={!!open} title={open === "name" ? "Edit name" : "Change password"} onClose={() => setOpen(null)}>
        {open === "name" ? <Input label="Full name" value={name} onChangeText={setName} autoCorrect={false} /> : (
          <>
            <Input label="New password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" textContentType="newPassword" autoComplete="new-password" placeholder="最少 6 個字" />
            <Input label="Confirm password" value={again} onChangeText={setAgain} secureTextEntry autoCapitalize="none" textContentType="newPassword" autoComplete="new-password" placeholder="再打一次" />
          </>
        )}
        {!!failed && <T size={15} tint={color.red}>{failed}</T>}
        <Button label="Save" busy={busy} onPress={save} />
      </Sheet>
    </>
  );
};
