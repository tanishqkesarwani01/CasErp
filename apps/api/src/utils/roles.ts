import { ROLE_TEMPLATES, type Permission, type RoleCode } from '@cas-erp/shared';
import { RoleModel } from '../models/index.js';

/**
 * Ensures the 12 system RBAC role metadata records exist (these are structural
 * permission definitions from the SRS — zero demo/user/academic data).
 */
export async function ensureRoleDefinitions(): Promise<void> {
  for (const template of ROLE_TEMPLATES) {
    await RoleModel.updateOne(
      { code: template.code },
      {
        $setOnInsert: {
          code: template.code,
          labelEn: template.labelEn,
          labelHi: template.labelHi,
          description: template.description,
          permissions: template.permissions,
          isSystem: true,
        },
      },
      { upsert: true }
    );
  }
}

export async function getPermissionsForRole(roleCode: RoleCode): Promise<Permission[]> {
  const role = await RoleModel.findOne({ code: roleCode }).lean<{ permissions: Permission[] }>();
  if (role) return role.permissions || [];
  const fallback = ROLE_TEMPLATES.find((r) => r.code === roleCode);
  return fallback ? fallback.permissions : [];
}
