export type City = 'Bangalore' | 'Pune' | 'Delhi NCR';

export type Gender = 'male' | 'female' | 'non-binary' | 'prefer-not-to-say';
export type GenderPreference = 'any' | 'male' | 'female';
export type OccupationType = 'student' | 'working_professional';
export type DietType = 'veg' | 'non-veg' | 'eggetarian';
export type FrequencyThree = 'no' | 'occasionally' | 'yes';
export type SleepSchedule = 'early_bird' | 'flexible' | 'night_owl';
export type GuestsFrequency = 'never' | 'rarely' | 'sometimes' | 'often';
export type PetsPreference = 'has' | 'okay_with' | 'not_okay';
export type WfhFrequency = 'never' | 'hybrid' | 'mostly_wfh' | 'full_remote';
export type RoomType = 'private' | 'shared';
export type FurnishingType = 'unfurnished' | 'semi_furnished' | 'fully_furnished';
export type FlatType = '1BHK' | '2BHK' | '3BHK' | '4BHK';
export type ListingStatus = 'active' | 'paused' | 'filled';
export type UserRole = 'seeker' | 'host';
export type PreferencePriority = 'must_have' | 'nice_to_have';
export type InterestStatus = 'pending' | 'accepted' | 'declined';

export const CITIES: City[] = ['Bangalore', 'Pune', 'Delhi NCR'];

export const CITY_LOCALITIES: Record<City, string[]> = {
  Bangalore: [
    'Indiranagar',
    'Koramangala',
    'HSR Layout',
    'Whitefield',
    'Bellandur',
    'Jayanagar',
    'BTM Layout',
    'Marathahalli',
    'Hebbal',
    'JP Nagar',
  ],
  Pune: [
    'Koregaon Park',
    'Baner',
    'Viman Nagar',
    'Kothrud',
    'Hinjewadi',
    'Wakad',
    'Kalyani Nagar',
    'Aundh',
    'Kharadi',
    'Magarpatta',
  ],
  'Delhi NCR': [
    'Gurugram DLF Phase 3',
    'Gurugram Sector 56',
    'South Delhi Hauz Khas',
    'Saket',
    'Noida Sector 62',
    'Indirapuram',
    'Malviya Nagar',
    'Gurugram Sushant Lok',
    'Noida Sector 137',
    'Vasant Kunj',
  ],
};

export const COMMON_AMENITIES = [
  'High-speed Wi-Fi',
  'AC in room',
  'Attached washroom',
  'Balcony',
  'Power backup',
  'Washing machine',
  'Modular kitchen',
  'Fridge & RO',
  'Cook / Maid arranged',
  'Gated security',
  'Covered parking',
  'Gym / Clubhouse',
] as const;

export const COMMON_LANGUAGES = [
  'English',
  'Hindi',
  'Kannada',
  'Marathi',
  'Tamil',
  'Telugu',
  'Malayalam',
  'Bengali',
  'Punjabi',
  'Gujarati',
] as const;

export const LISTING_IMAGES = {
  heroModernFlat: '/src/assets/images/hero_modern_flat_1797273824024.jpg',
  bangaloreSunlit: '/src/assets/images/room_bangalore_sunlit_1797273820042.jpg',
  puneMinimal: '/src/assets/images/room_pune_minimal_1797273820390.jpg',
  delhiContemporary: '/src/assets/images/room_delhi_contemporary_1797273827871.jpg',
  sharedLiving: '/src/assets/images/living_shared_balcony_1797273827065.jpg',
  studioCozy: '/src/assets/images/room_studio_cozy_1797273824657.jpg',
} as const;

