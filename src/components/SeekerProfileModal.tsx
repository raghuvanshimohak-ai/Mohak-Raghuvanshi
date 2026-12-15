import React, { useEffect, useState } from 'react';
import { Check, CheckCircle2, Loader2, MessageSquare, ShieldCheck, X } from 'lucide-react';
import { formatINR, InterestRequest, labelize, PublicProfile } from '../../shared/types';
import { fetchPublicProfileByUid } from '../services/firestoreService';

interface SeekerProfileModalProps {
  interest: InterestRequest;
  initialProfile?: PublicProfile | null;
  busy: boolean;
  onClose: () => void;
  onApprove: (interest: InterestRequest) => Promise<void>;
  onDecline: (interest: InterestRequest) => Promise<void>;
  onOpenChat: (interest: InterestRequest) => void;
}

export const SeekerProfileModal: React.FC<SeekerProfileModalProps> = ({
  interest,
  initialProfile,
  busy,
  onClose,
  onApprove,
  onDecline,
  onOpenChat,
}) => {
  const [profile, setProfile] = useState<PublicProfile | null>(
    initialProfile || interest.seekerProfileSnapshot || null,
  );
  const [loading, setLoading] = useState(!profile);

  useEffect(() => {
    let active = true;
    if (!profile) {
      setLoading(true);
      fetchPublicProfileByUid(interest.seekerUid)
        .then((fetched) => {
          if (active) setProfile(fetched);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }
    return () => {
      active = false;
    };
  }, [interest.seekerUid, profile]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="seeker-profile-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 bg-[#F7F6F2]">
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-medium text-teal-800">
              Seeker profile review · {interest.listingLocality} ·{' '}
              <span className="font-mono tabular-nums">{formatINR(interest.listingRent)}/mo</span>
            </p>
            <h2
              id="seeker-profile-modal-title"
              className="text-xl font-bold text-[#0D1B2A] font-display truncate"
            >
              {profile?.name || interest.seekerName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close seeker profile"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-200/60 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* Request intro note */}
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-slate-500">
              Request for {interest.listingTitle}
            </p>
            <p className="text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-xl p-4 leading-relaxed">
              &ldquo;{interest.message}&rdquo;
            </p>
          </div>

          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-teal-700" aria-hidden="true" />
              <span>Loading seeker profile...</span>
            </div>
          ) : !profile ? (
            <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-600">
              Full profile details were not attached to this request, though you can still approve or decline based on their message.
            </div>
          ) : (
            <>
              {/* Identity & Trust */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-slate-700">
                  <span className="font-semibold text-slate-900">{profile.age} yrs</span>
                  <span aria-hidden="true">·</span>
                  <span>{labelize(profile.gender)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{labelize(profile.occupationType)}</span>
                  {profile.companyOrCollege && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-slate-900">{profile.companyOrCollege}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>{profile.city}</span>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-teal-800">
                  {profile.phoneVerified && (
                    <span className="inline-flex items-center gap-1 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Phone verified
                    </span>
                  )}
                  {profile.emailVerified && (
                    <span className="inline-flex items-center gap-1 font-medium">
                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      Work / College email verified
                    </span>
                  )}
                  {profile.idVerified && (
                    <span className="inline-flex items-center gap-1 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      ID verified
                    </span>
                  )}
                </div>

                {profile.bio && (
                  <p className="text-sm text-slate-700 leading-relaxed pt-1">{profile.bio}</p>
                )}
              </div>

              {/* Lifestyle Matrix */}
              <div className="border-t border-slate-200 pt-5 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 font-display">
                  Lifestyle &amp; daily routine
                </h3>
                <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4 text-sm">
                  <div>
                    <dt className="text-xs text-slate-500">Diet</dt>
                    <dd className="font-medium text-slate-900 mt-0.5">{labelize(profile.diet)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Smoking</dt>
                    <dd className="font-medium text-slate-900 mt-0.5">{labelize(profile.smoking)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Drinking</dt>
                    <dd className="font-medium text-slate-900 mt-0.5">{labelize(profile.drinking)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Sleep schedule</dt>
                    <dd className="font-medium text-slate-900 mt-0.5">{labelize(profile.sleepSchedule)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Cleanliness</dt>
                    <dd className="font-medium font-mono tabular-nums text-slate-900 mt-0.5">
                      {profile.cleanliness} / 5
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Noise tolerance</dt>
                    <dd className="font-medium font-mono tabular-nums text-slate-900 mt-0.5">
                      {profile.noiseTolerance} / 5
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Guests</dt>
                    <dd className="font-medium text-slate-900 mt-0.5">{labelize(profile.guestsFrequency)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Pets</dt>
                    <dd className="font-medium text-slate-900 mt-0.5">{labelize(profile.pets)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Work from home</dt>
                    <dd className="font-medium text-slate-900 mt-0.5">{labelize(profile.wfhFrequency)}</dd>
                  </div>
                </dl>

                {profile.languages && profile.languages.length > 0 && (
                  <div className="pt-2 text-xs text-slate-600">
                    <span className="text-slate-500">Languages: </span>
                    <span className="font-medium text-slate-800">{profile.languages.join(' · ')}</span>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer Decision Actions */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          {interest.status === 'pending' ? (
            <>
              <p className="text-xs text-slate-500">
                Approving sends {interest.seekerName} a live notification and unlocks in-app chat.
              </p>
              <div className="flex items-center gap-2.5 ml-auto">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onDecline(interest)}
                  className="inline-flex items-center gap-1.5 px-4 min-h-[44px] text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Decline</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onApprove(interest)}
                  className="inline-flex items-center gap-1.5 px-5 min-h-[44px] text-xs font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {busy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>Approve &amp; Start Chat</span>
                </button>
              </div>
            </>
          ) : interest.status === 'accepted' ? (
            <div className="w-full flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-teal-800">
                Approved · Chat &amp; contact unlocked
              </span>
              <button
                type="button"
                onClick={() => onOpenChat(interest)}
                className="inline-flex items-center gap-2 px-5 min-h-[44px] text-xs font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 cursor-pointer whitespace-nowrap"
              >
                <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Open Live Chat</span>
              </button>
            </div>
          ) : (
            <div className="w-full flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-red-700">This request was declined</span>
              <button
                type="button"
                onClick={onClose}
                className="px-4 min-h-[40px] text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                Close
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
