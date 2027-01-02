import { Tabs } from "expo-router";
import { tabOptions, tabScreen } from "@/components/tabs";

// The tab shown first.
export const unstable_settings = { anchor: "hours" };

const Layout = () => (
  <Tabs screenOptions={tabOptions}>
    {tabScreen("hours", "Hours", "time-outline")}
    {tabScreen("expense", "Expense", "receipt-outline")}
    {tabScreen("account", "Account", "person-circle-outline")}
  </Tabs>
);
export default Layout;
