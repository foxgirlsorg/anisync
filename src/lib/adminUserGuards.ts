/**
 * Pure rules for changing other users from the admin screen. No database or session access:
 * callers load the target and the admin count inside the same transaction as the write.
 */

export type AdminGuardCode = "cannotDeleteSelf" | "cannotDemoteSelf" | "lastAdmin";

export type AdminGuardResult =
  | { ok: true }
  | { ok: false; code: AdminGuardCode; status: 403 | 409 };

export type AdminGuardInput = {
  /** The signed-in admin performing the action. */
  actorId: string;
  targetId: string;
  targetIsAdmin: boolean;
  /** Number of admins right now, including the target when it is an admin. */
  adminCount: number;
};

export function checkDeleteUser(input: AdminGuardInput): AdminGuardResult {
  if (input.targetId === input.actorId) {
    return { ok: false, code: "cannotDeleteSelf", status: 403 };
  }
  if (input.targetIsAdmin && input.adminCount <= 1) {
    return { ok: false, code: "lastAdmin", status: 409 };
  }
  return { ok: true };
}

export function checkDemoteUser(input: AdminGuardInput): AdminGuardResult {
  if (!input.targetIsAdmin) return { ok: true };
  if (input.targetId === input.actorId) {
    return { ok: false, code: "cannotDemoteSelf", status: 403 };
  }
  if (input.adminCount <= 1) {
    return { ok: false, code: "lastAdmin", status: 409 };
  }
  return { ok: true };
}
