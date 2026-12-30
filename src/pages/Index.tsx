import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ChangePasswordDialog from "@/components/ChangePasswordDialog";
import ProfileEditDialog from "@/components/ProfileEditDialog";
import { ExpensesTab } from "@/components/staff/ExpensesTab";
import { HoursTab } from "@/components/staff/HoursTab";
import { supabase } from "@/integrations/supabase/client";

const tab = "h-11 rounded text-base data-[state=active]:text-[#1b3a6b]";
// Both tabs stay in the page, so a half-filled form is still there after looking at the other one.
const panel = "mt-4 data-[state=inactive]:hidden";

const Index = () => {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);
  const [fullName, setFullName] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      setUserId(session.user.id);
      const { data } = await supabase.from("profiles").select("full_name").eq("id", session.user.id).single();
      setFullName(data?.full_name || null);
    };
    load();
  }, []);

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) return toast.error("Sign out 唔到，請再試。");
    navigate("/login");
  };

  return (
    <div lang="zh-Hant-HK" className="mx-auto max-w-xl px-4 pb-10 pt-5">
      <h1 className="mb-4 text-xl font-medium">{fullName ? `Hi, ${fullName}` : "Hi"}</h1>
      <Tabs defaultValue="hours">
        <TabsList className="grid h-auto w-full grid-cols-2">
          <TabsTrigger value="hours" className={tab}>Hours</TabsTrigger>
          <TabsTrigger value="expenses" className={tab}>Expense</TabsTrigger>
        </TabsList>
        {userId && (
          <>
            <TabsContent value="hours" forceMount className={panel}><HoursTab userId={userId} /></TabsContent>
            <TabsContent value="expenses" forceMount className={panel}><ExpensesTab userId={userId} /></TabsContent>
          </>
        )}
      </Tabs>
      <div className="mt-8 flex flex-wrap justify-center border-t pt-3 text-muted-foreground">
        <ProfileEditDialog />
        <ChangePasswordDialog />
        <Button variant="ghost" className="h-11" onClick={signOut}>Sign out</Button>
      </div>
    </div>
  );
};

export default Index;
