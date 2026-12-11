import { notFound } from "next/navigation";
import { DemoConsent } from "@/components/dashboard/DemoConsent";
import { isProvider } from "@/lib/connect/accounts";

export default function Page({ params, searchParams }: { params: { id: string }; searchParams: { set?: string } }) {
  if (!isProvider(params.id)) notFound();
  return <DemoConsent id={params.id} set={searchParams.set === "messages" ? "messages" : "publish"} />;
}
