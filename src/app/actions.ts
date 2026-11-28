"use server";

import { refresh } from "next/cache";
import { sendPing } from "../ping/ping.ts";

export async function sendTestJob() {
  await sendPing();
  refresh();
}
