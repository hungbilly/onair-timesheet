import { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, color, Input, Small, T } from "@/components/ui";
import { supabase } from "@/integrations/supabase/client";

const SignIn = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [failed, setFailed] = useState("");
  const [busy, setBusy] = useState(false);
  const acting = useRef(false);

  const signIn = async () => {
    if (acting.current) return;
    if (!email.trim() || !password) return setFailed("請填 Email 同 Password");
    acting.current = true;
    setBusy(true);
    setFailed("");
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    acting.current = false;
    setBusy(false);
    if (error) setFailed(error.code === "invalid_credentials" ? "Email 或者 Password 唔啱。" : error.status === 429 ? "試得太多次，請等一陣再試。" : "Sign in 唔到，請檢查網絡再試。");
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.white }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 24, gap: 16 }}>
          <View style={{ marginBottom: 8 }}>
            <T size={32} bold tint={color.navy} accessibilityRole="header">Timesheet</T>
            <Small>用返網頁版嘅 email 同 password</Small>
          </View>
          <Input label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="username" returnKeyType="next" />
          <Input label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={signIn} />
          {!!failed && <T size={15} tint={color.red} accessibilityLiveRegion="assertive">{failed}</T>}
          <Button label="Sign in" busy={busy} onPress={signIn} />
          <Small style={{ textAlign: "center" }}>未有帳號，或者唔記得 password，請搵管理員。</Small>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};
export default SignIn;
