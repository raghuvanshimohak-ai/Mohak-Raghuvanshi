import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import path from 'path';
import express, { Request, Response } from 'express';
import dotenv from 'dotenv';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import { DEMO_LISTINGS, DEMO_PROFILES } from './shared/demoCatalog.ts';
import {
  buildFallbackExplanation,
  CandidateListing,
  rankTopCandidates,
} from './shared/matchingEngine.ts';
import {
  AccountSlot,
  AppNotification,
  BlockRecord,
  ChatMessage,
  CITIES,
  DEMO_ACCOUNT_PRESETS,
  getUtcDateKey,
  InterestRequest,
  Listing,
  LISTING_IMAGES,
  ListingStatus,
  MatchExplanation,
  MatchResult,
  PublicProfile,
  RememberedAccountSummary,
  RevealedContact,
  SavedSearch,
  SeekerRequirements,
  UserPrivateProfile,
  UserRole,
} from './shared/types.ts';

dotenv.config();

const PORT = 3000;
const FIREBASE_CONFIG_PATH = path.resolve(process.cwd(), 'firebase-applet-config.json');
let FIREBASE_PROJECT_ID = '';
try {
  const parsed = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf-8'));
  FIREBASE_PROJECT_ID = parsed.projectId || '';
} catch {
  FIREBASE_PROJECT_ID = '';
}

// Server-side Gemini client (never exposed to browser)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Ephemeral HMAC keys for hashing email OTPs and signing session tokens / HttpOnly auth vault
const OTP_SECRET = process.env.OTP_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const AUTH_COOKIE_NAME = 'roomie_auth_vault';

const DEMO_PUBLISHER_UID = DEMO_ACCOUNT_PRESETS.host.uid;
const DEMO_SEEKER_UID = DEMO_ACCOUNT_PRESETS.seeker.uid;

interface OtpRecord {
  email: string;
  otpHash: string;
  expiresAt: number;
  attempts: number;
}
const emailOtpStore = new Map<string, OtpRecord>();

interface CacheEntry {
  expiresAt: number;
  results: MatchResult[];
  totalEvaluated: number;
  totalPassedHardFilters: number;
}
const matchCache = new Map<string, CacheEntry>();

// Authoritative server-side stores (profiles, publisher listings, interests, chat, notifications)
const phoneProfiles = new Map<string, UserPrivateProfile>();
const phonePublicProfiles = new Map<string, PublicProfile>();
const phoneListings = new Map<string, Listing>();
const phoneSearches = new Map<string, SavedSearch[]>();
const phoneInterests = new Map<string, InterestRequest>();
const phonePrivateContacts = new Map<string, Record<string, RevealedContact>>();
const phoneRateLimits = new Map<string, number>();
const phoneBlocks = new Map<string, BlockRecord[]>();
const chatMessagesByInterest = new Map<string, ChatMessage[]>();
const notificationsByUser = new Map<string, AppNotification[]>();
const phoneReports: Array<{
  id: string;
  reporterUid: string;
  targetType: 'user' | 'listing';
  targetId: string;
  reason: string;
  createdAt: string;
}> = [];
const uploadedImages = new Map<string, { buffer: Buffer; contentType: string }>();

// Real-time WebSocket connections keyed by uid
const userSockets = new Map<string, Set<WebSocket>>();

function pushRealtimeEvent(uid: string, event: { type: string; payload: unknown }) {
  const sockets = userSockets.get(uid);
  if (!sockets || sockets.size === 0) return;
  const serialized = JSON.stringify(event);
  for (const ws of sockets) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(serialized);
    }
  }
}

