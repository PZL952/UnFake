import { requireStaff } from "@/lib/auth";
import { loadScanReport, scanReportResponse } from "@/ops/scanReport";

/** Prospect report for a scan's brand, built only from stored findings. `?download=1` saves it as an .html file. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db } = await requireStaff();
  const out = await loadScanReport(db, id);
  if (!out) return new Response("not found", { status: 404 });
  return scanReportResponse(out, new URL(req.url).searchParams.get("download") === "1");
}
