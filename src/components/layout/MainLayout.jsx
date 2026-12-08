import { useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Building2 } from 'lucide-react';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import SubscriptionBanner from '../billing/SubscriptionBanner';
import SupportAccessBanner from './SupportAccessBanner';
import Breadcrumbs from './Breadcrumbs';
import MobileTabBar from './MobileTabBar';
import { NavMemoryProvider } from './NavMemoryContext';
import { BreadcrumbProvider } from './BreadcrumbContext';
import { useAuth } from '../../hooks/useAuth';
import { NAV_SECTIONS, PLATFORM_ONLY_PATHS } from './navConfig';
import OfflineBanner from '../../pwa/OfflineBanner';
import { SetupPrompt, useWorkspaceSetup } from './SetupGate';
import { useQuery } from '@tanstack/react-query';
import { homeApi } from '../../api/endpoints/home';
import WelcomeDialog from './WelcomeDialog';
import ProductTour from '../tour/ProductTour';
import PasskeySetupOffer from '../auth/PasskeySetupOffer';

export default function MainLayout() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const location = useLocation();
  const { user, selectedCompanyId, hasRole, hasPermission } = useAuth();
  const platformOnly = user?.roles?.includes('SUPER_ADMIN') && !selectedCompanyId;
  const needsWorkspace = platformOnly && !PLATFORM_ONLY_PATHS.includes(location.pathname);
  // Platform staff land on their own home (customers & billing), not an empty company dashboard.
  const sendToPlatform = platformOnly && ['/', '/dashboard'].includes(location.pathname);
  const { setup, incomplete: setupIncomplete, refetch: refetchSetup } = useWorkspaceSetup();
  // First-run guidance: admins get the welcome popup once; everyone else gets the tour once on their home page.
  const { data: onboarding } = useQuery({
    queryKey: ['home-onboarding'],
    queryFn: homeApi.onboarding,
    enabled: !!user && !platformOnly,
    staleTime: 5 * 60_000,
    retry: false,
  });
  const showWelcome = !!onboarding?.showWelcome;
  const autoTour = !!onboarding && !onboarding.admin && !onboarding.tourCompleted && location.pathname === '/dashboard';

  // Steps are finished on other pages, so re-check progress on every navigation until setup is done.
  useEffect(() => {
    if (setupIncomplete) refetchSetup();
  }, [location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  // Below the lg breakpoint the sidebar is an overlay drawer, not part of
  // the flex layout (see hz-sidebar-mobile-* in components.css) - close it
  // whenever the route changes so tapping a link doesn't leave the drawer
  // sitting open over the new page.
  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  return (
    <NavMemoryProvider>
      <div className="vettri-app-shell">
        <Sidebar
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
        />
        <div className="vettri-app-shell__content">
          <Topbar onOpenMobileNav={() => setMobileNavOpen(true)} />
          <SubscriptionBanner />
          <SupportAccessBanner />
          <OfflineBanner />
          <main className="hz-main-content hz-page-transition">
            <BreadcrumbProvider>
              <Breadcrumbs />
              {sendToPlatform ? <Navigate to="/settings/platform" replace /> : needsWorkspace ? <WorkspaceRequired /> : isSettingsRoute(location.pathname) && !platformOnly ? <SettingsWorkspace hasPermission={hasPermission} hasRole={hasRole} /> : <Outlet />}
            </BreadcrumbProvider>
          </main>
        </div>
        {showWelcome && <WelcomeDialog />}
        {!showWelcome && setupIncomplete && location.pathname !== '/onboarding' && <SetupPrompt setup={setup} userId={user?.id} />}
        <ProductTour autoStart={autoTour} />
        {/* Offered once, on the home page, never on top of the welcome popup or the tour. */}
        <PasskeySetupOffer enabled={!showWelcome && !autoTour && !setupIncomplete && location.pathname === '/dashboard' && !platformOnly} userId={user?.id} />
        <MobileTabBar onOpenMore={() => setMobileNavOpen(true)} moreOpen={mobileNavOpen} />
      </div>
    </NavMemoryProvider>
  );
}

function SettingsWorkspace({ hasPermission, hasRole }) {
  const settings = NAV_SECTIONS.find((section) => section.id === 'administration');
  const items = (settings?.items || []).filter((item) => (!item.permission || hasPermission(item.permission)) && (!item.role || hasRole(item.role)));

  return (
    <div className="hz-admin-settings-shell">
      <aside className="hz-admin-settings-nav" aria-label="Settings navigation">
        <div className="hz-admin-settings-nav__title">Administration</div>
        {items.map((item) => {
          const Icon = item.icon;
          return <NavLink key={item.to} to={item.to} className={({ isActive }) => `hz-admin-settings-nav__item${isActive ? ' active' : ''}`}><Icon size={16} /><span>{item.label}</span></NavLink>;
        })}
      </aside>
      <div className="hz-admin-settings-shell__content"><Outlet /></div>
    </div>
  );
}

function isSettingsRoute(pathname) {
  return pathname.startsWith('/settings/');
}

function WorkspaceRequired() {
  return (
    <div className="hz-state py-5">
      <div className="hz-state__icon-wrap" aria-hidden="true"><Building2 size={24} /></div>
      <h1 className="hz-state__title">Company data is private</h1>
      <p className="hz-state__description">Platform staff only see plans, payments and usage. To open a company, its admin must allow Vettri support access; it then appears in the company switcher in the top bar.</p>
      <Link to="/settings/platform" className="btn btn-outline-primary">Open platform administration</Link>
    </div>
  );
}
