import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DEMO_LISTINGS, DEMO_PROFILES } from '../../shared/demoCatalog';
import {
  AppNotification,
  BlockRecord,
  ChatMessage,
  getUtcDateKey,
  InterestRequest,
  Listing,
  ListingStatus,
  MatchResult,
  PublicProfile,
  RevealedContact,
  SavedSearch,
  SeekerRequirements,
  UserPrivateProfile,
  UserRole,
} from '../../shared/types';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { getActiveAuthToken, isPhoneSessionActive } from './authSession';

async function sessionApi<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = await getActiveAuthToken();
  const res = await fetch(url, {
    credentials: 'include',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Request failed. Please try again.');
  }
  return data as T;
}

export async function fetchPublishedCatalog(): Promise<{
  listings: Listing[];
  profiles: Record<string, PublicProfile>;
}> {
  try {
    const res = await fetch('/api/public-catalog/published', {
      credentials: 'include',
    });
    if (!res.ok) return { listings: [], profiles: {} };
    const data = (await res.json()) as {
      listings?: Listing[];
      profiles?: Record<string, PublicProfile>;
    };
    return {
      listings: Array.isArray(data.listings) ? data.listings : [],
      profiles: data.profiles && typeof data.profiles === 'object' ? data.profiles : {},
    };
  } catch {
    return { listings: [], profiles: {} };
  }
}

export async function fetchPublicProfileByUid(uid: string): Promise<PublicProfile | null> {
  if (!uid) return null;
  if (DEMO_PROFILES[uid]) return DEMO_PROFILES[uid];
  try {
    const data = await sessionApi<{ profile: PublicProfile | null }>(
      `/api/session-store/profile/${encodeURIComponent(uid)}`,
    );
    if (data.profile) return data.profile;
  } catch {
    // fall through to Firestore if signed in via Firebase
  }
  if (!isPhoneSessionActive()) {
    try {
      const snap = await getDoc(doc(db, 'publicProfiles', uid));
      if (snap.exists()) {
        return { ...(snap.data() as PublicProfile), uid };
      }
    } catch {
      return null;
    }
  }
  return null;
}

export async function fetchNotifications(): Promise<{
  notifications: AppNotification[];
  unreadCount: number;
}> {
  const data = await sessionApi<{ notifications: AppNotification[]; unreadCount: number }>(
    '/api/notifications',
  );
  return {
    notifications: Array.isArray(data.notifications) ? data.notifications : [],
    unreadCount: typeof data.unreadCount === 'number' ? data.unreadCount : 0,
  };
}

export async function markNotificationRead(opts: {
  notificationId?: string;
  all?: boolean;
}): Promise<number> {
  const data = await sessionApi<{ unreadCount: number }>('/api/notifications/mark-read', {
    method: 'POST',
    body: JSON.stringify(opts),
  });
  return data.unreadCount ?? 0;
}

export async function fetchChatMessages(interestId: string): Promise<{
  messages: ChatMessage[];
  interest: InterestRequest;
}> {
  return sessionApi<{ messages: ChatMessage[]; interest: InterestRequest }>(
    `/api/chat/${encodeURIComponent(interestId)}/messages`,
  );
}

export async function sendChatMessage(interestId: string, text: string): Promise<ChatMessage> {
  const data = await sessionApi<{ message: ChatMessage }>(
    `/api/chat/${encodeURIComponent(interestId)}/messages`,
    {
      method: 'POST',
      body: JSON.stringify({ text }),
    },
  );
  return data.message;
}

function toIsoString(val: unknown): string | undefined {
  if (!val) return undefined;
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return undefined;
}

