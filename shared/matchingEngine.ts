import {
  DietType,
  FrequencyThree,
  GuestsFrequency,
  Listing,
  MatchExplanation,
  MatchResult,
  PetsPreference,
  PublicProfile,
  ScoreBreakdown,
  SeekerRequirements,
  SleepSchedule,
} from './types.ts';

export interface CandidateListing {
  listing: Listing;
  hostProfile: PublicProfile;
}

export interface HardFilterResult {
  passed: boolean;
  reason?: string;
}

function parseDateMs(isoDate: string): number {
  const ts = Date.parse(`${isoDate}T00:00:00Z`);
  return Number.isNaN(ts) ? Date.now() : ts;
}

function isGenderCompatible(
  seekerProfile: PublicProfile,
  requirements: SeekerRequirements,
  listing: Listing,
  hostProfile: PublicProfile,
): boolean {
  // Direction 1: Host's gender preference must accept the seeker
  if (listing.genderPreference !== 'any') {
    if (seekerProfile.gender !== listing.genderPreference) {
      return false;
    }
  }

  // Direction 2: Seeker's flatmate gender preference must accept host + current flatmates
  if (requirements.flatmateGenderPreference !== 'any') {
    const requiredGender = requirements.flatmateGenderPreference;
    const allCurrentGenders = listing.currentFlatmatesGenders.length > 0
      ? listing.currentFlatmatesGenders
      : [hostProfile.gender];
    const allMatch = allCurrentGenders.every((g) => g === requiredGender);
    if (!allMatch) {
      return false;
    }
  }

  return true;
}

function checkDietCompatible(
  preferred: DietType | 'any',
  hostDiet: DietType,
  flatDietRule: Listing['houseRules']['dietRule'],
): boolean {
  if (preferred === 'any') return true;
  if (preferred === 'veg') {
    return hostDiet === 'veg' || flatDietRule === 'veg_only' || flatDietRule === 'no_nonveg_cooking';
  }
  if (preferred === 'eggetarian') {
    return flatDietRule !== 'veg_only' && (hostDiet === 'eggetarian' || hostDiet === 'veg');
  }
  // preferred === 'non-veg'
  return flatDietRule === 'any';
}

function checkSmokingCompatible(
  preferred: FrequencyThree | 'any',
  hostSmoking: FrequencyThree,
  smokingAllowed: Listing['houseRules']['smokingAllowed'],
): boolean {
  if (preferred === 'any') return true;
  if (preferred === 'no') {
    return hostSmoking === 'no' && smokingAllowed === 'no';
  }
  if (preferred === 'occasionally') {
    return smokingAllowed !== 'no' || hostSmoking !== 'yes';
  }
  return smokingAllowed !== 'no';
}

function checkDrinkingCompatible(
  preferred: FrequencyThree | 'any',
  hostDrinking: FrequencyThree,
): boolean {
  if (preferred === 'any') return true;
  if (preferred === 'no') return hostDrinking === 'no';
  if (preferred === 'occasionally') return hostDrinking !== 'yes';
  return true;
}

function checkSleepCompatible(
  preferred: SleepSchedule | 'any',
  hostSleep: SleepSchedule,
): boolean {
  if (preferred === 'any') return true;
  if (preferred === hostSleep) return true;
  if (hostSleep === 'flexible' || preferred === 'flexible') return true;
  return false;
}

const GUEST_ORDER: Record<GuestsFrequency, number> = {
  never: 0,
  rarely: 1,
  sometimes: 2,
  often: 3,
};

function checkGuestsCompatible(
  preferred: GuestsFrequency | 'any',
  hostGuests: GuestsFrequency,
  guestsPolicy: Listing['houseRules']['guestsPolicy'],
): boolean {
  if (preferred === 'any') return true;
  const diff = Math.abs(GUEST_ORDER[preferred] - GUEST_ORDER[hostGuests]);
  if (preferred === 'never' && guestsPolicy === 'flexible') return false;
  if (preferred === 'often' && guestsPolicy === 'no_overnight') return false;
  return diff <= 1;
}

function checkPetsCompatible(
  preferred: PetsPreference | 'any',
  hostPets: PetsPreference,
  petsAllowed: boolean,
): boolean {
  if (preferred === 'any') return true;
  if (preferred === 'has') return petsAllowed && hostPets !== 'not_okay';
  if (preferred === 'not_okay') return hostPets !== 'has';
  return true;
}

/**
 * Step 1: Hard filters (exclude listings that fail any mandatory criterion).
 */
