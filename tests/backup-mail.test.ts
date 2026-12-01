import { describe, expect, it, vi } from "vitest";
import { createTransport } from "nodemailer";

vi.mock("server-only", () => ({}));
const { mailErrorCode, mailProblem, mailSettings } = await import("@/lib/mail/smtp");
const { backupMessage } = await import("@/lib/cash/backup-message");
const { renderClosingsPdf } = await import("@/lib/cash/pdf");

// A fictitious reviewed closing.
const closing = {
  id: "30000000-0000-0000-0000-000000000001",
  employeeName: "Testmedewerker <A>",
  location: "Heiloo",
  status: "reviewed" as const,
  firstSubmittedAt: "2026-11-08T22:41:00Z",
  reviewedAt: "2026-11-09T09:12:00Z",
  reviewer: "Testbeheerder",
  payload: {
    location_id: "10000000-0000-0000-0000-000000000001",
    work_date: "2026-11-08",
    counts: { 10000: 1, 5000: 2 },
    opening_cents: 15000,
    opening_reason: "",
    turnover_cents: 10000,
    sold_vouchers_cents: 0,
    ideal_cents: 1000,
    shop_vouchers_cents: 500,
    redeemed_vouchers_cents: 500,
    pax_cents: 2500,
    paynl_cents: 1000,
    difference_explanation: "",
    notes: "Fictieve telling",
  },
};

describe("SMTP settings", () => {
  it("stay off until host, user and password are all set", () => {
    expect(mailSettings({})).toBeNull();
    expect(mailSettings({ SMTP_HOST: "smtp.voorbeeld.example", SMTP_USER: "a@voorbeeld.example" })).toBeNull();
    expect(
      mailSettings({ SMTP_HOST: "smtp.voorbeeld.example", SMTP_USER: "a@voorbeeld.example", SMTP_PASSWORD: "fictief" }),
    ).toMatchObject({ port: 465, secure: true, from: "OS Werkplek <a@voorbeeld.example>" });
    expect(
      mailSettings({ SMTP_HOST: "smtp.voorbeeld.example", SMTP_USER: "a", SMTP_PASSWORD: "x", SMTP_PORT: "587" }),
    ).toMatchObject({ port: 587, secure: false });
    expect(mailSettings({ SMTP_HOST: "h", SMTP_USER: "a", SMTP_PASSWORD: "x", SMTP_PORT: "zeven" })).toBeNull();
  });
  it("turn failures into short codes and advice", () => {
    expect(mailErrorCode({ code: "EAUTH" })).toBe("SMTP_AUTH");
    expect(mailErrorCode({ code: "ETIMEDOUT" })).toBe("SMTP_CONNECTION");
    expect(mailErrorCode({ responseCode: 550 })).toBe("SMTP_550");
    expect(mailErrorCode(undefined)).toBe("SMTP_FAILED");
    expect(mailProblem("SMTP_AUTH")).toMatch(/app-wachtwoord/);
    expect(mailProblem("SMTP_NOT_CONFIGURED")).toMatch(/SMTP_HOST/);
  });
});

describe("backup e-mail", () => {
  it("summarises the closing and escapes names in the HTML", () => {
    const message = backupMessage(closing);
    expect(message.subject).toBe("Kassa-afslag Heiloo · zondag 8 november 2026 · gecontroleerd");
    expect(message.text).toContain("Fooi: € 5,00");
    expect(message.text).toContain("door Testbeheerder");
    expect(message.html).toContain("Testmedewerker &#60;A&#62;");
    expect(message.html).not.toContain("<A>");
  });
  it("builds a real message with the one-page PDF attached", async () => {
    const transport = createTransport({ streamTransport: true, buffer: true, newline: "unix" });
    const message = backupMessage(closing);
    const info = await transport.sendMail({
      from: "OS Werkplek <afzender@voorbeeld.example>",
      to: "backup@voorbeeld.example",
      ...message,
      attachments: [
        {
          filename: "20261108-kassaafslag.pdf",
          content: Buffer.from(await renderClosingsPdf([closing])),
          contentType: "application/pdf",
        },
      ],
    });
    const raw = (info.message as Buffer).toString();
    expect(raw).toContain("Content-Type: application/pdf");
    expect(raw).toContain("filename=20261108-kassaafslag.pdf");
  });
});
