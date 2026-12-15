import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import { DEMO_LISTINGS, DEMO_PROFILES } from '../shared/demoCatalog';
import { buildFallbackExplanation, CandidateListing, rankTopCandidates } from '../shared/matchingEngine';
import {
  AccountSlot,
  AppNotification,
  BlockRecord,
  City,
  InterestRequest,
  Listing,
  MatchResult,
  PublicProfile,
  SavedSearch,
  SeekerRequirements,
  UserPrivateProfile,
  UserRole,
} from '../shared/types';
import { auth } from './firebase';
import {
  getActiveAuthToken,
  getPhoneSession,
  getRememberedAccounts,
  hydrateRememberedSession,
  logoutPhoneSession,
  PhoneSession,
  RememberedAccountsMap,
  subscribePhoneSession,
  switchAccountSlot,
} from './services/authSession';
import {
  fetchActiveLiveListings,
  fetchBlockedUsers,
  fetchMyListings,
  fetchNotifications,
  fetchPublicProfilesByUids,
  fetchPublishedCatalog,
  fetchReceivedInterests,
  fetchRecentSearches,
  fetchSentInterests,
  getDailyInterestCount,
  getUserPrivateProfile,
  markNotificationRead,
  saveSearchResult,
  updateActiveRole,
} from './services/firestoreService';
import { realtimeClient } from './services/realtimeClient';
import { AppRoute, AppShell } from './components/AppShell';
import { AuthScreen } from './components/AuthScreen';
import { BrowseListingsPage } from './components/BrowseListingsPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HostListingForm } from './components/HostListingForm';
import { InboxPage } from './components/InboxPage';
import { LandingPage } from './components/LandingPage';
import { ListingDetailPage } from './components/ListingDetailPage';
import { MatchResultsPage } from './components/MatchResultsPage';
import { ProfileForm } from './components/ProfileForm';
import { RoomieLogo } from './components/RoomieLogo';
import { SeekerRequirementsForm } from './components/SeekerRequirementsForm';
import { SettingsPage } from './components/SettingsPage';

function makeDefaultRequirements(city: City, profile?: UserPrivateProfile | null): SeekerRequirements {
  const today = new Date();
  const in60Days = new Date(Date.now() + 60 * 86400000);
  return {
    city,
    preferredLocalities: [],
    budgetMin: 8000,
    budgetMax: 25000,
    moveInStart: today.toISOString().slice(0, 10),
    moveInEnd: in60Days.toISOString().slice(0, 10),
    flatmateGenderPreference: 'any',
    roomTypeNeeded: 'any',
    lifestyle: {
      diet: { value: profile?.diet || 'any', priority: 'nice_to_have' },
      smoking: { value: profile?.smoking || 'no', priority: 'nice_to_have' },
      drinking: { value: 'any', priority: 'nice_to_have' },
      sleepSchedule: { value: profile?.sleepSchedule || 'any', priority: 'nice_to_have' },
      cleanliness: { value: profile?.cleanliness ? Math.max(3, profile.cleanliness - 1) : 3, priority: 'nice_to_have' },
      guestsFrequency: { value: 'any', priority: 'nice_to_have' },
      pets: { value: profile?.pets || 'any', priority: 'nice_to_have' },
      noiseTolerance: { value: profile?.noiseTolerance || 3, priority: 'nice_to_have' },
    },
  };
}

