import type {
  IInviteEmailSender,
  InviteVerificationEmailInput,
  MemberInvitationEmailInput,
} from "./resend-invite-email-sender";
import { escapeHtml } from "./html-escape";
import { createSmtpTransport, type SmtpConfig } from "./smtp-transport";

/**
 * Adapter SMTP untuk kode verifikasi accept-invite dan undangan anggota
 * workspace — SIBLING dari `createResendInviteEmailSender`
 * (`resend-invite-email-sender.ts`), BUKAN pengganti (T-137, KI-097,
 * ADR-137, amendemen terbatas ADR-126 khusus staging).
 *
 * Interface (`IInviteEmailSender`/`InviteVerificationEmailInput`/
 * `MemberInvitationEmailInput`) di-reuse APA ADANYA dari modul Resend supaya
 * kedua adapter bisa saling swap di factory tanpa duplikasi tipe.
 *
 * Sengaja TIDAK ADA fallback Fake di jalur produksi (ADR-119 berlaku
 * analog) — lihat catatan yang sama di `smtp-auth-email-sender.ts`.
 */

function renderVerificationEmailHtml(
  input: InviteVerificationEmailInput,
): string {
  const workspaceName = escapeHtml(input.workspaceName);
  const code = escapeHtml(input.code);

  return `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
      <p>Hello,</p>
      <p>
        Use the code below to verify your email and join the
        <strong>${workspaceName}</strong> workspace:
      </p>
      <p style="font-size: 32px; font-weight: 700; letter-spacing: 0.3em; text-align: center;">
        ${code}
      </p>
      <p>This code is valid for 10 minutes. Do not share it with anyone.</p>
      <p>If you did not request this, ignore this email.</p>
    </div>
  `.trim();
}

function renderMemberInvitationHtml(input: MemberInvitationEmailInput): string {
  const workspaceName = escapeHtml(input.workspaceName);
  const invitedByName = escapeHtml(input.invitedByName);
  const roleLabel = escapeHtml(input.roleLabel);
  const inviteLink = escapeHtml(input.inviteLink);

  return `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
      <p>Hello,</p>
      <p>
        <strong>${invitedByName}</strong> invited you to join the
        <strong>${workspaceName}</strong> workspace as <strong>${roleLabel}</strong>.
      </p>
      <p>
        <a href="${inviteLink}">Open invitation</a>
      </p>
      <p>This invitation is valid for 7 days and can only be used by this email address.</p>
      <p>If you were not expecting this invitation, ignore this email.</p>
    </div>
  `.trim();
}

export function createSmtpInviteEmailSender(
  config: SmtpConfig,
): IInviteEmailSender {
  const transport = createSmtpTransport(config);

  return {
    async sendInviteVerificationCode(input) {
      try {
        await transport.sendMail({
          from: config.fromEmail,
          to: input.email,
          subject: `Verification code to join ${input.workspaceName}`,
          html: renderVerificationEmailHtml(input),
        });
      } catch (error) {
        throw new Error(
          `SMTP failed to send the accept-invite verification code: ${(error as Error).message}`,
        );
      }
    },
    async sendMemberInvitation(input) {
      try {
        await transport.sendMail({
          from: config.fromEmail,
          to: input.email,
          subject: `Invitation to join ${input.workspaceName}`,
          html: renderMemberInvitationHtml(input),
        });
      } catch (error) {
        throw new Error(
          `SMTP failed to send the member invitation: ${(error as Error).message}`,
        );
      }
    },
  };
}