export interface PublicProfile {
  uid: string;
  name: string;
  age: number;
  gender: Gender;
  city: City;
  occupationType: OccupationType;
  companyOrCollege: string;
  bio: string;
  diet: DietType;
  smoking: FrequencyThree;
  drinking: FrequencyThree;
  sleepSchedule: SleepSchedule;
  cleanliness: number; // 1-5
  guestsFrequency: GuestsFrequency;
  pets: PetsPreference;
  wfhFrequency: WfhFrequency;
  noiseTolerance: number; // 1-5
  languages: string[];
  phoneVerified: boolean;
  emailVerified: boolean;
  idVerified: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface UserPrivateProfile extends PublicProfile {
  phone: string;
  whatsapp: string;
  workEmail: string;
  activeRole: UserRole;
}

export interface HouseRules {
  smokingAllowed: 'no' | 'balcony_only' | 'yes';
  petsAllowed: boolean;
  guestsPolicy: 'no_overnight' | 'occasional_ok' | 'flexible';
  dietRule: 'any' | 'veg_only' | 'no_nonveg_cooking';
}

/**
 * Extensibility contract for a future paid "Boost Listing" feature.
 * MVP sets isBoosted = false and applies zero ranking bias.
 */
export interface ListingBoostMetadata {
  isBoosted?: boolean;
  boostTier?: 'standard' | 'featured';
  boostExpiresAt?: string | null;
}

/**
 * Extensibility contract for a future real ID-verification provider
 * (e.g. DigiLocker / Aadhaar eKYC / HyperVerge).
 */
export interface IdVerificationProvider {
  providerName: string;
  startVerification: (uid: string) => Promise<{ redirectUrl: string; sessionId: string }>;
  checkStatus: (sessionId: string) => Promise<'pending' | 'verified' | 'rejected'>;
}

export interface Listing extends ListingBoostMetadata {
  id: string;
  hostUid: string;
  title: string;
  city: City;
  locality: string;
  monthlyRent: number;
  securityDeposit: number;
  roomType: RoomType;
  furnishing: FurnishingType;
  availableFrom: string; // YYYY-MM-DD
  flatType: FlatType;
  currentFlatmatesCount: number;
  currentFlatmatesGenders: Gender[];
  flatmatesVibe: string;
  genderPreference: GenderPreference;
  houseRules: HouseRules;
  amenities: string[];
  photoUrls: string[];
  status: ListingStatus;
  isDemo?: boolean;
  demoContactPhone?: string;
  demoContactWhatsapp?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface LifestylePreferenceItem<T> {
  value: T;
  priority: PreferencePriority;
}

export interface SeekerRequirements {
  city: City;
  preferredLocalities: string[];
  budgetMin: number;
  budgetMax: number;
  moveInStart: string; // YYYY-MM-DD
  moveInEnd: string; // YYYY-MM-DD
  flatmateGenderPreference: GenderPreference;
  roomTypeNeeded: RoomType | 'any';
  lifestyle: {
    diet: LifestylePreferenceItem<DietType | 'any'>;
    smoking: LifestylePreferenceItem<FrequencyThree | 'any'>;
    drinking: LifestylePreferenceItem<FrequencyThree | 'any'>;
    sleepSchedule: LifestylePreferenceItem<SleepSchedule | 'any'>;
    cleanliness: LifestylePreferenceItem<number>; // minimum acceptable 1-5
    guestsFrequency: LifestylePreferenceItem<GuestsFrequency | 'any'>;
    pets: LifestylePreferenceItem<PetsPreference | 'any'>;
    noiseTolerance: LifestylePreferenceItem<number>; // seeker preferred 1-5
  };
}

export interface ScoreBreakdown {
  budgetFit: number; // max 20
  localityPreference: number; // max 15
  lifestyleCompatibility: number; // max 40
  moveInCloseness: number; // max 10
  occupationAgeSimilarity: number; // max 10
  verificationLevel: number; // max 5
}

export interface MatchExplanation {
  whyYouMatch: string;
  frictionPoint: string;
  source: 'gemini' | 'fallback';
}

export interface MatchResult {
  listingId: string;
  score: number; // 0-100
  breakdown: ScoreBreakdown;
  explanation: MatchExplanation;
  listing: Listing;
  hostProfile: PublicProfile;
}

export interface SavedSearch {
  id: string;
  seekerUid: string;
  cacheKey: string;
  requirements: SeekerRequirements;
  results: Array<{
    listingId: string;
    score: number;
    breakdown: ScoreBreakdown;
    explanation: MatchExplanation;
  }>;
  createdAt?: string;
}

export type AccountSlot = 'seeker' | 'host';

export interface RememberedAccountSummary {
  uid: string;
  phoneNumber: string;
  name: string;
  slot: AccountSlot;
  city: City;
}

export const DEMO_ACCOUNT_PRESETS = {
  seeker: {
    uid: 'phone_919800002222',
    phoneDigits: '9800002222',
    phoneNumber: '+91 9800002222',
    name: 'Rohan Verma',
    subtitle: 'Software Engineer · Swiggy · Looking in Bangalore',
    slot: 'seeker' as AccountSlot,
  },
  host: {
    uid: 'phone_919800001111',
    phoneDigits: '9800001111',
    phoneNumber: '+91 9800001111',
    name: 'Ananya Deshmukh',
    subtitle: 'Product Designer · Razorpay · Publisher of active rooms',
    slot: 'host' as AccountSlot,
  },
} as const;

export interface InterestRequest {
  id: string;
  seekerUid: string;
  hostUid: string;
  listingId: string;
  listingTitle: string;
  listingCity: City;
  listingLocality: string;
  listingRent: number;
  seekerName: string;
  hostName: string;
  seekerProfileSnapshot?: PublicProfile;
  status: InterestStatus;
  message: string;
  dateKey: string;
  isDemo: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ChatMessage {
  id: string;
  interestId: string;
  senderUid: string;
  senderName: string;
  text: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  recipientUid: string;
  type: 'request_received' | 'request_approved' | 'request_declined' | 'new_message';
  title: string;
  body: string;
  interestId: string;
  listingId?: string;
  actorName: string;
  read: boolean;
  createdAt: string;
}

export interface RevealedContact {
  uid: string;
  phone: string;
  whatsapp: string;
}

export interface BlockRecord {
  blockerUid: string;
  blockedUid: string;
  blockedName: string;
  createdAt?: string;
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function getUtcDateKey(date: Date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function sanitizePhoneForWhatsApp(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function labelize(value: string): string {
  const map: Record<string, string> = {
    working_professional: 'Working professional',
    student: 'Student',
    veg: 'Vegetarian',
    'non-veg': 'Non-veg',
    eggetarian: 'Eggetarian',
    early_bird: 'Early bird',
    flexible: 'Flexible',
    night_owl: 'Night owl',
    has: 'Has pets',
    okay_with: 'Okay with pets',
    not_okay: 'No pets',
    never: 'Never',
    rarely: 'Rarely',
    sometimes: 'Sometimes',
    often: 'Often',
    hybrid: 'Hybrid (2-3 days/wk)',
    mostly_wfh: 'Mostly WFH',
    full_remote: 'Fully remote',
    private: 'Private room',
    shared: 'Shared room',
    unfurnished: 'Unfurnished',
    semi_furnished: 'Semi-furnished',
    fully_furnished: 'Fully furnished',
    any: 'Any gender',
    male: 'Male',
    female: 'Female',
    'non-binary': 'Non-binary',
    'prefer-not-to-say': 'Prefer not to say',
    no: 'No',
    occasionally: 'Occasionally',
    yes: 'Yes',
    balcony_only: 'Balcony only',
    no_overnight: 'No overnight guests',
    occasional_ok: 'Occasional guests ok',
    veg_only: 'Veg only flat',
    no_nonveg_cooking: 'No non-veg cooking',
    active: 'Active',
    paused: 'Paused',
    filled: 'Filled',
  };
  return map[value] ?? value.replace(/_/g, ' ');
}
