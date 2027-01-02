// Expo's push service: https://docs.expo.dev/push-notifications/sending-notifications/
export type Message = { to: string; title: string; body: string; data?: Record<string, unknown>; sound?: "default"; channelId?: string };
type Ticket = { status: "ok" | "error"; id?: string; message?: string; details?: { error?: string } };
const URL = "https://exp.host/--/api/v2/push/";

async function post(path: string, body: unknown, fetchImpl: typeof fetch, pause: number) {
  for (let attempt = 0; ; attempt += 1) {
    const answer = await fetchImpl(URL + path, { method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(10000) })
      .catch(() => null);
    if (answer?.ok) return (await answer.json()).data;
    const again = !answer || answer.status === 429 || answer.status >= 500;
    if (!again || attempt >= 2) throw new Error(`Expo answered ${answer?.status ?? "nothing"}`);
    await new Promise((resolve) => setTimeout(resolve, pause * 2 ** attempt));
  }
}
export async function push(messages: Message[], fetchImpl: typeof fetch = fetch, pause = 1000) {
  const tickets: { token: string; ticket: Ticket }[] = [];
  for (let i = 0; i < messages.length; i += 100) {
    const part = messages.slice(i, i + 100);
    const data = (await post("send", part, fetchImpl, pause)) as Ticket[];
    part.forEach((m, n) => tickets.push({ token: m.to, ticket: data[n] }));
  }
  return tickets;
}
export const receipts = async (ids: string[], fetchImpl: typeof fetch = fetch, pause = 1000) =>
  (await post("getReceipts", { ids }, fetchImpl, pause)) as Record<string, Ticket>;
