import { z } from "zod";

/** Shared by the account API and the Account form. Pure: no database or session access. */

export const DISPLAY_NAME_MAX_LENGTH = 40;
export const PASSWORD_MIN_LENGTH = 8;

/** Trims and returns the display name exactly as it would be stored. */
export function normalizeDisplayName(raw: string): string {
  return raw.trim();
}

/** Client-side check mirroring displayNameSchema. Returns null when the name is acceptable. */
export function displayNameIssue(raw: string): "empty" | "tooLong" | null {
  const value = normalizeDisplayName(raw);
  if (value.length === 0) return "empty";
  if (value.length > DISPLAY_NAME_MAX_LENGTH) return "tooLong";
  return null;
}

export const displayNameSchema = z
  .string()
  .trim()
  .min(1, "Display name can't be empty")
  .max(DISPLAY_NAME_MAX_LENGTH, `Display name must be at most ${DISPLAY_NAME_MAX_LENGTH} characters`);

/** Same rule registration uses for email. Input is trimmed first. */
export const emailSchema = z.string().trim().email("Enter a valid email address");

/** Same rule registration uses for passwords (src/app/api/auth/register/route.ts). */
export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`);

export const profileUpdateSchema = z
  .object({
    displayName: displayNameSchema.optional(),
    email: emailSchema.optional(),
  })
  .refine((v) => v.displayName !== undefined || v.email !== undefined, {
    message: "Nothing to update",
  });

/**
 * Setting a password (no existing hash) needs no current password. Changing one does.
 * The caller decides hasPassword from the stored passwordHash, never from the client.
 */
export function passwordChangeSchema(hasPassword: boolean) {
  return z
    .object({
      currentPassword: z.string().optional(),
      newPassword: passwordSchema,
    })
    .superRefine((v, ctx) => {
      if (hasPassword && !v.currentPassword) {
        ctx.addIssue({ code: "custom", path: ["currentPassword"], message: "Current password is required" });
      }
    });
}

/**
 * A user can sign in with email + password only when both are present. Provider-only accounts
 * (no hash) and password accounts without an email both count as having no password login.
 */
export function hasPasswordLogin(user: { passwordHash: string | null; email: string | null }): boolean {
  return !!user.passwordHash && !!user.email;
}
