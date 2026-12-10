import { FindingWorkspace } from "../FindingWorkspace";

export const metadata = { title: "Investigation" };
// The urlscan check waits for the scan (up to ~2 minutes).
export const maxDuration = 180;

export default async function FindingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; note?: string }> }) {
  const { id } = await params;
  const { error, note } = await searchParams;
  return <FindingWorkspace id={id} error={error} note={note} />;
}
