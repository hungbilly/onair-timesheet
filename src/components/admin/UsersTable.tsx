import EditUserDialog from "./EditUserDialog";

interface User {
  id: string;
  email: string;
  role: "admin" | "manager" | "staff";
  full_name: string | null;
}

const ROLE = { admin: "Admin", manager: "Manager", staff: "Staff" };

const UsersTable = ({ users, onUserUpdated }: { users: User[]; onUserUpdated: () => void }) => (
  <ul className="divide-y rounded-xl border bg-card">
    {users.map((user) => (
      <li key={user.id} className="flex items-center justify-between gap-3 px-4 py-2">
        <div className="min-w-0">
          <p className="break-words font-medium">{user.full_name || "(No name)"}{user.role !== "staff" && <span className="ml-2 rounded bg-[#eaf0f9] px-2 py-0.5 text-xs text-[#1b3a6b]">{ROLE[user.role]}</span>}</p>
          <p className="break-words text-sm text-muted-foreground">{user.email}</p>
        </div>
        <EditUserDialog user={user} onUserUpdated={onUserUpdated} />
      </li>
    ))}
  </ul>
);

export default UsersTable;
