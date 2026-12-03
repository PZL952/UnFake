import "server-only";

/**
 * HTML to A4 PDF with headless Chromium, server side, so every report has the same page size, margins, header
 * and page numbers whatever browser the operator uses. On Vercel the Chromium build from @sparticuz/chromium is
 * used; locally set PDF_CHROMIUM_PATH (e.g. a Playwright or system Chrome). The HTML is self-contained (inline
 * CSS, data-URI images); all network requests from the page are blocked.
 */
export async function htmlToPdf(html: string, headerFooter: { header: string; footer: string }): Promise<Uint8Array> {
  const puppeteer = (await import("puppeteer-core")).default;
  let executablePath = process.env.PDF_CHROMIUM_PATH;
  let args = ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none"];
  if (!executablePath) {
    const chromium = (await import("@sparticuz/chromium")).default;
    executablePath = await chromium.executablePath();
    args = chromium.args;
  }
  const browser = await puppeteer.launch({ executablePath, args, headless: true });
  try {
    const page = await browser.newPage();
    await page.setJavaScriptEnabled(false);
    await page.setRequestInterception(true);
    page.on("request", (r) => (r.url().startsWith("data:") || r.url() === "about:blank" ? r.continue() : r.abort()));
    await page.setViewport({ width: 1240, height: 1754 });
    await page.setContent(html, { waitUntil: "load", timeout: 20000 });
    await page.emulateMediaType("print");
    return await page.pdf({
      format: "A4",
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: headerFooter.header,
      footerTemplate: headerFooter.footer,
      margin: { top: "18mm", bottom: "16mm", left: "14mm", right: "14mm" },
      preferCSSPageSize: false,
    });
  } finally {
    await browser.close();
  }
}
