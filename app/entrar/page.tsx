import type { Metadata } from "next";
import { LoginForm } from "@/components/dashboard/LoginForm";
import { authMode } from "@/lib/auth/config";

export const metadata: Metadata = { title: "Entrar | AMBIENTAR", robots: { index: false, follow: false } };
export default function Page() { return <LoginForm mode={authMode()} />; }
