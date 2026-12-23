import "server-only";

const NAMES = ["RESEND_API_KEY", "EMAIL_FROM", "APP_URL"] as const;
const TIMEOUT_MS = 10_000;

/** `from` is the admin who sent it, or null when the person asked for it themselves. */
export type PasswordEmail = { to: string; name: string; from: string | null; token: string };
export type Mailer = {
  /** False until the email settings are in place. People can still be sent a link by hand. */
  isConfigured(): boolean;
  sendPasswordLink(email: PasswordEmail): Promise<void>;
};

const escape = (text: string) => text.replace(/[&<>"']/g, (letter) => `&#${letter.charCodeAt(0)};`);

/** The address comes from our own settings, never from the request, so nobody can point the link at another site. */
export function writePasswordEmail({ name, from, token }: Omit<PasswordEmail, "to">, appUrl: string) {
  const link = `${new URL("/welcome", appUrl).href}#${token}`;
  const lines = [
    `Hello ${name},`,
    from
      ? `${from} sent you this link so you can choose your password for Atrium, the children's church app of Citizens of Light Church.`
      : "You asked to choose a new password for Atrium, the children's church app of Citizens of Light Church.",
  ];
  const end = `The link works once, for ${from ? "3 days" : "1 hour"}. Do not pass it on. If you did not expect this email, you can ignore it.`;
  return {
    subject: "Choose your password for Atrium",
    text: [...lines, link, end].join("\n\n"),
    html: [
      '<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#111;max-width:480px">',
      ...lines.map((line) => `<p>${escape(line)}</p>`),
      `<p><a href="${escape(link)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#FF3D00;color:#111;font-weight:bold;text-decoration:none">Choose a password</a></p>`,
      `<p>${end}</p>`,
      "</div>",
    ].join(""),
  };
}

export const resendMailer: Mailer = {
  isConfigured: () => NAMES.every((name) => Boolean(process.env[name])),

  async sendPasswordLink({ to, ...email }) {
    // RESEND_URL is only for the browser tests, so they never send real email.
    const response = await fetch(new URL("/emails", process.env.RESEND_URL ?? "https://api.resend.com"), {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json", "User-Agent": "atrium" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], ...writePasswordEmail(email, process.env.APP_URL!) }),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Resend refused the email (${response.status}).`);
  },
};
