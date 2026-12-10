import { redirect } from "next/navigation";

/** Old portal route (links in earlier e-mails): cases are now "threats". */
export default async function OldCases({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  redirect(status === "awaiting_approval" ? "/portal/approvals" : "/portal/threats");
}
