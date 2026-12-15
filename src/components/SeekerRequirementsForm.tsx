import React, { useState } from 'react';
import { Clock, Loader2, Sparkles } from 'lucide-react';
import {
  CITIES,
  City,
  CITY_LOCALITIES,
  DietType,
  formatINR,
  FrequencyThree,
  GenderPreference,
  GuestsFrequency,
  PetsPreference,
  PreferencePriority,
  RoomType,
  SavedSearch,
  SeekerRequirements,
  SleepSchedule,
  UserPrivateProfile,
} from '../../shared/types';

interface SeekerRequirementsFormProps {
  profile: UserPrivateProfile;
  initialRequirements: SeekerRequirements;
  recentSearches: SavedSearch[];
  loading: boolean;
  error: string | null;
  onSubmit: (requirements: SeekerRequirements) => void;
  onLoadSavedSearch: (saved: SavedSearch) => void;
}

export const SeekerRequirementsForm: React.FC<SeekerRequirementsFormProps> = ({
  profile,
  initialRequirements,
  recentSearches,
  loading,
  error,
  onSubmit,
  onLoadSavedSearch,
}) => {
  const [req, setReq] = useState<SeekerRequirements>(initialRequirements);
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleCityChange = (city: City) => {
    setReq((prev) => ({
      ...prev,
      city,
      preferredLocalities: [],
    }));
  };

  const toggleLocality = (loc: string) => {
    setReq((prev) => {
      const exists = prev.preferredLocalities.includes(loc);
      return {
        ...prev,
        preferredLocalities: exists
          ? prev.preferredLocalities.filter((l) => l !== loc)
          : [...prev.preferredLocalities, loc],
      };
    });
  };

  const updateLifestyle = <K extends keyof SeekerRequirements['lifestyle']>(
    key: K,
    value: SeekerRequirements['lifestyle'][K]['value'],
    priority: PreferencePriority,
  ) => {
    setReq((prev) => ({
      ...prev,
      lifestyle: {
        ...prev.lifestyle,
        [key]: { value, priority },
      },
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (req.budgetMin < 2000 || req.budgetMax > 250000 || req.budgetMin > req.budgetMax) {
      setValidationError('Budget minimum must be less than or equal to budget maximum (₹2,000–₹2,50,000).');
      return;
    }
    if (req.moveInStart > req.moveInEnd) {
      setValidationError('Move-in start date must be on or before the end date.');
      return;
    }

    onSubmit(req);
  };

  const renderPriorityToggle = (
    priority: PreferencePriority,
    onChange: (p: PreferencePriority) => void,
    label: string,
  ) => (
    <div
      role="group"
      aria-label={`${label} importance`}
      className="inline-flex p-0.5 bg-slate-100 rounded-lg border border-slate-200 shrink-0"
    >
      <button
        type="button"
        onClick={() => onChange('nice_to_have')}
        className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
          priority === 'nice_to_have'
            ? 'bg-white text-slate-900 shadow-sm'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        Nice to have
      </button>
      <button
        type="button"
        onClick={() => onChange('must_have')}
        className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
          priority === 'must_have'
            ? 'bg-slate-900 text-white shadow-sm'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        Must have
      </button>
    </div>
  );

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 font-display">
          Find my flatmate
        </h1>
        <p className="text-sm text-slate-600">
          Set your hard filters and lifestyle priorities. We&apos;ll score every eligible room in{' '}
          <strong className="font-medium text-slate-900">{req.city}</strong> and show your top 3 matches.
        </p>
      </div>

      {/* Recent cached searches */}
      {recentSearches.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <Clock className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
            <span>
              Last search: <strong className="text-slate-900">{recentSearches[0].requirements.city}</strong> ·{' '}
              {formatINR(recentSearches[0].requirements.budgetMin)}–{formatINR(recentSearches[0].requirements.budgetMax)} ·{' '}
              {recentSearches[0].results.length} matches cached
            </span>
          </div>
          <button
            type="button"
            onClick={() => onLoadSavedSearch(recentSearches[0])}
            className="text-xs font-semibold text-teal-800 hover:text-teal-900 cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            View cached results
          </button>
        </div>
      )}

      {(validationError || error) && (
        <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
          {validationError || error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: City, Localities, Budget, Window */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <h2 className="text-base font-semibold text-slate-900 font-display">
            01. Location, budget & move-in window
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="req-city" className="block text-sm font-medium text-slate-700">
                City
              </label>
              <select
                id="req-city"
                value={req.city}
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
              <label htmlFor="req-room" className="block text-sm font-medium text-slate-700">
                Room type
              </label>
              <select
                id="req-room"
                value={req.roomTypeNeeded}
                onChange={(e) => setReq({ ...req, roomTypeNeeded: e.target.value as RoomType | 'any' })}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                <option value="any">Any (Private or Shared)</option>
                <option value="private">Private room only</option>
                <option value="shared">Shared room only</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="req-gpref" className="block text-sm font-medium text-slate-700">
                Flatmate gender preference
              </label>
              <select
                id="req-gpref"
                value={req.flatmateGenderPreference}
                onChange={(e) =>
                  setReq({ ...req, flatmateGenderPreference: e.target.value as GenderPreference })
                }
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                <option value="any">Any gender (Co-ed or same)</option>
                <option value="male">Male flatmates only</option>
                <option value="female">Female flatmates only</option>
              </select>
            </div>
          </div>

          {/* Localities Multi-Select */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-700">
                Preferred localities in {req.city}
              </span>
              <span className="text-xs text-slate-500">
                {req.preferredLocalities.length === 0
                  ? 'All localities considered'
                  : `${req.preferredLocalities.length} selected`}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {CITY_LOCALITIES[req.city].map((loc) => {
                const selected = req.preferredLocalities.includes(loc);
                return (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => toggleLocality(loc)}
                    className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer min-h-[38px] ${
                      selected
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {loc}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Budget & Dates */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
            <div className="space-y-1.5">
              <label htmlFor="req-bmin" className="block text-sm font-medium text-slate-700">
                Min budget (₹/mo)
              </label>
              <input
                id="req-bmin"
                type="number"
                min={2000}
                max={250000}
                step={500}
                value={req.budgetMin}
                onChange={(e) => setReq({ ...req, budgetMin: Number(e.target.value) })}
                className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-700"
                required
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="req-bmax" className="block text-sm font-medium text-slate-700">
                Max budget (₹/mo)
              </label>
              <input
                id="req-bmax"
                type="number"
                min={2000}
                max={250000}
                step={500}
                value={req.budgetMax}
                onChange={(e) => setReq({ ...req, budgetMax: Number(e.target.value) })}
                className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-700"
                required
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="req-start" className="block text-sm font-medium text-slate-700">
                Move-in earliest
              </label>
              <input
                id="req-start"
                type="date"
                value={req.moveInStart}
                onChange={(e) => setReq({ ...req, moveInStart: e.target.value })}
                className="w-full px-3 py-2.5 text-sm font-mono rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-700"
                required
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="req-end" className="block text-sm font-medium text-slate-700">
                Move-in latest
              </label>
              <input
                id="req-end"
                type="date"
                value={req.moveInEnd}
                onChange={(e) => setReq({ ...req, moveInEnd: e.target.value })}
                className="w-full px-3 py-2.5 text-sm font-mono rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-700"
                required
              />
            </div>
          </div>
        </section>

        {/* Section 2: Lifestyle Preferences with Must Have vs Nice to Have */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 font-display">
              02. Lifestyle preferences & deal-breakers
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Mark any non-negotiable preference as <strong className="text-slate-800">Must have</strong>{' '}
              to exclude incompatible flats automatically. Your profile ({profile.gender}, age {profile.age}) is matched bidirectionally.
            </p>
          </div>

          <div className="divide-y divide-slate-100">
            {/* Diet */}
            <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 flex-1">
                <label htmlFor="pref-diet" className="text-sm font-medium text-slate-800 sm:w-36">
                  Diet
                </label>
                <select
                  id="pref-diet"
                  value={req.lifestyle.diet.value}
                  onChange={(e) =>
                    updateLifestyle('diet', e.target.value as DietType | 'any', req.lifestyle.diet.priority)
                  }
                  className="px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white sm:w-52 focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  <option value="any">Any diet</option>
                  <option value="veg">Vegetarian</option>
                  <option value="eggetarian">Eggetarian</option>
                  <option value="non-veg">Non-veg friendly</option>
                </select>
              </div>
              {renderPriorityToggle(
                req.lifestyle.diet.priority,
                (p) => updateLifestyle('diet', req.lifestyle.diet.value, p),
                'Diet',
              )}
            </div>

            {/* Smoking */}
            <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 flex-1">
                <label htmlFor="pref-smoke" className="text-sm font-medium text-slate-800 sm:w-36">
                  Smoking
                </label>
                <select
                  id="pref-smoke"
                  value={req.lifestyle.smoking.value}
                  onChange={(e) =>
                    updateLifestyle(
                      'smoking',
                      e.target.value as FrequencyThree | 'any',
                      req.lifestyle.smoking.priority,
                    )
                  }
                  className="px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white sm:w-52 focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  <option value="any">No preference</option>
                  <option value="no">Strictly non-smoking</option>
                  <option value="occasionally">Occasional / balcony ok</option>
                  <option value="yes">Smoking allowed</option>
                </select>
              </div>
              {renderPriorityToggle(
                req.lifestyle.smoking.priority,
                (p) => updateLifestyle('smoking', req.lifestyle.smoking.value, p),
                'Smoking',
              )}
            </div>

            {/* Drinking */}
            <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 flex-1">
                <label htmlFor="pref-drink" className="text-sm font-medium text-slate-800 sm:w-36">
                  Drinking
                </label>
                <select
                  id="pref-drink"
                  value={req.lifestyle.drinking.value}
                  onChange={(e) =>
                    updateLifestyle(
                      'drinking',
                      e.target.value as FrequencyThree | 'any',
                      req.lifestyle.drinking.priority,
                    )
                  }
                  className="px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white sm:w-52 focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  <option value="any">No preference</option>
                  <option value="no">Teetotaler / No drinking</option>
                  <option value="occasionally">Occasional drinking ok</option>
                  <option value="yes">Drinking fine</option>
                </select>
              </div>
              {renderPriorityToggle(
                req.lifestyle.drinking.priority,
                (p) => updateLifestyle('drinking', req.lifestyle.drinking.value, p),
                'Drinking',
              )}
            </div>

            {/* Sleep schedule */}
            <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 flex-1">
                <label htmlFor="pref-sleep" className="text-sm font-medium text-slate-800 sm:w-36">
                  Sleep schedule
                </label>
                <select
                  id="pref-sleep"
                  value={req.lifestyle.sleepSchedule.value}
                  onChange={(e) =>
                    updateLifestyle(
                      'sleepSchedule',
                      e.target.value as SleepSchedule | 'any',
                      req.lifestyle.sleepSchedule.priority,
                    )
                  }
                  className="px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white sm:w-52 focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  <option value="any">Any schedule</option>
                  <option value="early_bird">Early bird</option>
                  <option value="flexible">Flexible</option>
                  <option value="night_owl">Night owl</option>
                </select>
              </div>
              {renderPriorityToggle(
                req.lifestyle.sleepSchedule.priority,
                (p) => updateLifestyle('sleepSchedule', req.lifestyle.sleepSchedule.value, p),
                'Sleep schedule',
              )}
            </div>

            {/* Cleanliness */}
            <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 flex-1">
                <label htmlFor="pref-clean" className="text-sm font-medium text-slate-800 sm:w-36">
                  Min cleanliness
                </label>
                <select
                  id="pref-clean"
                  value={req.lifestyle.cleanliness.value}
                  onChange={(e) =>
                    updateLifestyle('cleanliness', Number(e.target.value), req.lifestyle.cleanliness.priority)
                  }
                  className="px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white sm:w-52 focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  <option value={1}>1+ (Any)</option>
                  <option value={2}>2+ (Casual)</option>
                  <option value={3}>3+ (Reasonably tidy)</option>
                  <option value={4}>4+ (Clean & organized)</option>
                  <option value={5}>5 (Spotless)</option>
                </select>
              </div>
              {renderPriorityToggle(
                req.lifestyle.cleanliness.priority,
                (p) => updateLifestyle('cleanliness', req.lifestyle.cleanliness.value, p),
                'Cleanliness',
              )}
            </div>

            {/* Guests */}
            <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 flex-1">
                <label htmlFor="pref-guests" className="text-sm font-medium text-slate-800 sm:w-36">
                  Guests frequency
                </label>
                <select
                  id="pref-guests"
                  value={req.lifestyle.guestsFrequency.value}
                  onChange={(e) =>
                    updateLifestyle(
                      'guestsFrequency',
                      e.target.value as GuestsFrequency | 'any',
                      req.lifestyle.guestsFrequency.priority,
                    )
                  }
                  className="px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white sm:w-52 focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  <option value="any">Any</option>
                  <option value="never">No guests</option>
                  <option value="rarely">Rarely</option>
                  <option value="sometimes">Sometimes</option>
                  <option value="often">Often / social flat</option>
                </select>
              </div>
              {renderPriorityToggle(
                req.lifestyle.guestsFrequency.priority,
                (p) => updateLifestyle('guestsFrequency', req.lifestyle.guestsFrequency.value, p),
                'Guests',
              )}
            </div>

            {/* Pets */}
            <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 flex-1">
                <label htmlFor="pref-pets" className="text-sm font-medium text-slate-800 sm:w-36">
                  Pets
                </label>
                <select
                  id="pref-pets"
                  value={req.lifestyle.pets.value}
                  onChange={(e) =>
                    updateLifestyle(
                      'pets',
                      e.target.value as PetsPreference | 'any',
                      req.lifestyle.pets.priority,
                    )
                  }
                  className="px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white sm:w-52 focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  <option value="any">No preference</option>
                  <option value="has">Must allow my pet</option>
                  <option value="okay_with">Okay with pets</option>
                  <option value="not_okay">No pets in flat</option>
                </select>
              </div>
              {renderPriorityToggle(
                req.lifestyle.pets.priority,
                (p) => updateLifestyle('pets', req.lifestyle.pets.value, p),
                'Pets',
              )}
            </div>

            {/* Noise tolerance */}
            <div className="pt-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 flex-1">
                <label htmlFor="pref-noise" className="text-sm font-medium text-slate-800 sm:w-36">
                  Noise level
                </label>
                <select
                  id="pref-noise"
                  value={req.lifestyle.noiseTolerance.value}
                  onChange={(e) =>
                    updateLifestyle(
                      'noiseTolerance',
                      Number(e.target.value),
                      req.lifestyle.noiseTolerance.priority,
                    )
                  }
                  className="px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white sm:w-52 focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  <option value={1}>1 — Pin-drop quiet</option>
                  <option value={2}>2 — Calm & quiet</option>
                  <option value={3}>3 — Moderate</option>
                  <option value={4}>4 — Lively</option>
                  <option value={5}>5 — Anything goes</option>
                </select>
              </div>
              {renderPriorityToggle(
                req.lifestyle.noiseTolerance.priority,
                (p) => updateLifestyle('noiseTolerance', req.lifestyle.noiseTolerance.value, p),
                'Noise level',
              )}
            </div>
          </div>
        </section>

        <div className="flex items-center justify-end">
          <button
            type="submit"
            disabled={loading}
            className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 px-7 py-3 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{loading ? 'Scoring & analyzing your top 3...' : 'Find my top 3 matches'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
