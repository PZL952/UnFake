import { requireStaff } from "@/lib/auth";
import { latestDoneScanId, loadScanReport, scanReportResponse } from "@/ops/scanReport";

/** Downloads the discovery report (HTML) of the organization's latest finished scan. `?view=1` opens it in the browser. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db } = await requireStaff();
  const scanId = await latestDoneScanId(db, id);
  if (!scanId) return new Response("No finished scan for this organization yet.", { status: 404 });
  const out = await loadScanReport(db, scanId);
  if (!out) return new Response("not found", { status: 404 });
  return scanReportResponse(out, new URL(req.url).searchParams.get("view") !== "1");
}
