import { PING_QUEUE, type PingJob, processPing } from "./ping/ping.ts";
import { newBoss } from "./queue.ts";

const boss = newBoss({ migrate: false });
boss.on("error", console.error);
await boss.start();

await boss.work<PingJob>(PING_QUEUE, ([job]) => processPing(job.data));
console.log("Worker is processing jobs");

// Docker sends SIGTERM on stop and deploy: let running jobs finish, then exit.
process.on("SIGTERM", async () => {
  await boss.stop();
  process.exit(0);
});
