import { connection } from "next/server";
import { Suspense } from "react";
import { countPings } from "../ping/ping.ts";
import { sendTestJob } from "./actions.ts";

export default function Home() {
  return (
    <main>
      <h1>Mini Promptwatch</h1>
      <form action={sendTestJob}>
        <button type="submit">Send test job</button>
      </form>
      <Suspense fallback={<p>Loading…</p>}>
        <PingCounts />
      </Suspense>
    </main>
  );
}

async function PingCounts() {
  await connection();
  const { sent, processed } = await countPings();
  return (
    <dl>
      <dt>Sent</dt>
      <dd data-testid="sent">{sent}</dd>
      <dt>Processed</dt>
      <dd data-testid="processed">{processed}</dd>
    </dl>
  );
}
