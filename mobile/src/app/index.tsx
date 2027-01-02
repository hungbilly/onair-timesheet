import { ActivityIndicator, View } from "react-native";
import { Button, color, T, TextButton } from "@/components/ui";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/lib/session";

// Shown while the app finds out who is signed in.
const Index = () => {
  const { state, reload } = useSession();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24, backgroundColor: color.white }}>
      {state === "failed" ? (
        <>
          <T tint={color.grey}>載入唔到，請檢查網絡。</T>
          <Button label="Try again" onPress={reload} />
          <TextButton label="Sign out" onPress={() => supabase.auth.signOut({ scope: "local" })} />
        </>
      ) : <ActivityIndicator color={color.navy} />}
    </View>
  );
};
export default Index;
