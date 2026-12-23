# PERMISSIONS.md — RBAC & Granular Permissions

Public Staff registration is disabled. Admins provision Staff accounts with temporary passwords (`mustChangePassword: true`).

## 8 System Roles
- `order-manager`
- `inventory-manager`
- `manufacturing-manager`
- `production-supervisor`
- `quality-inspector`
- `warehouse-operator`
- `content-editor`
- `customer-support`

Every protected API route verifies effective permissions (`rolePermissions` merged with per-user `staff_permission_overrides`). Staff accounts can never implicitly gain Admin privileges.
