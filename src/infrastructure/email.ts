import nodemailer from "nodemailer";
import { env } from "../config/env";

const transport = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_SECURE,
  ...(env.SMTP_USER && env.SMTP_PASSWORD ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } } : {}),
});

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[character]!);
}

export async function sendApplicationConfirmation(input: { to: string; name: string; jobTitle: string; companyName: string }): Promise<void> {
  const safeName = escapeHtml(input.name);
  const safeTitle = escapeHtml(input.jobTitle);
  const safeCompany = escapeHtml(input.companyName);
  await transport.sendMail({
    from: env.SMTP_FROM,
    to: input.to,
    subject: `Application received: ${input.jobTitle.replace(/[\r\n]+/g, " ")}`,
    text: `Hi ${input.name}, we received your application for ${input.jobTitle} at ${input.companyName}.`,
    html: `<p>Hi ${safeName},</p><p>We received your application for <strong>${safeTitle}</strong> at ${safeCompany}.</p>`,
  });
}
