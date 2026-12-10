import { redirect } from "next/navigation";

/** Old portal route: shared findings now appear on the threats page. */
export default function OldFindings() {
  redirect("/portal/threats");
}
