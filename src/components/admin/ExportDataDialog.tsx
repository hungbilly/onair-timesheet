import { useState } from "react";
import { monthLabel, shiftMonth, today } from "@/lib/timesheet";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { ScrollArea } from "@/components/ui/scroll-area";

interface ExportDataDialogProps {
  month: string; // the month on the page, ticked to start with
  employees: { id: string; full_name: string; email: string }[];
  onExportCsv: (selectedMonths: string[], selectedEmployees: string[], includeReceipts: boolean) => Promise<void>;
  onExportXlsx: (selectedMonths: string[], selectedEmployees: string[], includeReceipts: boolean) => Promise<void>;
}

const ExportDataDialog = ({
  month,
  employees,
  onExportCsv,
  onExportXlsx,
}: ExportDataDialogProps) => {
  const [selectedMonths, setSelectedMonths] = useState<string[]>([]);
  const [selectedEmployees, setSelectedEmployees] = useState<string[]>([]);
  const [includeReceipts, setIncludeReceipts] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  // Generate array of last 12 months
  const months = Array.from({ length: 12 }, (_, i) => shiftMonth(today().slice(0, 7), -i));
  const [working, setWorking] = useState(false);

  const handleMonthToggle = (month: string) => {
    setSelectedMonths((prev) =>
      prev.includes(month)
        ? prev.filter((m) => m !== month)
        : [...prev, month]
    );
  };

  const handleEmployeeToggle = (employeeId: string) => {
    setSelectedEmployees((prev) =>
      prev.includes(employeeId)
        ? prev.filter((id) => id !== employeeId)
        : [...prev, employeeId]
    );
  };

  const handleSelectAllMonths = () => {
    setSelectedMonths(selectedMonths.length === months.length ? [] : months);
  };

  const handleSelectAllEmployees = () => {
    const allEmployeeIds = employees.map((emp) => emp.id);
    setSelectedEmployees(
      selectedEmployees.length === employees.length ? [] : allEmployeeIds
    );
  };

  const handleExport = async (type: "csv" | "xlsx") => {
    if (!selectedMonths.length) return toast.error("請揀月份");
    setWorking(true);
    try {
      const everyone = employees.map((emp) => emp.id);
      await (type === "csv" ? onExportCsv : onExportXlsx)(selectedMonths, selectedEmployees.length ? selectedEmployees : everyone, includeReceipts);
      setIsOpen(false);
    } catch (error) {
      console.error("Error exporting:", error);
      toast.error("Export 唔到，請檢查網絡再試。");
    } finally {
      setWorking(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (open) setSelectedMonths([month]); setIsOpen(open); }}>
      <DialogTrigger asChild>
        <Button variant="outline" className="h-11">Export</Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Export Data</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <div className="flex items-center justify-between mb-2">
              <Label>Months</Label>
              <Button
                variant="outline"
                size="sm"
                onClick={handleSelectAllMonths}
              >
                {selectedMonths.length === months.length
                  ? "Deselect All"
                  : "Select All"}
              </Button>
            </div>
            <ScrollArea className="h-[200px] border rounded-md p-2">
              {months.map((month) => (
                <div
                  key={month}
                  className="flex items-center space-x-2 py-1"
                >
                  <Checkbox
                    id={`month-${month}`}
                    checked={selectedMonths.includes(month)}
                    onCheckedChange={() => handleMonthToggle(month)}
                  />
                  <Label htmlFor={`month-${month}`}>
                    {monthLabel(month)}
                  </Label>
                </div>
              ))}
            </ScrollArea>
          </div>
          <div>
            <div className="flex items-center justify-between mb-2">
              <Label>Staff</Label>
              <Button
                variant="outline"
                size="sm"
                onClick={handleSelectAllEmployees}
              >
                {selectedEmployees.length === employees.length
                  ? "Deselect All"
                  : "Select All"}
              </Button>
            </div>
            <ScrollArea className="h-[200px] border rounded-md p-2">
              {employees.map((employee) => (
                <div
                  key={employee.id}
                  className="flex items-center space-x-2 py-1"
                >
                  <Checkbox
                    id={`employee-${employee.id}`}
                    checked={selectedEmployees.includes(employee.id)}
                    onCheckedChange={() => handleEmployeeToggle(employee.id)}
                  />
                  <Label htmlFor={`employee-${employee.id}`}>
                    {employee.full_name || employee.email}
                  </Label>
                </div>
              ))}
            </ScrollArea>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">冇揀同事，即係全部有記錄嘅同事。</p>
        <div className="flex items-center space-x-2">
          <Checkbox
            id="include-receipts"
            checked={includeReceipts}
            onCheckedChange={(checked) => setIncludeReceipts(checked as boolean)}
          />
          <Label htmlFor="include-receipts" className="cursor-pointer">
            Include receipts (ZIP)
          </Label>
        </div>
        <div className="flex justify-end space-x-2 mt-4">
          <Button variant="outline" disabled={working} onClick={() => handleExport("csv")}>
            CSV
          </Button>
          <Button className="bg-[#1b3a6b] text-white hover:bg-[#1b3a6b]/90" disabled={working} onClick={() => handleExport("xlsx")}>
            {working ? "Working…" : "Excel"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ExportDataDialog;