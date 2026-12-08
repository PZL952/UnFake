import { Inter } from "next/font/google";

/** Public-site typeface (SIL Open Font License, self-hosted by Next at build time). Variable, so 440/480/540 work. */
const inter = Inter({ subsets: ["latin"], variable: "--nf-text", display: "swap" });

export const siteFontVars = inter.variable;
