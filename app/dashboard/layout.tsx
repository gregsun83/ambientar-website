import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Shell } from "@/components/dashboard/Shell";
import { getAccess } from "@/lib/dash/access";

export const metadata: Metadata = { title: "Panel | AMBIENTAR", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// Every dashboard page is rendered only for a verified session with membership; otherwise it redirects to the sign-in page before any data is sent.
export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const a = await getAccess();
  if (!a) redirect("/entrar");
  return <Shell>{children}</Shell>;
}
