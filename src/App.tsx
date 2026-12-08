import React, { useState, useEffect } from 'react';
import { User, Order, Warning } from './types';
import { api, getStoredToken, clearStoredToken } from './lib/api';
import { Navbar } from './components/Navbar';
import { Sidebar, NavView } from './components/Sidebar';
import { AdminDashboard } from './components/AdminDashboard';
import { ResponsableDashboard } from './components/ResponsableDashboard';
import { ChefDashboard } from './components/ChefDashboard';
import { OrdersListView } from './components/OrdersListView';
import { CollectionsReturnsView } from './components/CollectionsReturnsView';
import { WarningsBlacklistView } from './components/WarningsBlacklistView';
import { UsersTeamsView } from './components/UsersTeamsView';
import { ReportsView } from './components/ReportsView';
import { AuditLogView } from './components/AuditLogView';
import { OrderDetailModal } from './components/OrderDetailModal';
import { CreateOrderModal } from './components/CreateOrderModal';
import { IssueWarningModal } from './components/IssueWarningModal';
import { DisputeWarningModal } from './components/DisputeWarningModal';
import { UserModal } from './components/UserModal';
import { AcceptanceTestModal } from './components/AcceptanceTestModal';
import { LoginModal } from './components/LoginModal';
import { LoginPage } from './components/LoginPage';
import { MaterialSuggestionsView } from './components/MaterialSuggestionsView';
import { SpreadsheetDatabaseView } from './components/SpreadsheetDatabaseView';

