import { AppShell, Badge, Card } from "@/src/shared/components";
import { getCurrentUser } from "@/src/modules/auth/server";
import { getMediaLibraryItems } from "@/src/modules/media/server/queries";
import { MediaLibrary } from "@/src/modules/media/components/media-library";

export default async function MediaPage({ searchParams }: { searchParams: Promise<{ media?: string | string[] }> }) {
  const params = await searchParams;
  const selectedId = typeof params.media === "string" ? params.media : undefined;
  const user = await getCurrentUser();
  const items = await getMediaLibraryItems();
  return (
    <AppShell userName={user.name} userEmail={user.email}>
      <div className="space-y-6">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Media library</h1>
            <Badge tone="brand">Private storage</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">Uploaded images and videos from your database/object storage. Preview, search, download, or safely delete unattached files.</p>
        </div>
        <Card className="p-5">
          <MediaLibrary items={items} selectedId={selectedId} />
        </Card>
      </div>
    </AppShell>
  );
}
