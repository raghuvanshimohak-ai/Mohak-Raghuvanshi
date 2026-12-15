import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Send,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import {
  formatINR,
  labelize,
  Listing,
  MatchResult,
  SeekerRequirements,
} from '../../shared/types';
import { SafeImage } from './SafeImage';

interface MatchResultsPageProps {
  requirements: SeekerRequirements;
  matches: MatchResult[];
  totalEvaluated: number;
  cached: boolean;
  aiWarning: string | null;
  sentListingIds: Set<string>;
  onEditRequirements: () => void;
  onOpenListing: (listing: Listing) => void;
  onQuickInterest: (match: MatchResult) => void;
}

export const MatchResultsPage: React.FC<MatchResultsPageProps> = ({
  requirements,
  matches,
  totalEvaluated,
  cached,
  aiWarning,
  sentListingIds,
  onEditRequirements,
  onOpenListing,
  onQuickInterest,
}) => {
  const [expandedBreakdown, setExpandedBreakdown] = useState<string | null>(null);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onEditRequirements}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 mb-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Adjust requirements</span>
          </button>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 font-display">
            Your top {matches.length} flatmate {matches.length === 1 ? 'match' : 'matches'} in {requirements.city}
          </h1>
          <p className="text-xs text-slate-500">
            Evaluated {totalEvaluated} active listings · Budget {formatINR(requirements.budgetMin)}–{formatINR(requirements.budgetMax)}
            {cached ? ' · Loaded from search cache' : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={onEditRequirements}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap min-h-[42px] self-start sm:self-auto"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Edit filters</span>
        </button>
      </div>

      {aiWarning && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
          {aiWarning}
        </div>
      )}

      {/* Empty State */}
      {matches.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-12 text-center space-y-4">
          <h2 className="text-lg font-semibold text-slate-900 font-display">
            No flats passed all of your hard filters in {requirements.city}
          </h2>
          <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
            Your budget range ({formatINR(requirements.budgetMin)}–{formatINR(requirements.budgetMax)}),
            move-in window, mutual gender preferences, or &ldquo;Must have&rdquo; lifestyle deal-breakers
            filtered out the current active listings. Try widening your budget slightly or switching a
            few deal-breakers to &ldquo;Nice to have&rdquo;.
          </p>
          <button
            type="button"
            onClick={onEditRequirements}
            className="px-5 py-3 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 transition-colors cursor-pointer min-h-[44px]"
          >
            Relax filters & search again
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {matches.map((match, idx) => {
            const { listing, hostProfile, score, breakdown, explanation } = match;
            const alreadySent = sentListingIds.has(listing.id);
            const showBreak = expandedBreakdown === listing.id;

            return (
              <article
                key={listing.id}
                className="bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12"
              >
                {/* Photo column */}
                <div
                  onClick={() => onOpenListing(listing)}
                  className="lg:col-span-5 relative aspect-[4/3] lg:aspect-auto lg:min-h-[320px] bg-slate-100 cursor-pointer overflow-hidden"
                >
                  <SafeImage
                    src={listing.photoUrls[0] || ''}
                    alt={listing.title}
                    className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-200"
                  />
                  <div className="absolute top-3 left-3 bg-slate-950/85 text-white px-3 py-1.5 rounded-lg text-xs font-mono font-semibold tabular-nums">
                    #{idx + 1} · {score}% match
                  </div>
                </div>

                {/* Details column */}
                <div className="lg:col-span-7 p-6 flex flex-col justify-between space-y-5">
                  <div className="space-y-3">
                    {/* Top price & meta line (unboxed, zero pills) */}
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                          {formatINR(listing.monthlyRent)}
                        </span>
                        <span className="text-xs text-slate-500"> / month</span>
                      </div>
                      <span className="text-xs font-medium text-slate-600">
                        {listing.locality} · {labelize(listing.roomType)} · {listing.flatType}
                      </span>
                    </div>

                    <h2
                      onClick={() => onOpenListing(listing)}
                      className="text-lg font-bold text-slate-900 font-display hover:text-teal-800 transition-colors cursor-pointer"
                    >
                      {listing.title}
                    </h2>

                    {/* Host & flatmates summary */}
                    <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span>
                        Host: <strong className="font-semibold text-slate-900">{hostProfile.name}</strong>,{' '}
                        {hostProfile.age} ({labelize(hostProfile.occupationType)}
                        {hostProfile.companyOrCollege ? ` · ${hostProfile.companyOrCollege}` : ''})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {listing.currentFlatmatesCount} current flatmate
                        {listing.currentFlatmatesCount > 1 ? 's' : ''}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-teal-800 font-medium">
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        {[
                          hostProfile.phoneVerified ? 'Phone' : null,
                          hostProfile.emailVerified ? 'Work/Edu' : null,
                          hostProfile.idVerified ? 'ID' : null,
                        ]
                          .filter(Boolean)
                          .join(' + ')}{' '}
                        verified
                      </span>
                    </div>

                    <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">
                      {listing.flatmatesVibe}
                    </p>

                    {/* AI Why You Match + Friction Point */}
                    <div className="pt-3 border-t border-slate-100 space-y-3">
                      <div className="space-y-1">
                        <p className="text-xs font-semibold text-teal-800">
                          Why you match
                        </p>
                        <p className="text-sm text-slate-700 leading-relaxed">
                          {explanation.whyYouMatch}
                        </p>
                      </div>

                      <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80 flex items-start gap-2.5">
                        <AlertTriangle
                          className="w-4 h-4 text-amber-700 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <div className="text-xs text-amber-950 leading-relaxed">
                          <span className="font-semibold">Possible friction point: </span>
                          {explanation.frictionPoint}
                        </div>
                      </div>
                    </div>

                    {/* Score breakdown toggle */}
                    <div>
                      <button
                        type="button"
                        onClick={() => setExpandedBreakdown(showBreak ? null : listing.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
                      >
                        <span>Score breakdown ({score}/100)</span>
                        {showBreak ? (
                          <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </button>

                      {showBreak && (
                        <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-xl p-3 font-mono tabular-nums">
                          <div>Lifestyle: {breakdown.lifestyleCompatibility}/40</div>
                          <div>Budget fit: {breakdown.budgetFit}/20</div>
                          <div>Locality: {breakdown.localityPreference}/15</div>
                          <div>Move-in: {breakdown.moveInCloseness}/10</div>
                          <div>Age/Occ: {breakdown.occupationAgeSimilarity}/10</div>
                          <div>Verified: {breakdown.verificationLevel}/5</div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card Actions */}
                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenListing(listing)}
                      className="flex-1 sm:flex-none px-4 py-2.5 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer min-h-[42px] whitespace-nowrap"
                    >
                      View full listing
                    </button>
                    <button
                      type="button"
                      disabled={alreadySent}
                      onClick={() => onQuickInterest(match)}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 disabled:bg-slate-300 disabled:text-slate-600 transition-colors cursor-pointer min-h-[42px] whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{alreadySent ? 'Interest sent' : 'Send interest'}</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
