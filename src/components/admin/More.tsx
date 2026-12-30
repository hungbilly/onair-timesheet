import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { dayLabel } from "@/lib/timesheet";
import CompanyIncome from "./CompanyIncome";
import Expenses from "./Expenses";
import ProfitLoss from "./ProfitLoss";
import VendorManagement from "./VendorManagement";

type Role = "admin" | "manager";
type Page = "vendors" | "income" | "expenses" | "profit";

const lastDate = async (table: "company_income" | "studio_expenses") => {
  const { data } = await supabase.from(table).select("date").order("date", { ascending: false }).limit(1);
  const day = data?.[0]?.date;
  return day ? `最後一筆：${dayLabel(day)} ${day.slice(0, 4)}` : "未有記錄";
};

const More = ({ userRole }: { userRole: Role }) => {
  const [page, setPage] = useState<Page | null>(null);
  const [last, setLast] = useState({ income: "", expenses: "" });

  useEffect(() => {
    Promise.all([lastDate("company_income"), lastDate("studio_expenses")]).then(([income, expenses]) => setLast({ income, expenses }));
  }, []);

  if (page) {
    return (
      <div className="space-y-4">
        <button type="button" onClick={() => setPage(null)} className="-ml-2 flex h-11 items-center gap-1 px-2 text-[#1b3a6b]"><ChevronLeft className="h-5 w-5" /> More</button>
        {page === "vendors" && <VendorManagement />}
        {page === "income" && <CompanyIncome />}
        {page === "expenses" && <Expenses userRole={userRole} />}
        {page === "profit" && <ProfitLoss />}
      </div>
    );
  }
  const items: { id: Page; name: string; note: string }[] = [
    { id: "vendors", name: "Vendors", note: "Vendor 名單" },
    { id: "income", name: "Company Income", note: last.income },
    { id: "expenses", name: "Expenses", note: last.expenses },
    ...(userRole === "admin" ? [{ id: "profit" as const, name: "Profit/Loss", note: "要入齊 Income 同 Expenses 先準" }] : []),
  ];
  return (
    <ul className="divide-y rounded-xl border bg-card">
      {items.map((item) => (
        <li key={item.id}>
          <button type="button" onClick={() => setPage(item.id)} className="flex min-h-16 w-full items-center justify-between gap-3 px-4 py-2 text-left">
            <span><span className="block font-medium">{item.name}</span><span className="block text-sm text-muted-foreground">{item.note || " "}</span></span>
            <ChevronRight className="h-5 w-5 shrink-0" />
          </button>
        </li>
      ))}
    </ul>
  );
};

export default More;
