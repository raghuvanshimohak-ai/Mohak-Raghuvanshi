import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Send, X } from 'lucide-react';
import { ChatMessage, formatINR, InterestRequest } from '../../shared/types';
import { fetchChatMessages, sendChatMessage } from '../services/firestoreService';
import { realtimeClient } from '../services/realtimeClient';

interface ChatPanelProps {
  interest: InterestRequest;
  currentUid: string;
  onClose: () => void;
}

const STARTER_PROMPTS = [
  'Hi! Thanks for connecting — when works best for a quick flat visit?',
  'Could you share how electricity, Wi-Fi, and maid expenses are split?',
  'Happy to jump on a quick call this evening to chat about move-in dates.',
];

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const ChatPanel: React.FC<ChatPanelProps> = ({ interest, currentUid, onClose }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  const isSeeker = interest.seekerUid === currentUid;
  const partnerName = isSeeker ? interest.hostName : interest.seekerName;
  const partnerRoleLabel = isSeeker ? 'Property Publisher' : 'Room Seeker';

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    fetchChatMessages(interest.id)
      .then((res) => {
        if (active) setMessages(res.messages);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Could not load messages.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const unsub = realtimeClient.subscribe((event) => {
      if (event.type === 'chat:message' && event.payload.interestId === interest.id) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === event.payload.id)) return prev;
          return [...prev, event.payload];
        });
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [interest.id]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, loading]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSend = async (textToSend?: string) => {
    const clean = (textToSend ?? draft).trim();
    if (!clean || sending) return;

    setSending(true);
    setError(null);
    try {
      const sent = await sendChatMessage(interest.id, clean);
      setMessages((prev) => {
        if (prev.some((m) => m.id === sent.id)) return prev;
        return [...prev, sent];
      });
      if (!textToSend) setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Message could not be sent.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="chat-panel-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full h-[84vh] max-h-[680px] flex flex-col overflow-hidden shadow-xl">
        {/* Chat Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-[#F7F6F2] flex items-center justify-between gap-4">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2">
              <h2
                id="chat-panel-title"
                className="text-base font-bold text-[#0D1B2A] font-display truncate"
              >
                {partnerName}
              </h2>
              <span className="text-xs text-slate-500 whitespace-nowrap">
                · {partnerRoleLabel}
              </span>
            </div>
            <p className="text-xs text-slate-600 truncate">
              {interest.listingTitle} · {interest.listingLocality} ·{' '}
              <span className="font-mono tabular-nums">{formatINR(interest.listingRent)}/mo</span>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close chat"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-200/70 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4 bg-[#F8F9FA]">
          {error && (
            <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
              {error}
            </div>
          )}

          {/* Initial Approved Context Card */}
          <div className="text-center py-2">
            <p className="text-xs text-slate-500">
              Request approved · Direct roomie! chat between {interest.seekerName} and {interest.hostName}
            </p>
          </div>

          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-teal-700" aria-hidden="true" />
              <span>Loading conversation...</span>
            </div>
          ) : messages.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 max-w-lg mx-auto">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-900 font-display">
                  You&apos;re connected! Start the conversation.
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Discuss flat visits, monthly utility splits, house rules, or move-in dates right here on roomie!.
                </p>
              </div>
              <div className="space-y-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={sending}
                    onClick={() => handleSend(prompt)}
                    className="w-full text-left px-3.5 py-2.5 text-xs text-slate-700 bg-slate-50 hover:bg-teal-50 hover:text-teal-900 border border-slate-200 rounded-xl transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {messages.map((msg) => {
                const isMine = msg.senderUid === currentUid;
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                        isMine
                          ? 'bg-teal-700 text-white rounded-br-sm'
                          : 'bg-white text-slate-900 border border-slate-200 rounded-bl-sm'
                      }`}
                    >
                      <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                    </div>
                    <div className="flex items-center gap-1.5 mt-1 px-1 text-[11px] text-slate-500">
                      <span>{isMine ? 'You' : msg.senderName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{formatTime(msg.createdAt)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <div ref={scrollEndRef} />
        </div>

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="px-4 py-3.5 border-t border-slate-200 bg-white flex items-center gap-2.5"
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={1000}
            placeholder={`Message ${partnerName}...`}
            aria-label={`Message ${partnerName}`}
            className="flex-1 px-4 min-h-[44px] text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-700 bg-white text-slate-900"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-5 min-h-[44px] text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {sending ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="w-4 h-4" aria-hidden="true" />
            )}
            <span>Send</span>
          </button>
        </form>
      </div>
    </div>
  );
};
