
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { addAccount } from "@/lib/addAccount";

interface CreateUserDialogProps {
  onUserCreated: () => void;
}

const CreateUserDialog = ({ onUserCreated }: CreateUserDialogProps) => {
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"admin" | "manager" | "staff">("staff");
  const [isOpen, setIsOpen] = useState(false);

  const [saving, setSaving] = useState(false);

  const handleCreateUser = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return toast.error("請填 Email");
    if (!fullName.trim()) return toast.error("請填 Full Name");
    if (password.length < 6) return toast.error("Password 最少要 6 個字");
    setSaving(true);
    try {
      await addAccount({ email, password, fullName, role });
      toast.success("Account added");
      setIsOpen(false);
      onUserCreated();
      setEmail("");
      setFullName("");
      setPassword("");
      setRole("staff");
    } catch (error) {
      console.error("Error adding account:", error);
      toast.error(/already registered/i.test((error as Error)?.message || "") ? "呢個 Email 已經有戶口。" : "開唔到戶口，請再試。");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button className="h-11 bg-[#1b3a6b] text-white hover:bg-[#1b3a6b]/90">Add account</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add account</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium">Email</label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label className="text-sm font-medium">Full Name</label>
            <Input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>
          <div>
            <label className="text-sm font-medium">Password</label>
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div>
            <label className="text-sm font-medium">Role</label>
            <Select value={role} onValueChange={(value: "admin" | "manager" | "staff") => setRole(value)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="admin">Admin</SelectItem>
                <SelectItem value="manager">Manager</SelectItem>
                <SelectItem value="staff">Staff</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button onClick={handleCreateUser} disabled={saving}>{saving ? "Creating…" : "Create"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default CreateUserDialog;
