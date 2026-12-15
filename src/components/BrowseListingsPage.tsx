import React, { useMemo, useState } from 'react';
import { ShieldCheck, Sparkles } from 'lucide-react';
import {
  CITIES,
  City,
  formatINR,
  labelize,
  Listing,
  PublicProfile,
  RoomType,
} from '../../shared/types';
import { SafeImage } from './SafeImage';

interface BrowseListingsPageProps {
  listings: Listing[];
  profilesMap: Record<string, PublicProfile>;
  initialCity: City;
  blockedUids: Set<string>;
  onOpenListing: (listing: Listing) => void;
  onStartMatching: (city: City) => void;
}

export const BrowseListingsPage: React.FC<BrowseListingsPageProps> = ({
  listings,
  profilesMap,
  initialCity,
  blockedUids,
  onOpenListing,
  onStartMatching,
}) => {
  const [city, setCity] = useState<City>(initialCity);
  const [roomType, setRoomType] = useState<RoomType | 'any'>('any');
  const [maxRent, setMaxRent] = useState<number>(35000);

  const filtered = useMemo(() => {
    return listings.filter((l) => {
      if (l.status !== 'active') return false;
      if (blockedUids.has(l.hostUid)) return false;
      if (l.city !== city) return false;
      if (roomType !== 'any' && l.roomType !== roomType) return false;
      if (l.monthlyRent > maxRent) return false;
      return true;
    });
  }, [listings, city, roomType, maxRent, blockedUids]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 font-display">
            Active rooms in {city}
          </h1>
          <p className="text-sm text-slate-600">
            Browse verified peer-to-peer listings or use compatibility matching to see your personalized top 3.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onStartMatching(city)}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 transition-colors cursor-pointer min-h-[42px] whitespace-nowrap self-start md:self-auto"
        >
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Get my AI top 3 in {city}</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200/80">
          {CITIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCity(c)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap min-h-[36px] ${
                city === c ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <label htmlFor="browse-room" className="text-xs font-medium text-slate-600">
              Room:
            </label>
            <select
              id="browse-room"
              value={roomType}
              onChange={(e) => setRoomType(e.target.value as RoomType | 'any')}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
            >
              <option value="any">All types</option>
              <option value="private">Private</option>
              <option value="shared">Shared</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="browse-rent" className="text-xs font-medium text-slate-600">
              Max rent: <span className="font-mono text-slate-900">{formatINR(maxRent)}</span>
            </label>
            <input
              id="browse-rent"
              type="range"
              min={8000}
              max={50000}
              step={1000}
              value={maxRent}
              onChange={(e) => setMaxRent(Number(e.target.value))}
              className="w-28 accent-teal-700 cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* Results Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
          <h2 className="text-base font-semibold text-slate-900 font-display">No rooms match these filters</h2>
          <p className="text-sm text-slate-600">
            Try raising your max rent slider or switching room type to &ldquo;All types&rdquo;.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((listing) => {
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
                      <span className="text-xs text-slate-500">{listing.locality}</span>
                    </div>
                    <h2 className="text-base font-semibold text-slate-900 font-display leading-snug line-clamp-2">
                      {listing.title}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {labelize(listing.roomType)} · {listing.flatType} · Prefers {labelize(listing.genderPreference)}
                    </p>
                  </div>

                  {host && (
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                      <span className="truncate">
                        {host.name.split(' ')[0]}, {host.age} · {labelize(host.diet)}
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
      )}
    </div>
  );
};