export const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [activeView, setActiveView] = useState<NavView>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Modals state
  const [createOrderOpen, setCreateOrderOpen] = useState(false);
  const [orderTemplate, setOrderTemplate] = useState<Order | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);

  const [issueWarningOpen, setIssueWarningOpen] = useState(false);
  const [warningOrder, setWarningOrder] = useState<Order | null>(null);

  const [disputeWarningOpen, setDisputeWarningOpen] = useState(false);
  const [disputingWarning, setDisputingWarning] = useState<Warning | null>(null);

  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);

  const [acceptanceTestsOpen, setAcceptanceTestsOpen] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);

  // Refresh trigger for views
  const [refreshKey, setRefreshKey] = useState(0);
  const triggerRefresh = () => setRefreshKey((k) => k + 1);

  // Blacklist tracking for chef role
  const [isChefBlacklisted, setIsChefBlacklisted] = useState(false);
  const [blacklistReason, setBlacklistReason] = useState('');

  useEffect(() => {
    if (currentUser?.role === 'chef') {
      api
        .getBlacklists()
        .then((res) => {
          const bl = res.blacklists.find((b) => b.chef_id === currentUser.id);
          if (bl && bl.is_blacklisted) {
            setIsChefBlacklisted(true);
            setBlacklistReason(bl.reason || 'Account restricted by materials administration');
          } else {
            api
              .getWarnings(currentUser.id)
              .then((wRes) => {
                const active = wRes.warnings.filter((w) => w.status === 'active').length;
                if (active >= 3) {
                  setIsChefBlacklisted(true);
                  setBlacklistReason('Automatic restriction: 3 active warnings reached');
                } else {
                  setIsChefBlacklisted(false);
                }
              })
              .catch(() => {});
          }
        })
        .catch(() => {});
    } else {
      setIsChefBlacklisted(false);
    }
  }, [currentUser, refreshKey]);

  // Initialize user
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (getStoredToken()) {
          const res = await api.getMe();
          setCurrentUser(res.user);
        } else {
          setCurrentUser(null);
        }
      } catch {
        clearStoredToken();
        setCurrentUser(null);
      } finally {
        setLoadingUser(false);
      }
    };

    initAuth();
  }, []);

  const handleUserChanged = (newUser: User | null) => {
    setCurrentUser(newUser);
    setActiveView('dashboard');
    triggerRefresh();
  };

  const handleOpenDuplicateOrder = (order: Order) => {
    if (isChefBlacklisted) {
      setActiveView('warnings_blacklist');
      return;
    }
    setOrderTemplate(order);
    setCreateOrderOpen(true);
  };

  if (loadingUser) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-white">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-rose-500/30 border-t-rose-500 rounded-full animate-spin" />
          <p className="text-xs font-semibold text-slate-300">Loading MEJ Materials System...</p>
        </div>
      </div>
    );
  }

  // If not authenticated, display the full-screen official MEJ Login Page
  if (!currentUser) {
    return <LoginPage onLoggedIn={handleUserChanged} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans w-full max-w-full overflow-x-hidden">
      {/* Top Navbar */}
      <Navbar
        currentUser={currentUser}
        onUserChanged={handleUserChanged}
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
        onOpenLoginModal={() => setLoginModalOpen(true)}
        onOpenAcceptanceTests={() => setAcceptanceTestsOpen(true)}
      />

      {/* Main Body */}
      <div className="flex-1 flex max-w-7xl w-full mx-auto min-w-0 overflow-x-hidden">
        {/* Role-Specific Sidebar */}
        {currentUser && (
          <Sidebar
            currentRole={currentUser.role}
            activeView={activeView}
            isBlacklisted={isChefBlacklisted}
            onSelectView={(v) => {
              if (v === 'create_order') {
                if (isChefBlacklisted) {
                  setActiveView('warnings_blacklist');
                  return;
                }
                setOrderTemplate(null);
                setCreateOrderOpen(true);
              } else if (v === 'acceptance_tests') {
                setAcceptanceTestsOpen(true);
              } else {
                setActiveView(v);
              }
            }}
            mobileOpen={mobileMenuOpen}
            onCloseMobile={() => setMobileMenuOpen(false)}
          />
        )}

        {/* Dynamic Main View Content */}
        <main className="flex-1 p-3 sm:p-6 lg:p-8 min-w-0 max-w-full overflow-x-hidden overflow-y-auto">
          {activeView === 'dashboard' && currentUser && (
            <>
              {currentUser.role === 'admin' && (
                <AdminDashboard
                  refreshTrigger={refreshKey}
                  currentUser={currentUser}
                  onSelectOrder={(id) => setSelectedOrderId(id)}
                  onNavigate={(v) => setActiveView(v)}
                  onOpenAcceptanceTests={() => setAcceptanceTestsOpen(true)}
                />
              )}
              {currentUser.role === 'materials_responsable' && (
                <ResponsableDashboard
                  refreshTrigger={refreshKey}
                  currentUser={currentUser}
                  onSelectOrder={(id) => setSelectedOrderId(id)}
                  onNavigate={(v) => setActiveView(v)}
                />
              )}
              {currentUser.role === 'chef' && (
                <ChefDashboard
                  refreshTrigger={refreshKey}
                  currentUser={currentUser}
                  onOpenCreateOrder={() => {
                    setOrderTemplate(null);
                    setCreateOrderOpen(true);
                  }}
                  onSelectOrder={(id) => setSelectedOrderId(id)}
                  onViewAllOrders={() => setActiveView('orders')}
                  onViewReturns={() => setActiveView('my_returns')}
                />
              )}
            </>
          )}

          {activeView === 'orders' && currentUser && (
            <OrdersListView
              refreshTrigger={refreshKey}
              currentUser={currentUser}
              onSelectOrder={(id) => setSelectedOrderId(id)}
              onOpenCreateOrder={
                currentUser.role === 'chef'
                  ? () => {
                      setOrderTemplate(null);
                      setCreateOrderOpen(true);
                    }
                  : undefined
              }
            />
          )}

          {activeView === 'ready_orders' && currentUser && (
            <OrdersListView
              refreshTrigger={refreshKey}
              currentUser={currentUser}
              onSelectOrder={(id) => setSelectedOrderId(id)}
              initialFilterStatus="ready_for_collection"
            />
          )}

          {activeView === 'collections_returns' && currentUser && (
            <CollectionsReturnsView
              refreshTrigger={refreshKey}
              currentUser={currentUser}
              onSelectOrder={(id) => setSelectedOrderId(id)}
              onOpenIssueWarning={(ord) => {
                setWarningOrder(ord);
                setIssueWarningOpen(true);
              }}
            />
          )}

          {activeView === 'my_returns' && currentUser && (
            <CollectionsReturnsView
              refreshTrigger={refreshKey}
              currentUser={currentUser}
              onSelectOrder={(id) => setSelectedOrderId(id)}
            />
          )}

          {activeView === 'warnings_blacklist' && currentUser && (
            <WarningsBlacklistView
              key={refreshKey}
              currentUser={currentUser}
              onOpenIssueWarning={() => {
                setWarningOrder(null);
                setIssueWarningOpen(true);
              }}
              onOpenDispute={(w) => {
                setDisputingWarning(w);
                setDisputeWarningOpen(true);
              }}
            />
          )}

          {activeView === 'users_teams' && currentUser && (
            <UsersTeamsView
              key={refreshKey}
              currentUser={currentUser}
              onOpenCreateUser={() => {
                setEditingUser(null);
                setUserModalOpen(true);
              }}
              onEditUser={(u) => {
                setEditingUser(u);
                setUserModalOpen(true);
              }}
            />
          )}

          {activeView === 'material_suggestions' && currentUser && (
            <MaterialSuggestionsView currentUser={currentUser} />
          )}

          {activeView === 'reports' && currentUser && (
            <ReportsView
              key={refreshKey}
              currentUser={currentUser}
              onOpenSpreadsheetDb={() => setActiveView('spreadsheet_db')}
            />
          )}

          {activeView === 'spreadsheet_db' && currentUser && (
            <SpreadsheetDatabaseView
              key={refreshKey}
              currentUser={currentUser}
              onDatabaseChanged={() => triggerRefresh()}
            />
          )}

          {activeView === 'audit' && currentUser && (
            <AuditLogView key={refreshKey} currentUser={currentUser} />
          )}
        </main>
      </div>

      {/* Official Bottom Footer with Slogan */}
      <footer className="w-full bg-white border-t border-slate-200/80 py-3 px-4 text-center text-xs text-slate-500 mt-auto">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap justify-center sm:justify-start">
            <span className="font-bold text-slate-700">Mouvement Eucharistique des Jeunes</span>
            <span className="text-slate-300">•</span>
            <span className="text-slate-400">Prier • Vivre • Servir</span>
          </div>
          <div className="font-bold text-amber-600 text-xs font-arabic tracking-wide">
            #لو_عايز_عده_كلم_ولاد_الحتة
          </div>
        </div>
      </footer>

      {/* Global Modals */}
      {currentUser && (
        <CreateOrderModal
          isOpen={createOrderOpen}
          onClose={() => setCreateOrderOpen(false)}
          currentUser={currentUser}
          templateOrder={orderTemplate}
          onOrderCreated={(newOrder) => {
            triggerRefresh();
            setSelectedOrderId(newOrder.id);
          }}
        />
      )}

      {currentUser && (
        <OrderDetailModal
          orderId={selectedOrderId}
          isOpen={Boolean(selectedOrderId)}
          onClose={() => setSelectedOrderId(null)}
          currentUser={currentUser}
          onOrderUpdated={() => triggerRefresh()}
          onDuplicateOrder={(ord) => handleOpenDuplicateOrder(ord)}
          onOpenIssueWarning={(ord) => {
            setWarningOrder(ord);
            setIssueWarningOpen(true);
          }}
        />
      )}

      {currentUser && (
        <IssueWarningModal
          isOpen={issueWarningOpen}
          onClose={() => setIssueWarningOpen(false)}
          currentUser={currentUser}
          initialOrder={warningOrder}
          onWarningIssued={() => triggerRefresh()}
        />
      )}

      <DisputeWarningModal
        isOpen={disputeWarningOpen}
        onClose={() => setDisputeWarningOpen(false)}
        warning={disputingWarning}
        onDisputeSubmitted={() => triggerRefresh()}
      />



      <UserModal
        isOpen={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        userToEdit={editingUser}
        currentUser={currentUser}
        onSaved={() => triggerRefresh()}
      />

      <AcceptanceTestModal
        isOpen={acceptanceTestsOpen}
        onClose={() => setAcceptanceTestsOpen(false)}
      />

      <LoginModal
        isOpen={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        onLoggedIn={(user) => handleUserChanged(user)}
      />
    </div>
  );
};

export default App;