export function passesHardFilters(
  seekerProfile: PublicProfile,
  requirements: SeekerRequirements,
  candidate: CandidateListing,
  blockedUids: Set<string>,
): HardFilterResult {
  const { listing, hostProfile } = candidate;

  // Exclude own listings
  if (listing.hostUid === seekerProfile.uid) {
    return { passed: false, reason: 'Own listing' };
  }

  // Status must be active
  if (listing.status !== 'active') {
    return { passed: false, reason: 'Listing not active' };
  }

  // Block check in either direction
  if (blockedUids.has(listing.hostUid)) {
    return { passed: false, reason: 'Blocked user' };
  }

  // Same city
  if (listing.city !== requirements.city) {
    return { passed: false, reason: 'Different city' };
  }

  // Rent within budget
  if (listing.monthlyRent < requirements.budgetMin || listing.monthlyRent > requirements.budgetMax) {
    return { passed: false, reason: 'Outside budget' };
  }

  // Room type check
  if (requirements.roomTypeNeeded !== 'any' && listing.roomType !== requirements.roomTypeNeeded) {
    return { passed: false, reason: 'Room type mismatch' };
  }

  // Available-from date within seeker's move-in window
  const availMs = parseDateMs(listing.availableFrom);
  const startMs = parseDateMs(requirements.moveInStart);
  const endMs = parseDateMs(requirements.moveInEnd);
  if (availMs < startMs - 7 * 86400000 || availMs > endMs) {
    // Allow rooms already available slightly before move-in start, reject rooms available after window end
    if (availMs > endMs) {
      return { passed: false, reason: 'Available after move-in window' };
    }
  }

  // Bidirectional gender preference compatibility
  if (!isGenderCompatible(seekerProfile, requirements, listing, hostProfile)) {
    return { passed: false, reason: 'Gender preference mismatch' };
  }

  // Must-have lifestyle deal-breakers
  const ls = requirements.lifestyle;

  if (
    ls.diet.priority === 'must_have' &&
    !checkDietCompatible(ls.diet.value, hostProfile.diet, listing.houseRules.dietRule)
  ) {
    return { passed: false, reason: 'Diet must-have violated' };
  }

  if (
    ls.smoking.priority === 'must_have' &&
    !checkSmokingCompatible(ls.smoking.value, hostProfile.smoking, listing.houseRules.smokingAllowed)
  ) {
    return { passed: false, reason: 'Smoking must-have violated' };
  }

  if (
    ls.drinking.priority === 'must_have' &&
    !checkDrinkingCompatible(ls.drinking.value, hostProfile.drinking)
  ) {
    return { passed: false, reason: 'Drinking must-have violated' };
  }

  if (
    ls.sleepSchedule.priority === 'must_have' &&
    !checkSleepCompatible(ls.sleepSchedule.value, hostProfile.sleepSchedule)
  ) {
    return { passed: false, reason: 'Sleep schedule must-have violated' };
  }

  if (
    ls.cleanliness.priority === 'must_have' &&
    hostProfile.cleanliness < ls.cleanliness.value
  ) {
    return { passed: false, reason: 'Cleanliness must-have violated' };
  }

  if (
    ls.guestsFrequency.priority === 'must_have' &&
    !checkGuestsCompatible(ls.guestsFrequency.value, hostProfile.guestsFrequency, listing.houseRules.guestsPolicy)
  ) {
    return { passed: false, reason: 'Guests must-have violated' };
  }

  if (
    ls.pets.priority === 'must_have' &&
    !checkPetsCompatible(ls.pets.value, hostProfile.pets, listing.houseRules.petsAllowed)
  ) {
    return { passed: false, reason: 'Pets must-have violated' };
  }

  if (
    ls.noiseTolerance.priority === 'must_have' &&
    Math.abs(hostProfile.noiseTolerance - ls.noiseTolerance.value) > 1
  ) {
    return { passed: false, reason: 'Noise tolerance must-have violated' };
  }

  return { passed: true };
}

/**
 * Step 2: Weighted scoring (0-100) for filtered listings.
 * Weights:
 * - Budget fit: 20%
 * - Locality preference: 15%
 * - Lifestyle compatibility: 40%
 * - Move-in date closeness: 10%
 * - Occupation/age similarity: 10%
 * - Verification level: 5%
 */
