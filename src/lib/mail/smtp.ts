import "server-only";
import { createTransport } from "nodemailer";

// Outgoing mail through any SMTP server (Gmail with an app password, Outlook,
// the restaurant's own mailbox, Resend/Brevo SMTP, …). Set in the server
// environment only, never as NEXT_PUBLIC_ and never in Git:
//   SMTP_HOST, SMTP_PORT (465 or 587), SMTP_USER, SMTP_PASSWORD, SMTP_FROM
export type MailSettings = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  from: string;
};

export function mailSettings(env: Record<string, string | undefined> = process.env): MailSettings | null {
  const host = env.SMTP_HOST?.trim();
  const user = env.SMTP_USER?.trim();
  const password = env.SMTP_PASSWORD;
  if (!host || !user || !password) return null;
  const port = Number(env.SMTP_PORT?.trim() || 465);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  return {
    host,
    port,
    secure: port === 465,
    user,
    password,
    from: env.SMTP_FROM?.trim() || `OS Werkplek <${user}>`,
  };
}

export type Mail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  attachments?: { filename: string; content: Uint8Array; contentType: string }[];
};
export type MailResult = { ok: true } | { ok: false; code: string };

// Only a short code is logged and stored, never addresses or contents.
export function mailErrorCode(error: unknown): string {
  const failure = error as { code?: string; responseCode?: number } | null;
  if (failure?.code === "EAUTH") return "SMTP_AUTH";
  if (failure?.code === "EENVELOPE") return "SMTP_RECIPIENT";
  if (["ETIMEDOUT", "ECONNECTION", "ESOCKET", "EDNS", "ECONNREFUSED"].includes(failure?.code ?? ""))
    return "SMTP_CONNECTION";
  if (typeof failure?.responseCode === "number") return `SMTP_${failure.responseCode}`;
  return "SMTP_FAILED";
}

export async function sendMail(mail: Mail, settings = mailSettings()): Promise<MailResult> {
  if (!settings) return { ok: false, code: "SMTP_NOT_CONFIGURED" };
  const transport = createTransport({
    host: settings.host,
    port: settings.port,
    secure: settings.secure,
    requireTLS: !settings.secure,
    auth: { user: settings.user, pass: settings.password },
    // The reviewer waits for this; an unreachable server fails fast and the
    // backup can be sent again from the closing.
    connectionTimeout: 6_000,
    greetingTimeout: 6_000,
    socketTimeout: 10_000,
  });
  try {
    await transport.sendMail({
      from: settings.from,
      to: mail.to,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
      attachments: mail.attachments?.map((file) => ({
        filename: file.filename,
        content: Buffer.from(file.content),
        contentType: file.contentType,
      })),
    });
    return { ok: true };
  } catch (error) {
    const code = mailErrorCode(error);
    console.error(JSON.stringify({ event: "mail_send_failed", code }));
    return { ok: false, code };
  } finally {
    transport.close();
  }
}

// What an administrator can do about a failed mail.
export function mailProblem(code: string): string {
  if (code === "SMTP_NOT_CONFIGURED")
    return "De mailserver is nog niet ingesteld (SMTP_HOST, SMTP_USER en SMTP_PASSWORD). Zie docs/BACKUP-MAIL.md.";
  if (code === "SMTP_AUTH")
    return "De mailserver weigert de inlog. Controleer SMTP_USER en SMTP_PASSWORD (bij Gmail: een app-wachtwoord).";
  if (code === "SMTP_CONNECTION")
    return "Geen verbinding met de mailserver. Controleer SMTP_HOST en SMTP_PORT.";
  if (code === "SMTP_RECIPIENT") return "De mailserver weigert het ontvangende e-mailadres.";
  return `Versturen is mislukt (${code}). Probeer het later opnieuw.`;
}
