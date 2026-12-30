import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { daysAgo, monthLabel, shiftMonth, today } from "@/lib/timesheet";

// 16px text stops iPhone zooming in on a field, and 48px is easy to hit with a thumb.
export const control = "h-12 w-full min-w-0 rounded-md border border-input bg-background px-3 text-base md:text-base";
export const primaryButton = "h-12 w-full text-base bg-[#1b3a6b] text-white hover:bg-[#1b3a6b]/90";

export const Field = ({ id, label, error, children }: { id: string; label: string; error?: string; children: ReactNode }) => (
  <div className="min-w-0 space-y-1.5">
    <label htmlFor={id} className="block text-sm text-muted-foreground">{label}</label>
    {children}
    <p id={id + "-error"} aria-live="polite" className={cn("text-sm text-red-700", !error && "sr-only")}>{error || ""}</p>
  </div>
);

export const Chips = ({ label, items, onPick }: { label: string; items: { key: string; title: string; note?: string; on: boolean }[]; onPick: (index: number) => void }) =>
  items.length ? (
    <div role="group" aria-label={label} className="space-y-1.5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <div className="grid grid-cols-2 gap-2">
        {items.map((item, i) => (
          <button
            key={item.key}
            type="button"
            aria-pressed={item.on}
            onClick={() => onPick(i)}
            className={cn(
              "min-h-12 min-w-0 rounded-md border px-3 py-2 text-left text-sm leading-tight",
              item.on ? "border-[#1b3a6b] bg-[#eaf0f9] text-[#1b3a6b]" : "border-input bg-background",
            )}
          >
            <span className="line-clamp-2 break-words font-medium">{item.title}</span>
            {item.note && <span className="mt-0.5 block text-xs text-muted-foreground">{item.note}</span>}
          </button>
        ))}
      </div>
    </div>
  ) : null;

export const DateField = ({ id, value, error, onChange }: { id: string; value: string; error?: string; onChange: (day: string) => void }) => (
  <Field id={id} label="Date" error={error}>
    {/* The two buttons move below the date together when the phone is too narrow to show the whole date. */}
    <div className="flex flex-wrap gap-2">
      <Input id={id} type="date" value={value} aria-describedby={id + "-error"} onChange={(e) => onChange(e.target.value)} className={cn(control, "w-auto min-w-40 flex-1 basis-40 appearance-none")} />
      <div className="flex grow gap-2">
        {[["Today", today()], ["Yesterday", daysAgo(1)]].map(([name, day]) => (
          <button
            key={name}
            type="button"
            aria-pressed={value === day}
            onClick={() => onChange(day)}
            className={cn("h-12 grow rounded-md border px-2 text-sm", value === day ? "border-[#1b3a6b] bg-[#eaf0f9] text-[#1b3a6b]" : "border-input")}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
    {value > today() && <p className="text-sm text-amber-800">留意：呢日未到。</p>}
  </Field>
);

/** Set by the admin page, which shows one person and chooses the month itself. */
export type Review = { month: string; onMonth: (month: string) => void; approvedAt: string | null; onChanged: () => void };

export const MonthBar = ({ month, summary, onChange }: { month: string; summary: string; onChange: (month: string) => void }) => (
  <div className="flex items-center gap-1">
    <button type="button" aria-label="Previous month" onClick={() => onChange(shiftMonth(month, -1))} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md hover:bg-muted">
      <ChevronLeft className="h-5 w-5" />
    </button>
    <div className="min-w-0 flex-1 text-center">
      <h2 className="font-medium">{monthLabel(month)}</h2>
      <p className="text-sm text-muted-foreground">{summary}</p>
    </div>
    <button type="button" aria-label="Next month" onClick={() => onChange(shiftMonth(month, 1))} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md hover:bg-muted">
      <ChevronRight className="h-5 w-5" />
    </button>
  </div>
);

export const SectionHead = ({ title, summary, action }: { title: string; summary: string; action?: ReactNode }) => (
  <div className="flex items-end justify-between gap-3">
    <div className="min-w-0">
      <h3 className="font-medium">{title}</h3>
      <p className="text-sm text-muted-foreground">{summary}</p>
    </div>
    {action}
  </div>
);

export const Notice = ({ children }: { children: ReactNode }) => <p className="text-sm text-amber-800">{children}</p>;

export const ListState = ({ failed, loading, empty, onRetry }: { failed: boolean; loading: boolean; empty: string; onRetry: () => void }) => (
  <div className="py-8 text-center text-muted-foreground">
    {failed ? (
      <>
        <p>載入唔到，請檢查網絡。</p>
        <button type="button" onClick={onRetry} className="mt-2 h-12 px-4 text-[#1b3a6b] underline">Try again</button>
      </>
    ) : loading ? "Loading…" : empty}
  </div>
);
