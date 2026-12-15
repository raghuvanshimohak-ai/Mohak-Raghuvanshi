import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ImagePlus, Loader2, Trash2 } from 'lucide-react';
import {
  CITIES,
  City,
  CITY_LOCALITIES,
  COMMON_AMENITIES,
  FlatType,
  FurnishingType,
  Gender,
  GenderPreference,
  HouseRules,
  Listing,
  LISTING_IMAGES,
  ListingStatus,
  RoomType,
} from '../../shared/types';
import { createOrUpdateListing } from '../services/firestoreService';
import { uploadListingPhoto } from '../utils/imageUpload';
import { SafeImage } from './SafeImage';

interface HostListingFormProps {
  uid: string;
  defaultCity: City;
  existingListing?: Listing | null;
  onSaved: (listingId: string) => void;
  onCancel: () => void;
}

const SAMPLE_PHOTOS = [
  { label: 'Sunlit bedroom', url: LISTING_IMAGES.bangaloreSunlit },
  { label: 'Balcony bedroom', url: LISTING_IMAGES.puneMinimal },
  { label: 'High-rise bedroom', url: LISTING_IMAGES.delhiContemporary },
  { label: 'Shared living room', url: LISTING_IMAGES.sharedLiving },
  { label: 'Cozy study room', url: LISTING_IMAGES.studioCozy },
];

