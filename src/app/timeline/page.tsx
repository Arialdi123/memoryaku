import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getAuthenticatedOwner } from "@/lib/auth/owner";
import { AppShell } from "@/components/app-shell";
import { GalleryBrowser } from "@/components/gallery-browser";

async function TimelineContent() {
  await connection();
  const owner = await getAuthenticatedOwner();
  if (!owner) {
    redirect("/login");
  }

  const defaultLayout = owner.dbUser.settings?.defaultLayout ?? "ORIGINAL";

  return (
    <AppShell ownerEmail={owner.dbUser.email}>
      <GalleryBrowser
        title="Timeline"
        initialLayout={defaultLayout}
        showGrouping={true}
      />
    </AppShell>
  );
}

export default function TimelinePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg-app)]" />}>
      <TimelineContent />
    </Suspense>
  );
}
