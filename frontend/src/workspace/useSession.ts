import { useEffect, useState } from "react";
import type { Session } from "../lib/api.ts";
import { useWorkspace } from "./state.tsx";

/** نشست فعلی؛ با تغییر (ورود/خروج/انقضا) دوباره خوانده می‌شود. */
export function useSession(): Session | null {
  const { client } = useWorkspace();
  const [s, setS] = useState<Session | null>(() => client.getSession());
  useEffect(() => client.subscribe(() => setS(client.getSession())), [client]);
  return s;
}
