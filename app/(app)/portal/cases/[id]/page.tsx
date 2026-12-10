import { redirect } from "next/navigation";

/** Old portal route (links in earlier e-mails). */
export default async function OldCase({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/portal/threats/${encodeURIComponent(id)}`);
}
