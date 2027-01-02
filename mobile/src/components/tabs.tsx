import { Tabs } from "expo-router";
import { color, Icon, type IconName } from "./ui";

export const tabOptions = { headerShown: false, tabBarActiveTintColor: color.navy, tabBarInactiveTintColor: color.grey, tabBarLabelStyle: { fontSize: 12 } } as const;
export const tabScreen = (name: string, title: string, icon: IconName) => (
  <Tabs.Screen key={name} name={name} options={{ title, tabBarIcon: ({ color: tint, size }) => <Icon name={icon} size={size} tint={String(tint)} /> }} />
);
