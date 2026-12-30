import { useCallback, useEffect, useState } from "react";
import { ListState } from "@/components/staff/fields";
import { supabase } from "@/integrations/supabase/client";
import CreateUserDialog from "./CreateUserDialog";
import UsersTable from "./UsersTable";

interface User {
  id: string;
  email: string;
  role: "admin" | "manager" | "staff";
  full_name: string | null;
}

const UserManagement = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

  const fetchUsers = useCallback(async () => {
    const { data, error } = await supabase.from("profiles").select("id, role, full_name, email").order("full_name");
    if (error) return setState("failed");
    setUsers(data || []);
    setState("ready");
  }, []);
  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  return (
    <div className="space-y-4">
      <div className="flex justify-end"><CreateUserDialog onUserCreated={fetchUsers} /></div>
      {state === "ready" ? <UsersTable users={users} onUserUpdated={fetchUsers} /> : <ListState failed={state === "failed"} loading={state === "loading"} empty="" onRetry={fetchUsers} />}
    </div>
  );
};

export default UserManagement;
