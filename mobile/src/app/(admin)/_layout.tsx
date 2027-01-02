import { Tabs } from "expo-router";
import { tabOptions, tabScreen } from "@/components/tabs";

// The tab shown first.
export const unstable_settings = { anchor: "payroll" };

const Layout = () => (
  <Tabs screenOptions={tabOptions}>
    {tabScreen("payroll", "Payroll", "people-outline")}
    {tabScreen("check", "Check", "checkmark-done-circle-outline")}
    {tabScreen("bills", "Bills", "document-text-outline")}
    {tabScreen("more", "More", "ellipsis-horizontal-circle-outline")}
  </Tabs>
);
export default Layout;
