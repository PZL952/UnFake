import { IBM_Plex_Mono, Inter, Inter_Tight } from "next/font/google";

/**
 * Public-site typefaces (SIL Open Font License, self-hosted by Next at build time):
 * Inter Tight for headings, Inter for text, IBM Plex Mono for evidence-style annotations (indices, sources, URLs).
 */
const display = Inter_Tight({ subsets: ["latin"], weight: ["500", "600"], variable: "--nf-display", display: "swap" });
const text = Inter({ subsets: ["latin"], variable: "--nf-text", display: "swap" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--nf-mono", display: "swap" });

export const siteFontVars = `${display.variable} ${text.variable} ${mono.variable}`;
