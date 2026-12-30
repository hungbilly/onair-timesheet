import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ChangePasswordDialog from "@/components/admin/ChangePasswordDialog";
import EmployeeDetails from "@/components/admin/EmployeeDetails";
import More from "@/components/admin/More";
import Payroll from "@/components/admin/Payroll";
import UserManagement from "@/components/admin/UserManagement";
import VendorBills from "@/components/admin/VendorBills";
import { supabase } from "@/integrations/supabase/client";

const tab = "h-11 rounded px-1 text-base data-[state=active]:text-[#1b3a6b]";
const small = "h-10 rounded text-sm data-[state=active]:text-[#1b3a6b]";

const Admin = () => {
  const navigate = useNavigate();
  const [userRole, setUserRole] = useState<"admin" | "manager" | null>(null);

  useEffect(() => {
    const checkUserAccess = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return navigate("/login");
      const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
      if (profile?.role !== "admin" && profile?.role !== "manager") return navigate("/");
      setUserRole(profile.role);
    };
    checkUserAccess();
  }, [navigate]);

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) return toast.error("Sign out 唔到，請再試。");
    navigate("/login");
  };

  if (!userRole) return <div className="flex h-screen items-center justify-center text-muted-foreground">Loading…</div>;

  return (
    <div lang="zh-Hant-HK" className="mx-auto max-w-3xl px-4 pb-10 pt-5">
      <h1 className="mb-4 text-xl font-medium">{userRole === "admin" ? "Admin" : "Manager"}</h1>
      <Tabs defaultValue="payroll">
        <TabsList className="grid h-auto w-full grid-cols-4">
          <TabsTrigger value="payroll" className={tab}>Payroll</TabsTrigger>
          <TabsTrigger value="bills" className={tab}>Bills</TabsTrigger>
          <TabsTrigger value="staff" className={tab}>Staff</TabsTrigger>
          <TabsTrigger value="more" className={tab}>More</TabsTrigger>
        </TabsList>
        <TabsContent value="payroll" className="mt-5"><Payroll /></TabsContent>
        <TabsContent value="bills" className="mt-5"><VendorBills /></TabsContent>
        <TabsContent value="staff" className="mt-5">
          {userRole === "admin" ? (
            <Tabs defaultValue="accounts">
              <TabsList className="grid h-auto w-full max-w-sm grid-cols-2">
                <TabsTrigger value="accounts" className={small}>Accounts</TabsTrigger>
                <TabsTrigger value="details" className={small}>Contact &amp; pay details</TabsTrigger>
              </TabsList>
              <TabsContent value="accounts" className="mt-4"><UserManagement /></TabsContent>
              <TabsContent value="details" className="mt-4"><EmployeeDetails /></TabsContent>
            </Tabs>
          ) : <EmployeeDetails />}
        </TabsContent>
        <TabsContent value="more" className="mt-5"><More userRole={userRole} /></TabsContent>
      </Tabs>
      <div className="mt-8 flex flex-wrap justify-center border-t pt-3 text-muted-foreground">
        <ChangePasswordDialog />
        <Button variant="ghost" className="h-11" onClick={signOut}>Sign out</Button>
      </div>
    </div>
  );
};

export default Admin;
