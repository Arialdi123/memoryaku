import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getAuthenticatedOwner } from "@/lib/auth/owner";
import { InstantCaptureView } from "@/components/instant-capture-view";

async function HomeContent() {
  await connection();
  const owner = await getAuthenticatedOwner();
  if (!owner) {
    redirect("/login");
  }

  return <InstantCaptureView />;
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0B0B0A]" />}>
      <HomeContent />
    </Suspense>
  );
}
