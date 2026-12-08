import { HomePage } from "@/site/components/HomePage";
import { HOME } from "@/site/content/home";
import { pageMetadata } from "@/site/metadata";

export const metadata = pageMetadata("home", "en", { title: HOME.en.meta.title, description: HOME.en.meta.description, absoluteTitle: true });

export default function Page() {
  return <HomePage locale="en" />;
}
