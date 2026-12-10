import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import {
  adminSessions,
  adminUserRoles,
  adminUsers,
  customerSessions,
  customers,
  db,
  getCustomerMeta,
  newId,
  rolePermissions,
  roles,
  permissions as permissionTable,
} from "@guntan/db";
import type { AdminPermission } from "@guntan/types";
import { createResetToken, resetTokenCustomerId, verifyResetToken } from "./reset-token";

const SESSION_DAYS = 14;

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [algo, salt, hash] = stored.split(":");
  if (algo !== "scrypt" || !salt || !hash) return false;
  const next = scryptSync(password, salt, 64);
  const prev = Buffer.from(hash, "hex");
  if (next.length !== prev.length) return false;
  return timingSafeEqual(next, prev);
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function expiryIso(days = SESSION_DAYS): string {
  return new Date(Date.now() + days * 86_400_000).toISOString();
}

export async function createCustomer({
  email,
  password,
  firstName,
  lastName,
  phone,
  invoiceType = "individual",
  companyName,
  taxOffice,
  taxNumber,
  nationalId,
}: {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string;
  invoiceType?: "individual" | "corporate";
  companyName?: string;
  taxOffice?: string;
  taxNumber?: string;
  nationalId?: string;
}) {
  const id = newId();
  const type = invoiceType === "corporate" ? "corporate" : "individual";
  await db.insert(customers).values({
    id,
    email: email.toLowerCase().trim(),
    passwordHash: hashPassword(password),
    firstName,
    lastName,
    phone,
    invoiceType: type,
    companyName: type === "corporate" ? companyName?.trim() || null : null,
    taxOffice: type === "corporate" ? taxOffice?.trim() || null : null,
    taxNumber: type === "corporate" ? taxNumber?.trim() || null : null,
    nationalId: type === "individual" ? nationalId?.trim() || null : null,
  });
  const [row] = await db.select().from(customers).where(eq(customers.id, id)).limit(1);
  return row!;
}

export async function loginCustomer(email: string, password: string) {
  const [user] = await db.select().from(customers).where(eq(customers.email, email.toLowerCase().trim())).limit(1);
  if (!user || !verifyPassword(password, user.passwordHash)) return null;
  if ((await getCustomerMeta(user.id).catch(() => null))?.is_blocked) return null;
  const token = randomBytes(32).toString("hex");
  await db.insert(customerSessions).values({
    customerId: user.id,
    tokenHash: hashToken(token),
    expiresAt: expiryIso(),
  });
  return { token, user };
}

export async function getCustomerBySession(token: string) {
  const [session] = await db
    .select()
    .from(customerSessions)
    .where(eq(customerSessions.tokenHash, hashToken(token)))
    .limit(1);
  if (!session || new Date(session.expiresAt) < new Date()) return null;
  const [user] = await db.select().from(customers).where(eq(customers.id, session.customerId)).limit(1);
  return user ?? null;
}

export async function logoutCustomer(token: string) {
  await db.delete(customerSessions).where(eq(customerSessions.tokenHash, hashToken(token)));
}

export async function updateCustomerProfile(
  customerId: string,
  data: {
    firstName: string;
    lastName: string;
    phone?: string | null;
    invoiceType?: "individual" | "corporate";
    companyName?: string | null;
    taxOffice?: string | null;
    taxNumber?: string | null;
    nationalId?: string | null;
  },
) {
  const type = data.invoiceType === "corporate" ? "corporate" : data.invoiceType === "individual" ? "individual" : undefined;
  await db
    .update(customers)
    .set({
      firstName: data.firstName.trim(),
      lastName: data.lastName.trim(),
      phone: data.phone?.trim() || null,
      ...(type
        ? {
            invoiceType: type,
            companyName: type === "corporate" ? data.companyName?.trim() || null : null,
            taxOffice: type === "corporate" ? data.taxOffice?.trim() || null : null,
            taxNumber: type === "corporate" ? data.taxNumber?.trim() || null : null,
            nationalId: type === "individual" ? data.nationalId?.trim() || null : null,
          }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(customers.id, customerId));
  const [row] = await db.select().from(customers).where(eq(customers.id, customerId)).limit(1);
  return row ?? null;
}

export async function changeCustomerPassword(
  customerId: string,
  currentPassword: string,
  newPassword: string,
) {
  const [user] = await db.select().from(customers).where(eq(customers.id, customerId)).limit(1);
  if (!user || !verifyPassword(currentPassword, user.passwordHash)) return false;
  await db
    .update(customers)
    .set({
      passwordHash: hashPassword(newPassword),
      updatedAt: new Date(),
    })
    .where(eq(customers.id, customerId));
  return true;
}

/** Hesap yoksa veya engelliyse null döner; çağıran her durumda aynı yanıtı vermeli. */
export async function requestPasswordReset(email: string) {
  const [user] = await db.select().from(customers).where(eq(customers.email, email.toLowerCase().trim())).limit(1);
  if (!user) return null;
  if ((await getCustomerMeta(user.id).catch(() => null))?.is_blocked) return null;
  return { user, token: createResetToken(user.id, user.passwordHash) };
}

async function customerForResetToken(token: string) {
  const id = resetTokenCustomerId(token);
  if (!id) return null;
  const [user] = await db.select().from(customers).where(eq(customers.id, id)).limit(1);
  return user && verifyResetToken(token, user.passwordHash) ? user : null;
}

export async function isResetTokenValid(token: string) {
  return Boolean(await customerForResetToken(token));
}

/** Şifreyi değiştirir ve açık tüm oturumları kapatır. */
export async function resetCustomerPassword(token: string, newPassword: string) {
  const user = await customerForResetToken(token);
  if (!user) return false;
  await db
    .update(customers)
    .set({ passwordHash: hashPassword(newPassword), updatedAt: new Date() })
    .where(eq(customers.id, user.id));
  await db.delete(customerSessions).where(eq(customerSessions.customerId, user.id));
  return true;
}

export async function loginAdmin(email: string, password: string) {
  const [user] = await db.select().from(adminUsers).where(eq(adminUsers.email, email.toLowerCase().trim())).limit(1);
  if (!user || user.isActive !== "true" || !verifyPassword(password, user.passwordHash)) return null;
  const token = randomBytes(32).toString("hex");
  await db.insert(adminSessions).values({
    adminUserId: user.id,
    tokenHash: hashToken(token),
    expiresAt: expiryIso(),
  });
  return { token, user };
}

export async function getAdminBySession(token: string) {
  const [session] = await db
    .select()
    .from(adminSessions)
    .where(eq(adminSessions.tokenHash, hashToken(token)))
    .limit(1);
  if (!session || new Date(session.expiresAt) < new Date()) return null;
  const [user] = await db.select().from(adminUsers).where(eq(adminUsers.id, session.adminUserId)).limit(1);
  if (!user || user.isActive !== "true") return null;
  const perms = await db
    .select({ key: permissionTable.key })
    .from(adminUserRoles)
    .innerJoin(roles, eq(adminUserRoles.roleId, roles.id))
    .innerJoin(rolePermissions, eq(rolePermissions.roleId, roles.id))
    .innerJoin(permissionTable, eq(rolePermissions.permissionId, permissionTable.id))
    .where(eq(adminUserRoles.adminUserId, user.id));
  return { user, permissions: [...new Set(perms.map((p) => p.key))] as AdminPermission[] };
}

export async function logoutAdmin(token: string) {
  await db.delete(adminSessions).where(eq(adminSessions.tokenHash, hashToken(token)));
}

export function hasPermission(granted: readonly string[], needed: AdminPermission): boolean {
  return granted.includes(needed);
}
