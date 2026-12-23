import type { PermissionCode, UserType } from '@aloka/shared';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  userType: UserType;
  roleSlug: string | null;
  roleName: string | null;
  staffProfileId: string | null;
  mustChangePassword: boolean;
  permissions: Set<PermissionCode>;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      rawBody?: Buffer;
    }
  }
}
