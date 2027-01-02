import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ToastProvider } from "@/components/toast";
import { color } from "@/components/ui";
import { SessionProvider, useSession } from "@/lib/session";

const Pages = () => {
  const { state, me } = useSession();
  const admin = me?.role === "admin" || me?.role === "manager";
  // Only one of these groups is open at a time, so signing in or out always moves to the right one.
  return (
    <Stack screenOptions={{ headerShown: false, headerTintColor: color.navy, headerTitleStyle: { color: color.ink }, headerBackButtonDisplayMode: "minimal" }}>
      <Stack.Protected guard={state === "loading" || state === "failed"}>
        <Stack.Screen name="index" options={{ animation: "none" }} />
      </Stack.Protected>
      <Stack.Protected guard={state === "out"}>
        <Stack.Screen name="sign-in" options={{ animation: "fade" }} />
      </Stack.Protected>
      <Stack.Protected guard={state === "in" && !admin}>
        <Stack.Screen name="(staff)" options={{ animation: "fade" }} />
      </Stack.Protected>
      <Stack.Protected guard={state === "in" && admin}>
        <Stack.Screen name="(admin)" options={{ animation: "fade" }} />
        <Stack.Screen name="person/[id]" options={{ headerShown: true, title: "" }} />
      </Stack.Protected>
    </Stack>
  );
};

const Layout = () => (
  <SessionProvider>
    <StatusBar style="dark" />
    <ToastProvider><Pages /></ToastProvider>
  </SessionProvider>
);
export default Layout;
