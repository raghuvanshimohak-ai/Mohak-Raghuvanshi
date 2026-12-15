import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Compass,
  Inbox,
  Loader2,
  MessageSquare,
  PlusCircle,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import {
  AccountSlot,
  AppNotification,
  UserPrivateProfile,
} from '../../shared/types';
import { RememberedAccountsMap } from '../services/authSession';
import { RoomieLogo } from './RoomieLogo';

export type AppRoute =
  | 'landing'
  | 'auth'
  | 'onboarding'
  | 'profile'
  | 'seeker_search'
  | 'results'
  | 'browse'
  | 'listing_detail'
  | 'host_form'
  | 'inbox'
  | 'settings';

interface AppShellProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  isSignedIn: boolean;
  profile: UserPrivateProfile | null;
  activeSlot: AccountSlot;
  rememberedAccounts: RememberedAccountsMap;
  switchingAccount: boolean;
  onSwitchAccount: (slot: AccountSlot) => Promise<void>;
  pendingInboxCount: number;
  notifications: AppNotification[];
  unreadNotifCount: number;
  liveToast: AppNotification | null;
  onDismissToast: () => void;
  onClickNotification: (notif: AppNotification) => void;
  onMarkAllNotificationsRead: () => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  route,
  onNavigate,
  isSignedIn,
  profile,
  activeSlot,
  rememberedAccounts,
  switchingAccount,
  onSwitchAccount,
  pendingInboxCount,
  notifications,
  unreadNotifCount,
  liveToast,
  onDismissToast,
  onClickNotification,
  onMarkAllNotificationsRead,
  children,
}) => {
  const [notifOpen, setNotifOpen] = useState(false);
  const notifPanelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!notifOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (notifPanelRef.current && !notifPanelRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [notifOpen]);

  const showWorkspaceBar = isSignedIn && profile && route !== 'onboarding' && route !== 'auth';

  const navItems: Array<{ id: AppRoute; label: string }> = [
    { id: 'seeker_search', label: 'Find Matches' },
    { id: 'browse', label: 'Browse Flats' },
    { id: 'host_form', label: 'Host a Room' },
    { id: 'inbox', label: pendingInboxCount > 0 ? `Inbox (${pendingInboxCount})` : 'Inbox' },
    { id: 'settings', label: 'Settings' },
  ];

  const seekerLabel = rememberedAccounts.seeker
    ? `Seeker · ${rememberedAccounts.seeker.name.split(' ')[0]}`
    : 'Seeker Account';
  const hostLabel = rememberedAccounts.host
    ? `Publisher · ${rememberedAccounts.host.name.split(' ')[0]}`
    : 'Publisher Account';

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FA] text-slate-900">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single clean brand lockup */}
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            aria-label="roomie! home"
            className="whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded-lg py-1"
          >
            <RoomieLogo variant="header" />
          </button>

          {/* Zone 2: 5 concise single-line text nav links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            {navItems.map((item) => {
              const isActive =
                route === item.id ||
                (item.id === 'seeker_search' && route === 'results') ||
                (item.id === 'browse' && route === 'listing_detail');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                    isActive
                      ? 'text-teal-800 border-teal-700 font-semibold'
                      : 'border-transparent hover:text-slate-900 hover:border-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            {isSignedIn && profile ? (
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer max-w-[140px] truncate"
              >
                {profile.name.split(' ')[0]}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('auth')}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Workspace Account Switcher & Notifications Toolbar (below header) */}
      {showWorkspaceBar && (
        <div className="bg-white border-b border-slate-200/80">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600">
              <span className="font-semibold text-[#0D1B2A]">
                {activeSlot === 'host' ? 'Publisher Account' : 'Seeker Account'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-slate-800">{profile.name}</span>
              <span aria-hidden="true">·</span>
              <span>{profile.city}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Notifications Dropdown Trigger */}
              <div className="relative" ref={notifPanelRef}>
                <button
                  type="button"
                  onClick={() => setNotifOpen((o) => !o)}
                  aria-expanded={notifOpen}
                  aria-label="Open notifications"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap min-h-[36px] ${
                    unreadNotifCount > 0
                      ? 'bg-[#F95738]/10 text-[#C8371B] border-[#F95738]/30 hover:bg-[#F95738]/15'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {unreadNotifCount > 0 ? `Notifications (${unreadNotifCount})` : 'Notifications'}
                  </span>
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-[#F7F6F2]">
                      <span className="text-xs font-bold text-[#0D1B2A] font-display">
                        Notifications for {profile.name.split(' ')[0]}
                      </span>
                      {unreadNotifCount > 0 && (
                        <button
                          type="button"
                          onClick={onMarkAllNotificationsRead}
                          className="text-xs font-medium text-teal-800 hover:text-teal-900 cursor-pointer"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>

                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                      {notifications.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-500">
                          No notifications yet. Room approvals, incoming requests, and new chat messages appear here in real time.
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              setNotifOpen(false);
                              onClickNotification(n);
                            }}
                            className={`w-full text-left px-4 py-3.5 hover:bg-slate-50 transition-colors cursor-pointer space-y-1 ${
                              n.read ? 'bg-white' : 'bg-teal-50/40'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-semibold text-[#0D1B2A] leading-snug">
                                {n.title}
                              </p>
                              {!n.read && (
                                <span className="text-[10px] font-semibold text-teal-800 whitespace-nowrap shrink-0">
                                  New
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-600 leading-relaxed">{n.body}</p>
                            <p className="text-[11px] font-medium text-teal-800 pt-0.5">
                              {n.type === 'request_received'
                                ? 'Review profile & respond →'
                                : n.type === 'request_approved' || n.type === 'new_message'
                                  ? 'Open live chat →'
                                  : 'View in Inbox →'}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Separate Account Switcher (Seeker Account <-> Publisher Account) */}
              <div
                role="group"
                aria-label="Switch between Seeker and Publisher accounts"
                className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200/80"
              >
                <button
                  type="button"
                  disabled={switchingAccount}
                  onClick={() => {
                    if (activeSlot !== 'seeker') onSwitchAccount('seeker');
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeSlot === 'seeker'
                      ? 'bg-white text-[#0D1B2A] font-semibold shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {switchingAccount && activeSlot !== 'seeker' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin inline mr-1" aria-hidden="true" />
                  ) : null}
                  {seekerLabel}
                </button>
                <button
                  type="button"
                  disabled={switchingAccount}
                  onClick={() => {
                    if (activeSlot !== 'host') onSwitchAccount('host');
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeSlot === 'host'
                      ? 'bg-white text-[#0D1B2A] font-semibold shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {switchingAccount && activeSlot !== 'host' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin inline mr-1" aria-hidden="true" />
                  ) : null}
                  {hostLabel}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 pb-20 md:pb-12">{children}</main>

      {/* Live Real-Time Notification Toast */}
      {liveToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 right-4 left-4 sm:left-auto sm:w-96 z-50 bg-white border border-slate-200 rounded-2xl shadow-xl p-4 space-y-2.5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-bold text-[#0D1B2A] font-display">{liveToast.title}</p>
              <p className="text-xs text-slate-600 leading-relaxed">{liveToast.body}</p>
            </div>
            <button
              type="button"
              onClick={onDismissToast}
              aria-label="Dismiss notification"
              className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onDismissToast();
                onClickNotification(liveToast);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {liveToast.type === 'request_received'
                  ? 'Review Seeker Profile'
                  : liveToast.type === 'request_approved' || liveToast.type === 'new_message'
                    ? 'Open Live Chat'
                    : 'Open Inbox'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Quiet Footer */}
      <footer className="hidden md:block bg-white border-t border-slate-200 mt-auto">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-3">
            <RoomieLogo variant="footer" />
            <span aria-hidden="true">·</span>
            <span>Smart roommate matching for students, interns &amp; professionals</span>
          </div>
          <div className="flex items-center gap-4">
            <span>Zero brokers</span>
            <span aria-hidden="true">·</span>
            <span>Chat &amp; contacts unlock after approval</span>
          </div>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Navigation (compact 56px height, <15% sticky chrome) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200"
      >
        <div className="grid grid-cols-5 h-14 items-center">
          {[
            { id: 'seeker_search' as AppRoute, label: 'Matches', icon: Sparkles },
            { id: 'browse' as AppRoute, label: 'Browse', icon: Compass },
            { id: 'host_form' as AppRoute, label: 'Host', icon: PlusCircle },
            { id: 'inbox' as AppRoute, label: 'Inbox', icon: Inbox },
            { id: 'settings' as AppRoute, label: 'Settings', icon: Settings },
          ].map((item) => {
            const Icon = item.icon;
            const active =
              route === item.id ||
              (item.id === 'seeker_search' && route === 'results') ||
              (item.id === 'browse' && route === 'listing_detail');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 h-full text-[11px] font-medium cursor-pointer ${
                  active ? 'text-teal-700' : 'text-slate-500'
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                  {item.id === 'inbox' && (pendingInboxCount > 0 || unreadNotifCount > 0) && (
                    <span className="sr-only">
                      {pendingInboxCount + unreadNotifCount} updates
                    </span>
                  )}
                </div>
                <span className="leading-none">
                  {item.id === 'inbox' && pendingInboxCount > 0
                    ? `Inbox (${pendingInboxCount})`
                    : item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