function RoomieApp() {
  const [firebaseAuthReady, setFirebaseAuthReady] = useState(false);
  const [cookieSessionReady, setCookieSessionReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [phoneSession, setPhoneSessionState] = useState<PhoneSession | null>(() => getPhoneSession());
  const [rememberedAccounts, setRememberedAccounts] = useState<RememberedAccountsMap>(() =>
    getRememberedAccounts(),
  );
  const [switchingAccount, setSwitchingAccount] = useState(false);
  const [profile, setProfile] = useState<UserPrivateProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [loadedForUid, setLoadedForUid] = useState<string | null>(null);

  const authReady = firebaseAuthReady && cookieSessionReady;
  const activeUid = firebaseUser?.uid || phoneSession?.uid || null;
  const activePhoneNumber = firebaseUser?.phoneNumber || phoneSession?.phoneNumber || null;
  const activeDisplayName = firebaseUser?.displayName || null;

  const [route, setRoute] = useState<AppRoute>('landing');
  const [previousRoute, setPreviousRoute] = useState<AppRoute>('browse');
  const [selectedCity, setSelectedCity] = useState<City>('Bangalore');
  const [intendedRole, setIntendedRole] = useState<AccountSlot>('seeker');
  const [activeRole, setActiveRole] = useState<UserRole>('seeker');

  const activeSlot: AccountSlot = phoneSession?.slot || activeRole;

  // Marketplace data (published server rooms + live Firestore rooms + static demo catalog)
  const [publishedListings, setPublishedListings] = useState<Listing[]>([]);
  const [publishedProfiles, setPublishedProfiles] = useState<Record<string, PublicProfile>>({});
  const [liveListings, setLiveListings] = useState<Listing[]>([]);
  const [liveProfiles, setLiveProfiles] = useState<Record<string, PublicProfile>>({});
  const [myListings, setMyListings] = useState<Listing[]>([]);
  const [sentInterests, setSentInterests] = useState<InterestRequest[]>([]);
  const [receivedInterests, setReceivedInterests] = useState<InterestRequest[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<BlockRecord[]>([]);
  const [recentSearches, setRecentSearches] = useState<SavedSearch[]>([]);
  const [dailyInterestCount, setDailyInterestCount] = useState(0);

  // Real-time notifications & chat deep-link
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [liveToast, setLiveToast] = useState<AppNotification | null>(null);
  const [pendingChatInterestId, setPendingChatInterestId] = useState<string | null>(null);

  // Active selections
  const [selectedListingId, setSelectedListingId] = useState<string | null>(null);
  const [editingListing, setEditingListing] = useState<Listing | null>(null);

  // Matching state
  const [requirements, setRequirements] = useState<SeekerRequirements>(() =>
    makeDefaultRequirements('Bangalore'),
  );
  const [matchResults, setMatchResults] = useState<MatchResult[]>([]);
  const [matchMeta, setMatchMeta] = useState({ totalEvaluated: 0, cached: false, aiWarning: null as string | null });
  const [matchingBusy, setMatchingBusy] = useState(false);
  const [matchingError, setMatchingError] = useState<string | null>(null);

  const allListings = useMemo(() => {
    const map = new Map<string, Listing>();
    // Put live Publisher listings FIRST so Ananya's rooms appear prominently in every city
    for (const p of publishedListings) map.set(p.id, p);
    for (const l of liveListings) map.set(l.id, l);
    for (const m of myListings) map.set(m.id, m);
    for (const d of DEMO_LISTINGS) {
      if (!map.has(d.id)) map.set(d.id, d);
    }
    return Array.from(map.values());
  }, [publishedListings, liveListings, myListings]);

  const allProfiles = useMemo(() => {
    const merged: Record<string, PublicProfile> = {
      ...DEMO_PROFILES,
      ...publishedProfiles,
      ...liveProfiles,
    };
    if (profile) {
      merged[profile.uid] = profile;
    }
    return merged;
  }, [publishedProfiles, liveProfiles, profile]);

  const blockedUids = useMemo(() => new Set(blockedUsers.map((b) => b.blockedUid)), [blockedUsers]);
  const sentListingIds = useMemo(() => new Set(sentInterests.map((i) => i.listingId)), [sentInterests]);

  // Load publicly browseable Publisher listings on initial mount
  useEffect(() => {
    fetchPublishedCatalog().then(({ listings, profiles }) => {
      setPublishedListings(listings);
      setPublishedProfiles(profiles);
    });
  }, []);

  const refreshInboxAndLimits = useCallback(async (uidOverride?: string) => {
    const uid = uidOverride || activeUid;
    if (!uid) return;
    const [sent, received, dailyCount, notifData] = await Promise.all([
      fetchSentInterests(uid),
      fetchReceivedInterests(uid),
      getDailyInterestCount(uid),
      fetchNotifications().catch(() => ({ notifications: [], unreadCount: 0 })),
    ]);
    setSentInterests(sent);
    setReceivedInterests(received);
    setDailyInterestCount(dailyCount);
    setNotifications(notifData.notifications);
    setUnreadNotifCount(notifData.unreadCount);
  }, [activeUid]);

  const loadAuthenticatedData = useCallback(async (uid: string) => {
    setProfileLoading(true);
    try {
      const [
        userProf,
        activeLive,
        mine,
        sent,
        received,
        blocks,
        searches,
        dailyCount,
        notifData,
        pubCatalog,
      ] = await Promise.all([
        getUserPrivateProfile(uid),
        fetchActiveLiveListings(),
        fetchMyListings(uid),
        fetchSentInterests(uid),
        fetchReceivedInterests(uid),
        fetchBlockedUsers(uid),
        fetchRecentSearches(uid),
        getDailyInterestCount(uid),
        fetchNotifications().catch(() => ({ notifications: [], unreadCount: 0 })),
        fetchPublishedCatalog(),
      ]);

      setProfile(userProf);
      setLiveListings(activeLive);
      setMyListings(mine);
      setSentInterests(sent);
      setReceivedInterests(received);
      setBlockedUsers(blocks);
      setRecentSearches(searches);
      setDailyInterestCount(dailyCount);
      setNotifications(notifData.notifications);
      setUnreadNotifCount(notifData.unreadCount);
      setPublishedListings(pubCatalog.listings);
      setPublishedProfiles(pubCatalog.profiles);

      const hostUids = [...activeLive.map((l) => l.hostUid), ...mine.map((l) => l.hostUid)];
      const fetchedProfiles = await fetchPublicProfilesByUids(hostUids);
      setLiveProfiles(fetchedProfiles);

      if (userProf) {
        setActiveRole(userProf.activeRole);
        setSelectedCity(userProf.city);
        setRequirements(makeDefaultRequirements(userProf.city, userProf));
      }
    } finally {
      setLoadedForUid(uid);
      setProfileLoading(false);
    }
  }, []);

  // Hydrate remembered Seeker & Publisher sessions from HttpOnly cookie + subscribe to Firebase Auth
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(
      auth,
      (user) => {
        setFirebaseUser(user);
        setFirebaseAuthReady(true);
      },
      () => {
        setFirebaseAuthReady(true);
      },
    );
    const unsubPhone = subscribePhoneSession((snapshot) => {
      setPhoneSessionState(snapshot.activeSession);
      setRememberedAccounts(snapshot.remembered);
    });

    hydrateRememberedSession().finally(() => {
      setCookieSessionReady(true);
    });

    return () => {
      unsubAuth();
      unsubPhone();
    };
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (activeUid) {
      loadAuthenticatedData(activeUid);
    } else {
      setLoadedForUid(null);
      setProfile(null);
      setLiveListings([]);
      setMyListings([]);
      setSentInterests([]);
      setReceivedInterests([]);
      setBlockedUsers([]);
      setRecentSearches([]);
      setDailyInterestCount(0);
      setNotifications([]);
      setUnreadNotifCount(0);
    }
  }, [authReady, activeUid, loadAuthenticatedData]);

  // Connect real-time WebSocket when authenticated so approvals, requests & chat arrive live
  useEffect(() => {
    if (!authReady || !activeUid) {
      realtimeClient.disconnect();
      return;
    }

    realtimeClient.connect(activeUid);
    const unsub = realtimeClient.subscribe((event) => {
      if (event.type === 'interest:received' || event.type === 'interest:updated') {
        refreshInboxAndLimits(activeUid);
      } else if (event.type === 'notification:created') {
        const notif = event.payload;
        setNotifications((prev) => {
          if (prev.some((n) => n.id === notif.id)) return prev;
          return [notif, ...prev].slice(0, 50);
        });
        setUnreadNotifCount((c) => c + 1);
        setLiveToast(notif);
      }
    });

    return () => {
      unsub();
    };
  }, [authReady, activeUid, refreshInboxAndLimits]);

  // Auto-dismiss live toast after 8 seconds
  useEffect(() => {
    if (!liveToast) return;
    const timer = setTimeout(() => setLiveToast(null), 8000);
    return () => clearTimeout(timer);
  }, [liveToast]);

  // Route newly authenticated users to onboarding (if new) or intended destination (if returning)
  useEffect(() => {
    if (!authReady || !activeUid || profileLoading || loadedForUid !== activeUid) return;
    if (!profile && route !== 'onboarding') {
      setRoute('onboarding');
    } else if (profile && route === 'auth') {
      setRoute(intendedRole === 'host' ? 'inbox' : 'seeker_search');
    }
  }, [authReady, activeUid, profileLoading, loadedForUid, profile, route, intendedRole]);

  const navigate = (target: AppRoute) => {
    const authRequiredRoutes: AppRoute[] = [
      'profile',
      'seeker_search',
      'results',
      'host_form',
      'inbox',
      'settings',
    ];
    if (authRequiredRoutes.includes(target) && !activeUid) {
      if (target === 'host_form') setIntendedRole('host');
      if (target === 'seeker_search') setIntendedRole('seeker');
      setRoute('auth');
      return;
    }
    if (authRequiredRoutes.includes(target) && activeUid && !profile) {
      setRoute('onboarding');
      return;
    }
    if (target === 'host_form') {
      setEditingListing(null);
    }
    setRoute(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenListing = (listing: Listing) => {
    setPreviousRoute(route);
    setSelectedListingId(listing.id);
    setRoute('listing_detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenListingById = (listingId: string) => {
    const found = allListings.find((l) => l.id === listingId);
    if (found) {
      handleOpenListing(found);
    }
  };

  const handleSwitchAccount = async (targetSlot: AccountSlot) => {
    setSwitchingAccount(true);
    try {
      // If signed in with Firebase Auth, clear it so the switched Seeker/Publisher account takes over cleanly
      if (firebaseUser) {
        await signOut(auth);
      }
      const res = await switchAccountSlot(targetSlot, true);
      if (res.session) {
        setActiveRole(targetSlot);
        setIntendedRole(targetSlot);
        if (targetSlot === 'host') {
          setRoute('inbox');
        } else if (route === 'host_form') {
          setRoute('seeker_search');
        }
      }
    } finally {
      setSwitchingAccount(false);
    }
  };

  const handleClickNotification = async (notif: AppNotification) => {
    if (!notif.read) {
      setNotifications((prev) => prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n)));
      setUnreadNotifCount((c) => Math.max(0, c - 1));
      markNotificationRead({ notificationId: notif.id }).catch(() => {
        // non-blocking
      });
    }
    setPendingChatInterestId(notif.interestId);
    setRoute('inbox');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleMarkAllNotificationsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadNotifCount(0);
    markNotificationRead({ all: true }).catch(() => {
      // non-blocking
    });
  };

  const handleRunMatching = async (nextReq: SeekerRequirements) => {
    if (!activeUid || !profile) {
      setRoute('auth');
      return;
    }
    setRequirements(nextReq);
    setMatchingBusy(true);
    setMatchingError(null);

    const runClientSideMatching = (): { matches: MatchResult[]; totalEvaluated: number } => {
      const candidates: CandidateListing[] = allListings
        .filter((l) => l.status === 'active')
        .map((listing) => {
          const hostProfile = allProfiles[listing.hostUid];
          return hostProfile ? { listing, hostProfile } : null;
        })
        .filter((item): item is CandidateListing => item !== null);

      const top = rankTopCandidates(profile, nextReq, candidates, blockedUids);
      const matches: MatchResult[] = top.map((item) => ({
        ...item,
        explanation: buildFallbackExplanation(
          profile,
          nextReq,
          { listing: item.listing, hostProfile: item.hostProfile },
          item.breakdown,
        ),
      }));
      return { matches, totalEvaluated: candidates.length };
    };

    try {
      const token = await getActiveAuthToken();
      let matches: MatchResult[] = [];
      let totalEvaluated = 0;
      let cached = false;
      let aiWarning: string | null = null;
      let cacheKey: string | null = null;

      try {
        const resp = await fetch('/api/getTopMatches', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            seekerProfile: profile,
            requirements: nextReq,
            liveListings,
            liveProfiles,
            blockedUids: Array.from(blockedUids),
          }),
        });

        const contentType = resp.headers.get('content-type') || '';
        const data = contentType.includes('application/json') ? await resp.json().catch(() => null) : null;

        if (resp.ok && data) {
          matches = data.matches || [];
          totalEvaluated = data.totalEvaluated || 0;
          cached = Boolean(data.cached);
          aiWarning = data.aiWarning || null;
          cacheKey = data.cacheKey || null;
        } else if (resp.status === 404 || !data) {
          const local = runClientSideMatching();
          matches = local.matches;
          totalEvaluated = local.totalEvaluated;
        } else {
          setMatchingError(data.error || 'Could not compute matches. Please try again.');
          return;
        }
      } catch {
        const local = runClientSideMatching();
        matches = local.matches;
        totalEvaluated = local.totalEvaluated;
      }

      setMatchResults(matches);
      setMatchMeta({
        totalEvaluated,
        cached,
        aiWarning,
      });

      if (cacheKey) {
        await saveSearchResult(activeUid, cacheKey, nextReq, matches).catch(() => {
          // non-blocking cache write
        });
        const updatedSearches = await fetchRecentSearches(activeUid).catch(() => recentSearches);
        setRecentSearches(updatedSearches);
      }

      setRoute('results');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setMatchingError('Network error while running flatmate matching. Please try again.');
    } finally {
      setMatchingBusy(false);
    }
  };

  const handleLoadSavedSearch = (saved: SavedSearch) => {
    setRequirements(saved.requirements);
    const hydrated: MatchResult[] = saved.results
      .map((r) => {
        const listing = allListings.find((l) => l.id === r.listingId);
        if (!listing) return null;
        const hostProfile = allProfiles[listing.hostUid];
        if (!hostProfile) return null;
        return {
          listingId: r.listingId,
          score: r.score,
          breakdown: r.breakdown,
          explanation: r.explanation,
          listing,
          hostProfile,
        };
      })
      .filter((x): x is MatchResult => x !== null);

    setMatchResults(hydrated);
    setMatchMeta({
      totalEvaluated: allListings.filter((l) => l.city === saved.requirements.city && l.status === 'active').length,
      cached: true,
      aiWarning: null,
    });
    setRoute('results');
  };

  const refreshListings = async () => {
    if (!activeUid) return;
    const [activeLive, mine, pubCatalog] = await Promise.all([
      fetchActiveLiveListings(),
      fetchMyListings(activeUid),
      fetchPublishedCatalog(),
    ]);
    setLiveListings(activeLive);
    setMyListings(mine);
    setPublishedListings(pubCatalog.listings);
    setPublishedProfiles(pubCatalog.profiles);
    const hostUids = [...activeLive.map((l) => l.hostUid), ...mine.map((l) => l.hostUid)];
    const fetchedProfiles = await fetchPublicProfilesByUids(hostUids);
    setLiveProfiles(fetchedProfiles);
  };

  const refreshBlocks = async () => {
    if (!activeUid) return;
    const blocks = await fetchBlockedUsers(activeUid);
    setBlockedUsers(blocks);
  };

  const pendingInboxCount = receivedInterests.filter((i) => i.status === 'pending').length;

  const selectedListing = selectedListingId
    ? allListings.find((l) => l.id === selectedListingId) || null
    : null;
  const selectedHostProfile = selectedListing ? allProfiles[selectedListing.hostUid] || null : null;
  const existingInterestForSelected = selectedListing
    ? sentInterests.find((i) => i.listingId === selectedListing.id) || null
    : null;

  const awaitingUserData = Boolean(activeUid && (profileLoading || loadedForUid !== activeUid));

  if (!authReady || (awaitingUserData && !profile && route !== 'onboarding')) {
    return (
      <div className="min-h-screen bg-[#F7F6F2] flex flex-col items-center justify-center gap-4">
        <RoomieLogo variant="mark" className="w-12 h-12" />
        <div className="flex items-center gap-2.5 text-sm text-slate-600">
          <Loader2 className="w-4 h-4 animate-spin text-teal-700" aria-hidden="true" />
          <span>Loading roomie!...</span>
        </div>
      </div>
    );
  }

  return (
    <AppShell
      route={route}
      onNavigate={navigate}
      isSignedIn={Boolean(activeUid)}
      profile={profile}
      activeSlot={activeSlot}
      rememberedAccounts={rememberedAccounts}
      switchingAccount={switchingAccount}
      onSwitchAccount={handleSwitchAccount}
      pendingInboxCount={pendingInboxCount}
      notifications={notifications}
      unreadNotifCount={unreadNotifCount}
      liveToast={liveToast}
      onDismissToast={() => setLiveToast(null)}
      onClickNotification={handleClickNotification}
      onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
    >
      {route === 'landing' && (
        <LandingPage
          selectedCity={selectedCity}
          onSelectCity={(city) => {
            setSelectedCity(city);
            setRequirements((prev) => ({ ...prev, city, preferredLocalities: [] }));
          }}
          onNeedRoom={() => {
            setIntendedRole('seeker');
            if (!activeUid) {
              setRoute('auth');
            } else if (!profile) {
              setRoute('onboarding');
            } else {
              if (activeSlot !== 'seeker') {
                handleSwitchAccount('seeker');
              }
              setRequirements((prev) => ({ ...prev, city: selectedCity, preferredLocalities: [] }));
              setRoute('seeker_search');
            }
          }}
          onHaveRoom={() => {
            setIntendedRole('host');
            if (!activeUid) {
              setRoute('auth');
            } else if (!profile) {
              setRoute('onboarding');
            } else {
              if (activeSlot !== 'host') {
                handleSwitchAccount('host');
              }
              setEditingListing(null);
              setRoute('host_form');
            }
          }}
          onBrowseCity={(city) => {
            setSelectedCity(city);
            setRoute('browse');
          }}
          onOpenListing={handleOpenListing}
          sampleListings={allListings}
          profilesMap={allProfiles}
        />
      )}

      {route === 'auth' && (
        <AuthScreen
          intendedRole={intendedRole}
          rememberedAccounts={rememberedAccounts}
          onBack={() => setRoute('landing')}
          onSuccess={(slot) => {
            setIntendedRole(slot);
            if (profile) {
              setRoute(slot === 'host' ? 'inbox' : 'seeker_search');
            }
          }}
        />
      )}

      {(route === 'onboarding' || route === 'profile') && activeUid && (
        <ProfileForm
          uid={activeUid}
          initialProfile={profile}
          defaultCity={selectedCity}
          defaultRole={intendedRole}
          authPhone={activePhoneNumber}
          authDisplayName={activeDisplayName}
          isOnboarding={route === 'onboarding' || !profile}
          onSaved={(savedProfile) => {
            setProfile(savedProfile);
            setActiveRole(savedProfile.activeRole);
            setSelectedCity(savedProfile.city);
            setRequirements(makeDefaultRequirements(savedProfile.city, savedProfile));
            updateActiveRole(activeUid, savedProfile.activeRole).catch(() => {});
            if (route === 'onboarding') {
              setRoute(savedProfile.activeRole === 'host' ? 'host_form' : 'seeker_search');
            }
          }}
        />
      )}

      {route === 'seeker_search' && profile && (
        <SeekerRequirementsForm
          profile={profile}
          initialRequirements={requirements}
          recentSearches={recentSearches}
          loading={matchingBusy}
          error={matchingError}
          onSubmit={handleRunMatching}
          onLoadSavedSearch={handleLoadSavedSearch}
        />
      )}

      {route === 'results' && (
        <MatchResultsPage
          requirements={requirements}
          matches={matchResults}
          totalEvaluated={matchMeta.totalEvaluated}
          cached={matchMeta.cached}
          aiWarning={matchMeta.aiWarning}
          sentListingIds={sentListingIds}
          onEditRequirements={() => setRoute('seeker_search')}
          onOpenListing={handleOpenListing}
          onQuickInterest={(match) => handleOpenListing(match.listing)}
        />
      )}

      {route === 'browse' && (
        <BrowseListingsPage
          listings={allListings}
          profilesMap={allProfiles}
          initialCity={selectedCity}
          blockedUids={blockedUids}
          onOpenListing={handleOpenListing}
          onStartMatching={(city) => {
            setSelectedCity(city);
            setRequirements((prev) => ({ ...prev, city, preferredLocalities: [] }));
            navigate('seeker_search');
          }}
        />
      )}

      {route === 'listing_detail' && selectedListing && selectedHostProfile && (
        <ListingDetailPage
          listing={selectedListing}
          hostProfile={selectedHostProfile}
          currentUserProfile={profile}
          existingInterest={existingInterestForSelected}
          dailyInterestCount={dailyInterestCount}
          onBack={() => setRoute(previousRoute === 'listing_detail' ? 'browse' : previousRoute)}
          onRequireSignIn={() => {
            setIntendedRole('seeker');
            setRoute('auth');
          }}
          onInterestSent={() => refreshInboxAndLimits()}
          onHostBlocked={async () => {
            await refreshBlocks();
            setRoute('browse');
          }}
          onEditOwnListing={(lst) => {
            setEditingListing(lst);
            setRoute('host_form');
          }}
          onOpenChat={(interestId) => {
            setPendingChatInterestId(interestId);
            setRoute('inbox');
          }}
          onSwitchToPublisher={() => handleSwitchAccount('host')}
        />
      )}

      {route === 'host_form' && activeUid && profile && (
        <HostListingForm
          uid={activeUid}
          defaultCity={profile.city}
          existingListing={editingListing}
          onSaved={async (savedId) => {
            await refreshListings();
            setEditingListing(null);
            setSelectedListingId(savedId);
            setPreviousRoute('settings');
            setRoute('listing_detail');
          }}
          onCancel={() => {
            setEditingListing(null);
            setRoute('settings');
          }}
        />
      )}

      {route === 'inbox' && profile && (
        <InboxPage
          profile={profile}
          activeSlot={activeSlot}
          sentInterests={sentInterests}
          receivedInterests={receivedInterests}
          initialChatInterestId={pendingChatInterestId}
          onConsumeInitialChat={() => setPendingChatInterestId(null)}
          onRefresh={() => refreshInboxAndLimits()}
          onOpenListingById={handleOpenListingById}
          onSwitchAccount={handleSwitchAccount}
        />
      )}

      {route === 'settings' && profile && (
        <SettingsPage
          profile={profile}
          myListings={myListings}
          blockedUsers={blockedUsers}
          onEditProfile={() => setRoute('profile')}
          onCreateListing={() => {
            setEditingListing(null);
            setRoute('host_form');
          }}
          onEditListing={(lst) => {
            setEditingListing(lst);
            setRoute('host_form');
          }}
          onListingsChanged={refreshListings}
          onBlocksChanged={refreshBlocks}
          onSignOut={async () => {
            await logoutPhoneSession('current');
            if (firebaseUser) {
              await signOut(auth);
            }
            setRoute('landing');
          }}
        />
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <RoomieApp />
    </ErrorBoundary>
  );
}