function createAndPushNotification(
  recipientUid: string,
  input: Omit<AppNotification, 'id' | 'recipientUid' | 'read' | 'createdAt'>,
): AppNotification {
  const notif: AppNotification = {
    id: `ntf_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
    recipientUid,
    ...input,
    read: false,
    createdAt: new Date().toISOString(),
  };
  const existing = notificationsByUser.get(recipientUid) || [];
  notificationsByUser.set(recipientUid, [notif, ...existing].slice(0, 50));
  pushRealtimeEvent(recipientUid, { type: 'notification:created', payload: notif });
  return notif;
}

function daysFromToday(days: number): string {
  const d = new Date(Date.now() + days * 86400000);
  return d.toISOString().slice(0, 10);
}

function seedDemoAccountsAndListings() {
  const now = new Date().toISOString();

  // 1. Pre-seeded Publisher (Host) Dummy Account: Ananya Deshmukh
  const publisherProfile: UserPrivateProfile = {
    uid: DEMO_PUBLISHER_UID,
    name: 'Ananya Deshmukh',
    age: 27,
    gender: 'female',
    city: 'Bangalore',
    occupationType: 'working_professional',
    companyOrCollege: 'Razorpay',
    bio: 'Product designer living in a sunlit 3BHK near Indiranagar Metro. Tidy shared spaces, great filter coffee, and respectful quiet weeknights.',
    diet: 'eggetarian',
    smoking: 'no',
    drinking: 'occasionally',
    sleepSchedule: 'early_bird',
    cleanliness: 5,
    guestsFrequency: 'rarely',
    pets: 'okay_with',
    wfhFrequency: 'hybrid',
    noiseTolerance: 3,
    languages: ['English', 'Hindi', 'Marathi'],
    phone: DEMO_ACCOUNT_PRESETS.host.phoneNumber,
    whatsapp: DEMO_ACCOUNT_PRESETS.host.phoneNumber,
    workEmail: 'ananya.deshmukh@razorpay.com',
    phoneVerified: true,
    emailVerified: true,
    idVerified: true,
    activeRole: 'host',
    createdAt: now,
    updatedAt: now,
  };
  phoneProfiles.set(DEMO_PUBLISHER_UID, publisherProfile);
  const { phone: _hp, whatsapp: _hw, workEmail: _he, activeRole: _hr, ...publisherPub } = publisherProfile;
  phonePublicProfiles.set(DEMO_PUBLISHER_UID, publisherPub);

  // 2. Pre-seeded Seeker Dummy Account: Rohan Verma
  const seekerProfile: UserPrivateProfile = {
    uid: DEMO_SEEKER_UID,
    name: 'Rohan Verma',
    age: 26,
    gender: 'male',
    city: 'Bangalore',
    occupationType: 'working_professional',
    companyOrCollege: 'Swiggy',
    bio: 'Software engineer working hybrid in Bangalore. Clean kitchen, non-smoker, enjoys weekend runs and chill flatmates who respect quiet work calls.',
    diet: 'eggetarian',
    smoking: 'no',
    drinking: 'occasionally',
    sleepSchedule: 'flexible',
    cleanliness: 4,
    guestsFrequency: 'rarely',
    pets: 'okay_with',
    wfhFrequency: 'hybrid',
    noiseTolerance: 3,
    languages: ['English', 'Hindi'],
    phone: DEMO_ACCOUNT_PRESETS.seeker.phoneNumber,
    whatsapp: DEMO_ACCOUNT_PRESETS.seeker.phoneNumber,
    workEmail: 'rohan.verma@swiggy.in',
    phoneVerified: true,
    emailVerified: true,
    idVerified: false,
    activeRole: 'seeker',
    createdAt: now,
    updatedAt: now,
  };
  phoneProfiles.set(DEMO_SEEKER_UID, seekerProfile);
  const { phone: _sp, whatsapp: _sw, workEmail: _se, activeRole: _sr, ...seekerPub } = seekerProfile;
  phonePublicProfiles.set(DEMO_SEEKER_UID, seekerPub);

  // 3. Publisher's 3 Live Rooms (1 per major city) owned directly by DEMO_PUBLISHER_UID
  const publisherListings: Listing[] = [
    {
      id: 'pub_listing_blr_indiranagar',
      hostUid: DEMO_PUBLISHER_UID,
      title: 'Sunlit Private Room in 3BHK Near 100ft Road',
      city: 'Bangalore',
      locality: 'Indiranagar',
      monthlyRent: 18500,
      securityDeposit: 45000,
      roomType: 'private',
      furnishing: 'fully_furnished',
      availableFrom: daysFromToday(7),
      flatType: '3BHK',
      currentFlatmatesCount: 2,
      currentFlatmatesGenders: ['female', 'male'],
      flatmatesVibe:
        'Two tech folks (Razorpay & Atlassian) working hybrid. Clean modular kitchen, shared cook for breakfast & dinner, zero drama.',
      genderPreference: 'any',
      houseRules: {
        smokingAllowed: 'balcony_only',
        petsAllowed: true,
        guestsPolicy: 'occasional_ok',
        dietRule: 'any',
      },
      amenities: [
        'High-speed Wi-Fi',
        'AC in room',
        'Attached washroom',
        'Balcony',
        'Washing machine',
        'Modular kitchen',
        'Cook / Maid arranged',
        'Power backup',
      ],
      photoUrls: [LISTING_IMAGES.bangaloreSunlit, LISTING_IMAGES.sharedLiving],
      status: 'active',
      isBoosted: false,
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'pub_listing_pun_kp',
      hostUid: DEMO_PUBLISHER_UID,
      title: 'Minimalist Balcony Room in Koregaon Park Lane 6',
      city: 'Pune',
      locality: 'Koregaon Park',
      monthlyRent: 15500,
      securityDeposit: 35000,
      roomType: 'private',
      furnishing: 'fully_furnished',
      availableFrom: daysFromToday(10),
      flatType: '2BHK',
      currentFlatmatesCount: 1,
      currentFlatmatesGenders: ['female'],
      flatmatesVibe:
        'Quiet tree-lined lane close to cafes and studios. Great cross-ventilation, dedicated work desk, and super easygoing vibe.',
      genderPreference: 'any',
      houseRules: {
        smokingAllowed: 'no',
        petsAllowed: true,
        guestsPolicy: 'occasional_ok',
        dietRule: 'any',
      },
      amenities: [
        'High-speed Wi-Fi',
        'AC in room',
        'Balcony',
        'Washing machine',
        'Fridge & RO',
        'Gated security',
      ],
      photoUrls: [LISTING_IMAGES.puneMinimal, LISTING_IMAGES.sharedLiving],
      status: 'active',
      isBoosted: false,
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'pub_listing_del_hk',
      hostUid: DEMO_PUBLISHER_UID,
      title: 'Bright Contemporary Room Near Hauz Khas Metro',
      city: 'Delhi NCR',
      locality: 'South Delhi Hauz Khas',
      monthlyRent: 21000,
      securityDeposit: 42000,
      roomType: 'private',
      furnishing: 'fully_furnished',
      availableFrom: daysFromToday(5),
      flatType: '3BHK',
      currentFlatmatesCount: 2,
      currentFlatmatesGenders: ['female', 'male'],
      flatmatesVibe:
        'Walking distance from Yellow & Magenta Line. Respectful working professionals and post-grad interns who love clean common spaces.',
      genderPreference: 'any',
      houseRules: {
        smokingAllowed: 'balcony_only',
        petsAllowed: false,
        guestsPolicy: 'occasional_ok',
        dietRule: 'any',
      },
      amenities: [
        'High-speed Wi-Fi',
        'AC in room',
        'Attached washroom',
        'Power backup',
        'Modular kitchen',
        'Gated security',
      ],
      photoUrls: [LISTING_IMAGES.delhiContemporary, LISTING_IMAGES.heroModernFlat],
      status: 'active',
      isBoosted: false,
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    },
  ];

  for (const lst of publisherListings) {
    phoneListings.set(lst.id, lst);
  }
}

seedDemoAccountsAndListings();

function signPhoneSessionToken(uid: string, phoneNumber: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: uid,
      phone: phoneNumber,
      exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30,
      typ: 'phone_session',
    }),
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `fm1.${payload}.${sig}`;
}

function verifyPhoneSessionToken(token: string): VerifiedAuthUser | null {
  if (!token.startsWith('fm1.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, payloadB64, sigB64] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');
  const sigBuf = Buffer.from(sigB64);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as {
      sub?: string;
      phone?: string;
      exp?: number;
      typ?: string;
    };
    if (payload.typ !== 'phone_session' || !payload.sub || !payload.exp) return null;
    if (payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return {
      uid: payload.sub,
      phoneNumber: payload.phone,
    };
  } catch {
    return null;
  }
}

// Signed HttpOnly cookie vault remembering BOTH Seeker & Publisher accounts across page refreshes
interface CookieAccountEntry {
  uid: string;
  phoneNumber: string;
  token: string;
}

interface AuthCookieVault {
  activeSlot: AccountSlot | null;
  accounts: {
    seeker?: CookieAccountEntry;
    host?: CookieAccountEntry;
  };
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) result[key] = decodeURIComponent(val);
  }
  return result;
}

function readAuthVaultCookie(req: Request): AuthCookieVault {
  const cookies = parseCookies(req);
  const raw = cookies[AUTH_COOKIE_NAME];
  if (!raw || !raw.startsWith('rv1.')) {
    return { activeSlot: null, accounts: {} };
  }
  const parts = raw.split('.');
  if (parts.length !== 3) return { activeSlot: null, accounts: {} };
  const [, payloadB64, sigB64] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');
  const sigBuf = Buffer.from(sigB64);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { activeSlot: null, accounts: {} };
  }
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as AuthCookieVault;
    const cleanAccounts: AuthCookieVault['accounts'] = {};
    if (parsed.accounts?.seeker?.token && verifyPhoneSessionToken(parsed.accounts.seeker.token)) {
      cleanAccounts.seeker = parsed.accounts.seeker;
    }
    if (parsed.accounts?.host?.token && verifyPhoneSessionToken(parsed.accounts.host.token)) {
      cleanAccounts.host = parsed.accounts.host;
    }
    const activeSlot =
      parsed.activeSlot && cleanAccounts[parsed.activeSlot]
        ? parsed.activeSlot
        : cleanAccounts.seeker
          ? 'seeker'
          : cleanAccounts.host
            ? 'host'
            : null;
    return { activeSlot, accounts: cleanAccounts };
  } catch {
    return { activeSlot: null, accounts: {} };
  }
}

function writeAuthVaultCookie(req: Request, res: Response, vault: AuthCookieVault) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const sameSitePart = isHttps ? 'Secure; SameSite=None; Partitioned' : 'SameSite=Lax';
  if (!vault.accounts.seeker && !vault.accounts.host) {
    res.setHeader(
      'Set-Cookie',
      `${AUTH_COOKIE_NAME}=; HttpOnly; Path=/; Max-Age=0; ${sameSitePart}`,
    );
    return;
  }
  const payloadB64 = Buffer.from(JSON.stringify(vault)).toString('base64url');
  const sigB64 = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');
  const value = encodeURIComponent(`rv1.${payloadB64}.${sigB64}`);
  res.setHeader(
    'Set-Cookie',
    `${AUTH_COOKIE_NAME}=${value}; HttpOnly; Path=/; Max-Age=${60 * 60 * 24 * 30}; ${sameSitePart}`,
  );
}

function buildRememberedSummary(vault: AuthCookieVault): {
  seeker: RememberedAccountSummary | null;
  host: RememberedAccountSummary | null;
} {
  const toSummary = (slot: AccountSlot): RememberedAccountSummary | null => {
    const entry = vault.accounts[slot];
    if (!entry) return null;
    const prof = phoneProfiles.get(entry.uid);
    return {
      uid: entry.uid,
      phoneNumber: entry.phoneNumber,
      name: prof?.name || (slot === 'host' ? 'Publisher' : 'Seeker'),
      slot,
      city: prof?.city || 'Bangalore',
    };
  };
  return {
    seeker: toSummary('seeker'),
    host: toSummary('host'),
  };
}

function verifyCsrfForCookieMutation(req: Request): boolean {
  // Either Bearer auth is used (immune to CSRF) or X-Requested-With / same-origin Origin matches Host
  if (req.headers.authorization?.startsWith('Bearer ')) return true;
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  if (origin && host) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  return false;
}

// Google public X.509 certificates cache for Firebase ID token verification (zero IAM needed)
let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (Date.now() < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
  );
  if (!resp.ok) {
    throw new Error('Failed to fetch Firebase auth certificates');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = (await resp.json()) as Record<string, string>;
  certsExpiresAt = Date.now() + maxAgeSec * 1000;
  return cachedCerts;
}

function base64UrlDecode(str: string): Buffer {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const normalized = str.replace(/-/g, '+').replace(/_/g, '/') + pad;
  return Buffer.from(normalized, 'base64');
}

interface VerifiedAuthUser {
  uid: string;
  email?: string;
  phoneNumber?: string;
}

async function verifyRequestAuth(authHeader: string | undefined): Promise<VerifiedAuthUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();

  if (token.startsWith('fm1.')) {
    return verifyPhoneSessionToken(token);
  }

  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const header = JSON.parse(base64UrlDecode(parts[0]).toString('utf-8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(base64UrlDecode(parts[1]).toString('utf-8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      phone_number?: string;
    };

    if (header.alg !== 'RS256' || !header.kid) return null;
    if (!payload.sub || typeof payload.sub !== 'string') return null;

    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp <= nowSec) return null;
    if (!payload.iat || payload.iat > nowSec + 300) return null;

    if (FIREBASE_PROJECT_ID) {
      if (payload.aud !== FIREBASE_PROJECT_ID) return null;
      if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    }

    const certs = await getFirebasePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const signature = base64UrlDecode(parts[2]);
    const valid = verifier.verify(cert, signature);
    if (!valid) return null;

    return {
      uid: payload.sub,
      email: payload.email,
      phoneNumber: payload.phone_number,
    };
  } catch {
    return null;
  }
}

function getEffectiveHostUid(interest: InterestRequest): string {
  // Static catalog demo rooms are managed by the Publisher demo account so the full 2-sided flow works on every room
  return interest.isDemo ? DEMO_PUBLISHER_UID : interest.hostUid;
}

function isInterestParticipant(uid: string, interest: InterestRequest): boolean {
  if (interest.seekerUid === uid) return true;
  if (interest.hostUid === uid) return true;
  if (interest.isDemo && uid === DEMO_PUBLISHER_UID) return true;
  return false;
}

function isInterestHostController(uid: string, interest: InterestRequest): boolean {
  if (interest.hostUid === uid) return true;
  if (interest.isDemo && uid === DEMO_PUBLISHER_UID) return true;
  return false;
}

async function generateGeminiExplanations(
  seekerProfile: PublicProfile,
  requirements: SeekerRequirements,
  topThree: Array<Omit<MatchResult, 'explanation'>>,
): Promise<Map<string, MatchExplanation>> {
  const resultMap = new Map<string, MatchExplanation>();
  if (topThree.length === 0) return resultMap;

  const payload = {
    seeker: {
      age: seekerProfile.age,
      gender: seekerProfile.gender,
      occupationType: seekerProfile.occupationType,
      companyOrCollege: seekerProfile.companyOrCollege,
      diet: seekerProfile.diet,
      smoking: seekerProfile.smoking,
      drinking: seekerProfile.drinking,
      sleepSchedule: seekerProfile.sleepSchedule,
      cleanliness: seekerProfile.cleanliness,
      guestsFrequency: seekerProfile.guestsFrequency,
      pets: seekerProfile.pets,
      wfhFrequency: seekerProfile.wfhFrequency,
      noiseTolerance: seekerProfile.noiseTolerance,
      requirements: {
        city: requirements.city,
        preferredLocalities: requirements.preferredLocalities,
        budgetMin: requirements.budgetMin,
        budgetMax: requirements.budgetMax,
        moveInStart: requirements.moveInStart,
        moveInEnd: requirements.moveInEnd,
        roomTypeNeeded: requirements.roomTypeNeeded,
        lifestyle: requirements.lifestyle,
      },
    },
    matches: topThree.map((m) => ({
      listingId: m.listingId,
      score: m.score,
      breakdown: m.breakdown,
      listing: {
        title: m.listing.title,
        locality: m.listing.locality,
        monthlyRent: m.listing.monthlyRent,
        securityDeposit: m.listing.securityDeposit,
        roomType: m.listing.roomType,
        flatType: m.listing.flatType,
        furnishing: m.listing.furnishing,
        availableFrom: m.listing.availableFrom,
        currentFlatmatesCount: m.listing.currentFlatmatesCount,
        flatmatesVibe: m.listing.flatmatesVibe,
        houseRules: m.listing.houseRules,
      },
      host: {
        firstName: m.hostProfile.name.split(' ')[0],
        age: m.hostProfile.age,
        occupationType: m.hostProfile.occupationType,
        companyOrCollege: m.hostProfile.companyOrCollege,
        diet: m.hostProfile.diet,
        smoking: m.hostProfile.smoking,
        drinking: m.hostProfile.drinking,
        sleepSchedule: m.hostProfile.sleepSchedule,
        cleanliness: m.hostProfile.cleanliness,
        guestsFrequency: m.hostProfile.guestsFrequency,
        pets: m.hostProfile.pets,
        wfhFrequency: m.hostProfile.wfhFrequency,
        noiseTolerance: m.hostProfile.noiseTolerance,
      },
    })),
  };

  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured');
  }

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Analyze this flatmate seeker and their top ${topThree.length} pre-scored flat listings in India. Return strict JSON with an item for every listingId.\n\nDATA:\n${JSON.stringify(payload)}`,
    config: {
      systemInstruction:
        'You are roomie!, a pragmatic flatmate compatibility advisor for Indian cities. For each listingId provided, write: (1) "whyYouMatch": 2 to 3 crisp, specific sentences explaining why the seeker and host/flatmates fit well, referencing concrete lifestyle, locality, routine, or budget overlaps; (2) "frictionPoint": 1 honest, constructive sentence naming one realistic potential friction point or detail to clarify before moving in. Never invent amenities or facts not in the input. Keep tone warm, grounded, and direct.',
      responseMimeType: 'application/json',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          explanations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                listingId: { type: Type.STRING },
                whyYouMatch: { type: Type.STRING },
                frictionPoint: { type: Type.STRING },
              },
              required: ['listingId', 'whyYouMatch', 'frictionPoint'],
            },
          },
        },
        required: ['explanations'],
      },
    },
  });

  const text = (response.text ?? '').trim();
  const parsed = JSON.parse(text) as {
    explanations?: Array<{ listingId: string; whyYouMatch: string; frictionPoint: string }>;
  };

  if (Array.isArray(parsed.explanations)) {
    for (const item of parsed.explanations) {
      if (item.listingId && item.whyYouMatch && item.frictionPoint) {
        resultMap.set(item.listingId, {
          whyYouMatch: item.whyYouMatch.slice(0, 600),
          frictionPoint: item.frictionPoint.slice(0, 320),
          source: 'gemini',
        });
      }
    }
  }

  return resultMap;
}

