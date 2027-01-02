import * as WebBrowser from "expo-web-browser";
import { Account } from "@/components/Account";
import { Page } from "@/components/page";
import { Button, Card, Small, T } from "@/components/ui";

const More = () => (
  <Page title="More">
    <Card style={{ paddingVertical: 14, gap: 10 }}>
      <T bold>其他功能喺網頁版</T>
      <Small>Staff、Vendors、Company Income、Expenses、Profit/Loss 同 Export</Small>
      <Button kind="outline" icon="open-outline" label="Open website" onPress={() => WebBrowser.openBrowserAsync("https://onair-timesheet.netlify.app/")} />
    </Card>
    <Account />
  </Page>
);
export default More;
