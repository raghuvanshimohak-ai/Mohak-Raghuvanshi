import React, { useState } from 'react';
import {
  Edit3,
  LogOut,
  PauseCircle,
  PlayCircle,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  BlockRecord,
  formatINR,
  labelize,
  Listing,
  UserPrivateProfile,
} from '../../shared/types';
import {
  deleteListing,
  unblockUser,
  updateListingStatus,
} from '../services/firestoreService';

interface SettingsPageProps {
  profile: UserPrivateProfile;
  myListings: Listing[];
  blockedUsers: BlockRecord[];
  onEditProfile: () => void;
  onCreateListing: () => void;
  onEditListing: (listing: Listing) => void;
  onListingsChanged: () => Promise<void>;
  onBlocksChanged: () => Promise<void>;
  onSignOut: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  profile,
  myListings,
  blockedUsers,
  onEditProfile,
  onCreateListing,
  onEditListing,
  onListingsChanged,
  onBlocksChanged,
  onSignOut,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleTogglePause = async (listing: Listing) => {
    setBusyId(listing.id);
    setError(null);
    try {
      const next = listing.status === 'active' ? 'paused' : 'active';
      await updateListingStatus(listing.id, next);
      await onListingsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update listing status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkFilled = async (listing: Listing) => {
    setBusyId(listing.id);
    setError(null);
    try {
      await updateListingStatus(listing.id, 'filled');
      await onListingsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark listing filled.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (listing: Listing) => {
    setBusyId(listing.id);
    setError(null);
    try {
      await deleteListing(listing.id);
      await onListingsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete listing.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUnblock = async (blockedUid: string) => {
    setBusyId(blockedUid);
    setError(null);
    try {
      await unblockUser(profile.uid, blockedUid);
      await onBlocksChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to unblock user.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 font-display">
            Settings & account
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Manage your flatmate profile, active room listings, and blocked accounts.
          </p>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 cursor-pointer min-h-[42px] whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* 1. Profile Summary */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-900 font-display">
            {profile.name}, {profile.age}
          </h2>
          <p className="text-xs text-slate-600">
            {profile.city} · {labelize(profile.occupationType)}
            {profile.companyOrCollege ? ` · ${profile.companyOrCollege}` : ''}
          </p>
          <p className="text-xs text-teal-800 inline-flex items-center gap-1.5 pt-1">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              Phone verified
              {profile.emailVerified ? ' · Work/College email verified' : ' · Work/College email unverified'}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={onEditProfile}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 cursor-pointer min-h-[42px] whitespace-nowrap self-start sm:self-auto"
        >
          <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Edit profile & verifications</span>
        </button>
      </section>

      {/* 2. My Listings */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 font-display">
              Your room listings ({myListings.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Edit details, pause visibility, or mark rooms as filled.
            </p>
          </div>
          <button
            type="button"
            onClick={onCreateListing}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 cursor-pointer min-h-[40px] whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New listing</span>
          </button>
        </div>

        {myListings.length === 0 ? (
          <p className="text-sm text-slate-500 py-4 border-t border-slate-100">
            You haven&apos;t posted any vacant rooms yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 border-t border-slate-100">
            {myListings.map((listing) => (
              <div
                key={listing.id}
                className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-slate-900">{listing.title}</p>
                  <p className="text-xs text-slate-600">
                    {listing.locality}, {listing.city} ·{' '}
                    <span className="font-mono">{formatINR(listing.monthlyRent)}/mo</span> ·{' '}
                    <strong
                      className={
                        listing.status === 'active'
                          ? 'text-teal-800'
                          : listing.status === 'paused'
                            ? 'text-amber-700'
                            : 'text-slate-500'
                      }
                    >
                      {labelize(listing.status)}
                    </strong>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === listing.id}
                    onClick={() => onEditListing(listing)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    Edit
                  </button>
                  {listing.status !== 'filled' && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === listing.id}
                        onClick={() => handleTogglePause(listing)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        {listing.status === 'active' ? (
                          <>
                            <PauseCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <PlayCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Activate</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === listing.id}
                        onClick={() => handleMarkFilled(listing)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        Mark filled
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    disabled={busyId === listing.id}
                    onClick={() => handleDelete(listing)}
                    aria-label={`Delete ${listing.title}`}
                    className="p-1.5 text-slate-500 hover:text-red-700 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. Blocked Users */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 font-display">
            Blocked users ({blockedUsers.length})
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Blocked users and their listings are automatically excluded from your matches and browse feed.
          </p>
        </div>

        {blockedUsers.length === 0 ? (
          <p className="text-sm text-slate-500 py-3 border-t border-slate-100">
            You haven&apos;t blocked anyone.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 border-t border-slate-100">
            {blockedUsers.map((b) => (
              <div key={b.blockedUid} className="py-3 flex items-center justify-between gap-4">
                <span className="text-sm font-medium text-slate-900">{b.blockedName}</span>
                <button
                  type="button"
                  disabled={busyId === b.blockedUid}
                  onClick={() => handleUnblock(b.blockedUid)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Unblock
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
