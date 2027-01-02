import { Page, useRefresh } from "@/components/page";
import { ExpensesPane } from "@/components/staff/ExpensesPane";
import { useMe } from "@/lib/session";

const Expense = () => {
  const me = useMe();
  const refresh = useRefresh();
  return <Page title="Expense" refresh={refresh}>{me && <ExpensesPane userId={me.id} refresh={refresh} />}</Page>;
};
export default Expense;
