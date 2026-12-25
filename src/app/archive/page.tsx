import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getAuthenticatedOwner } from "@/lib/auth/owner";
import { AppShell } from "@/components/app-shell";
import { IphoneGalleryView } from "@/components/iphone-gallery-view";

async function ArchiveContent() {
  await connection();
  const owner = await getAuthenticatedOwner();
  if (!owner) {
    redirect("/login");
  }

  const defaultLayout = owner.dbUser.settings?.defaultLayout ?? "ORIGINAL";

  return (
    <AppShell ownerEmail={owner.dbUser.email}>
      <IphoneGalleryView initialLayout={defaultLayout} />
    </AppShell>
  );
}

export default function ArchivePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg-app)]" />}>
      <ArchiveContent />
    </Suspense>
  );
}
