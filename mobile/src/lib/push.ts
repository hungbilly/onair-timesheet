import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { router, type Href } from "expo-router";
import { Platform } from "react-native";
import { supabase } from "@/integrations/supabase/client";

export type PushState = "on" | "denied" | "not-here" | "failed";
const KEPT = "push-token";
// Expo Go cannot receive the reminders, so there the package is not even loaded.
const here = Platform.OS !== "web" && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;
const load = () => import("expo-notifications");

// Asks for permission the first time, then tells the server which phone this person uses.
export async function startPush(): Promise<PushState> {
  if (!here) return "not-here";
  try {
    const N = await load();
    N.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });
    if (Platform.OS === "android") await N.setNotificationChannelAsync("default", { name: "Timesheet", importance: N.AndroidImportance.HIGH });
    let permission = await N.getPermissionsAsync();
    if (!permission.granted && permission.canAskAgain) permission = await N.requestPermissionsAsync();
    if (!permission.granted) return "denied";
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return "failed"; // `eas init` has not been run
    const { data: token } = await N.getExpoPushTokenAsync({ projectId });
    const { error } = await supabase.rpc("register_push_device", { p_token: token, p_platform: Platform.OS });
    if (error) throw error;
    await AsyncStorage.setItem(KEPT, token);
    return "on";
  } catch (error) {
    console.warn("Notifications are not on:", error);
    return "failed";
  }
}

// Before signing out, so that the next person on this phone does not get these reminders.
export async function stopPush() {
  const token = await AsyncStorage.getItem(KEPT).catch(() => null);
  if (!token) return;
  const { error } = await supabase.rpc("unregister_push_device", { p_token: token });
  if (!error) await AsyncStorage.removeItem(KEPT);
}

// Opens the right page when a notification is tapped, also when the tap started the app.
export function followTaps() {
  if (!here) return () => {};
  let stop = () => {};
  let ended = false;
  load().then((N) => {
    if (ended) return;
    const open = (response: { notification: { request: { content: { data?: Record<string, unknown> | null } } } } | null) => {
      const url = response?.notification.request.content.data?.url;
      if (typeof url === "string" && ["/hours", "/check"].includes(url)) router.navigate(url as Href);
      N.clearLastNotificationResponse();
    };
    const last = N.getLastNotificationResponse();
    if (last) open(last);
    const listener = N.addNotificationResponseReceivedListener(open);
    stop = () => listener.remove();
  }).catch((error) => console.warn("Notification taps:", error));
  return () => { ended = true; stop(); };
}

export async function sendTest() {
  const { data, error } = await supabase.functions.invoke<{ sent: number }>("timesheet-reminders", { body: { mode: "test" } });
  return !error && !!data?.sent;
}
