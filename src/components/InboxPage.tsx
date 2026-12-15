import React, { useEffect, useState } from 'react';
import {
  Check,
  Loader2,
  Lock,
  MessageCircle,
  MessageSquare,
  Phone,
  UserCheck,
  X,
} from 'lucide-react';
import {
  AccountSlot,
  formatINR,
  InterestRequest,
  labelize,
  RevealedContact,
  sanitizePhoneForWhatsApp,
  UserPrivateProfile,
} from '../../shared/types';
import {
  fetchRevealedContact,
  respondToInterest,
} from '../services/firestoreService';
import { ChatPanel } from './ChatPanel';
import { SeekerProfileModal } from './SeekerProfileModal';

interface InboxPageProps {
  profile: UserPrivateProfile;
  activeSlot: AccountSlot;
  sentInterests: InterestRequest[];
  receivedInterests: InterestRequest[];
  initialChatInterestId?: string | null;
  onConsumeInitialChat?: () => void;
  onRefresh: () => Promise<void>;
  onOpenListingById: (listingId: string) => void;
  onSwitchAccount?: (slot: AccountSlot) => Promise<void>;
}

export const InboxPage: React.FC<InboxPageProps> = ({
  profile,
  activeSlot,
  sentInterests,
  receivedInterests,
  initialChatInterestId,
  onConsumeInitialChat,
  onRefresh,
  onOpenListingById,
  onSwitchAccount,
}) => {
  const [tab, setTab] = useState<'received' | 'sent'>(
    activeSlot === 'host' || receivedInterests.length > 0 ? 'received' : 'sent',
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [contactsByInterest, setContactsByInterest] = useState<Record<string, RevealedContact>>({});
  const [reviewingInterest, setReviewingInterest] = useState<InterestRequest | null>(null);
  const [activeChatInterest, setActiveChatInterest] = useState<InterestRequest | null>(null);

  useEffect(() => {
    setTab(activeSlot === 'host' ? 'received' : 'sent');
  }, [activeSlot]);

  // Open specific chat or request immediately when user clicks a notification
  useEffect(() => {
    if (!initialChatInterestId) return;
    const all = [...receivedInterests, ...sentInterests];
    const match = all.find((i) => i.id === initialChatInterestId);
    if (match) {
      if (receivedInterests.some((r) => r.id === match.id)) {
        setTab('received');
      } else {
        setTab('sent');
      }
      if (match.status === 'accepted') {
        setActiveChatInterest(match);
      } else if (receivedInterests.some((r) => r.id === match.id)) {
        setReviewingInterest(match);
      }
      onConsumeInitialChat?.();
    }
  }, [initialChatInterestId, receivedInterests, sentInterests, onConsumeInitialChat]);

  useEffect(() => {
    let active = true;
    const allAccepted = [...sentInterests, ...receivedInterests].filter(
      (i) => i.status === 'accepted',
    );

    async function loadContacts() {
      const next: Record<string, RevealedContact> = {};
      for (const item of allAccepted) {
        const targetUid = item.seekerUid === profile.uid ? item.hostUid : item.seekerUid;
        try {
          const contact = await fetchRevealedContact(item, targetUid);
          if (contact) next[item.id] = contact;
        } catch {
          // skip silently if unavailable
        }
      }
      if (active) setContactsByInterest(next);
    }

    if (allAccepted.length > 0) {
      loadContacts();
    } else {
      setContactsByInterest({});
    }
    return () => {
      active = false;
    };
  }, [sentInterests, receivedInterests, profile.uid]);

  const handleDecision = async (interest: InterestRequest, decision: 'accepted' | 'declined') => {
    setBusyId(interest.id);
    setError(null);
    try {
      await respondToInterest({
        interest,
        decision,
        responderProfile: profile,
      });
      await onRefresh();
      if (reviewingInterest?.id === interest.id) {
        const updated = { ...interest, status: decision };
        setReviewingInterest(null);
        if (decision === 'accepted') {
          setActiveChatInterest(updated);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update request.');
    } finally {
      setBusyId(null);
    }
  };

  const activeList = tab === 'received' ? receivedInterests : sentInterests;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0D1B2A] font-display">
            Requests &amp; Live Chat
          </h1>
          <p className="text-sm text-slate-600">
            Publishers review seeker profiles before approving. Once approved, the seeker is notified and both can chat live right here.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Inbox sections"
          className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200 self-start sm:self-auto"
        >
          <button
            role="tab"
            aria-selected={tab === 'received'}
            type="button"
            onClick={() => setTab('received')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap min-h-[38px] ${
              tab === 'received'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Received ({receivedInterests.length})
          </button>
          <button
            role="tab"
            aria-selected={tab === 'sent'}
            type="button"
            onClick={() => setTab('sent')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap min-h-[38px] ${
              tab === 'sent' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Sent ({sentInterests.length})
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}

      {activeList.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
          <h2 className="text-base font-semibold text-slate-900 font-display">
            {tab === 'received' ? 'No incoming room requests yet' : 'No room requests sent yet'}
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            {tab === 'received'
              ? 'When a seeker sends a request for a room you published, it appears here so you can review their profile, approve, and start chatting.'
              : 'Browse rooms or run AI flatmate matching to send a request to a property publisher.'}
          </p>
          {onSwitchAccount && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => onSwitchAccount(tab === 'received' ? 'seeker' : 'host')}
                className="inline-flex items-center gap-2 px-4 min-h-[42px] text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-xl hover:bg-teal-100/70 transition-colors cursor-pointer"
              >
                {tab === 'received'
                  ? 'Switch to Seeker Account to send a room request'
                  : 'Switch to Publisher Account to review incoming requests'}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {activeList.map((item) => {
            const contact = contactsByInterest[item.id];
            const isBusy = busyId === item.id;
            const isHostView = tab === 'received';
            const seekerSnap = item.seekerProfileSnapshot;

            return (
              <article
                key={item.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                      <span>{item.listingCity}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.listingLocality}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-slate-700">
                        {formatINR(item.listingRent)}/mo
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenListingById(item.listingId)}
                      className="text-base font-bold text-[#0D1B2A] font-display hover:text-teal-800 text-left cursor-pointer"
                    >
                      {item.listingTitle}
                    </button>
                    <p className="text-xs text-slate-600">
                      {isHostView ? (
                        <>
                          Request from seeker{' '}
                          <strong className="text-slate-900">{item.seekerName}</strong>
                          {seekerSnap && (
                            <span className="text-slate-500">
                              {' '}
                              · {seekerSnap.age} yrs · {labelize(seekerSnap.occupationType)}
                              {seekerSnap.companyOrCollege ? ` at ${seekerSnap.companyOrCollege}` : ''} ·{' '}
                              {labelize(seekerSnap.diet)}
                            </span>
                          )}
                        </>
                      ) : (
                        <>
                          To publisher <strong className="text-slate-900">{item.hostName}</strong>
                        </>
                      )}
                    </p>
                  </div>

                  <span
                    className={`text-xs font-semibold whitespace-nowrap ${
                      item.status === 'accepted'
                        ? 'text-teal-800'
                        : item.status === 'declined'
                          ? 'text-red-700'
                          : 'text-amber-700'
                    }`}
                  >
                    {item.status === 'accepted'
                      ? 'Approved · Chat & contact unlocked'
                      : item.status === 'declined'
                        ? 'Declined'
                        : 'Pending publisher review'}
                  </span>
                </div>

                <p className="text-sm text-slate-700 bg-slate-50 border border-slate-200/70 rounded-xl p-3.5 leading-relaxed">
                  &ldquo;{item.message}&rdquo;
                </p>

                {/* Actions for Pending Received Request (Publisher reviews Seeker Profile first!) */}
                {isHostView && item.status === 'pending' && (
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setReviewingInterest(item)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#0D1B2A] bg-[#F7F6F2] border border-slate-300 rounded-xl hover:bg-slate-100 cursor-pointer min-h-[44px] whitespace-nowrap"
                    >
                      <UserCheck className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                      <span>Review Seeker Profile</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDecision(item, 'accepted')}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 disabled:opacity-50 cursor-pointer min-h-[44px] whitespace-nowrap"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>Approve &amp; Start Chat</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDecision(item, 'declined')}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 disabled:opacity-50 cursor-pointer min-h-[44px] whitespace-nowrap"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Decline</span>
                    </button>
                  </div>
                )}

                {/* Pending Sent Request (Seeker waits for Publisher approval) */}
                {!isHostView && item.status === 'pending' && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                      <Lock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                      Waiting for publisher to review your profile and approve. You&apos;ll be notified instantly.
                    </span>

                    {onSwitchAccount && (
                      <button
                        type="button"
                        onClick={() => onSwitchAccount('host')}
                        className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100/70 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Switch to Publisher Account to review
                      </button>
                    )}
                  </div>
                )}

                {/* Accepted Panel: Live In-App Chat + Revealed Contact */}
                {item.status === 'accepted' && (
                  <div className="p-4 rounded-xl bg-teal-50/80 border border-teal-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-teal-900">
                        {isHostView
                          ? `Approved · Connected with ${item.seekerName}`
                          : `Approved by ${item.hostName} · Chat & contact unlocked`}
                      </p>
                      {contact && (
                        <p className="text-sm font-mono tabular-nums font-medium text-slate-900">
                          {contact.phone}
                          {contact.whatsapp && contact.whatsapp !== contact.phone
                            ? ` · WhatsApp: ${contact.whatsapp}`
                            : ''}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setActiveChatInterest(item)}
                        className="inline-flex items-center gap-1.5 px-4 min-h-[42px] text-xs font-semibold text-white bg-[#0D1B2A] rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Open Live Chat</span>
                      </button>

                      {isHostView && (
                        <button
                          type="button"
                          onClick={() => setReviewingInterest(item)}
                          className="inline-flex items-center gap-1.5 px-3.5 min-h-[42px] text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                        >
                          <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Profile</span>
                        </button>
                      )}

                      {contact && (
                        <>
                          <a
                            href={`tel:${contact.phone.replace(/\s+/g, '')}`}
                            className="inline-flex items-center gap-1.5 px-3.5 min-h-[42px] text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap"
                          >
                            <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Call</span>
                          </a>
                          <a
                            href={`https://wa.me/${sanitizePhoneForWhatsApp(contact.whatsapp || contact.phone)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 px-3.5 min-h-[42px] text-xs font-semibold text-teal-900 bg-white border border-teal-300 rounded-lg hover:bg-teal-100/50 whitespace-nowrap"
                          >
                            <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>WhatsApp</span>
                          </a>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Seeker Profile Review Modal (Publisher inspects profile before approving) */}
      {reviewingInterest && (
        <SeekerProfileModal
          interest={reviewingInterest}
          busy={busyId === reviewingInterest.id}
          onClose={() => setReviewingInterest(null)}
          onApprove={(interest) => handleDecision(interest, 'accepted')}
          onDecline={(interest) => handleDecision(interest, 'declined')}
          onOpenChat={(interest) => {
            setReviewingInterest(null);
            setActiveChatInterest(interest);
          }}
        />
      )}

      {/* Real-Time In-App Chat Modal */}
      {activeChatInterest && (
        <ChatPanel
          interest={activeChatInterest}
          currentUid={profile.uid}
          onClose={() => setActiveChatInterest(null)}
        />
      )}
    </div>
  );
};
