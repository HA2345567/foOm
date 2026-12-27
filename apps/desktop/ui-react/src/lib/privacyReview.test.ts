import { describe, expect, it } from "vitest";
import { detectSensitiveTextFindings } from "./privacyReview";

describe("privacyReview", () => {
  it("detects emails, API keys, and IPv4 addresses in timed text cues", () => {
    const findings = detectSensitiveTextFindings([
      {
        id: "c1",
        startMs: 1000,
        endMs: 3000,
        text: "Contact alice@example.com or server 192.168.1.42 with sk-1234567890abcdef",
      },
      {
        id: "c2",
        startMs: 3500,
        endMs: 4500,
        text: "Just a normal sentence.",
      },
    ]);

    expect(findings.map((f) => f.kind)).toEqual(["email", "secret", "ipv4"]);
    expect(findings[0].match).toBe("alice@example.com");
    expect(findings[2].match).toBe("192.168.1.42");
  });
});
