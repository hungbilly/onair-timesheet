import { Page, useRefresh } from "@/components/page";
import { HoursPane } from "@/components/staff/HoursPane";
import { useMe } from "@/lib/session";

const Hours = () => {
  const me = useMe();
  const refresh = useRefresh();
  return <Page title={me?.name ? `Hi, ${me.name}` : "Hours"} refresh={refresh}>{me && <HoursPane userId={me.id} refresh={refresh} />}</Page>;
};
export default Hours;
