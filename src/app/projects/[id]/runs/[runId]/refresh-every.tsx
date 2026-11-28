"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Renders the page again on the server every few seconds while it stays mounted.
export function RefreshEvery({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), seconds * 1000);
    return () => clearInterval(timer);
  }, [router, seconds]);
  return null;
}
