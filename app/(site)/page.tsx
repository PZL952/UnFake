import { HomePage } from "@/site/components/HomePage";
import { HOME } from "@/site/content/home";
import { pageMetadata } from "@/site/metadata";

export const metadata = pageMetadata("home", "nl", { title: HOME.nl.meta.title, description: HOME.nl.meta.description, absoluteTitle: true });

export default function Page() {
  return <HomePage locale="nl" />;
}
