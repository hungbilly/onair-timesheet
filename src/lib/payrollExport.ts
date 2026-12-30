import { saveAs } from "file-saver";
import JSZip from "jszip";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { supabase } from "@/integrations/supabase/client";
import type { ExpenseEntry, TimeEntry } from "@/types";
import { generateDetailedCsv } from "@/utils/csvExport";
import { getMonthDateRange } from "@/utils/dateUtils";
import type { Person } from "./payroll";
import { today } from "./timesheet";

type EmployeeData = {
  email: string;
  full_name: string;
  timesheet_entries: TimeEntry[];
  expenses: ExpenseEntry[];
  total_salary: number;
  total_expenses: number;
};

const fetchEmployeeData = async (employees: Person[], months: string[], employeeIds: string[]) => {
  const employeesToFetch = employeeIds.length > 0 
    ? employees.filter(emp => employeeIds.includes(emp.id))
    : employees;

  const everyone = await Promise.all(
    employeesToFetch.map(async (employee) => {
      const allTimesheetData: TimeEntry[] = [];
      const allExpensesData: ExpenseEntry[] = [];

      for (const month of months) {
        const { startDate, endDate } = getMonthDateRange(month);
        
        const { data: timesheetData, error: timesheetError } = await supabase
          .from("timesheet_entries")
          .select("*")
          .eq("user_id", employee.id)
          .gte("date", startDate)
          .lte("date", endDate)
          .order("date", { ascending: true });

        const { data: expensesData, error: expensesError } = await supabase
          .from("expenses")
          .select("*")
          .eq("user_id", employee.id)
          .gte("date", startDate)
          .lte("date", endDate)
          .order("date", { ascending: true });

        // A file with something missing is worse than no file.
        if (timesheetError || expensesError) throw timesheetError || expensesError;
        if (timesheetData) allTimesheetData.push(...timesheetData);
        if (expensesData) allExpensesData.push(...expensesData);
      }

      const totalSalary = allTimesheetData.reduce(
        (sum, entry) => sum + entry.total_salary,
        0
      );
      const totalExpenses = allExpensesData.reduce(
        (sum, entry) => sum + entry.amount,
        0
      );

      return {
        email: employee.email,
        full_name: employee.full_name || "",
        timesheet_entries: allTimesheetData,
        expenses: allExpensesData,
        total_salary: totalSalary,
        total_expenses: totalExpenses,
      };
    })
  );
  return everyone.filter((e) => e.timesheet_entries.length || e.expenses.length);
};

const downloadReceiptsAsZip = async (employeeData: EmployeeData[]) => {
  const zip = new JSZip();
  let hasReceipts = false;

  for (const employee of employeeData) {
    const employeeName = (employee.full_name || employee.email).replace(/[\\/:*?"<>|]/g, '_');
    const employeeFolder = zip.folder(employeeName);

    if (employeeFolder && employee.expenses) {
      for (const expense of employee.expenses) {
        if (expense.receipt_path) {
          try {
            const { data, error } = await supabase.storage
              .from('receipts')
              .download(expense.receipt_path);

            if (data && !error) {
              const fileName = expense.receipt_path.split('/').pop() || `receipt_${expense.id}`;
              employeeFolder.file(fileName, data);
              hasReceipts = true;
            }
          } catch (error) {
            console.error(`Error downloading receipt for ${employee.full_name}:`, error);
          }
        }
      }
    }
  }

  if (hasReceipts) {
    const content = await zip.generateAsync({ type: 'blob' });
    saveAs(content, `employee-receipts-${today()}.zip`);
    toast.success("Receipts downloaded successfully");
  } else {
    toast.error("No receipts were found for the selected employees and months");
  }
};

export const exportCsv = async (employees: Person[], selectedMonths: string[], selectedEmployees: string[], includeReceipts: boolean) => {
  const employeeData = await fetchEmployeeData(employees, selectedMonths, selectedEmployees);
  const csvContent = generateDetailedCsv(employeeData);
  const blob = new Blob(["\ufeff" + csvContent], { type: "text/csv;charset=utf-8" });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `employee-report-${selectedMonths.join("-")}.csv`;
  a.click();
  window.URL.revokeObjectURL(url);

  if (includeReceipts) {
    await downloadReceiptsAsZip(employeeData);
  }
};

export const exportXlsx = async (employees: Person[], selectedMonths: string[], selectedEmployees: string[], includeReceipts: boolean) => {
  const employeeData = await fetchEmployeeData(employees, selectedMonths, selectedEmployees);
  const workbook = XLSX.utils.book_new();
  
  // Create summary worksheet
  const summaryData = employeeData.map(employee => ({
    'Employee': employee.full_name || employee.email,
    'Total Salary': employee.total_salary,
    'Total Expenses': employee.total_expenses,
    'Total Payment': employee.total_salary + employee.total_expenses
  }));
  const summaryWs = XLSX.utils.json_to_sheet(summaryData);
  XLSX.utils.book_append_sheet(workbook, summaryWs, 'Summary');

  // Create timesheet entries worksheet
  const timesheetData = employeeData.flatMap(employee =>
    employee.timesheet_entries.map(entry => ({
      'Employee': employee.full_name || employee.email,
      'Date': entry.date,
      'Type': entry.work_type,
      'Description': entry.job_description,
      'Hours': entry.hours || '',
      'Amount': entry.total_salary
    }))
  );
  const timesheetWs = XLSX.utils.json_to_sheet(timesheetData);
  XLSX.utils.book_append_sheet(workbook, timesheetWs, 'Timesheet Entries');

  // Create expenses worksheet
  const expensesData = employeeData.flatMap(employee =>
    employee.expenses.map(expense => ({
      'Employee': employee.full_name || employee.email,
      'Date': expense.date,
      'Description': expense.description,
      'Amount': expense.amount
    }))
  );
  const expensesWs = XLSX.utils.json_to_sheet(expensesData);
  XLSX.utils.book_append_sheet(workbook, expensesWs, 'Expenses');

  // Export the workbook
  XLSX.writeFile(workbook, `employee-report-${selectedMonths.join("-")}.xlsx`);

  if (includeReceipts) {
    await downloadReceiptsAsZip(employeeData);
  }
};
