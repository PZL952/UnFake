import { describe, expect, it } from "vitest";
import { Budget } from "../src/discovery/budget.js";
import { isPublicIp } from "../src/discovery/net.js";
import { assertSafeUrl, UnsafeUrlError } from "../src/discovery/safeFetch.js";

describe("isPublicIp", () => {
  it.each(["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "224.0.0.1"])(
    "rejects %s",
    (ip) => expect(isPublicIp(ip)).toBe(false),
  );
  it.each(["8.8.8.8", "23.227.38.65", "2606:4700::1"])("accepts %s", (ip) => expect(isPublicIp(ip)).toBe(true));
});

describe("assertSafeUrl (no network needed for these)", () => {
  const b = new Budget();
  it.each([
    "file:///etc/passwd",
    "ftp://example.com/",
    "http://127.0.0.1/",
    "http://[::1]/",
    "http://169.254.169.254/latest/meta-data/",
    "http://user:pass@example.com/",
    "http://example.com:8080/",
    "http://localhost/",
    "http://metadata.internal/",
  ])("blocks %s", async (u) => {
    await expect(assertSafeUrl(u, b)).rejects.toBeInstanceOf(UnsafeUrlError);
  });
});
