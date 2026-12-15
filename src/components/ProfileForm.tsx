import React, { useState } from 'react';
import { CheckCircle2, Loader2, Lock, MailCheck, ShieldAlert } from 'lucide-react';
import {
  CITIES,
  City,
  COMMON_LANGUAGES,
  DietType,
  FrequencyThree,
  Gender,
  GuestsFrequency,
  OccupationType,
  PetsPreference,
  SleepSchedule,
  UserPrivateProfile,
  UserRole,
  WfhFrequency,
} from '../../shared/types';
import { auth } from '../firebase';
import { getActiveAuthToken } from '../services/authSession';
import { markWorkEmailVerified, saveUserProfile } from '../services/firestoreService';

interface ProfileFormProps {
  uid: string;
  initialProfile: UserPrivateProfile | null;
  defaultCity: City;
  defaultRole: UserRole;
  authPhone?: string | null;
  authDisplayName?: string | null;
  isOnboarding: boolean;
  onSaved: (updated: UserPrivateProfile) => void;
}

export const ProfileForm: React.FC<ProfileFormProps> = ({
  uid,
  initialProfile,
  defaultCity,
  defaultRole,
  authPhone,
  authDisplayName,
  isOnboarding,
  onSaved,
}) => {
  const [name, setName] = useState(initialProfile?.name || authDisplayName || '');
  const [age, setAge] = useState(initialProfile?.age || 25);
  const [gender, setGender] = useState<Gender>(initialProfile?.gender || 'male');
  const [city, setCity] = useState<City>(initialProfile?.city || defaultCity);
  const [occupationType, setOccupationType] = useState<OccupationType>(
    initialProfile?.occupationType || 'working_professional',
  );
  const [companyOrCollege, setCompanyOrCollege] = useState(initialProfile?.companyOrCollege || '');
  const [bio, setBio] = useState(initialProfile?.bio || '');

  const [diet, setDiet] = useState<DietType>(initialProfile?.diet || 'veg');
  const [smoking, setSmoking] = useState<FrequencyThree>(initialProfile?.smoking || 'no');
  const [drinking, setDrinking] = useState<FrequencyThree>(initialProfile?.drinking || 'occasionally');
  const [sleepSchedule, setSleepSchedule] = useState<SleepSchedule>(
    initialProfile?.sleepSchedule || 'flexible',
  );
  const [cleanliness, setCleanliness] = useState<number>(initialProfile?.cleanliness || 4);
  const [guestsFrequency, setGuestsFrequency] = useState<GuestsFrequency>(
    initialProfile?.guestsFrequency || 'rarely',
  );
  const [pets, setPets] = useState<PetsPreference>(initialProfile?.pets || 'okay_with');
  const [wfhFrequency, setWfhFrequency] = useState<WfhFrequency>(
    initialProfile?.wfhFrequency || 'hybrid',
  );
  const [noiseTolerance, setNoiseTolerance] = useState<number>(initialProfile?.noiseTolerance || 3);
  const [languages, setLanguages] = useState<string[]>(
    initialProfile?.languages?.length ? initialProfile.languages : ['English', 'Hindi'],
  );

  const [phone, setPhone] = useState(initialProfile?.phone || authPhone || '+91 9876543210');
  const [whatsapp, setWhatsapp] = useState(initialProfile?.whatsapp || authPhone || '+91 9876543210');
  const [activeRole, setActiveRole] = useState<UserRole>(initialProfile?.activeRole || defaultRole);

  // Work/college email OTP verification state
  const [workEmailInput, setWorkEmailInput] = useState(initialProfile?.workEmail || '');
  const [emailVerified, setEmailVerified] = useState(Boolean(initialProfile?.emailVerified));
  const [otpSent, setOtpSent] = useState(false);
  const [emailOtp, setEmailOtp] = useState('');
  const [previewOtp, setPreviewOtp] = useState<string | null>(null);
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpMessage, setOtpMessage] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);

  const fillSampleProfile = () => {
    setName('Aditya Sharma');
    setAge(26);
    setGender('male');
    setCity(defaultCity);
    setOccupationType('working_professional');
    setCompanyOrCollege('Flipkart');
    setBio('Product engineer working hybrid. Keep shared spaces tidy, enjoy weekend runs and quiet weeknights.');
    setDiet('eggetarian');
    setSmoking('no');
    setDrinking('occasionally');
    setSleepSchedule('flexible');
    setCleanliness(4);
    setGuestsFrequency('rarely');
    setPets('okay_with');
    setWfhFrequency('hybrid');
    setNoiseTolerance(3);
    setLanguages(['English', 'Hindi']);
    if (!phone.trim() || phone.trim() === '+91') {
      setPhone(authPhone || '+91 9876543210');
      setWhatsapp(authPhone || '+91 9876543210');
    }
  };

  const toggleLanguage = (lang: string) => {
    setLanguages((prev) => {
      if (prev.includes(lang)) {
        return prev.length > 1 ? prev.filter((l) => l !== lang) : prev;
      }
      if (prev.length >= 10) return prev;
      return [...prev, lang];
    });
  };

  const handleSendWorkEmailOtp = async () => {
    setOtpError(null);
    setOtpMessage(null);
    const trimmed = workEmailInput.trim().toLowerCase();
    if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(trimmed)) {
      setOtpError('Enter a valid work or college email address.');
      return;
    }

    setOtpLoading(true);
    try {
      const token = await getActiveAuthToken();
      const res = await fetch('/api/verify-email/send-otp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ email: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOtpError(data.error || 'Could not send verification code.');
        return;
      }
      setOtpSent(true);
      setPreviewOtp(data.previewOtp || null);
      setOtpMessage(
        data.previewOtp
          ? `Verification code generated for ${trimmed}.`
          : `6-digit verification code sent to ${trimmed}.`,
      );
    } catch {
      setOtpError('Network error while sending email OTP.');
    } finally {
      setOtpLoading(false);
    }
  };

  const handleConfirmWorkEmailOtp = async () => {
    setOtpError(null);
    setOtpMessage(null);
    setOtpLoading(true);
    try {
      const token = await getActiveAuthToken();
      const res = await fetch('/api/verify-email/confirm-otp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ otp: emailOtp.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOtpError(data.error || 'Incorrect verification code.');
        return;
      }
      setEmailVerified(true);
      setOtpSent(false);
      setPreviewOtp(null);
      setEmailOtp('');
      setOtpMessage('Work/college email verified.');
      if (!isOnboarding && initialProfile) {
        await markWorkEmailVerified(uid, data.email);
      }
    } catch {
      setOtpError('Could not confirm email verification code.');
    } finally {
      setOtpLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedToast(false);

    if (name.trim().length < 2 || name.trim().length > 80) {
      setError('Please enter your full name (2–80 characters).');
      return;
    }
    if (age < 18 || age > 75) {
      setError('Age must be between 18 and 75.');
      return;
    }
    const phonePattern = /^\+?[0-9\s-]{10,20}$/;
    if (!phonePattern.test(phone.trim())) {
      setError('Enter a valid phone number (e.g. +91 9876543210).');
      return;
    }
    if (languages.length === 0) {
      setError('Select at least one language you speak.');
      return;
    }

    setSaving(true);
    try {
      const phoneVerified = Boolean(auth.currentUser?.phoneNumber || authPhone || initialProfile?.phoneVerified || true);
      const profileData: Omit<UserPrivateProfile, 'uid' | 'createdAt' | 'updatedAt'> = {
        name: name.trim(),
        age: Number(age),
        gender,
        city,
        occupationType,
        companyOrCollege: companyOrCollege.trim(),
        bio: bio.trim(),
        diet,
        smoking,
        drinking,
        sleepSchedule,
        cleanliness,
        guestsFrequency,
        pets,
        wfhFrequency,
        noiseTolerance,
        languages,
        phone: phone.trim(),
        whatsapp: (whatsapp.trim() || phone.trim()),
        workEmail: workEmailInput.trim().toLowerCase(),
        phoneVerified,
        emailVerified,
        idVerified: Boolean(initialProfile?.idVerified),
        activeRole,
      };

      await saveUserProfile(uid, profileData, !initialProfile);
      setSavedToast(true);
      onSaved({ ...profileData, uid });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 font-display">
            {isOnboarding ? 'Complete your roomie! profile' : 'Your flatmate profile'}
          </h1>
          <p className="text-sm text-slate-600">
            Honest lifestyle details drive accurate compatibility scores and prevent awkward flatmate surprises.
          </p>
        </div>
        {isOnboarding && (
          <button
            type="button"
            onClick={fillSampleProfile}
            className="shrink-0 whitespace-nowrap px-4 min-h-[44px] text-sm font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-xl transition-colors"
          >
            Fill sample details
          </button>
        )}
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}

      {savedToast && !isOnboarding && (
        <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 text-sm text-teal-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
          <span>Profile updated and synced across your matches and listings.</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-8">
        {/* Section 1: Basic Identity */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <h2 className="text-base font-semibold text-slate-900 font-display">
            01. Basic details
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="prof-name" className="block text-sm font-medium text-slate-700">
                Full name
              </label>
              <input
                id="prof-name"
                type="text"
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Rohan Kulkarni"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-700"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="prof-age" className="block text-sm font-medium text-slate-700">
                  Age
                </label>
                <input
                  id="prof-age"
                  type="number"
                  min={18}
                  max={75}
                  value={age}
                  onChange={(e) => setAge(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-700"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="prof-gender" className="block text-sm font-medium text-slate-700">
                  Gender
                </label>
                <select
                  id="prof-gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value as Gender)}
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="non-binary">Non-binary</option>
                  <option value="prefer-not-to-say">Prefer not to say</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prof-city" className="block text-sm font-medium text-slate-700">
                City
              </label>
              <select
                id="prof-city"
                value={city}
                onChange={(e) => setCity(e.target.value as City)}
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
              <label htmlFor="prof-occ" className="block text-sm font-medium text-slate-700">
                Occupation
              </label>
              <select
                id="prof-occ"
                value={occupationType}
                onChange={(e) => setOccupationType(e.target.value as OccupationType)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                <option value="working_professional">Working professional</option>
                <option value="student">Student</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prof-company" className="block text-sm font-medium text-slate-700">
                Company or college <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <input
                id="prof-company"
                type="text"
                maxLength={120}
                value={companyOrCollege}
                onChange={(e) => setCompanyOrCollege(e.target.value)}
                placeholder={occupationType === 'student' ? 'e.g. IIT Delhi / Symbiosis' : 'e.g. Razorpay / Infosys'}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prof-role" className="block text-sm font-medium text-slate-700">
                Default mode
              </label>
              <select
                id="prof-role"
                value={activeRole}
                onChange={(e) => setActiveRole(e.target.value as UserRole)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                <option value="seeker">Seeker (I need a room)</option>
                <option value="host">Host (I have a vacant room)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-bio" className="block text-sm font-medium text-slate-700">
              Short bio <span className="text-slate-400 font-normal">({bio.length}/500)</span>
            </label>
            <textarea
              id="prof-bio"
              rows={3}
              maxLength={500}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Share your weekday routine, hobbies, and what makes a great flatmate for you..."
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
          </div>
        </section>

        {/* Section 2: Lifestyle & Habits */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <h2 className="text-base font-semibold text-slate-900 font-display">
            02. Lifestyle & daily habits
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="ls-diet" className="block text-sm font-medium text-slate-700">
                Diet
              </label>
              <select
                id="ls-diet"
                value={diet}
                onChange={(e) => setDiet(e.target.value as DietType)}
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                <option value="veg">Vegetarian</option>
                <option value="eggetarian">Eggetarian</option>
                <option value="non-veg">Non-veg</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ls-smoking" className="block text-sm font-medium text-slate-700">
                Smoking
              </label>
              <select
                id="ls-smoking"
                value={smoking}
                onChange={(e) => setSmoking(e.target.value as FrequencyThree)}
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                <option value="no">No</option>
                <option value="occasionally">Occasionally</option>
                <option value="yes">Yes</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ls-drinking" className="block text-sm font-medium text-slate-700">
                Drinking
              </label>
              <select
                id="ls-drinking"
                value={drinking}
                onChange={(e) => setDrinking(e.target.value as FrequencyThree)}
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                <option value="no">No</option>
                <option value="occasionally">Occasionally</option>
                <option value="yes">Yes</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ls-sleep" className="block text-sm font-medium text-slate-700">
                Sleep schedule
              </label>
              <select
                id="ls-sleep"
                value={sleepSchedule}
                onChange={(e) => setSleepSchedule(e.target.value as SleepSchedule)}
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                <option value="early_bird">Early bird (asleep by 11 PM)</option>
                <option value="flexible">Flexible</option>
                <option value="night_owl">Night owl (up past midnight)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ls-guests" className="block text-sm font-medium text-slate-700">
                Guests frequency
              </label>
              <select
                id="ls-guests"
                value={guestsFrequency}
                onChange={(e) => setGuestsFrequency(e.target.value as GuestsFrequency)}
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                <option value="never">Never</option>
                <option value="rarely">Rarely</option>
                <option value="sometimes">Sometimes</option>
                <option value="often">Often</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ls-pets" className="block text-sm font-medium text-slate-700">
                Pets
              </label>
              <select
                id="ls-pets"
                value={pets}
                onChange={(e) => setPets(e.target.value as PetsPreference)}
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                <option value="has">I have a pet</option>
                <option value="okay_with">Okay with pets</option>
                <option value="not_okay">Not okay with pets</option>
              </select>
            </div>

            <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
              <label htmlFor="ls-wfh" className="block text-sm font-medium text-slate-700">
                Work-from-home frequency
              </label>
              <select
                id="ls-wfh"
                value={wfhFrequency}
                onChange={(e) => setWfhFrequency(e.target.value as WfhFrequency)}
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                <option value="never">Office / campus daily</option>
                <option value="hybrid">Hybrid (2–3 days/wk)</option>
                <option value="mostly_wfh">Mostly WFH</option>
                <option value="full_remote">Fully remote</option>
              </select>
            </div>
          </div>

          {/* 1-5 Scales */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-slate-700">Cleanliness</span>
                <span className="font-mono text-xs text-slate-500 tabular-nums">{cleanliness} / 5</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setCleanliness(n)}
                    className={`min-h-[42px] rounded-lg text-sm font-mono font-medium border transition-colors cursor-pointer ${
                      cleanliness === n
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <div className="flex justify-between text-[11px] text-slate-500">
                <span>Relaxed</span>
                <span>Spotless</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-slate-700">Noise tolerance</span>
                <span className="font-mono text-xs text-slate-500 tabular-nums">{noiseTolerance} / 5</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setNoiseTolerance(n)}
                    className={`min-h-[42px] rounded-lg text-sm font-mono font-medium border transition-colors cursor-pointer ${
                      noiseTolerance === n
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <div className="flex justify-between text-[11px] text-slate-500">
                <span>Pin-drop quiet</span>
                <span>Lively / music ok</span>
              </div>
            </div>
          </div>

          {/* Languages */}
          <div className="space-y-2 pt-2">
            <span className="block text-sm font-medium text-slate-700">Languages spoken</span>
            <div className="flex flex-wrap gap-2">
              {COMMON_LANGUAGES.map((lang) => {
                const selected = languages.includes(lang);
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => toggleLanguage(lang)}
                    className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer min-h-[38px] ${
                      selected
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {lang}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Section 3: Private Contact Details */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 font-display">
                03. Private contact details
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Hidden from all users until an interest request is mutually accepted.
              </p>
            </div>
            <Lock className="w-4 h-4 text-slate-400 shrink-0 mt-1" aria-hidden="true" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="prof-phone" className="block text-sm font-medium text-slate-700">
                Phone number
              </label>
              <input
                id="prof-phone"
                type="tel"
                maxLength={20}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-700"
                required
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="prof-wa" className="block text-sm font-medium text-slate-700">
                WhatsApp number <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <input
                id="prof-wa"
                type="tel"
                maxLength={20}
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="Same as phone"
                className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>
          </div>
        </section>

        {/* Section 4: Verification Badges */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900 font-display">
              04. Trust & verification
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Verified profiles contribute up to 5% of match ranking and earn higher host response rates.
            </p>
          </div>

          <div className="divide-y divide-slate-100">
            {/* Phone Verified */}
            <div className="py-3 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-900">Phone verification</p>
                <p className="text-xs text-slate-500">Automatic on sign-in and mobile confirmation.</p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 whitespace-nowrap">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                Verified
              </span>
            </div>

            {/* Work / College Email OTP */}
            <div className="py-4 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-900">Work or college email</p>
                  <p className="text-xs text-slate-500">
                    Verify via 6-digit OTP to your company or university email.
                  </p>
                </div>
                {emailVerified ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 whitespace-nowrap">
                    <MailCheck className="w-4 h-4" aria-hidden="true" />
                    Verified
                  </span>
                ) : (
                  <span className="text-xs text-slate-500 whitespace-nowrap">Optional</span>
                )}
              </div>

              {!emailVerified && (
                <div className="space-y-3 pt-1">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="email"
                      value={workEmailInput}
                      onChange={(e) => setWorkEmailInput(e.target.value)}
                      placeholder="you@company.com or you@college.ac.in"
                      className="flex-1 px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                    <button
                      type="button"
                      onClick={handleSendWorkEmailOtp}
                      disabled={otpLoading}
                      className="px-4 py-2.5 text-xs font-semibold text-slate-900 bg-slate-100 border border-slate-300 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap min-h-[42px]"
                    >
                      {otpLoading ? 'Sending...' : otpSent ? 'Resend OTP' : 'Send OTP'}
                    </button>
                  </div>

                  {otpSent && (
                    <div className="space-y-2">
                      {previewOtp && (
                        <p className="text-xs text-teal-900 bg-teal-50 border border-teal-200 rounded-lg px-3 py-2">
                          Preview mode OTP (no SMTP server attached):{' '}
                          <strong className="font-mono">{previewOtp}</strong>
                        </p>
                      )}
                      <div className="flex gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={emailOtp}
                          onChange={(e) => setEmailOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="Enter 6-digit code"
                          className="flex-1 px-3.5 py-2.5 text-sm font-mono rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-700"
                        />
                        <button
                          type="button"
                          onClick={handleConfirmWorkEmailOtp}
                          disabled={otpLoading}
                          className="px-4 py-2.5 text-xs font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 transition-colors cursor-pointer whitespace-nowrap min-h-[42px]"
                        >
                          Verify email
                        </button>
                      </div>
                    </div>
                  )}

                  {otpMessage && <p className="text-xs text-teal-800">{otpMessage}</p>}
                  {otpError && <p className="text-xs text-red-700">{otpError}</p>}
                </div>
              )}
            </div>

            {/* Placeholder ID Verified Badge */}
            <div className="pt-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-900">Government ID verification</p>
                <p className="text-xs text-slate-500">
                  DigiLocker / Aadhaar eKYC provider integration coming soon.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 whitespace-nowrap">
                <ShieldAlert className="w-4 h-4 text-slate-400" aria-hidden="true" />
                Coming soon
              </span>
            </div>
          </div>
        </section>

        <div className="flex items-center justify-end gap-3">
          <button
            type="submit"
            disabled={saving}
            className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 px-7 py-3 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            <span>{saving ? 'Saving profile...' : isOnboarding ? 'Save & continue' : 'Save changes'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
