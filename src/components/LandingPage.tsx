import React from 'react';
import { ArrowRight, Check, ShieldCheck } from 'lucide-react';
import {
  CITIES,
  City,
  formatINR,
  labelize,
  Listing,
  LISTING_IMAGES,
  PublicProfile,
} from '../../shared/types';
import { RoomieLogo } from './RoomieLogo';
import { SafeImage } from './SafeImage';

interface LandingPageProps {
  selectedCity: City;
  onSelectCity: (city: City) => void;
  onNeedRoom: () => void;
  onHaveRoom: () => void;
  onBrowseCity: (city: City) => void;
  onOpenListing: (listing: Listing) => void;
  sampleListings: Listing[];
  profilesMap: Record<string, PublicProfile>;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  selectedCity,
  onSelectCity,
  onNeedRoom,
  onHaveRoom,
  onBrowseCity,
  onOpenListing,
  sampleListings,
  profilesMap,
}) => {
  const citySamples = sampleListings
    .filter((l) => l.city === selectedCity && l.status === 'active')
    .slice(0, 3);

  return (
    <div className="space-y-16 pb-8">
      {/* Hero Section: Brand-Forward Balanced 2-Column Split */}
      <section className="bg-[#F7F6F2] border-b border-slate-200/90">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <div className="pb-2 border-b border-slate-200/80">
                <RoomieLogo variant="hero" showTagline />
              </div>

              <h1
                className="text-3xl sm:text-4xl lg:text-[2.6rem] font-bold tracking-tight text-[#0D1B2A] leading-[1.12] font-display"
                style={{ textWrap: 'balance' }}
              >
                Find the right flatmate, not just an empty bedroom.
              </h1>

              <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                Built for students, interns, and working professionals across Bangalore, Pune &amp; Delhi NCR.
                Review verified profiles, send a room request, get approved by the publisher, and chat live right on roomie!.
              </p>

              {/* City Selector */}
              <div className="space-y-2.5 pt-1">
                <label className="block text-xs font-medium text-slate-500">
                  Choose your city
                </label>
                <div
                  role="group"
                  aria-label="Select city"
                  className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200/80"
                >
                  {CITIES.map((city) => {
                    const active = city === selectedCity;
                    return (
                      <button
                        key={city}
                        type="button"
                        onClick={() => onSelectCity(city)}
                        className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] ${
                          active
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {city}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dual-sided Marketplace CTAs */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={onNeedRoom}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 transition-colors cursor-pointer min-h-[48px] whitespace-nowrap"
                >
                  <span>I need a room</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={onHaveRoom}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-slate-900 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer min-h-[48px] whitespace-nowrap"
                >
                  <span>I have a room</span>
                </button>
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                <span>Individuals only (no brokers)</span>
                <span aria-hidden="true">·</span>
                <span>Phone & work/college email badges</span>
                <span aria-hidden="true">·</span>
                <span>Phone number hidden until accepted</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-64 sm:h-80 lg:h-full min-h-[340px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
                <SafeImage
                  src={LISTING_IMAGES.heroModernFlat}
                  alt="Sunlit modern shared apartment living room in Bangalore"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-transparent p-6 text-white">
                  <p className="text-xs text-slate-200">
                    Indiranagar · Koramangala · Koregaon Park · DLF Phase 3
                  </p>
                  <p className="text-sm font-medium mt-1">
                    Verified tenants looking for compatible flatmates across {CITIES.length} metro hubs
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How Hybrid Matching Works (Editorial Numbered Sequence) */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl space-y-2 mb-8">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 font-display">
            How roomie! narrows hundreds of rooms down to your top 3
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            No endless scrolling through broker spam. We enforce your non-negotiables first, score
            every surviving flat mathematically, and explain the trade-offs plainly.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-4 border-t border-slate-200">
          <div className="space-y-2.5">
            <h3 className="text-base font-semibold text-slate-900 font-display">
              01. Hard deal-breakers first
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Listings outside your city, budget, move-in window, mutual gender preferences, or any
              "Must have" lifestyle rule are filtered out before ranking even begins.
            </p>
          </div>
          <div className="space-y-2.5">
            <h3 className="text-base font-semibold text-slate-900 font-display">
              02. 100-point compatibility score
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Every eligible flat is scored across lifestyle fit (40%), budget fit (20%), locality
              (15%), move-in timing (10%), age/occupation (10%), and verification (5%).
            </p>
          </div>
          <div className="space-y-2.5">
            <h3 className="text-base font-semibold text-slate-900 font-display">
              03. Honest AI match briefs & private contact
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Your top 3 matches include a tailored "Why you match" brief plus one honest friction
              point to clarify. Phone & WhatsApp numbers unlock only when the host accepts.
            </p>
          </div>
        </div>
      </section>

      {/* Live Sample Rooms in Selected City */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 font-display">
              Sample rooms in {selectedCity}
            </h2>
            <p className="text-sm text-slate-600">
              Explore active peer-to-peer listings or run compatibility matching to get your ranked top 3.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onBrowseCity(selectedCity)}
            className="text-sm font-semibold text-teal-800 hover:text-teal-900 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            <span>Browse all {selectedCity} flats</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {citySamples.map((listing) => {
            const host = profilesMap[listing.hostUid];
            return (
              <article
                key={listing.id}
                onClick={() => onOpenListing(listing)}
                className="group bg-white border border-slate-200 rounded-2xl overflow-hidden hover:border-slate-300 transition-colors cursor-pointer flex flex-col"
              >
                <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                  <SafeImage
                    src={listing.photoUrls[0] || ''}
                    alt={listing.title}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-lg font-bold text-slate-900 font-mono tabular-nums">
                        {formatINR(listing.monthlyRent)}
                        <span className="text-xs font-sans font-normal text-slate-500">/mo</span>
                      </span>
                      <span className="text-xs text-slate-500">
                        {listing.locality}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 leading-snug line-clamp-2 font-display">
                      {listing.title}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {labelize(listing.roomType)} · {listing.flatType} · {labelize(listing.furnishing)}
                    </p>
                  </div>

                  {host && (
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                      <span className="truncate">
                        Hosted by <strong className="font-medium text-slate-900">{host.name.split(' ')[0]}</strong>, {host.age}
                      </span>
                      <span className="inline-flex items-center gap-1 text-teal-800 shrink-0">
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{host.emailVerified ? 'Work/Edu' : 'Phone'}</span>
                      </span>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Trust & Safety Summary Strip */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-xl">
            <h2 className="text-lg font-semibold text-slate-900 font-display">
              Built for safety and privacy from day one
            </h2>
            <p className="text-sm text-slate-600">
              Every user starts with phone verification, optional work or college email OTP
              verification, one-click report/block tools, and daily interest limits to prevent spam.
            </p>
          </div>
          <div className="flex flex-col gap-2 text-xs text-slate-700 shrink-0">
            <span className="inline-flex items-center gap-2">
              <Check className="w-4 h-4 text-teal-700" aria-hidden="true" />
              No brokers or property managers permitted
            </span>
            <span className="inline-flex items-center gap-2">
              <Check className="w-4 h-4 text-teal-700" aria-hidden="true" />
              Phone & WhatsApp stay hidden until mutual accept
            </span>
            <span className="inline-flex items-center gap-2">
              <Check className="w-4 h-4 text-teal-700" aria-hidden="true" />
              Up to 10 interest requests per day to stop spam
            </span>
          </div>
        </div>
      </section>
    </div>
  );
};