export function scoreCandidate(
  seekerProfile: PublicProfile,
  requirements: SeekerRequirements,
  candidate: CandidateListing,
): { score: number; breakdown: ScoreBreakdown } {
  const { listing, hostProfile } = candidate;

  // 1. Budget fit (20 pts): comfortably inside budget with value bonus toward sweet spot
  const range = Math.max(1, requirements.budgetMax - requirements.budgetMin);
  const sweetSpot = requirements.budgetMin + range * 0.65;
  const distRatio = Math.min(1, Math.abs(listing.monthlyRent - sweetSpot) / range);
  const budgetFit = Math.round((20 - distRatio * 8) * 10) / 10;

  // 2. Locality preference (15 pts)
  let localityPreference = 6; // baseline same city
  if (requirements.preferredLocalities.length === 0) {
    localityPreference = 12;
  } else if (requirements.preferredLocalities.includes(listing.locality)) {
    localityPreference = 15;
  }

  // 3. Lifestyle compatibility (40 pts = 8 dimensions * 5 pts each)
  const ls = requirements.lifestyle;
  let lifestylePoints = 0;

  // Diet (5)
  if (ls.diet.value === 'any' || ls.diet.value === hostProfile.diet) {
    lifestylePoints += 5;
  } else if (checkDietCompatible(ls.diet.value, hostProfile.diet, listing.houseRules.dietRule)) {
    lifestylePoints += 3.5;
  } else {
    lifestylePoints += 1;
  }

  // Smoking (5)
  if (ls.smoking.value === 'any' || ls.smoking.value === hostProfile.smoking) {
    lifestylePoints += 5;
  } else if (checkSmokingCompatible(ls.smoking.value, hostProfile.smoking, listing.houseRules.smokingAllowed)) {
    lifestylePoints += 3;
  } else {
    lifestylePoints += 0.5;
  }

  // Drinking (5)
  if (ls.drinking.value === 'any' || ls.drinking.value === hostProfile.drinking) {
    lifestylePoints += 5;
  } else if (checkDrinkingCompatible(ls.drinking.value, hostProfile.drinking)) {
    lifestylePoints += 3.5;
  } else {
    lifestylePoints += 1;
  }

  // Sleep schedule (5)
  if (ls.sleepSchedule.value === 'any' || ls.sleepSchedule.value === hostProfile.sleepSchedule) {
    lifestylePoints += 5;
  } else if (hostProfile.sleepSchedule === 'flexible' || ls.sleepSchedule.value === 'flexible') {
    lifestylePoints += 3.5;
  } else {
    lifestylePoints += 1;
  }

  // Cleanliness (5)
  const cleanDiff = Math.abs(hostProfile.cleanliness - Math.max(ls.cleanliness.value, seekerProfile.cleanliness));
  lifestylePoints += Math.max(0, 5 - cleanDiff * 1.4);

  // Guests (5)
  if (ls.guestsFrequency.value === 'any') {
    lifestylePoints += 4.5;
  } else {
    const gDiff = Math.abs(GUEST_ORDER[ls.guestsFrequency.value] - GUEST_ORDER[hostProfile.guestsFrequency]);
    lifestylePoints += Math.max(0.5, 5 - gDiff * 1.6);
  }

  // Pets (5)
  if (ls.pets.value === 'any' || ls.pets.value === hostProfile.pets) {
    lifestylePoints += 5;
  } else if (checkPetsCompatible(ls.pets.value, hostProfile.pets, listing.houseRules.petsAllowed)) {
    lifestylePoints += 3.5;
  } else {
    lifestylePoints += 0.5;
  }

  // Noise tolerance (5)
  const noiseDiff = Math.abs(hostProfile.noiseTolerance - ls.noiseTolerance.value);
  lifestylePoints += Math.max(0.5, 5 - noiseDiff * 1.3);

  const lifestyleCompatibility = Math.round(Math.min(40, lifestylePoints) * 10) / 10;

  // 4. Move-in date closeness (10 pts)
  const availMs = parseDateMs(listing.availableFrom);
  const startMs = parseDateMs(requirements.moveInStart);
  const endMs = parseDateMs(requirements.moveInEnd);
  const targetMs = (startMs + endMs) / 2;
  const daysAway = Math.abs(availMs - targetMs) / 86400000;
  const moveInCloseness = Math.round(Math.max(2, 10 - (daysAway / 30) * 6) * 10) / 10;

  // 5. Occupation / age similarity (10 pts)
  const occPts = seekerProfile.occupationType === hostProfile.occupationType ? 5 : 2;
  const ageDiff = Math.abs(seekerProfile.age - hostProfile.age);
  const agePts = ageDiff <= 2 ? 5 : ageDiff <= 4 ? 4 : ageDiff <= 7 ? 2.5 : 1;
  const occupationAgeSimilarity = Math.round((occPts + agePts) * 10) / 10;

  // 6. Verification level (5 pts)
  const verificationLevel =
    (hostProfile.phoneVerified ? 2 : 0) +
    (hostProfile.emailVerified ? 2 : 0) +
    (hostProfile.idVerified ? 1 : 0);

  const totalScore = Math.min(
    100,
    Math.max(
      0,
      Math.round(
        budgetFit +
          localityPreference +
          lifestyleCompatibility +
          moveInCloseness +
          occupationAgeSimilarity +
          verificationLevel,
      ),
    ),
  );

  return {
    score: totalScore,
    breakdown: {
      budgetFit,
      localityPreference,
      lifestyleCompatibility,
      moveInCloseness,
      occupationAgeSimilarity,
      verificationLevel,
    },
  };
}