export const HostListingForm: React.FC<HostListingFormProps> = ({
  uid,
  defaultCity,
  existingListing,
  onSaved,
  onCancel,
}) => {
  const [step, setStep] = useState(1);
  const [draftId] = useState(
    () => existingListing?.id || `lst_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
  );

  // Step 1: Location & Financials
  const [title, setTitle] = useState(existingListing?.title || '');
  const [city, setCity] = useState<City>(existingListing?.city || defaultCity);
  const [locality, setLocality] = useState(
    existingListing?.locality || CITY_LOCALITIES[existingListing?.city || defaultCity][0],
  );
  const [monthlyRent, setMonthlyRent] = useState(existingListing?.monthlyRent || 16000);
  const [securityDeposit, setSecurityDeposit] = useState(existingListing?.securityDeposit || 35000);
  const [roomType, setRoomType] = useState<RoomType>(existingListing?.roomType || 'private');
  const [furnishing, setFurnishing] = useState<FurnishingType>(
    existingListing?.furnishing || 'fully_furnished',
  );
  const [availableFrom, setAvailableFrom] = useState(
    existingListing?.availableFrom ||
      new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
  );

  // Step 2: Flat & Flatmates
  const [flatType, setFlatType] = useState<FlatType>(existingListing?.flatType || '3BHK');
  const [currentFlatmatesCount, setCurrentFlatmatesCount] = useState(
    existingListing?.currentFlatmatesCount || 2,
  );
  const [currentFlatmatesGenders, setCurrentFlatmatesGenders] = useState<Gender[]>(
    existingListing?.currentFlatmatesGenders?.length
      ? existingListing.currentFlatmatesGenders
      : ['male', 'male'],
  );
  const [flatmatesVibe, setFlatmatesVibe] = useState(existingListing?.flatmatesVibe || '');
  const [genderPreference, setGenderPreference] = useState<GenderPreference>(
    existingListing?.genderPreference || 'any',
  );

  // Step 3: House rules & amenities
  const [houseRules, setHouseRules] = useState<HouseRules>(
    existingListing?.houseRules || {
      smokingAllowed: 'no',
      petsAllowed: true,
      guestsPolicy: 'occasional_ok',
      dietRule: 'any',
    },
  );
  const [amenities, setAmenities] = useState<string[]>(
    existingListing?.amenities?.length
      ? existingListing.amenities
      : ['High-speed Wi-Fi', 'Washing machine', 'Fridge & RO'],
  );

  // Step 4: Photos & Publish
  const [photoUrls, setPhotoUrls] = useState<string[]>(existingListing?.photoUrls || []);
  const [status, setStatus] = useState<ListingStatus>(existingListing?.status || 'active');
  const [noBrokerConfirmed, setNoBrokerConfirmed] = useState(Boolean(existingListing));

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCityChange = (nextCity: City) => {
    setCity(nextCity);
    setLocality(CITY_LOCALITIES[nextCity][0]);
  };

  const handleFlatmateCountChange = (count: number) => {
    const safe = Math.min(8, Math.max(1, count));
    setCurrentFlatmatesCount(safe);
    setCurrentFlatmatesGenders((prev) => {
      const next = [...prev];
      while (next.length < safe) next.push(next[0] || 'male');
      return next.slice(0, safe);
    });
  };

  const toggleAmenity = (item: string) => {
    setAmenities((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : prev.length < 15 ? [...prev, item] : prev,
    );
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setError(null);

    const remaining = 6 - photoUrls.length;
    if (remaining <= 0) {
      setError('You can attach up to 6 photos per listing.');
      return;
    }

    setUploading(true);
    try {
      const uploaded: string[] = [];
      for (const file of files.slice(0, remaining)) {
        const url = await uploadListingPhoto(draftId, file);
        uploaded.push(url);
      }
      setPhotoUrls((prev) => [...prev, ...uploaded].slice(0, 6));
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} (If Cloud Storage is not enabled yet in Firebase Console, you can pick from the sample room photos below.)`
          : 'Photo upload failed. Ensure the image is under 5 MB.',
      );
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const validateStep = (targetStep: number): boolean => {
    setError(null);
    if (targetStep === 1) {
      if (title.trim().length < 6) {
        setError('Give your listing a clear title (at least 6 characters).');
        return false;
      }
      if (monthlyRent < 2000 || monthlyRent > 250000) {
        setError('Monthly rent must be between ₹2,000 and ₹2,50,000.');
        return false;
      }
      if (securityDeposit < 0 || securityDeposit > 1000000) {
        setError('Enter a valid security deposit amount.');
        return false;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(availableFrom)) {
        setError('Choose a valid available-from date.');
        return false;
      }
    }
    if (targetStep === 2) {
      if (flatmatesVibe.trim().length < 10) {
        setError('Describe the current flatmates and house vibe (at least 10 characters).');
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (validateStep(step)) {
      setStep((s) => Math.min(4, s + 1));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep(1) || !validateStep(2)) return;
    if (photoUrls.length === 0) {
      setError('Add at least 1 photo of the room or flat (up to 6).');
      return;
    }
    if (!noBrokerConfirmed) {
      setError('Confirm that you are an individual resident and not a broker or property agent.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const savedId = await createOrUpdateListing(uid, existingListing?.id || null, {
        title: title.trim(),
        city,
        locality,
        monthlyRent: Number(monthlyRent),
        securityDeposit: Number(securityDeposit),
        roomType,
        furnishing,
        availableFrom,
        flatType,
        currentFlatmatesCount,
        currentFlatmatesGenders,
        flatmatesVibe: flatmatesVibe.trim(),
        genderPreference,
        houseRules,
        amenities,
        photoUrls,
        status,
      });
      onSaved(savedId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save listing.');
    } finally {
      setSaving(false);
    }
  };

  const steps = [
    { num: 1, label: 'Room & Rent' },
    { num: 2, label: 'Flatmates' },
    { num: 3, label: 'Rules & Amenities' },
    { num: 4, label: 'Photos & Publish' },
  ];

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 font-display">
            {existingListing ? 'Edit your room listing' : 'Post a vacant room'}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Direct peer-to-peer listing for individuals living in the flat.
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap"
        >
          Cancel
        </button>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-4 gap-2" aria-label="Form progress">
        {steps.map((s) => (
          <button
            key={s.num}
            type="button"
            onClick={() => {
              if (s.num < step || validateStep(step)) setStep(s.num);
            }}
            className={`text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
              step === s.num
                ? 'bg-white border-teal-700 text-teal-900'
                : s.num < step
                  ? 'bg-teal-50/50 border-teal-200 text-teal-800'
                  : 'bg-white border-slate-200 text-slate-500'
            }`}
          >
            <div className="text-[11px] font-mono">0{s.num}</div>
            <div className="text-xs font-semibold truncate">{s.label}</div>
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
        {/* STEP 1 */}
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-slate-900 font-display">
              Location, room type & rent
            </h2>

            <div className="space-y-1.5">
              <label htmlFor="lst-title" className="block text-sm font-medium text-slate-700">
                Listing headline
              </label>
              <input
                id="lst-title"
                type="text"
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Sunlit private room with balcony in Indiranagar 3BHK"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-700"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="lst-city" className="block text-sm font-medium text-slate-700">
                  City
                </label>
                <select
                  id="lst-city"
                  value={city}
                  onChange={(e) => handleCityChange(e.target.value as City)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  {CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="lst-locality" className="block text-sm font-medium text-slate-700">
                  Locality
                </label>
                <select
                  id="lst-locality"
                  value={locality}
                  onChange={(e) => setLocality(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  {CITY_LOCALITIES[city].map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="lst-rent" className="block text-sm font-medium text-slate-700">
                  Monthly rent (INR)
                </label>
                <input
                  id="lst-rent"
                  type="number"
                  min={2000}
                  max={250000}
                  step={500}
                  value={monthlyRent}
                  onChange={(e) => setMonthlyRent(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-700"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="lst-deposit" className="block text-sm font-medium text-slate-700">
                  Security deposit (INR)
                </label>
                <input
                  id="lst-deposit"
                  type="number"
                  min={0}
                  max={1000000}
                  step={1000}
                  value={securityDeposit}
                  onChange={(e) => setSecurityDeposit(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-700"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="lst-room" className="block text-sm font-medium text-slate-700">
                  Room type
                </label>
                <select
                  id="lst-room"
                  value={roomType}
                  onChange={(e) => setRoomType(e.target.value as RoomType)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  <option value="private">Private room</option>
                  <option value="shared">Shared room</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="lst-furn" className="block text-sm font-medium text-slate-700">
                  Furnishing
                </label>
                <select
                  id="lst-furn"
                  value={furnishing}
                  onChange={(e) => setFurnishing(e.target.value as FurnishingType)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  <option value="fully_furnished">Fully furnished</option>
                  <option value="semi_furnished">Semi-furnished</option>
                  <option value="unfurnished">Unfurnished</option>
                </select>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="lst-avail" className="block text-sm font-medium text-slate-700">
                  Available from
                </label>
                <input
                  id="lst-avail"
                  type="date"
                  value={availableFrom}
                  onChange={(e) => setAvailableFrom(e.target.value)}
                  className="w-full sm:w-64 px-3.5 py-2.5 text-sm font-mono rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-700"
                  required
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 2 */}
        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-slate-900 font-display">
              Flat configuration & current flatmates
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="lst-flattype" className="block text-sm font-medium text-slate-700">
                  Flat type
                </label>
                <select
                  id="lst-flattype"
                  value={flatType}
                  onChange={(e) => setFlatType(e.target.value as FlatType)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  <option value="1BHK">1 BHK</option>
                  <option value="2BHK">2 BHK</option>
                  <option value="3BHK">3 BHK</option>
                  <option value="4BHK">4 BHK</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="lst-count" className="block text-sm font-medium text-slate-700">
                  Current flatmates
                </label>
                <input
                  id="lst-count"
                  type="number"
                  min={1}
                  max={8}
                  value={currentFlatmatesCount}
                  onChange={(e) => handleFlatmateCountChange(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="lst-gpref" className="block text-sm font-medium text-slate-700">
                  New flatmate preference
                </label>
                <select
                  id="lst-gpref"
                  value={genderPreference}
                  onChange={(e) => setGenderPreference(e.target.value as GenderPreference)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  <option value="any">Any gender</option>
                  <option value="male">Male only</option>
                  <option value="female">Female only</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-sm font-medium text-slate-700">
                Current flatmates&apos; genders
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {currentFlatmatesGenders.map((g, idx) => (
                  <select
                    key={idx}
                    aria-label={`Flatmate ${idx + 1} gender`}
                    value={g}
                    onChange={(e) => {
                      const next = [...currentFlatmatesGenders];
                      next[idx] = e.target.value as Gender;
                      setCurrentFlatmatesGenders(next);
                    }}
                    className="px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
                  >
                    <option value="male">Flatmate {idx + 1}: Male</option>
                    <option value="female">Flatmate {idx + 1}: Female</option>
                    <option value="non-binary">Flatmate {idx + 1}: Non-binary</option>
                  </select>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="lst-vibe" className="block text-sm font-medium text-slate-700">
                Flatmates & house vibe ({flatmatesVibe.length}/500)
              </label>
              <textarea
                id="lst-vibe"
                rows={4}
                maxLength={500}
                value={flatmatesVibe}
                onChange={(e) => setFlatmatesVibe(e.target.value)}
                placeholder="Tell seekers who lives here, your weekday work/study hours, cook/maid setup, and overall energy..."
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-700"
                required
              />
            </div>
          </div>
        )}

        {/* STEP 3 */}
        {step === 3 && (
          <div className="space-y-5">
            <h2 className="text-base font-semibold text-slate-900 font-display">
              House rules & amenities
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="hr-smoke" className="block text-sm font-medium text-slate-700">
                  Smoking policy
                </label>
                <select
                  id="hr-smoke"
                  value={houseRules.smokingAllowed}
                  onChange={(e) =>
                    setHouseRules({
                      ...houseRules,
                      smokingAllowed: e.target.value as HouseRules['smokingAllowed'],
                    })
                  }
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  <option value="no">No smoking in flat</option>
                  <option value="balcony_only">Balcony only</option>
                  <option value="yes">Smoking allowed</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="hr-pets" className="block text-sm font-medium text-slate-700">
                  Pets policy
                </label>
                <select
                  id="hr-pets"
                  value={houseRules.petsAllowed ? 'yes' : 'no'}
                  onChange={(e) =>
                    setHouseRules({ ...houseRules, petsAllowed: e.target.value === 'yes' })
                  }
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  <option value="yes">Pets allowed</option>
                  <option value="no">No pets</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="hr-guests" className="block text-sm font-medium text-slate-700">
                  Guests policy
                </label>
                <select
                  id="hr-guests"
                  value={houseRules.guestsPolicy}
                  onChange={(e) =>
                    setHouseRules({
                      ...houseRules,
                      guestsPolicy: e.target.value as HouseRules['guestsPolicy'],
                    })
                  }
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  <option value="no_overnight">No overnight guests</option>
                  <option value="occasional_ok">Occasional guests okay</option>
                  <option value="flexible">Flexible</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="hr-diet" className="block text-sm font-medium text-slate-700">
                  Kitchen / diet rule
                </label>
                <select
                  id="hr-diet"
                  value={houseRules.dietRule}
                  onChange={(e) =>
                    setHouseRules({
                      ...houseRules,
                      dietRule: e.target.value as HouseRules['dietRule'],
                    })
                  }
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  <option value="any">All diets welcome</option>
                  <option value="no_nonveg_cooking">No non-veg cooking in kitchen</option>
                  <option value="veg_only">Strictly vegetarian flat</option>
                </select>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <span className="block text-sm font-medium text-slate-700">Flat amenities</span>
              <div className="flex flex-wrap gap-2">
                {COMMON_AMENITIES.map((item) => {
                  const selected = amenities.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => toggleAmenity(item)}
                      className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer min-h-[38px] ${
                        selected
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* STEP 4 */}
        {step === 4 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900 font-display">
                Room photos & listing status
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Upload up to 6 photos (under 5 MB each; compressed automatically before upload to Cloud Storage).
              </p>
            </div>

            {/* Photo grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {photoUrls.map((url, index) => (
                <div
                  key={`${url}-${index}`}
                  className="relative aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 bg-slate-100"
                >
                  <SafeImage src={url} alt={`Room photo ${index + 1}`} />
                  <button
                    type="button"
                    onClick={() => setPhotoUrls((prev) => prev.filter((_, i) => i !== index))}
                    aria-label={`Remove photo ${index + 1}`}
                    className="absolute top-2 right-2 p-1.5 rounded-lg bg-slate-900/75 text-white hover:bg-slate-900 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}

              {photoUrls.length < 6 && (
                <label className="aspect-[4/3] rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 transition-colors flex flex-col items-center justify-center p-4 text-center cursor-pointer">
                  {uploading ? (
                    <Loader2 className="w-5 h-5 text-teal-700 animate-spin" aria-hidden="true" />
                  ) : (
                    <ImagePlus className="w-5 h-5 text-slate-500" aria-hidden="true" />
                  )}
                  <span className="text-xs font-medium text-slate-700 mt-1.5">
                    {uploading ? 'Compressing & uploading...' : 'Upload photo'}
                  </span>
                  <span className="text-[11px] text-slate-500 mt-0.5">JPG, PNG, WebP · &lt;5 MB</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    disabled={uploading}
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            {/* Quick sample photos helper for testing */}
            {photoUrls.length < 6 && (
              <div className="pt-2 space-y-2">
                <p className="text-xs text-slate-500">Or add a sample apartment photo for quick testing:</p>
                <div className="flex flex-wrap gap-2">
                  {SAMPLE_PHOTOS.map((s) => (
                    <button
                      key={s.url}
                      type="button"
                      disabled={photoUrls.includes(s.url) || photoUrls.length >= 6}
                      onClick={() => setPhotoUrls((prev) => [...prev, s.url].slice(0, 6))}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      + {s.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Status selector */}
            <div className="space-y-1.5 pt-2">
              <label htmlFor="lst-status" className="block text-sm font-medium text-slate-700">
                Listing visibility
              </label>
              <select
                id="lst-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ListingStatus)}
                className="w-full sm:w-64 px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                <option value="active">Active (visible in matching)</option>
                <option value="paused">Paused (hidden temporarily)</option>
                <option value="filled">Filled (room taken)</option>
              </select>
            </div>

            {/* Future Boost extensibility placeholder */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-slate-800">Boost listing visibility</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Optional paid boost plans for urgent move-ins will be available in a future update.
                </p>
              </div>
              <span className="text-xs text-slate-500 whitespace-nowrap">Coming soon</span>
            </div>

            {/* Peer-to-peer no-broker declaration */}
            <label className="flex items-start gap-3 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={noBrokerConfirmed}
                onChange={(e) => setNoBrokerConfirmed(e.target.checked)}
                className="mt-1 w-4 h-4 accent-teal-700 rounded cursor-pointer"
              />
              <span className="text-xs text-slate-700 leading-relaxed">
                I confirm I am an individual tenant residing in this flat (not a broker, agent, or
                commercial property owner) and the room details above are accurate.
              </span>
            </label>
          </div>
        )}

        {/* Navigation footer */}
        <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 cursor-pointer min-h-[44px]"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Previous</span>
            </button>
          ) : (
            <div />
          )}

          {step < 4 ? (
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 cursor-pointer min-h-[44px]"
            >
              <span>Continue</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={saving || uploading}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 disabled:opacity-60 cursor-pointer min-h-[44px]"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{saving ? 'Publishing...' : existingListing ? 'Save listing' : 'Publish listing'}</span>
            </button>
          )}
        </div>
      </form>
    </div>
  );
};
