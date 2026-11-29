import type { InvitationDeliverySetting } from "@/lib/env/schema";

/**
 * Invitation delivery behind a provider abstraction (D-039, D-018). The owner has NOT approved any paid e-mail
 * provider, so only two implementations exist:
 *
 *   disabled  (default) sends nothing and says so; the inviter is shown the one-time link instead;
 *   capture   an in-memory outbox for tests; refused by the environment schema in production.
 *
 * A real provider is a THIRD implementation of this interface, added together with a new decision after the owner
 * selects and approves one (cost, data-processing terms, sender domain: docs/runbooks/invitation-email.md). The
 * message carries the link, so an adapter must never log it; the logger redacts it anyway (logging tests).
 */
export interface InvitationMessage {
  /** Recipient, as stored (lower-case). */
  to: string;
  companyName: string;
  roleName: string;
  inviterName: string | null;
  /** The one-time accept link. A SECRET until used or expired. */
  link: string;
  expiresAt: Date;
}

export type DeliveryResult = { delivered: true } | { delivered: false; reason: "disabled" | "failed" };

export interface InvitationDelivery {
  readonly id: InvitationDeliverySetting;
  deliver(message: InvitationMessage): Promise<DeliveryResult>;
}

export const disabledDelivery: InvitationDelivery = {
  id: "disabled",
  async deliver() {
    return { delivered: false, reason: "disabled" };
  },
};

/** Test outbox. Holds messages in memory only. */
export class CaptureDelivery implements InvitationDelivery {
  readonly id = "capture" as const;
  readonly outbox: InvitationMessage[] = [];
  async deliver(message: InvitationMessage): Promise<DeliveryResult> {
    this.outbox.push(message);
    return { delivered: true };
  }
}

/** Build the configured delivery. Unknown values cannot reach here (the environment schema rejects them); the
 *  default branch fails closed to `disabled` anyway. */
export function createDelivery(setting: InvitationDeliverySetting, nodeEnv: string): InvitationDelivery {
  if (setting === "capture" && nodeEnv !== "production") return new CaptureDelivery();
  return disabledDelivery;
}