/**
 * Fallback template explanation generator when Gemini API is unavailable or fails.
 */
export function buildFallbackExplanation(
  seekerProfile: PublicProfile,
  requirements: SeekerRequirements,
  candidate: CandidateListing,
  breakdown: ScoreBreakdown,
): MatchExplanation {
  const { listing, hostProfile } = candidate;
  const strengths: string[] = [];

  if (requirements.preferredLocalities.includes(listing.locality)) {
    strengths.push(`it is right in your preferred locality of ${listing.locality}`);
  } else {
    strengths.push(`it sits comfortably in ${listing.locality} within your ₹${requirements.budgetMax.toLocaleString('en-IN')} budget`);
  }

  if (hostProfile.occupationType === seekerProfile.occupationType) {
    strengths.push(
      `both you and ${hostProfile.name.split(' ')[0]} are ${
        hostProfile.occupationType === 'student' ? 'students' : 'working professionals'
      } in a similar age bracket`,
    );
  }

  if (breakdown.lifestyleCompatibility >= 30) {
    strengths.push(
      `your daily routines align closely around cleanliness (${hostProfile.cleanliness}/5) and ${hostProfile.sleepSchedule.replace('_', ' ')} hours`,
    );
  }

  const whyYouMatch = `This ${listing.flatType} ${listing.roomType} room hosted by ${hostProfile.name.split(' ')[0]} is a strong match because ${strengths.slice(0, 2).join(', and ')}. With monthly rent at ₹${listing.monthlyRent.toLocaleString('en-IN')}, it fits your budget while matching your core household preferences.`;

  let frictionPoint = 'Confirm monthly utility, cook, and maid splits during your flat visit so expectations stay clear from day one.';
  if (hostProfile.sleepSchedule !== seekerProfile.sleepSchedule && hostProfile.sleepSchedule !== 'flexible') {
    frictionPoint = `Sleep rhythms differ slightly (${hostProfile.name.split(' ')[0]} is ${hostProfile.sleepSchedule.replace('_', ' ')} while you are ${seekerProfile.sleepSchedule.replace('_', ' ')}), so align on late-evening common-area noise.`;
  } else if (Math.abs(hostProfile.cleanliness - seekerProfile.cleanliness) >= 2) {
    frictionPoint = `Cleanliness expectations differ slightly (${hostProfile.cleanliness}/5 vs your ${seekerProfile.cleanliness}/5), so agree on kitchen and maid schedules early.`;
  } else if (hostProfile.diet !== seekerProfile.diet) {
    frictionPoint = `Diet habits differ (${hostProfile.diet} vs ${seekerProfile.diet}); confirm shared utensil and kitchen comfort before moving in.`;
  } else if (listing.securityDeposit > listing.monthlyRent * 2.5) {
    frictionPoint = `The security deposit (₹${listing.securityDeposit.toLocaleString('en-IN')}) is slightly above two months of rent, so double-check refund terms with the current tenants.`;
  }

  return {
    whyYouMatch,
    frictionPoint,
    source: 'fallback',
  };
}

export function rankTopCandidates(
  seekerProfile: PublicProfile,
  requirements: SeekerRequirements,
  candidates: CandidateListing[],
  blockedUids: Set<string>,
): Array<Omit<MatchResult, 'explanation'>> {
  const scored: Array<Omit<MatchResult, 'explanation'>> = [];

  for (const candidate of candidates) {
    const filterResult = passesHardFilters(seekerProfile, requirements, candidate, blockedUids);
    if (!filterResult.passed) continue;

    const { score, breakdown } = scoreCandidate(seekerProfile, requirements, candidate);
    scored.push({
      listingId: candidate.listing.id,
      score,
      breakdown,
      listing: candidate.listing,
      hostProfile: candidate.hostProfile,
    });
  }

  // Sort strictly by weighted compatibility score descending (deterministic tiebreak by rent ascending)
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.listing.monthlyRent - b.listing.monthlyRent;
  });

  return scored.slice(0, 3);
}
