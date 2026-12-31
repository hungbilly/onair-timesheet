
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
import { supabase } from "@/integrations/supabase/client";

interface EditUserDialogProps {
  user: {
    id: string;
    email: string;
    role: "admin" | "manager" | "staff";
    full_name: string | null;
  };
  onUserUpdated: () => void;
}

const EditUserDialog = ({ user, onUserUpdated }: EditUserDialogProps) => {
  const [fullName, setFullName] = useState(user.full_name || "");
  const [role, setRole] = useState<"admin" | "manager" | "staff">(user.role);
  const [isOpen, setIsOpen] = useState(false);
  const [saved, setSaved] = useState<string[] | null>(null); // how the calendars write this person's name; null: not known
  const [names, setNames] = useState("");

  const openDialog = async (open: boolean) => {
    setIsOpen(open);
    if (!open) return;
    setFullName(user.full_name || "");
    setRole(user.role);
    setSaved(null);
    const { data, error } = await supabase.from("calendar_phrases").select("phrase").eq("user_id", user.id).order("phrase");
    if (error) return;
    setSaved(data.map((p) => p.phrase));
    setNames(data.map((p) => p.phrase).join(", "));
  };

  const saveNames = async () => {
    if (!saved) return;
    const wanted = [...new Set(names.split(/[,，、]/).map((n) => n.trim()).filter(Boolean))];
    const added = wanted.filter((n) => !saved.includes(n)), gone = saved.filter((n) => !wanted.includes(n));
    if (added.length) {
      // A name once set aside as "not a colleague" can be given to someone later.
      await supabase.from("calendar_phrases").delete().is("user_id", null).in("phrase", added);
      const { error } = await supabase.from("calendar_phrases").insert(added.map((phrase) => ({ phrase, user_id: user.id })));
      if (error?.code === "23505") throw new Error("taken");
      if (error) throw error;
    }
    if (gone.length) {
      const { error } = await supabase.from("calendar_phrases").delete().eq("user_id", user.id).in("phrase", gone);
      if (error) throw error;
    }
  };

  const handleUpdateUser = async () => {
    try {
      await saveNames();
      const { error: updateError } = await supabase
        .from("profiles")
        .upsert({
          id: user.id,
          email: user.email,
          full_name: fullName,
          role: role,
          updated_at: new Date().toISOString()
        });

      if (updateError) throw updateError;

      toast.success("Saved");
      setIsOpen(false);
      onUserUpdated();
    } catch (error) {
      console.error("Error in handleUpdateUser:", error);
      toast.error((error as Error)?.message === "taken" ? "呢個 calendar 名已經屬於另一位同事。" : "儲存唔到，請再試。");
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={openDialog}>
      <DialogTrigger asChild>
        <Button variant="outline" className="h-11">Edit</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit account</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium">Email</label>
            <Input
              type="email"
              value={user.email}
              disabled
              className="bg-gray-100"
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
          {saved && (
            <div>
              <label htmlFor="calendar-names" className="text-sm font-medium">Name in calendar</label>
              <Input id="calendar-names" type="text" value={names} onChange={(e) => setNames(e.target.value)} placeholder="例如 Sam, Sammy" />
              <p className="mt-1 text-sm text-muted-foreground">Calendar 點寫佢個名。多過一個就用逗號分開。</p>
            </div>
          )}
          <Button onClick={handleUpdateUser}>Save</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default EditUserDialog;
