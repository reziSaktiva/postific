"use client";

import { useRef, useState } from "react";

import { EMAIL_PATTERN, MemberRole } from "@postific/shared";

import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldSet,
  FieldTitle,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";

import { inviteMemberAction } from "../actions";

// EMAIL_PATTERN (dari @postific/shared) dipakai di sini hanya untuk gating
// tombol submit (disabled-until-valid, pola sama seperti
// WorkspaceGeneralSettings). Validasi otoritatif tetap di
// WorkspaceService.inviteMember (backend) — sumber pattern sama supaya
// tidak drift (temuan CodeRabbit PR #73).

// Role yang bisa dipilih saat invite — Owner tidak ditawarkan, konsisten
// dengan WorkspaceService.inviteMember yang menolak role Owner (ADR-080).
const ROLE_OPTIONS = [
  { value: MemberRole.Admin, label: "Admin" },
  { value: MemberRole.Creator, label: "Creator" },
];

type InviteMethod = "copy-link" | "email";

interface Props {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Dialog "Invite new member" (T-007.6, ADR-080, migrasi shadcn/ui
 * T-099.2). Dua metode: Copy Link (default) dan Send by email (T-007.7).
 * Pola pilihan kartu (label+description+radio dot per baris, satu baris
 * bisa diklik penuh) ikut contoh resmi shadcn `field-choice-card`.
 */
export function InviteMemberDialog({ isOpen, onOpenChange }: Props) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<string>(MemberRole.Admin);
  const [method, setMethod] = useState<InviteMethod>("copy-link");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [emailed, setEmailed] = useState(false);
  const [invitedEmail, setInvitedEmail] = useState<string | null>(null);
  const [copyLabel, setCopyLabel] = useState("Copy");
  const submitRequestRef = useRef(0);

  const isEmailValid = EMAIL_PATTERN.test(email.trim());

  function resetState() {
    setEmail("");
    setRole(MemberRole.Admin);
    setMethod("copy-link");
    setError(null);
    setInviteLink(null);
    setEmailed(false);
    setInvitedEmail(null);
    setCopyLabel("Copy");
  }

  async function handleSubmit() {
    if (!isEmailValid) return;
    const requestId = submitRequestRef.current;
    setIsSubmitting(true);
    setError(null);
    try {
      const result = await inviteMemberAction(
        email.trim(),
        role as MemberRole,
        method,
      );
      if (requestId !== submitRequestRef.current) return;
      if (result.inviteLink) {
        setInviteLink(result.inviteLink);
        setInvitedEmail(email.trim());
      }
      setEmailed(Boolean(result.emailed));
      if (result.error) {
        setError(result.error);
      }
    } finally {
      if (requestId === submitRequestRef.current) {
        setIsSubmitting(false);
      }
    }
  }

  async function handleCopyLink() {
    if (!inviteLink) return;
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopyLabel("Copied!");
      setTimeout(() => setCopyLabel("Copy"), 2000);
    } catch {
      setCopyLabel("Failed, copy manually");
      setTimeout(() => setCopyLabel("Copy"), 2000);
    }
  }

  function handleClose() {
    submitRequestRef.current += 1;
    setIsSubmitting(false);
    onOpenChange(false);
    resetState();
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (open) {
          onOpenChange(open);
        } else {
          handleClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite new member</DialogTitle>
        </DialogHeader>

        <FieldGroup>
          {error ? (
            <Alert variant="destructive">
              <AlertTitle>{error}</AlertTitle>
            </Alert>
          ) : null}

          <Field>
            <FieldLabel htmlFor="invite-email">Invitee email</FieldLabel>
            <Input
              id="invite-email"
              type="email"
              required
              disabled={inviteLink !== null}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
            />
            <FieldDescription>
              The link or invitation can only be used by this email.
            </FieldDescription>
          </Field>

          <Field>
            <FieldLabel htmlFor="invite-role">Role</FieldLabel>
            <Select
              value={role}
              onValueChange={setRole}
              disabled={inviteLink !== null}
            >
              <SelectTrigger id="invite-role" className="w-full">
                <SelectValue placeholder="Choose a role" />
              </SelectTrigger>
              <SelectContent>
                {ROLE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <FieldSet>
            <FieldLabel>Invitation method</FieldLabel>
            <RadioGroup
              value={method}
              onValueChange={(value) => setMethod(value as InviteMethod)}
              disabled={inviteLink !== null}
            >
              <FieldLabel htmlFor="invite-method-copy-link">
                <Field orientation="horizontal">
                  <FieldContent>
                    <FieldTitle>Copy Link</FieldTitle>
                    <FieldDescription>
                      Create an invitation link and share it with the invitee
                      yourself (WhatsApp, Slack, dll)
                    </FieldDescription>
                  </FieldContent>
                  <RadioGroupItem
                    value="copy-link"
                    id="invite-method-copy-link"
                  />
                </Field>
              </FieldLabel>
              <FieldLabel htmlFor="invite-method-email">
                <Field orientation="horizontal">
                  <FieldContent>
                    <FieldTitle>Send by email</FieldTitle>
                    <FieldDescription>
                      The invitation is sent to the invitee&apos;s email
                      automatically.
                    </FieldDescription>
                  </FieldContent>
                  <RadioGroupItem value="email" id="invite-method-email" />
                </Field>
              </FieldLabel>
            </RadioGroup>
          </FieldSet>

          {inviteLink ? (
            <Field>
              <FieldLabel htmlFor="invite-link">Invitation link</FieldLabel>
              <InputGroup>
                <InputGroupInput id="invite-link" readOnly value={inviteLink} />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    type="button"
                    variant="secondary"
                    onClick={handleCopyLink}
                  >
                    {copyLabel}
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
              <FieldDescription>
                {emailed
                  ? `The invitation email was sent to ${invitedEmail}. You can also copy this link if needed.`
                  : `A link for ${invitedEmail} was created.`}
              </FieldDescription>
            </Field>
          ) : null}
        </FieldGroup>

        <DialogFooter>
          {inviteLink ? (
            <Button type="button" variant="secondary" onClick={handleClose}>
              Close
            </Button>
          ) : (
            <Button
              type="button"
              disabled={!isEmailValid || !role || isSubmitting}
              onClick={handleSubmit}
            >
              {isSubmitting ? <Spinner /> : null}
              {method === "email"
                ? "Send invitation"
                : "Create invitation link"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
