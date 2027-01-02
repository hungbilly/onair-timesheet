import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { AppState, Platform } from "react-native";
import type { Database } from "./types";

// The same project and public key as the website. What a person can see or change is decided by the database rules.
export const SUPABASE_URL = "https://gnbxsemhjiatjtwisywz.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_MQa27R-HDpy83mraLWN_Bg_bIjjpWnw";

export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { storage: AsyncStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});

// A phone stops timers in the background, so the sign-in is renewed only while the app is open.
if (Platform.OS !== "web") {
  AppState.addEventListener("change", (state) => {
    if (state === "active") supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