const PERSONAL_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'yahoo.com',
  'yahoo.in',
  'hotmail.com',
  'outlook.com',
  'live.com',
  'icloud.com',
  'rediffmail.com',
  'protonmail.com',
  'proton.me',
]);

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Publicly browseable active publisher listings (so guests & seekers immediately see Publisher Ananya's rooms)
  app.get('/api/public-catalog/published', (_req, res) => {
    const listings = Array.from(phoneListings.values()).filter((l) => l.status === 'active');
    const profiles: Record<string, PublicProfile> = {};
    for (const lst of listings) {
      const pub = phonePublicProfiles.get(lst.hostUid);
      if (pub) profiles[lst.hostUid] = pub;
    }
    return res.json({ listings, profiles });
  });

  // ==================== AUTH & REMEMBERED DUAL-ACCOUNT SESSIONS ====================
  app.get('/api/auth/session', (req, res) => {
    const vault = readAuthVaultCookie(req);
    const activeSlot = vault.activeSlot;
    const activeEntry = activeSlot ? vault.accounts[activeSlot] : null;
    return res.json({
      activeSession:
        activeEntry && activeSlot
          ? {
              uid: activeEntry.uid,
              phoneNumber: activeEntry.phoneNumber,
              token: activeEntry.token,
              slot: activeSlot,
            }
          : null,
      remembered: buildRememberedSummary(vault),
    });
  });

  app.post('/api/auth/demo-login', (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
    const role: AccountSlot = req.body?.role === 'host' ? 'host' : 'seeker';
    const preset = DEMO_ACCOUNT_PRESETS[role];
    const token = signPhoneSessionToken(preset.uid, preset.phoneNumber);

    const vault = readAuthVaultCookie(req);
    vault.accounts[role] = {
      uid: preset.uid,
      phoneNumber: preset.phoneNumber,
      token,
    };
    vault.activeSlot = role;
    writeAuthVaultCookie(req, res, vault);

    return res.json({
      verified: true,
      uid: preset.uid,
      phoneNumber: preset.phoneNumber,
      token,
      slot: role,
      remembered: buildRememberedSummary(vault),
    });
  });

  app.post('/api/auth/switch-account', (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
    const slot: AccountSlot = req.body?.slot === 'host' ? 'host' : 'seeker';
    const useDemoIfMissing = Boolean(req.body?.useDemoIfMissing);

    const vault = readAuthVaultCookie(req);
    let entry = vault.accounts[slot];

    if (!entry) {
      if (!useDemoIfMissing) {
        return res.json({ requiresLogin: true, remembered: buildRememberedSummary(vault) });
      }
      const preset = DEMO_ACCOUNT_PRESETS[slot];
      entry = {
        uid: preset.uid,
        phoneNumber: preset.phoneNumber,
        token: signPhoneSessionToken(preset.uid, preset.phoneNumber),
      };
      vault.accounts[slot] = entry;
    }

    vault.activeSlot = slot;
    writeAuthVaultCookie(req, res, vault);

    return res.json({
      uid: entry.uid,
      phoneNumber: entry.phoneNumber,
      token: entry.token,
      slot,
      remembered: buildRememberedSummary(vault),
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
    const scope = req.body?.scope === 'all' ? 'all' : 'current';
    const vault = readAuthVaultCookie(req);
    if (scope === 'all') {
      vault.accounts = {};
      vault.activeSlot = null;
    } else if (vault.activeSlot) {
      delete vault.accounts[vault.activeSlot];
      vault.activeSlot = null;
    }
    writeAuthVaultCookie(req, res, vault);
    return res.json({ ok: true, remembered: buildRememberedSummary(vault) });
  });

  // ==================== PHONE OTP LOGIN (ACCEPTING ANY NUMBER & DUMMY OTP) ====================
  app.post('/api/auth/phone/send-otp', (req, res) => {
    const raw = typeof req.body?.phone === 'string' ? req.body.phone.replace(/\D/g, '') : '';
    const digits = raw.length > 10 && raw.startsWith('91') ? raw.slice(2) : raw;
    if (digits.length < 6 || digits.length > 12) {
      return res.status(400).json({ error: 'Enter a valid mobile number (e.g. 9800002222).' });
    }
    return res.json({
      sent: true,
      normalizedPhone: `+91 ${digits}`,
      demoOtp: '123456',
    });
  });

  app.post('/api/auth/phone/verify-otp', (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
    const raw = typeof req.body?.phone === 'string' ? req.body.phone.replace(/\D/g, '') : '';
    const digits = raw.length > 10 && raw.startsWith('91') ? raw.slice(2) : raw;
    const otp = typeof req.body?.otp === 'string' ? req.body.otp.replace(/\D/g, '') : '';
    const requestedSlot: AccountSlot = req.body?.accountSlot === 'host' ? 'host' : 'seeker';

    if (digits.length < 6 || digits.length > 12) {
      return res.status(400).json({ error: 'Enter a valid mobile number.' });
    }
    if (otp.length !== 6) {
      return res.status(400).json({ error: 'Enter any 6-digit OTP (for example, 123456).' });
    }

    const uid = `phone_91${digits}`;
    const phoneNumber = `+91 ${digits}`;
    const existingProf = phoneProfiles.get(uid);
    const slot: AccountSlot =
      uid === DEMO_PUBLISHER_UID
        ? 'host'
        : uid === DEMO_SEEKER_UID
          ? 'seeker'
          : existingProf?.activeRole || requestedSlot;

    const token = signPhoneSessionToken(uid, phoneNumber);
    const vault = readAuthVaultCookie(req);
    vault.accounts[slot] = { uid, phoneNumber, token };
    vault.activeSlot = slot;
    writeAuthVaultCookie(req, res, vault);

    return res.json({
      verified: true,
      uid,
      phoneNumber,
      token,
      slot,
      remembered: buildRememberedSummary(vault),
    });
  });

  // ==================== SESSION STORE ROUTES ====================
  app.get('/api/session-store/profile', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
    return res.json({ profile: phoneProfiles.get(authUser.uid) || null });
  });

  // Public profile lookup for inspecting a seeker's or host's profile (no PII leaked)
  app.get('/api/session-store/profile/:targetUid', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
    const targetUid = String(req.params.targetUid || '').trim();
    const pub = phonePublicProfiles.get(targetUid) || DEMO_PROFILES[targetUid] || null;
    return res.json({ profile: pub });
  });

  app.post('/api/session-store/profile', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
    const body = req.body as Partial<UserPrivateProfile>;
    if (!body?.name || typeof body.name !== 'string' || body.name.trim().length < 2) {
      return res.status(400).json({ error: 'Invalid profile name.' });
    }
    const now = new Date().toISOString();
    const existing = phoneProfiles.get(authUser.uid);
    const full: UserPrivateProfile = {
      uid: authUser.uid,
      name: body.name.trim().slice(0, 80),
      age: Math.min(75, Math.max(18, Math.round(Number(body.age) || 25))),
      gender: body.gender || 'male',
      city: CITIES.includes(body.city as (typeof CITIES)[number]) ? body.city! : 'Bangalore',
      occupationType: body.occupationType || 'working_professional',
      companyOrCollege: String(body.companyOrCollege || '').trim().slice(0, 120),
      bio: String(body.bio || '').trim().slice(0, 500),
      diet: body.diet || 'veg',
      smoking: body.smoking || 'no',
      drinking: body.drinking || 'occasionally',
      sleepSchedule: body.sleepSchedule || 'flexible',
      cleanliness: Math.min(5, Math.max(1, Math.round(Number(body.cleanliness) || 4))),
      guestsFrequency: body.guestsFrequency || 'rarely',
      pets: body.pets || 'okay_with',
      wfhFrequency: body.wfhFrequency || 'hybrid',
      noiseTolerance: Math.min(5, Math.max(1, Math.round(Number(body.noiseTolerance) || 3))),
      languages: Array.isArray(body.languages) && body.languages.length > 0 ? body.languages.slice(0, 10) : ['English'],
      phone: String(body.phone || authUser.phoneNumber || '+91 9800002222').trim().slice(0, 20),
      whatsapp: String(body.whatsapp || body.phone || authUser.phoneNumber || '').trim().slice(0, 20),
      workEmail: String(body.workEmail || '').trim().toLowerCase().slice(0, 160),
      phoneVerified: true,
      emailVerified: Boolean(body.emailVerified),
      idVerified: Boolean(existing?.idVerified),
      activeRole: body.activeRole === 'host' ? 'host' : 'seeker',
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    phoneProfiles.set(authUser.uid, full);
    const { phone: _p, whatsapp: _w, workEmail: _e, activeRole: _r, ...pub } = full;
    phonePublicProfiles.set(authUser.uid, pub);
    return res.json({ ok: true, profile: full });
  });

  app.patch('/api/session-store/role', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
    const role: UserRole = req.body?.activeRole === 'host' ? 'host' : 'seeker';
    const existing = phoneProfiles.get(authUser.uid);
    if (existing) {
      existing.activeRole = role;
      existing.updatedAt = new Date().toISOString();
    }
    return res.json({ ok: true });
  });

  app.patch('/api/session-store/email-verified', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
    const workEmail = String(req.body?.workEmail || '').trim().toLowerCase().slice(0, 160);
    const existing = phoneProfiles.get(authUser.uid);
    if (existing) {
      existing.workEmail = workEmail;
      existing.emailVerified = true;
      existing.updatedAt = new Date().toISOString();
    }
    const pub = phonePublicProfiles.get(authUser.uid);
    if (pub) {
      pub.emailVerified = true;
      pub.updatedAt = new Date().toISOString();
    }
    return res.json({ ok: true });
  });

  app.get('/api/session-store/listings', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
    const scope = String(req.query.scope || 'active');
    const city = typeof req.query.city === 'string' ? req.query.city : '';
    const all = Array.from(phoneListings.values());
    const filtered = all.filter((l) => {
      if (scope === 'mine') return l.hostUid === authUser.uid;
      if (l.status !== 'active') return false;
      if (city && l.city !== city) return false;
      return true;
    });
    return res.json({ listings: filtered });
  });

  app.post('/api/session-store/listings', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
    const { listingId, input } = req.body as {
      listingId?: string | null;
      input?: Omit<Listing, 'id' | 'hostUid' | 'createdAt' | 'updatedAt' | 'isDemo'>;
    };
    if (!input || !input.title || !CITIES.includes(input.city)) {
      return res.status(400).json({ error: 'Invalid listing payload.' });
    }
    const id =
      listingId && phoneListings.has(listingId)
        ? listingId
        : `lst_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const existing = phoneListings.get(id);
    if (existing && existing.hostUid !== authUser.uid) {
      return res.status(403).json({ error: 'Not allowed to edit this listing.' });
    }

    const now = new Date().toISOString();
    const record: Listing = {
      ...input,
      id,
      hostUid: authUser.uid,
      title: input.title.trim().slice(0, 120),
      locality: input.locality.trim().slice(0, 80),
      monthlyRent: Math.max(2000, Math.min(250000, Math.round(Number(input.monthlyRent)))),
      securityDeposit: Math.max(0, Math.min(1000000, Math.round(Number(input.securityDeposit)))),
      photoUrls: Array.isArray(input.photoUrls) ? input.photoUrls.slice(0, 6) : [],
      amenities: Array.isArray(input.amenities) ? input.amenities.slice(0, 15) : [],
      isBoosted: false,
      isDemo: false,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    phoneListings.set(id, record);
    return res.json({ id, listing: record });
  });

  app.patch('/api/session-store/listings/:id/status', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
    const listing = phoneListings.get(req.params.id);
    if (!listing) return res.status(404).json({ error: 'Listing not found.' });
    if (listing.hostUid !== authUser.uid) return res.status(403).json({ error: 'Forbidden' });
    const status = req.body?.status as ListingStatus;
    if (!['active', 'paused', 'filled'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status.' });
    }
    listing.status = status;
    listing.updatedAt = new Date().toISOString();
    return res.json({ ok: true });
  });

  app.delete('/api/session-store/listings/:id', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
    const listing = phoneListings.get(req.params.id);
    if (!listing) return res.status(404).json({ error: 'Listing not found.' });
    if (listing.hostUid !== authUser.uid) return res.status(403).json({ error: 'Forbidden' });
    phoneListings.delete(req.params.id);
    return res.json({ ok: true });
  });

  app.get('/api/session-store/public-profiles', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
    const profiles: Record<string, PublicProfile> = {};
    for (const [uid, pub] of phonePublicProfiles.entries()) {
      profiles[uid] = pub;
    }
    return res.json({ profiles });
  });

  app.post('/api/session-store/upload-photo', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
    const base64 = typeof req.body?.base64 === 'string' ? req.body.base64 : '';
    if (!base64 || base64.length > 3 * 1024 * 1024) {
      return res.status(400).json({ error: 'Photo is empty or exceeds size limit.' });
    }
    const buffer = Buffer.from(base64, 'base64');
    if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
      return res.status(400).json({ error: 'Invalid JPEG photo payload.' });
    }
    const imgId = `img_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.jpg`;
    uploadedImages.set(imgId, { buffer, contentType: 'image/jpeg' });
    return res.json({ url: `/api/uploads/${imgId}` });
  });

  app.get('/api/uploads/:imgId', (req, res) => {
    const item = uploadedImages.get(req.params.imgId);
    if (!item) return res.status(404).end();
    res.setHeader('Content-Type', item.contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(item.buffer);
  });

  app.get('/api/session-store/searches', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
    return res.json({ searches: phoneSearches.get(authUser.uid) || [] });
  });

  app.post('/api/session-store/searches', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
    const { cacheKey, requirements, results } = req.body as {
      cacheKey: string;
      requirements: SeekerRequirements;
      results: SavedSearch['results'];
    };
    const searchId = `srch_${authUser.uid.slice(0, 8)}_${String(cacheKey || '').slice(0, 16)}`;
    const record: SavedSearch = {
      id: searchId,
      seekerUid: authUser.uid,
      cacheKey: String(cacheKey || ''),
      requirements,
      results: Array.isArray(results) ? results.slice(0, 3) : [],
      createdAt: new Date().toISOString(),
    };
    const prev = (phoneSearches.get(authUser.uid) || []).filter((s) => s.id !== searchId);
    phoneSearches.set(authUser.uid, [record, ...prev].slice(0, 10));
    return res.json({ id: searchId });
  });

  app.get('/api/session-store/rate-limit', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
    const dateKey = getUtcDateKey();
    return res.json({ count: phoneRateLimits.get(`${authUser.uid}:${dateKey}`) || 0 });
  });

  // ==================== INTEREST REQUESTS + APPROVAL + REAL-TIME NOTIFICATIONS ====================
  app.get('/api/session-store/interests', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
    const box = req.query.box === 'received' ? 'received' : 'sent';
    const items = Array.from(phoneInterests.values())
      .filter((i) => {
        if (box === 'received') {
          return isInterestHostController(authUser.uid, i);
        }
        return i.seekerUid === authUser.uid;
      })
      .map((i) => ({
        ...i,
        seekerProfileSnapshot:
          i.seekerProfileSnapshot || phonePublicProfiles.get(i.seekerUid) || DEMO_PROFILES[i.seekerUid],
      }))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    return res.json({ interests: items });
  });

  app.post('/api/session-store/interests', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
    const { seeker, listing, hostProfile, message } = req.body as {
      seeker: UserPrivateProfile;
      listing: Listing;
      hostProfile: PublicProfile;
      message: string;
    };
    if (!listing?.id || !message || message.trim().length < 5) {
      return res.status(400).json({ error: 'Please include a short intro message.' });
    }
    if (listing.hostUid === authUser.uid) {
      return res.status(400).json({ error: 'You cannot send a room request to your own listing.' });
    }

    const dateKey = getUtcDateKey();
    const interestId = `${authUser.uid}_${listing.id}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
    if (phoneInterests.has(interestId)) {
      return res.status(400).json({ error: 'You have already sent a room request for this listing.' });
    }
    const rateKey = `${authUser.uid}:${dateKey}`;
    const currentCount = phoneRateLimits.get(rateKey) || 0;
    if (currentCount >= 10) {
      return res.status(429).json({ error: 'Daily limit reached: you can send up to 10 requests per day.' });
    }

    const storedSeekerPub = phonePublicProfiles.get(authUser.uid);
    const seekerSnapshot: PublicProfile | undefined = storedSeekerPub
      ? storedSeekerPub
      : seeker
        ? {
            uid: authUser.uid,
            name: String(seeker.name || 'Seeker').slice(0, 80),
            age: Number(seeker.age) || 25,
            gender: seeker.gender || 'male',
            city: seeker.city || listing.city,
            occupationType: seeker.occupationType || 'working_professional',
            companyOrCollege: String(seeker.companyOrCollege || '').slice(0, 120),
            bio: String(seeker.bio || '').slice(0, 500),
            diet: seeker.diet || 'veg',
            smoking: seeker.smoking || 'no',
            drinking: seeker.drinking || 'occasionally',
            sleepSchedule: seeker.sleepSchedule || 'flexible',
            cleanliness: Number(seeker.cleanliness) || 4,
            guestsFrequency: seeker.guestsFrequency || 'rarely',
            pets: seeker.pets || 'okay_with',
            wfhFrequency: seeker.wfhFrequency || 'hybrid',
            noiseTolerance: Number(seeker.noiseTolerance) || 3,
            languages: Array.isArray(seeker.languages) ? seeker.languages.slice(0, 10) : ['English'],
            phoneVerified: Boolean(seeker.phoneVerified),
            emailVerified: Boolean(seeker.emailVerified),
            idVerified: Boolean(seeker.idVerified),
          }
        : undefined;

    if (seekerSnapshot && !phonePublicProfiles.has(authUser.uid)) {
      phonePublicProfiles.set(authUser.uid, seekerSnapshot);
    }

    const now = new Date().toISOString();
    const record: InterestRequest = {
      id: interestId,
      seekerUid: authUser.uid,
      hostUid: listing.hostUid,
      listingId: listing.id,
      listingTitle: listing.title.slice(0, 120),
      listingCity: listing.city,
      listingLocality: listing.locality.slice(0, 80),
      listingRent: Math.round(listing.monthlyRent),
      seekerName: (seekerSnapshot?.name || seeker?.name || 'Seeker').slice(0, 80),
      hostName: (hostProfile?.name || 'Publisher').slice(0, 80),
      seekerProfileSnapshot: seekerSnapshot,
      status: 'pending',
      message: message.trim().slice(0, 500),
      dateKey,
      isDemo: Boolean(listing.isDemo),
      createdAt: now,
      updatedAt: now,
    };
    phoneInterests.set(interestId, record);
    phonePrivateContacts.set(interestId, {
      [authUser.uid]: {
        uid: authUser.uid,
        phone: (seeker?.phone || authUser.phoneNumber || '').slice(0, 20),
        whatsapp: (seeker?.whatsapp || seeker?.phone || authUser.phoneNumber || '').slice(0, 20),
      },
    });
    phoneRateLimits.set(rateKey, currentCount + 1);

    // Notify the Publisher in real time so they can inspect the Seeker's profile and approve
    const targetPublisherUid = getEffectiveHostUid(record);
    pushRealtimeEvent(targetPublisherUid, { type: 'interest:received', payload: record });
    createAndPushNotification(targetPublisherUid, {
      type: 'request_received',
      title: `New room request from ${record.seekerName}`,
      body: `Review ${record.seekerName}'s profile for "${record.listingTitle}" and approve to start chatting.`,
      interestId: record.id,
      listingId: record.listingId,
      actorName: record.seekerName,
    });

    return res.json({ id: interestId, interest: record });
  });

  app.patch('/api/session-store/interests/:id', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
    const interest = phoneInterests.get(req.params.id);
    if (!interest) return res.status(404).json({ error: 'Request not found.' });
    if (interest.status !== 'pending') {
      return res.status(400).json({ error: 'This request has already been decided.' });
    }
    const decision = req.body?.decision === 'accepted' ? 'accepted' : 'declined';
    if (!isInterestHostController(authUser.uid, interest)) {
      return res.status(403).json({
        error: 'Only the property publisher can review and approve this request.',
      });
    }

    interest.status = decision;
    interest.updatedAt = new Date().toISOString();

    if (decision === 'accepted') {
      const hostProf = phoneProfiles.get(authUser.uid);
      const map = phonePrivateContacts.get(interest.id) || {};
      const hostPhone = hostProf?.phone || authUser.phoneNumber || DEMO_ACCOUNT_PRESETS.host.phoneNumber;
      const hostWhatsapp = hostProf?.whatsapp || hostPhone;
      map[interest.hostUid] = {
        uid: interest.hostUid,
        phone: hostPhone,
        whatsapp: hostWhatsapp,
      };
      map[authUser.uid] = {
        uid: authUser.uid,
        phone: hostPhone,
        whatsapp: hostWhatsapp,
      };
      phonePrivateContacts.set(interest.id, map);

      // Push real-time approval notification to Seeker so they can start chatting immediately!
      const approverName = hostProf?.name || interest.hostName;
      pushRealtimeEvent(interest.seekerUid, { type: 'interest:updated', payload: interest });
      pushRealtimeEvent(authUser.uid, { type: 'interest:updated', payload: interest });
      createAndPushNotification(interest.seekerUid, {
        type: 'request_approved',
        title: `${approverName} approved your room request!`,
        body: `You're approved for "${interest.listingTitle}". Contact details are unlocked and you can start chatting right now.`,
        interestId: interest.id,
        listingId: interest.listingId,
        actorName: approverName,
      });
    } else {
      const hostProf = phoneProfiles.get(authUser.uid);
      const declinerName = hostProf?.name || interest.hostName;
      pushRealtimeEvent(interest.seekerUid, { type: 'interest:updated', payload: interest });
      pushRealtimeEvent(authUser.uid, { type: 'interest:updated', payload: interest });
      createAndPushNotification(interest.seekerUid, {
        type: 'request_declined',
        title: `Update on your request for ${interest.listingLocality}`,
        body: `${declinerName} declined your request for "${interest.listingTitle}". Explore other compatible matches.`,
        interestId: interest.id,
        listingId: interest.listingId,
        actorName: declinerName,
      });
    }

    return res.json({ ok: true, interest });
  });

  app.get('/api/session-store/interests/:id/contact/:targetUid', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
    const interest = phoneInterests.get(req.params.id);
    if (!interest) return res.status(404).json({ error: 'Not found.' });
    if (!isInterestParticipant(authUser.uid, interest)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    if (interest.status !== 'accepted' && req.params.targetUid !== authUser.uid) {
      return res.status(403).json({ error: 'Contact details stay hidden until approved.' });
    }
    const map = phonePrivateContacts.get(interest.id) || {};
    const direct = map[req.params.targetUid];
    if (direct) return res.json({ contact: direct });
    if (req.params.targetUid === interest.hostUid && interest.isDemo) {
      const demoListing = DEMO_LISTINGS.find((l) => l.id === interest.listingId);
      if (demoListing?.demoContactPhone) {
        return res.json({
          contact: {
            uid: interest.hostUid,
            phone: demoListing.demoContactPhone,
            whatsapp: demoListing.demoContactWhatsapp || demoListing.demoContactPhone,
          },
        });
      }
    }
    return res.json({ contact: null });
  });

  // ==================== REAL-TIME CHAT & NOTIFICATIONS API ====================
  app.get('/api/notifications', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
    const list = notificationsByUser.get(authUser.uid) || [];
    const unreadCount = list.filter((n) => !n.read).length;
    return res.json({ notifications: list, unreadCount });
  });

  app.post('/api/notifications/mark-read', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
    const list = notificationsByUser.get(authUser.uid) || [];
    const notifId = typeof req.body?.notificationId === 'string' ? req.body.notificationId : null;
    const markAll = Boolean(req.body?.all);
    for (const item of list) {
      if (markAll || (notifId && item.id === notifId)) {
        item.read = true;
      }
    }
    return res.json({ ok: true, unreadCount: list.filter((n) => !n.read).length });
  });

  app.get('/api/chat/:interestId/messages', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
    const interest = phoneInterests.get(req.params.interestId);
    if (!interest) return res.status(404).json({ error: 'Conversation not found.' });
    if (!isInterestParticipant(authUser.uid, interest)) {
      return res.status(403).json({ error: 'You are not part of this conversation.' });
    }
    if (interest.status !== 'accepted') {
      return res.status(403).json({
        error: 'Chat unlocks once the publisher approves the room request.',
      });
    }
    const messages = chatMessagesByInterest.get(interest.id) || [];
    return res.json({ messages, interest });
  });

  app.post('/api/chat/:interestId/messages', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
    const interest = phoneInterests.get(req.params.interestId);
    if (!interest) return res.status(404).json({ error: 'Conversation not found.' });
    if (!isInterestParticipant(authUser.uid, interest)) {
      return res.status(403).json({ error: 'You are not part of this conversation.' });
    }
    if (interest.status !== 'accepted') {
      return res.status(403).json({
        error: 'Chat unlocks once the publisher approves the room request.',
      });
    }

    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!rawText || rawText.length > 1000) {
      return res.status(400).json({ error: 'Message must be between 1 and 1000 characters.' });
    }

    const senderProf = phoneProfiles.get(authUser.uid);
    const senderName =
      senderProf?.name ||
      (authUser.uid === interest.seekerUid ? interest.seekerName : interest.hostName);

    const msg: ChatMessage = {
      id: `msg_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      interestId: interest.id,
      senderUid: authUser.uid,
      senderName,
      text: rawText,
      createdAt: new Date().toISOString(),
    };

    const existing = chatMessagesByInterest.get(interest.id) || [];
    chatMessagesByInterest.set(interest.id, [...existing, msg].slice(-200));

    const hostRecipientUid = getEffectiveHostUid(interest);
    const otherUid = authUser.uid === interest.seekerUid ? hostRecipientUid : interest.seekerUid;

    // Broadcast live message via WebSocket to both participants
    pushRealtimeEvent(interest.seekerUid, { type: 'chat:message', payload: msg });
    if (hostRecipientUid !== interest.seekerUid) {
      pushRealtimeEvent(hostRecipientUid, { type: 'chat:message', payload: msg });
    }

    // Send real-time notification to the other participant
    createAndPushNotification(otherUid, {
      type: 'new_message',
      title: `New message from ${senderName}`,
      body: rawText.length > 90 ? `${rawText.slice(0, 90)}...` : rawText,
      interestId: interest.id,
      listingId: interest.listingId,
      actorName: senderName,
    });

    return res.json({ message: msg });
  });

  // ==================== BLOCKS & REPORTS ====================
  app.get('/api/session-store/blocks', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
    return res.json({ blocks: phoneBlocks.get(authUser.uid) || [] });
  });

  app.post('/api/session-store/blocks', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
    const blockedUid = String(req.body?.blockedUid || '').trim().slice(0, 128);
    const blockedName = String(req.body?.blockedName || 'User').trim().slice(0, 80);
    if (!blockedUid || blockedUid === authUser.uid) {
      return res.status(400).json({ error: 'Invalid user to block.' });
    }
    const prev = (phoneBlocks.get(authUser.uid) || []).filter((b) => b.blockedUid !== blockedUid);
    phoneBlocks.set(authUser.uid, [
      { blockerUid: authUser.uid, blockedUid, blockedName, createdAt: new Date().toISOString() },
      ...prev,
    ]);
    return res.json({ ok: true });
  });

  app.delete('/api/session-store/blocks/:blockedUid', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
    const prev = (phoneBlocks.get(authUser.uid) || []).filter(
      (b) => b.blockedUid !== req.params.blockedUid,
    );
    phoneBlocks.set(authUser.uid, prev);
    return res.json({ ok: true });
  });

  app.post('/api/session-store/reports', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });
    const targetType = req.body?.targetType === 'user' ? 'user' : 'listing';
    const targetId = String(req.body?.targetId || '').trim().slice(0, 128);
    const reason = String(req.body?.reason || '').trim().slice(0, 500);
    if (!targetId || reason.length < 5) {
      return res.status(400).json({ error: 'Provide a valid reason.' });
    }
    phoneReports.push({
      id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      reporterUid: authUser.uid,
      targetType,
      targetId,
      reason,
      createdAt: new Date().toISOString(),
    });
    return res.json({ ok: true });
  });

  /**
   * POST /api/getTopMatches
   */
  app.post('/api/getTopMatches', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) {
      return res.status(401).json({ error: 'Please sign in to run flatmate matching.' });
    }

    const body = req.body as {
      seekerProfile?: PublicProfile;
      requirements?: SeekerRequirements;
      liveListings?: Listing[];
      liveProfiles?: Record<string, PublicProfile>;
      blockedUids?: string[];
      bypassCache?: boolean;
    };

    if (!body?.seekerProfile || !body?.requirements) {
      return res.status(400).json({ error: 'Missing seeker profile or requirements.' });
    }

    const { seekerProfile, requirements } = body;

    if (!CITIES.includes(requirements.city)) {
      return res.status(400).json({ error: 'Invalid city selected.' });
    }
    if (
      typeof requirements.budgetMin !== 'number' ||
      typeof requirements.budgetMax !== 'number' ||
      requirements.budgetMin < 2000 ||
      requirements.budgetMax > 250000 ||
      requirements.budgetMin > requirements.budgetMax
    ) {
      return res.status(400).json({ error: 'Invalid budget range.' });
    }

    const safeSeekerProfile: PublicProfile = {
      ...seekerProfile,
      uid: authUser.uid,
    };

    const blockedSet = new Set<string>(
      Array.isArray(body.blockedUids) ? body.blockedUids.filter((id) => typeof id === 'string').slice(0, 200) : [],
    );

    const liveListings = Array.isArray(body.liveListings) ? body.liveListings.slice(0, 150) : [];
    const liveProfiles = body.liveProfiles && typeof body.liveProfiles === 'object' ? body.liveProfiles : {};

    const candidateMap = new Map<string, CandidateListing>();
    for (const demo of DEMO_LISTINGS) {
      const hostProfile = DEMO_PROFILES[demo.hostUid];
      if (hostProfile) {
        candidateMap.set(demo.id, { listing: demo, hostProfile });
      }
    }
    for (const listing of phoneListings.values()) {
      const hostProfile = phonePublicProfiles.get(listing.hostUid);
      if (hostProfile) {
        candidateMap.set(listing.id, { listing, hostProfile });
      }
    }
    for (const listing of liveListings) {
      if (!listing?.id || !listing?.hostUid) continue;
      const hostProfile =
        liveProfiles[listing.hostUid] ||
        phonePublicProfiles.get(listing.hostUid) ||
        DEMO_PROFILES[listing.hostUid];
      if (hostProfile) {
        candidateMap.set(listing.id, { listing, hostProfile });
      }
    }

    const allCandidates = Array.from(candidateMap.values());

    const cacheKey = crypto
      .createHash('sha256')
      .update(
        JSON.stringify({
          uid: authUser.uid,
          city: requirements.city,
          requirements,
          seekerDiet: safeSeekerProfile.diet,
          seekerGender: safeSeekerProfile.gender,
          seekerAge: safeSeekerProfile.age,
          seekerOcc: safeSeekerProfile.occupationType,
          blocked: Array.from(blockedSet).sort(),
          candidateIds: allCandidates.map((c) => `${c.listing.id}:${c.listing.monthlyRent}:${c.listing.status}`).sort(),
        }),
      )
      .digest('hex')
      .slice(0, 24);

    if (!body.bypassCache) {
      const cached = matchCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return res.json({
          cacheKey,
          cached: true,
          totalEvaluated: cached.totalEvaluated,
          totalPassedHardFilters: cached.totalPassedHardFilters,
          matches: cached.results,
        });
      }
    }

    const rankedAll = rankTopCandidates(safeSeekerProfile, requirements, allCandidates, blockedSet);

    let geminiMap = new Map<string, MatchExplanation>();
    let aiWarning: string | null = null;
    if (rankedAll.length > 0) {
      try {
        geminiMap = await generateGeminiExplanations(safeSeekerProfile, requirements, rankedAll);
      } catch (err) {
        console.error('Gemini match explanation error (falling back to template):', err);
        aiWarning = 'AI explanation temporarily unavailable; showing structured compatibility summary.';
      }
    }

    const finalMatches: MatchResult[] = rankedAll.map((item) => {
      const aiExp = geminiMap.get(item.listingId);
      const explanation =
        aiExp ||
        buildFallbackExplanation(
          safeSeekerProfile,
          requirements,
          { listing: item.listing, hostProfile: item.hostProfile },
          item.breakdown,
        );
      return {
        ...item,
        explanation,
      };
    });

    const cityCount = allCandidates.filter((c) => c.listing.city === requirements.city && c.listing.status === 'active').length;

    matchCache.set(cacheKey, {
      expiresAt: Date.now() + 15 * 60 * 1000,
      results: finalMatches,
      totalEvaluated: cityCount,
      totalPassedHardFilters: finalMatches.length,
    });

    return res.json({
      cacheKey,
      cached: false,
      totalEvaluated: cityCount,
      totalPassedHardFilters: finalMatches.length,
      aiWarning,
      matches: finalMatches,
    });
  });

  /**
   * POST /api/verify-email/send-otp
   */
  app.post('/api/verify-email/send-otp', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) {
      return res.status(401).json({ error: 'Please sign in first.' });
    }

    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const emailRegex = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;
    if (!emailRegex.test(rawEmail) || rawEmail.length > 160) {
      return res.status(400).json({ error: 'Enter a valid work or college email address.' });
    }

    const domain = rawEmail.split('@')[1];
    if (PERSONAL_EMAIL_DOMAINS.has(domain)) {
      return res.status(400).json({
        error: 'Use your company or college email (e.g. name@company.com or name@college.ac.in), not a personal inbox.',
      });
    }

    const otp = String(crypto.randomInt(100000, 999999));
    const otpHash = crypto.createHmac('sha256', OTP_SECRET).update(`${authUser.uid}:${rawEmail}:${otp}`).digest('hex');

    emailOtpStore.set(authUser.uid, {
      email: rawEmail,
      otpHash,
      expiresAt: Date.now() + 10 * 60 * 1000,
      attempts: 0,
    });

    const hasSmtp = Boolean(process.env.SMTP_HOST);
    return res.json({
      sent: true,
      email: rawEmail,
      ...(hasSmtp ? {} : { previewOtp: otp }),
    });
  });

  /**
   * POST /api/verify-email/confirm-otp
   */
  app.post('/api/verify-email/confirm-otp', async (req, res) => {
    const authUser = await verifyRequestAuth(req.headers.authorization);
    if (!authUser) {
      return res.status(401).json({ error: 'Please sign in first.' });
    }

    const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';
    const record = emailOtpStore.get(authUser.uid);
    if (!record) {
      return res.status(400).json({ error: 'No pending OTP found. Request a new code.' });
    }
    if (Date.now() > record.expiresAt) {
      emailOtpStore.delete(authUser.uid);
      return res.status(400).json({ error: 'This code has expired. Request a new code.' });
    }
    if (record.attempts >= 5) {
      emailOtpStore.delete(authUser.uid);
      return res.status(429).json({ error: 'Too many incorrect attempts. Request a new code.' });
    }

    record.attempts += 1;
    const expectedHash = crypto
      .createHmac('sha256', OTP_SECRET)
      .update(`${authUser.uid}:${record.email}:${otp}`)
      .digest('hex');

    const match =
      expectedHash.length === record.otpHash.length &&
      crypto.timingSafeEqual(Buffer.from(expectedHash), Buffer.from(record.otpHash));

    if (!match) {
      return res.status(400).json({ error: 'Incorrect 6-digit code. Please try again.' });
    }

    const verifiedEmail = record.email;
    emailOtpStore.delete(authUser.uid);
    return res.json({ verified: true, email: verifiedEmail });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Attach HTTP + WebSocket server on port 3000 (handles /ws upgrades cleanly)
  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const urlPath = (request.url || '').split('?')[0];
    if (urlPath !== '/ws') {
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', (ws) => {
    let authedUid: string | null = null;

    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString('utf-8')) as { type?: string; token?: string };
        if (msg.type === 'auth' && typeof msg.token === 'string') {
          const verified = await verifyRequestAuth(`Bearer ${msg.token}`);
          if (!verified) {
            ws.send(JSON.stringify({ type: 'auth:error', payload: 'Invalid session' }));
            return;
          }
          if (authedUid && authedUid !== verified.uid) {
            userSockets.get(authedUid)?.delete(ws);
          }
          authedUid = verified.uid;
          if (!userSockets.has(authedUid)) {
            userSockets.set(authedUid, new Set());
          }
          userSockets.get(authedUid)!.add(ws);
          ws.send(JSON.stringify({ type: 'auth:ok', payload: { uid: authedUid } }));
        } else if (msg.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong' }));
        }
      } catch {
        // Ignore malformed frames
      }
    });

    ws.on('close', () => {
      if (authedUid) {
        const set = userSockets.get(authedUid);
        if (set) {
          set.delete(ws);
          if (set.size === 0) userSockets.delete(authedUid);
        }
      }
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`roomie! server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
