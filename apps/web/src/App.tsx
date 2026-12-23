import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { StorefrontLayout } from './components/layout/StorefrontLayout';
import { PortalLayout } from './components/layout/PortalLayout';
import { HomePage } from './pages/storefront/HomePage';
import { CatalogPage } from './pages/storefront/CatalogPage';
import { ProductDetailPage } from './pages/storefront/ProductDetailPage';
import { CollectionsPage, StoryPage, ContactPage } from './pages/storefront/InfoPages';
import { LoginPage, RegisterPage, AccountPage } from './pages/storefront/AuthPages';
import {
  AdminDashboardPage,
  AdminShopifyPage,
  AdminProductsPage,
  AdminCategoriesPage,
  AdminCollectionsPage,
  AdminDimmerPage,
} from './pages/admin/AdminCommercePages';
import {
  AdminRawMaterialsPage,
  AdminBomPage,
  AdminWarehousesPage,
  AdminInventoryPage,
  AdminProductionPlansPage,
  WorkOrdersPage,
  ScheduleBoardPage,
  QualityControlPage,
} from './pages/admin/AdminManufacturingPages';
import {
  AdminOrdersPage,
  AdminCustomersPage,
  AdminStaffPage,
  AdminRolesPage,
  AdminAuditLogsPage,
  AdminReportsPage,
  AdminSettingsPage,
} from './pages/admin/AdminSystemPages';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { StaffDashboardPage } from './pages/staff/StaffDashboardPage';

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="flex min-h-screen items-center justify-center bg-paper text-sm text-ink-3">Loading ALOKA Admin...</div>;
  if (!user) return <Navigate to="/admin/login" replace />;
  if (user.userType !== 'ADMIN') return <Navigate to="/staff" replace />;
  return <>{children}</>;
}

function RequireStaff({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="flex min-h-screen items-center justify-center bg-paper text-sm text-ink-3">Loading ALOKA Staff ERP...</div>;
  if (!user) return <Navigate to="/staff/login" replace />;
  if (user.userType !== 'STAFF' && user.userType !== 'ADMIN') return <Navigate to="/account" replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <BrowserRouter>
          <Routes>
            {/* Public ALOKA Storefront */}
            <Route element={<StorefrontLayout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/shop" element={<CatalogPage />} />
              <Route path="/products/:slug" element={<ProductDetailPage />} />
              <Route path="/collections" element={<CollectionsPage />} />
              <Route path="/story" element={<StoryPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/account" element={<AccountPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
            </Route>

            {/* Dedicated Portal Logins */}
            <Route path="/admin/login" element={<LoginPage portalLabel="Admin" />} />
            <Route path="/staff/login" element={<LoginPage portalLabel="Staff" />} />

            {/* Protected Admin Portal (All 24 Modules) */}
            <Route
              path="/admin"
              element={
                <RequireAdmin>
                  <PortalLayout mode="admin" />
                </RequireAdmin>
              }
            >
              <Route index element={<AdminDashboardPage />} />
              <Route path="shopify" element={<AdminShopifyPage />} />
              <Route path="orders" element={<AdminOrdersPage />} />
              <Route path="customers" element={<AdminCustomersPage />} />
              <Route path="products" element={<AdminProductsPage />} />
              <Route path="categories" element={<AdminCategoriesPage />} />
              <Route path="collections" element={<AdminCollectionsPage />} />
              <Route path="dimmer" element={<AdminDimmerPage />} />
              <Route path="manufacturing" element={<AdminDashboardPage />} />
              <Route path="bom" element={<AdminBomPage />} />
              <Route path="raw-materials" element={<AdminRawMaterialsPage />} />
              <Route path="warehouses" element={<AdminWarehousesPage />} />
              <Route path="inventory" element={<AdminInventoryPage mode="ALL" />} />
              <Route path="finished-goods" element={<AdminInventoryPage mode="FINISHED_GOOD" />} />
              <Route path="production-plans" element={<AdminProductionPlansPage />} />
              <Route path="work-orders" element={<WorkOrdersPage />} />
              <Route path="schedule" element={<ScheduleBoardPage />} />
              <Route path="quality" element={<QualityControlPage />} />
              <Route path="users" element={<AdminUsersPage />} />
              <Route path="staff" element={<AdminStaffPage />} />
              <Route path="roles" element={<AdminRolesPage />} />
              <Route path="audit-logs" element={<AdminAuditLogsPage />} />
              <Route path="reports" element={<AdminReportsPage />} />
              <Route path="settings" element={<AdminSettingsPage />} />
            </Route>

            {/* Protected Staff ERP Portal */}
            <Route
              path="/staff"
              element={
                <RequireStaff>
                  <PortalLayout mode="staff" />
                </RequireStaff>
              }
            >
              <Route index element={<StaffDashboardPage />} />
              <Route path="work-orders" element={<WorkOrdersPage mineOnly={false} />} />
              <Route path="schedule" element={<ScheduleBoardPage />} />
              <Route path="quality" element={<QualityControlPage />} />
              <Route path="inventory" element={<AdminInventoryPage mode="ALL" />} />
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </CartProvider>
    </AuthProvider>
  );
}
export default App;
