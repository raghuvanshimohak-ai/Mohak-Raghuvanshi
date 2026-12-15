import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Flag,
  Loader2,
  Lock,
  MessageCircle,
  MessageSquare,
  Phone,
  Send,
  ShieldCheck,
} from 'lucide-react';
import {
  formatINR,
  InterestRequest,
  labelize,
  Listing,
  PublicProfile,
  RevealedContact,
  sanitizePhoneForWhatsApp,
  UserPrivateProfile,
} from '../../shared/types';
import {
  blockUser,
  fetchRevealedContact,
  sendInterestRequest,
  submitReport,
} from '../services/firestoreService';
import { SafeImage } from './SafeImage';

interface ListingDetailPageProps {
  listing: Listing;
  hostProfile: PublicProfile;
  currentUserProfile: UserPrivateProfile | null;
  existingInterest: InterestRequest | null;
  dailyInterestCount: number;
  onBack: () => void;
  onRequireSignIn: () => void;
  onInterestSent: () => void;
  onHostBlocked: (hostUid: string) => void;
  onEditOwnListing: (listing: Listing) => void;
  onOpenChat?: (interestId: string) => void;
  onSwitchToPublisher?: () => Promise<void>;
}

export const ListingDetailPage: React.FC<ListingDetailPageProps> = ({
  listing,
  hostProfile,
  currentUserProfile,
  existingInterest,
  dailyInterestCount,
  onBack,
  onRequireSignIn,
  onInterestSent,
  onHostBlocked,
  onEditOwnListing,
  onOpenChat,
  onSwitchToPublisher,
}) => {
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successNote, setSuccessNote] = useState<string | null>(null);

  const [revealedContact, setRevealedContact] = useState<RevealedContact | null>(null);

  // Report & Block UI state
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportTargetType, setReportTargetType] = useState<'listing' | 'user'>('listing');
  const [reportReason, setReportReason] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [blockBusy, setBlockBusy] = useState(false);

  const isOwnListing = currentUserProfile?.uid === listing.hostUid;
  const photos = listing.photoUrls.length > 0 ? listing.photoUrls : [''];

  useEffect(() => {
    let active = true;
    if (existingInterest && existingInterest.status === 'accepted') {
      fetchRevealedContact(existingInterest, listing.hostUid)
        .then((contact) => {
          if (active) setRevealedContact(contact);
        })
        .catch(() => {
          // ignore silent fetch failure
        });
    } else {
      setRevealedContact(null);
    }
    return () => {
      active = false;
    };
  }, [existingInterest, listing.hostUid]);

  const handleSendInterest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserProfile) {
      onRequireSignIn();
      return;
    }
    setError(null);
    setSuccessNote(null);

    if (message.trim().length < 5) {
      setError('Write a brief intro note (at least 5 characters) so the host knows your move-in plan.');
      return;
    }

    setSending(true);
    try {
      await sendInterestRequest({
        seeker: currentUserProfile,
        listing,
        hostProfile,
        message: message.trim(),
      });
      setMessage('');
      setSuccessNote('Interest request sent. Contact details will unlock as soon as the host accepts.');
      onInterestSent();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send interest request.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserProfile) {
      onRequireSignIn();
      return;
    }
    if (reportReason.trim().length < 5) {
      setError('Please provide a brief reason for your report.');
      return;
    }
    setReportBusy(true);
    setError(null);
    try {
      await submitReport({
        reporterUid: currentUserProfile.uid,
        targetType: reportTargetType,
        targetId: reportTargetType === 'listing' ? listing.id : listing.hostUid,
        reason: reportReason.trim(),
      });
      setShowReportModal(false);
      setReportReason('');
      setSuccessNote('Thank you. Your report has been recorded for review.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit report.');
    } finally {
      setReportBusy(false);
    }
  };

  const handleBlockHost = async () => {
    if (!currentUserProfile) {
      onRequireSignIn();
      return;
    }
    setBlockBusy(true);
    setError(null);
    try {
      await blockUser(currentUserProfile.uid, listing.hostUid, hostProfile.name);
      onHostBlocked(listing.hostUid);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not block user.');
      setBlockBusy(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Back</span>
      </button>

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}

      {successNote && (
        <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 text-sm text-teal-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
          <span>{successNote}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left column: Photos & full flat specs */}
        <div className="lg:col-span-7 space-y-6">
          {/* Gallery */}
          <div className="space-y-3">
            <div className="aspect-[16/10] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
              <SafeImage
                src={photos[activePhotoIdx] || photos[0]}
                alt={`${listing.title} — photo ${activePhotoIdx + 1}`}
                className="w-full h-full object-cover"
              />
            </div>

            {photos.length > 1 && (
              <div className="grid grid-cols-6 gap-2">
                {photos.map((url, idx) => (
                  <button
                    key={`${url}-${idx}`}
                    type="button"
                    onClick={() => setActivePhotoIdx(idx)}
                    aria-label={`Show photo ${idx + 1}`}
                    className={`aspect-[4/3] rounded-lg overflow-hidden border-2 transition-colors cursor-pointer ${
                      activePhotoIdx === idx ? 'border-teal-700' : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                  >
                    <SafeImage src={url} alt={`Thumbnail ${idx + 1}`} />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Core Header & Specs */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div className="space-y-2">
              <p className="text-xs font-medium text-teal-800">
                {listing.city} · {listing.locality} · Available from {listing.availableFrom}
              </p>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 font-display">
                {listing.title}
              </h1>
              <p className="text-sm text-slate-600">
                {labelize(listing.roomType)} · {listing.flatType} · {labelize(listing.furnishing)} ·
                Looking for {labelize(listing.genderPreference)} flatmate
              </p>
            </div>

            {/* Key numbers */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100">
              <div>
                <p className="text-xs text-slate-500">Monthly rent</p>
                <p className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                  {formatINR(listing.monthlyRent)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Security deposit</p>
                <p className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                  {formatINR(listing.securityDeposit)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Current flatmates</p>
                <p className="text-sm font-semibold text-slate-900 mt-1">
                  {listing.currentFlatmatesCount} (
                  {listing.currentFlatmatesGenders.map((g) => labelize(g)).join(', ')})
                </p>
              </div>
            </div>

            {/* Flatmates Vibe */}
            <div className="pt-4 border-t border-slate-100 space-y-1.5">
              <h2 className="text-sm font-semibold text-slate-900 font-display">
                Flatmates & house vibe
              </h2>
              <p className="text-sm text-slate-700 leading-relaxed">{listing.flatmatesVibe}</p>
            </div>

            {/* House rules */}
            <div className="pt-4 border-t border-slate-100 space-y-2.5">
              <h2 className="text-sm font-semibold text-slate-900 font-display">House rules</h2>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                  <span className="text-slate-500 block">Smoking</span>
                  <span className="font-semibold text-slate-900 mt-0.5 block">
                    {labelize(listing.houseRules.smokingAllowed)}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                  <span className="text-slate-500 block">Pets</span>
                  <span className="font-semibold text-slate-900 mt-0.5 block">
                    {listing.houseRules.petsAllowed ? 'Pets allowed' : 'No pets'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                  <span className="text-slate-500 block">Guests</span>
                  <span className="font-semibold text-slate-900 mt-0.5 block">
                    {labelize(listing.houseRules.guestsPolicy)}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                  <span className="text-slate-500 block">Kitchen / Diet</span>
                  <span className="font-semibold text-slate-900 mt-0.5 block">
                    {labelize(listing.houseRules.dietRule)}
                  </span>
                </div>
              </div>
            </div>

            {/* Amenities */}
            <div className="pt-4 border-t border-slate-100 space-y-2">
              <h2 className="text-sm font-semibold text-slate-900 font-display">Amenities</h2>
              <p className="text-sm text-slate-700 leading-relaxed">
                {listing.amenities.join(' · ')}
              </p>
            </div>
          </div>
        </div>

        {/* Right column: Host Profile + Interest Request / Contact Reveal */}
        <div className="lg:col-span-5 space-y-6">
          {/* Host Profile Card */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-slate-500">Listed by current resident</p>
                <h2 className="text-lg font-bold text-slate-900 font-display mt-0.5">
                  {hostProfile.name}, {hostProfile.age}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {labelize(hostProfile.occupationType)}
                  {hostProfile.companyOrCollege ? ` · ${hostProfile.companyOrCollege}` : ''}
                </p>
              </div>

              <div className="text-right text-xs text-teal-800 font-medium space-y-0.5 shrink-0">
                {hostProfile.phoneVerified && (
                  <div className="inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Phone verified</span>
                  </div>
                )}
                {hostProfile.emailVerified && (
                  <div className="block text-teal-700">Work/Edu verified</div>
                )}
                {hostProfile.idVerified && (
                  <div className="block text-slate-700">ID verified</div>
                )}
              </div>
            </div>

            {hostProfile.bio && (
              <p className="text-sm text-slate-700 leading-relaxed">{hostProfile.bio}</p>
            )}

            <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-y-2 gap-x-4 text-xs">
              <div>
                <span className="text-slate-500">Diet: </span>
                <span className="font-medium text-slate-900">{labelize(hostProfile.diet)}</span>
              </div>
              <div>
                <span className="text-slate-500">Sleep: </span>
                <span className="font-medium text-slate-900">{labelize(hostProfile.sleepSchedule)}</span>
              </div>
              <div>
                <span className="text-slate-500">Smoking: </span>
                <span className="font-medium text-slate-900">{labelize(hostProfile.smoking)}</span>
              </div>
              <div>
                <span className="text-slate-500">Drinking: </span>
                <span className="font-medium text-slate-900">{labelize(hostProfile.drinking)}</span>
              </div>
              <div>
                <span className="text-slate-500">Cleanliness: </span>
                <span className="font-mono font-medium text-slate-900">{hostProfile.cleanliness}/5</span>
              </div>
              <div>
                <span className="text-slate-500">Noise: </span>
                <span className="font-mono font-medium text-slate-900">{hostProfile.noiseTolerance}/5</span>
              </div>
              <div>
                <span className="text-slate-500">WFH: </span>
                <span className="font-medium text-slate-900">{labelize(hostProfile.wfhFrequency)}</span>
              </div>
              <div>
                <span className="text-slate-500">Pets: </span>
                <span className="font-medium text-slate-900">{labelize(hostProfile.pets)}</span>
              </div>
            </div>

            <div className="text-xs text-slate-500 pt-1">
              Languages: <span className="text-slate-800">{hostProfile.languages.join(', ')}</span>
            </div>
          </section>

          {/* Interest Request / Contact Reveal Card */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            {isOwnListing ? (
              <div className="space-y-3">
                <h2 className="text-base font-semibold text-slate-900 font-display">
                  This is your listing
                </h2>
                <p className="text-xs text-slate-600">
                  Status: <strong className="text-slate-900">{labelize(listing.status)}</strong>
                </p>
                <button
                  type="button"
                  onClick={() => onEditOwnListing(listing)}
                  className="w-full min-h-[44px] px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 cursor-pointer"
                >
                  Edit listing
                </button>
              </div>
            ) : existingInterest ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900 font-display">
                    Interest request
                  </h2>
                  <span
                    className={`text-xs font-semibold ${
                      existingInterest.status === 'accepted'
                        ? 'text-teal-800'
                        : existingInterest.status === 'declined'
                          ? 'text-red-700'
                          : 'text-amber-700'
                    }`}
                  >
                    Status: {existingInterest.status.charAt(0).toUpperCase() + existingInterest.status.slice(1)}
                  </span>
                </div>

                <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200/70 rounded-xl p-3">
                  Your note: &ldquo;{existingInterest.message}&rdquo;
                </p>

                {existingInterest.status === 'accepted' ? (
                  <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 space-y-3">
                    <p className="text-xs font-semibold text-teal-900">
                      Approved · Live chat &amp; contact unlocked
                    </p>
                    {revealedContact && (
                      <div className="space-y-1 text-sm font-mono tabular-nums text-slate-900">
                        <div>Phone: {revealedContact.phone}</div>
                        {revealedContact.whatsapp && (
                          <div>WhatsApp: {revealedContact.whatsapp}</div>
                        )}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2 pt-1">
                      {onOpenChat && (
                        <button
                          type="button"
                          onClick={() => onOpenChat(existingInterest.id)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0D1B2A] rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                        >
                          <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Open Live Chat</span>
                        </button>
                      )}
                      {revealedContact && (
                        <>
                          <a
                            href={`tel:${revealedContact.phone.replace(/\s+/g, '')}`}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap"
                          >
                            <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Call publisher</span>
                          </a>
                          <a
                            href={`https://wa.me/${sanitizePhoneForWhatsApp(revealedContact.whatsapp || revealedContact.phone)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-900 bg-white border border-teal-300 rounded-lg hover:bg-teal-100/50 whitespace-nowrap"
                          >
                            <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>WhatsApp</span>
                          </a>
                        </>
                      )}
                    </div>
                  </div>
                ) : existingInterest.status === 'pending' ? (
                  <div className="space-y-3">
                    <div className="flex items-start gap-2.5 text-xs text-slate-600">
                      <Lock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        The property publisher will review your profile and approve your request. You&apos;ll get an instant notification once approved so you can start chatting.
                      </span>
                    </div>
                    {onSwitchToPublisher && (
                      <button
                        type="button"
                        onClick={onSwitchToPublisher}
                        className="w-full min-h-[40px] px-3.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-xl hover:bg-teal-100/70 transition-colors cursor-pointer"
                      >
                        Switch to Publisher Account to review &amp; approve
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-slate-600">
                    This host declined the request. Keep exploring other high-compatibility matches.
                  </p>
                )}
              </div>
            ) : (
              <form onSubmit={handleSendInterest} className="space-y-4">
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-slate-900 font-display">
                    Interested in this room?
                  </h2>
                  <p className="text-xs text-slate-500">
                    Send a short introduction. Phone & WhatsApp unlock only after {hostProfile.name.split(' ')[0]} accepts.
                  </p>
                </div>

                {currentUserProfile ? (
                  <>
                    <div className="space-y-1.5">
                      <label htmlFor="int-msg" className="block text-xs font-medium text-slate-700">
                        Message to {hostProfile.name.split(' ')[0]}
                      </label>
                      <textarea
                        id="int-msg"
                        rows={3}
                        maxLength={500}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder={`Hi ${hostProfile.name.split(' ')[0]}, I'm looking to move into ${listing.locality} around ${listing.availableFrom}. Would love to visit the flat this weekend!`}
                        className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-700"
                        required
                      />
                      <p className="text-[11px] text-slate-500 font-mono">
                        {Math.max(0, 10 - dailyInterestCount)} of 10 daily requests remaining
                      </p>
                    </div>

                    <button
                      type="submit"
                      disabled={sending || dailyInterestCount >= 10}
                      className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      {sending ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Send className="w-4 h-4" aria-hidden="true" />
                      )}
                      <span>{sending ? 'Sending request...' : 'Send interest request'}</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={onRequireSignIn}
                    className="w-full min-h-[46px] px-5 py-3 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 transition-colors cursor-pointer"
                  >
                    Sign in to send interest
                  </button>
                )}
              </form>
            )}
          </section>

          {/* Safety Actions: Report & Block */}
          {!isOwnListing && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-xs text-slate-500">
              <button
                type="button"
                onClick={() => {
                  if (!currentUserProfile) {
                    onRequireSignIn();
                    return;
                  }
                  setReportTargetType('listing');
                  setShowReportModal(true);
                }}
                className="inline-flex items-center gap-1.5 hover:text-slate-900 cursor-pointer py-1"
              >
                <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Report listing or broker</span>
              </button>

              {!confirmBlock ? (
                <button
                  type="button"
                  onClick={() => {
                    if (!currentUserProfile) {
                      onRequireSignIn();
                      return;
                    }
                    setConfirmBlock(true);
                  }}
                  className="inline-flex items-center gap-1.5 hover:text-red-700 cursor-pointer py-1"
                >
                  <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Block {hostProfile.name.split(' ')[0]}</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-red-700 font-medium">Confirm block?</span>
                  <button
                    type="button"
                    disabled={blockBusy}
                    onClick={handleBlockHost}
                    className="px-2.5 py-1 bg-red-600 text-white rounded-md font-semibold hover:bg-red-700 cursor-pointer"
                  >
                    {blockBusy ? 'Blocking...' : 'Yes, block'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmBlock(false)}
                    className="text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Report Modal */}
      {showReportModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-modal-title"
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSubmitReport}
            className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
          >
            <h3 id="report-modal-title" className="text-lg font-bold text-slate-900 font-display">
              Report an issue
            </h3>

            <div className="space-y-1.5">
              <label htmlFor="rep-type" className="block text-xs font-medium text-slate-700">
                What are you reporting?
              </label>
              <select
                id="rep-type"
                value={reportTargetType}
                onChange={(e) => setReportTargetType(e.target.value as 'listing' | 'user')}
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-white"
              >
                <option value="listing">This room listing (broker / misleading info)</option>
                <option value="user">Host profile ({hostProfile.name})</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="rep-reason" className="block text-xs font-medium text-slate-700">
                Reason
              </label>
              <textarea
                id="rep-reason"
                rows={3}
                maxLength={500}
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="e.g. Suspected broker asking for brokerage fee, inaccurate rent, inappropriate behavior..."
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-700"
                required
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reportBusy}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                {reportBusy ? 'Submitting...' : 'Submit report'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