export async function getUserPrivateProfile(uid: string): Promise<UserPrivateProfile | null> {
  if (isPhoneSessionActive()) {
    const data = await sessionApi<{ profile: UserPrivateProfile | null }>('/api/session-store/profile');
    return data.profile;
  }

  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      ...(data as UserPrivateProfile),
      uid,
      createdAt: toIsoString(data.createdAt),
      updatedAt: toIsoString(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserProfile(
  uid: string,
  profile: Omit<UserPrivateProfile, 'uid' | 'createdAt' | 'updatedAt'>,
  isNew: boolean,
): Promise<void> {
  if (isPhoneSessionActive()) {
    await sessionApi('/api/session-store/profile', {
      method: 'POST',
      body: JSON.stringify(profile),
    });
    return;
  }

  const userPath = `users/${uid}`;
  const publicPath = `publicProfiles/${uid}`;
  const cleanLanguages = profile.languages.slice(0, 10);
  const sanitizedName = profile.name.trim().slice(0, 80);
  const sanitizedCompany = (profile.companyOrCollege || '').trim().slice(0, 120);
  const sanitizedBio = (profile.bio || '').trim().slice(0, 500);
  const sanitizedPhone = profile.phone.trim().slice(0, 20);
  const sanitizedWhatsapp = (profile.whatsapp || profile.phone).trim().slice(0, 20);
  const sanitizedWorkEmail = (profile.workEmail || '').trim().toLowerCase().slice(0, 160);

  const publicFields = {
    uid,
    name: sanitizedName,
    age: Math.min(75, Math.max(18, Math.round(profile.age))),
    gender: profile.gender,
    city: profile.city,
    occupationType: profile.occupationType,
    companyOrCollege: sanitizedCompany,
    bio: sanitizedBio,
    diet: profile.diet,
    smoking: profile.smoking,
    drinking: profile.drinking,
    sleepSchedule: profile.sleepSchedule,
    cleanliness: Math.min(5, Math.max(1, Math.round(profile.cleanliness))),
    guestsFrequency: profile.guestsFrequency,
    pets: profile.pets,
    wfhFrequency: profile.wfhFrequency,
    noiseTolerance: Math.min(5, Math.max(1, Math.round(profile.noiseTolerance))),
    languages: cleanLanguages.length > 0 ? cleanLanguages : ['English'],
    phoneVerified: Boolean(profile.phoneVerified),
    emailVerified: Boolean(profile.emailVerified),
    idVerified: Boolean(profile.idVerified),
  };

  const privateFields = {
    ...publicFields,
    phone: sanitizedPhone,
    whatsapp: sanitizedWhatsapp,
    workEmail: sanitizedWorkEmail,
    activeRole: profile.activeRole,
  };

  try {
    const batch = writeBatch(db);
    const userRef = doc(db, 'users', uid);
    const pubRef = doc(db, 'publicProfiles', uid);

    if (isNew) {
      batch.set(userRef, {
        ...privateFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(pubRef, {
        ...publicFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(userRef, {
        ...privateFields,
        updatedAt: serverTimestamp(),
      });
      batch.update(pubRef, {
        ...publicFields,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `${userPath},${publicPath}`);
  }
}

export async function updateActiveRole(uid: string, activeRole: UserRole): Promise<void> {
  if (isPhoneSessionActive()) {
    await sessionApi('/api/session-store/role', {
      method: 'PATCH',
      body: JSON.stringify({ activeRole }),
    });
    return;
  }

  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      activeRole,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markWorkEmailVerified(uid: string, workEmail: string): Promise<void> {
  const cleanEmail = workEmail.trim().toLowerCase().slice(0, 160);
  if (isPhoneSessionActive()) {
    await sessionApi('/api/session-store/email-verified', {
      method: 'PATCH',
      body: JSON.stringify({ workEmail: cleanEmail }),
    });
    return;
  }

  const path = `users/${uid}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      workEmail: cleanEmail,
      emailVerified: true,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'publicProfiles', uid), {
      emailVerified: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchActiveLiveListings(city?: string): Promise<Listing[]> {
  if (isPhoneSessionActive()) {
    const qs = city ? `?scope=active&city=${encodeURIComponent(city)}` : '?scope=active';
    const data = await sessionApi<{ listings: Listing[] }>(`/api/session-store/listings${qs}`);
    return data.listings;
  }

  const path = 'listings';
  try {
    const q = city
      ? query(
          collection(db, 'listings'),
          where('status', '==', 'active'),
          where('city', '==', city),
          limit(60),
        )
      : query(collection(db, 'listings'), where('status', '==', 'active'), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Listing),
        id: d.id,
        isDemo: false,
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchMyListings(uid: string): Promise<Listing[]> {
  if (isPhoneSessionActive()) {
    const data = await sessionApi<{ listings: Listing[] }>('/api/session-store/listings?scope=mine');
    return data.listings;
  }

  const path = 'listings';
  try {
    const q = query(collection(db, 'listings'), where('hostUid', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Listing),
        id: d.id,
        isDemo: false,
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPublicProfilesByUids(uids: string[]): Promise<Record<string, PublicProfile>> {
  if (isPhoneSessionActive()) {
    const data = await sessionApi<{ profiles: Record<string, PublicProfile> }>(
      '/api/session-store/public-profiles',
    );
    return { ...DEMO_PROFILES, ...data.profiles };
  }

  const result: Record<string, PublicProfile> = {};
  const uniqueLiveUids = Array.from(new Set(uids)).filter((id) => {
    if (DEMO_PROFILES[id]) {
      result[id] = DEMO_PROFILES[id];
      return false;
    }
    return Boolean(id);
  });

  for (const uid of uniqueLiveUids.slice(0, 40)) {
    try {
      const snap = await getDoc(doc(db, 'publicProfiles', uid));
      if (snap.exists()) {
        const data = snap.data();
        result[uid] = {
          ...(data as PublicProfile),
          uid,
          createdAt: toIsoString(data.createdAt),
          updatedAt: toIsoString(data.updatedAt),
        };
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `publicProfiles/${uid}`);
    }
  }
  return result;
}

export async function createOrUpdateListing(
  uid: string,
  listingId: string | null,
  input: Omit<Listing, 'id' | 'hostUid' | 'createdAt' | 'updatedAt' | 'isDemo'>,
): Promise<string> {
  if (isPhoneSessionActive()) {
    const data = await sessionApi<{ id: string }>('/api/session-store/listings', {
      method: 'POST',
      body: JSON.stringify({ listingId, input }),
    });
    return data.id;
  }

  const targetId = listingId || `lst_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `listings/${targetId}`;

  const payload = {
    hostUid: uid,
    title: input.title.trim().slice(0, 120),
    city: input.city,
    locality: input.locality.trim().slice(0, 80),
    monthlyRent: Math.max(2000, Math.min(250000, Math.round(input.monthlyRent))),
    securityDeposit: Math.max(0, Math.min(1000000, Math.round(input.securityDeposit))),
    roomType: input.roomType,
    furnishing: input.furnishing,
    availableFrom: input.availableFrom,
    flatType: input.flatType,
    currentFlatmatesCount: Math.max(1, Math.min(8, Math.round(input.currentFlatmatesCount))),
    currentFlatmatesGenders: input.currentFlatmatesGenders.slice(0, 8),
    flatmatesVibe: input.flatmatesVibe.trim().slice(0, 500),
    genderPreference: input.genderPreference,
    houseRules: input.houseRules,
    amenities: input.amenities.slice(0, 15),
    photoUrls: input.photoUrls.slice(0, 6),
    status: input.status,
    isBoosted: false,
  };

  try {
    if (!listingId) {
      await setDoc(doc(db, 'listings', targetId), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'listings', targetId), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    }
    return targetId;
  } catch (error) {
    handleFirestoreError(error, listingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function updateListingStatus(listingId: string, status: ListingStatus): Promise<void> {
  if (isPhoneSessionActive()) {
    await sessionApi(`/api/session-store/listings/${encodeURIComponent(listingId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    return;
  }

  const path = `listings/${listingId}`;
  try {
    await updateDoc(doc(db, 'listings', listingId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteListing(listingId: string): Promise<void> {
  if (isPhoneSessionActive()) {
    await sessionApi(`/api/session-store/listings/${encodeURIComponent(listingId)}`, {
      method: 'DELETE',
    });
    return;
  }

  const path = `listings/${listingId}`;
  try {
    await deleteDoc(doc(db, 'listings', listingId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSearchResult(
  seekerUid: string,
  cacheKey: string,
  requirements: SeekerRequirements,
  matches: MatchResult[],
): Promise<string> {
  const resultsPayload = matches.slice(0, 3).map((m) => ({
    listingId: m.listingId,
    score: m.score,
    breakdown: m.breakdown,
    explanation: m.explanation,
  }));

  if (isPhoneSessionActive()) {
    const data = await sessionApi<{ id: string }>('/api/session-store/searches', {
      method: 'POST',
      body: JSON.stringify({ cacheKey, requirements, results: resultsPayload }),
    });
    return data.id;
  }

  const searchId = `srch_${seekerUid.slice(0, 8)}_${cacheKey.slice(0, 16)}`;
  const path = `searches/${searchId}`;
  try {
    await setDoc(doc(db, 'searches', searchId), {
      seekerUid,
      cacheKey,
      requirements,
      results: resultsPayload,
      createdAt: serverTimestamp(),
    });
    return searchId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchRecentSearches(seekerUid: string): Promise<SavedSearch[]> {
  if (isPhoneSessionActive()) {
    const data = await sessionApi<{ searches: SavedSearch[] }>('/api/session-store/searches');
    return data.searches;
  }

  const path = 'searches';
  try {
    const q = query(
      collection(db, 'searches'),
      where('seekerUid', '==', seekerUid),
      orderBy('createdAt', 'desc'),
      limit(10),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as SavedSearch),
        id: d.id,
        createdAt: toIsoString(data.createdAt),
      };
    });
  } catch {
    try {
      const q = query(collection(db, 'searches'), where('seekerUid', '==', seekerUid), limit(10));
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          ...(data as SavedSearch),
          id: d.id,
          createdAt: toIsoString(data.createdAt),
        };
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }
}

export async function getDailyInterestCount(uid: string): Promise<number> {
  if (isPhoneSessionActive()) {
    const data = await sessionApi<{ count: number }>('/api/session-store/rate-limit');
    return data.count;
  }

  const dateKey = getUtcDateKey();
  const path = `rateLimits/${uid}/daily/${dateKey}`;
  try {
    const snap = await getDoc(doc(db, 'rateLimits', uid, 'daily', dateKey));
    if (!snap.exists()) return 0;
    const count = snap.data().count;
    return typeof count === 'number' ? count : 0;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function sendInterestRequest(params: {
  seeker: UserPrivateProfile;
  listing: Listing;
  hostProfile: PublicProfile;
  message: string;
}): Promise<string> {
  if (isPhoneSessionActive()) {
    const data = await sessionApi<{ id: string }>('/api/session-store/interests', {
      method: 'POST',
      body: JSON.stringify(params),
    });
    return data.id;
  }

  const { seeker, listing, hostProfile, message } = params;
  const dateKey = getUtcDateKey();
  const interestId = `${seeker.uid}_${listing.id}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const path = `interests/${interestId}`;

  const existingInterest = await getDoc(doc(db, 'interests', interestId)).catch(() => null);
  if (existingInterest && existingInterest.exists()) {
    throw new Error('You have already sent an interest request for this listing.');
  }

  const currentCount = await getDailyInterestCount(seeker.uid);
  if (currentCount >= 10) {
    throw new Error('Daily limit reached: you can send up to 10 interest requests per day.');
  }

  try {
    const batch = writeBatch(db);
    const interestRef = doc(db, 'interests', interestId);
    const contactRef = doc(db, 'interests', interestId, 'privateContacts', seeker.uid);
    const rateRef = doc(db, 'rateLimits', seeker.uid, 'daily', dateKey);

    batch.set(interestRef, {
      seekerUid: seeker.uid,
      hostUid: listing.hostUid,
      listingId: listing.id,
      listingTitle: listing.title.slice(0, 120),
      listingCity: listing.city,
      listingLocality: listing.locality.slice(0, 80),
      listingRent: Math.round(listing.monthlyRent),
      seekerName: seeker.name.slice(0, 80),
      hostName: hostProfile.name.slice(0, 80),
      status: 'pending',
      message: message.trim().slice(0, 500),
      dateKey,
      isDemo: Boolean(listing.isDemo),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(contactRef, {
      uid: seeker.uid,
      phone: seeker.phone.slice(0, 20),
      whatsapp: (seeker.whatsapp || seeker.phone).slice(0, 20),
      createdAt: serverTimestamp(),
    });

    if (currentCount === 0) {
      batch.set(rateRef, {
        uid: seeker.uid,
        dateKey,
        count: 1,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(rateRef, {
        count: currentCount + 1,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return interestId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchSentInterests(uid: string): Promise<InterestRequest[]> {
  if (isPhoneSessionActive()) {
    const data = await sessionApi<{ interests: InterestRequest[] }>(
      '/api/session-store/interests?box=sent',
    );
    return data.interests;
  }

  const path = 'interests';
  try {
    const q = query(collection(db, 'interests'), where('seekerUid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          ...(data as InterestRequest),
          id: d.id,
          createdAt: toIsoString(data.createdAt),
          updatedAt: toIsoString(data.updatedAt),
        };
      })
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchReceivedInterests(uid: string): Promise<InterestRequest[]> {
  if (isPhoneSessionActive()) {
    const data = await sessionApi<{ interests: InterestRequest[] }>(
      '/api/session-store/interests?box=received',
    );
    return data.interests;
  }

  const path = 'interests';
  try {
    const q = query(collection(db, 'interests'), where('hostUid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          ...(data as InterestRequest),
          id: d.id,
          createdAt: toIsoString(data.createdAt),
          updatedAt: toIsoString(data.updatedAt),
        };
      })
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function respondToInterest(params: {
  interest: InterestRequest;
  decision: 'accepted' | 'declined';
  responderProfile: UserPrivateProfile;
}): Promise<void> {
  const { interest, decision, responderProfile } = params;
  if (isPhoneSessionActive()) {
    await sessionApi(`/api/session-store/interests/${encodeURIComponent(interest.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ decision }),
    });
    return;
  }

  const path = `interests/${interest.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'interests', interest.id), {
      status: decision,
      updatedAt: serverTimestamp(),
    });
    if (decision === 'accepted' && !interest.isDemo) {
      batch.set(doc(db, 'interests', interest.id, 'privateContacts', responderProfile.uid), {
        uid: responderProfile.uid,
        phone: responderProfile.phone.slice(0, 20),
        whatsapp: (responderProfile.whatsapp || responderProfile.phone).slice(0, 20),
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchRevealedContact(
  interest: InterestRequest,
  targetUid: string,
): Promise<RevealedContact | null> {
  if (interest.status !== 'accepted') return null;

  if (interest.isDemo && targetUid === interest.hostUid) {
    const demoListing = DEMO_LISTINGS.find((l) => l.id === interest.listingId);
    if (demoListing?.demoContactPhone) {
      return {
        uid: targetUid,
        phone: demoListing.demoContactPhone,
        whatsapp: demoListing.demoContactWhatsapp || demoListing.demoContactPhone,
      };
    }
  }

  if (isPhoneSessionActive()) {
    const data = await sessionApi<{ contact: RevealedContact | null }>(
      `/api/session-store/interests/${encodeURIComponent(interest.id)}/contact/${encodeURIComponent(targetUid)}`,
    );
    return data.contact;
  }

  const path = `interests/${interest.id}/privateContacts/${targetUid}`;
  try {
    const snap = await getDoc(doc(db, 'interests', interest.id, 'privateContacts', targetUid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: targetUid,
      phone: String(data.phone || ''),
      whatsapp: String(data.whatsapp || data.phone || ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchBlockedUsers(uid: string): Promise<BlockRecord[]> {
  if (isPhoneSessionActive()) {
    const data = await sessionApi<{ blocks: BlockRecord[] }>('/api/session-store/blocks');
    return data.blocks;
  }

  const path = `blocks/${uid}/blocked`;
  try {
    const snap = await getDocs(query(collection(db, 'blocks', uid, 'blocked'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        blockerUid: uid,
        blockedUid: d.id,
        blockedName: String(data.blockedName || 'User'),
        createdAt: toIsoString(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function blockUser(blockerUid: string, blockedUid: string, blockedName: string): Promise<void> {
  if (isPhoneSessionActive()) {
    await sessionApi('/api/session-store/blocks', {
      method: 'POST',
      body: JSON.stringify({ blockedUid, blockedName }),
    });
    return;
  }

  const path = `blocks/${blockerUid}/blocked/${blockedUid}`;
  try {
    await setDoc(doc(db, 'blocks', blockerUid, 'blocked', blockedUid), {
      blockerUid,
      blockedUid,
      blockedName: blockedName.trim().slice(0, 80) || 'User',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function unblockUser(blockerUid: string, blockedUid: string): Promise<void> {
  if (isPhoneSessionActive()) {
    await sessionApi(`/api/session-store/blocks/${encodeURIComponent(blockedUid)}`, {
      method: 'DELETE',
    });
    return;
  }

  const path = `blocks/${blockerUid}/blocked/${blockedUid}`;
  try {
    await deleteDoc(doc(db, 'blocks', blockerUid, 'blocked', blockedUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitReport(params: {
  reporterUid: string;
  targetType: 'user' | 'listing';
  targetId: string;
  reason: string;
}): Promise<void> {
  if (isPhoneSessionActive()) {
    await sessionApi('/api/session-store/reports', {
      method: 'POST',
      body: JSON.stringify(params),
    });
    return;
  }

  const reportId = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `reports/${reportId}`;
  try {
    await setDoc(doc(db, 'reports', reportId), {
      reporterUid: params.reporterUid,
      targetType: params.targetType,
      targetId: params.targetId.slice(0, 128),
      reason: params.reason.trim().slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
