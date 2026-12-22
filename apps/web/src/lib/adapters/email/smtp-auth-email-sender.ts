import type {
  AuthEmailInput,
  IAuthEmailSender,
} from "./resend-auth-email-sender";
import { escapeHtml } from "./html-escape";
import { createSmtpTransport, type SmtpConfig } from "./smtp-transport";

/**
 * Adapter SMTP untuk email transactional Better Auth (reset password,
 * verifikasi email) — SIBLING dari `createResendAuthEmailSender`
 * (`resend-auth-email-sender.ts`), BUKAN pengganti (T-137, KI-097, ADR-137,
 * amendemen terbatas ADR-126 khusus staging).
 *
 * Dipakai hanya saat `EMAIL_PROVIDER=smtp` (factory `getAuthEmailSender()`
 * di `index.ts`) — khusus staging, karena akun Resend terkunci mode testing
 * (domain pengirim belum terverifikasi) dan hanya bisa kirim ke
 * `rezi@insvire.com`, memblokir QA flow multi-akun. Production tetap Resend.
 *
 * Interface (`IAuthEmailSender`/`AuthEmailInput`) di-reuse APA ADANYA dari
 * modul Resend supaya kedua adapter bisa saling swap di factory tanpa duplikasi
 * tipe — bukan duplikasi logic pengiriman, hanya kontrak bentuknya yang sama
 * (shape-compatible sibling, pola sama disebut di tiket T-137).
 *
 * Sengaja TIDAK ADA fallback Fake di jalur produksi (ADR-119 berlaku analog):
 * `createSmtpAuthEmailSender` dipanggil hanya dengan host/port/user/password/
 * fromEmail yang sudah divalidasi wajib-diisi oleh factory — SMTP transport
 * yang gagal connect/auth akan throw dari `sendMail` sendiri (nodemailer),
 * bukan silent fallback.
 */

function renderPasswordResetEmailHtml(input: AuthEmailInput): string {
  const name = escapeHtml(input.name);
  const url = escapeHtml(input.url);

  return `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
      <p>Hello ${name},</p>
      <p>We received a request to reset your account password.</p>
      <p>
        <a href="${url}">Reset password</a>
      </p>
      <p>This link is valid for 1 hour.</p>
      <p>If you did not request this, ignore this email. Your password will not change.</p>
    </div>
  `.trim();
}

function renderVerificationEmailHtml(input: AuthEmailInput): string {
  const name = escapeHtml(input.name);
  const url = escapeHtml(input.url);

  return `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
      <p>Hello ${name},</p>
      <p>Click the link below to verify your email and activate your account:</p>
      <p>
        <a href="${url}">Verify my email</a>
      </p>
      <p>This link is valid for 1 hour.</p>
      <p>If you did not sign up for Postific, ignore this email.</p>
    </div>
  `.trim();
}

export function createSmtpAuthEmailSender(
  config: SmtpConfig,
): IAuthEmailSender {
  const transport = createSmtpTransport(config);

  return {
    async sendPasswordResetEmail(input) {
      try {
        await transport.sendMail({
          from: config.fromEmail,
          to: input.email,
          subject: "Reset your account password",
          html: renderPasswordResetEmailHtml(input),
        });
      } catch (error) {
        throw new Error(
          `SMTP failed to send the password reset email: ${(error as Error).message}`,
        );
      }
    },
    async sendVerificationEmail(input) {
      try {
        await transport.sendMail({
          from: config.fromEmail,
          to: input.email,
          subject: "Verify your email",
          html: renderVerificationEmailHtml(input),
        });
      } catch (error) {
        throw new Error(
          `SMTP failed to send the verification email: ${(error as Error).message}`,
        );
      }
    },
  };
}
