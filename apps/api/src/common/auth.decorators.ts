import { applyDecorators, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../modules/auth/jwt-auth.guard';
import { Roles } from './roles.decorator';
import { RolesGuard } from './roles.guard';

/** JWT + role check in one decorator */
export function AuthRoles(...roles: Role[]) {
  return applyDecorators(UseGuards(JwtAuthGuard, RolesGuard), Roles(...roles));
}

export const STAFF_ROLES: Role[] = [
  Role.CARE_MANAGER,
  Role.NURSE,
  Role.CLINICIAN,
  Role.OPS_ADMIN,
  Role.SUPER_ADMIN,
];

export const CARE_ROLES: Role[] = [
  Role.CARE_MANAGER,
  Role.NURSE,
  Role.OPS_ADMIN,
  Role.SUPER_ADMIN,
];

export const ADMIN_ROLES: Role[] = [Role.OPS_ADMIN, Role.SUPER_ADMIN];

export const CLINICAL_ROLES: Role[] = [
  Role.CLINICIAN,
  Role.CARE_MANAGER,
  Role.NURSE,
  Role.OPS_ADMIN,
  Role.SUPER_ADMIN,
];

export const PARTNER_ROLES: Role[] = [
  Role.PARTNER_CLINIC,
  Role.PARTNER_LAB,
  Role.PARTNER_PHARMACY,
  Role.OPS_ADMIN,
  Role.SUPER_ADMIN,
];

export const EMPLOYER_ROLES: Role[] = [
  Role.EMPLOYER_ADMIN,
  Role.OPS_ADMIN,
  Role.SUPER_ADMIN,
];
