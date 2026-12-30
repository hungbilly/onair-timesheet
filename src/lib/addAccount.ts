import { createClient } from "@supabase/supabase-js";
import { supabase, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/integrations/supabase/client";

type Account = { email: string; password: string; fullName: string; role: "admin" | "manager" | "staff" };

// The database only accepts a new account that an admin has just invited, and takes its name and role from the invite.
// The sign-up runs on its own connection, so the admin stays signed in as themselves.
export async function addAccount({ email, password, fullName, role }: Account) {
  const address = email.trim().toLowerCase();
  const { error: clearError } = await supabase.from("account_invites").delete().eq("email", address);
  if (clearError) throw clearError;
  const { error: inviteError } = await supabase.from("account_invites").insert({ email: address, full_name: fullName.trim() || null, role });
  if (inviteError) throw inviteError;

  const separate = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "add-account" },
  });
  const { error } = await separate.auth.signUp({ email: address, password });
  if (error) {
    await supabase.from("account_invites").delete().eq("email", address);
    throw error;
  }
}
