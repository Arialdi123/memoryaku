"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Navigation, Search, Check, Loader2 } from "lucide-react";
import type { NearbyLocationOption } from "@/app/api/locations/nearby/route";
import { Button } from "@/components/ui/button";

interface LocationPickerModalProps {
  initialLat: number | null;
  initialLng: number | null;
  initialLocationName: string;
  onSelect: (picked: { name: string; lat: number | null; lng: number | null }) => void;
  onClose: () => void;
}

function formatDistance(km: number | null): string {
  if (km === null || !Number.isFinite(km)) return "";
  if (km < 0.1) return "<100m";
  if (km < 1) return `${Math.round(km * 1000)}m`;
  return `${km.toFixed(1)}km`;
}

export function LocationPickerModal({
  initialLat,
  initialLng,
  initialLocationName,
  onSelect,
  onClose,
}: LocationPickerModalProps) {
  const [lat, setLat] = useState<number | null>(initialLat);
  const [lng, setLng] = useState<number | null>(initialLng);
  const [search, setSearch] = useState("");
  const [locations, setLocations] = useState<NearbyLocationOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<{
    name: string;
    lat: number | null;
    lng: number | null;
  } | null>(
    initialLocationName
      ? { name: initialLocationName, lat: initialLat, lng: initialLng }
      : null
  );

  const refreshGps = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude);
        setLng(pos.coords.longitude);
      },
      () => {},
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 30_000 }
    );
  }, []);

  useEffect(() => {
    if (lat === null || lng === null) {
      refreshGps();
    }
  }, [lat, lng, refreshGps]);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (lat === null && lng === null && !search.trim()) return;
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (lat !== null && lng !== null) {
          params.set("lat", String(lat));
          params.set("lng", String(lng));
        }
        if (search.trim()) {
          params.set("q", search.trim());
        }
        const res = await fetch(`/api/locations/nearby?${params.toString()}`);
        if (!cancelled && res.ok) {
          const data = await res.json();
          setLocations(data.locations || []);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [lat, lng, search]);

  return (
    <div className="fixed inset-0 z-50 bg-[#0B0B0A] text-white flex flex-col">
      {/* Header */}
      <header className="flex items-center justify-between px-4 py-3.5 border-b border-white/10">
        <button
          type="button"
          onClick={refreshGps}
          className="p-2 rounded-full hover:bg-white/10 text-white cursor-pointer"
          title="Perbarui GPS"
          aria-label="Perbarui GPS"
        >
          <Navigation className="w-4 h-4" />
        </button>

        <h2 className="text-sm font-semibold">Locations</h2>

        <button
          type="button"
          onClick={onClose}
          className="text-xs font-medium text-[var(--accent)] hover:underline px-2 py-1 cursor-pointer"
        >
          Cancel
        </button>
      </header>

      {/* Subtitle & Search */}
      <div className="px-4 pt-4 pb-3 space-y-3">
        <div className="text-center space-y-1">
          <p className="text-sm font-semibold">Choose a location to tag</p>
          <p className="text-xs text-white/60">
            Lokasi dideteksi otomatis di sekitar posisi perangkat Anda.
          </p>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-white/50 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search"
            className="w-full h-10 pl-10 pr-4 rounded-xl bg-white/10 text-sm text-white placeholder:text-white/50 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />
        </div>
      </div>

      {/* Nearby Locations List */}
      <div className="flex-1 overflow-y-auto px-4 divide-y divide-white/5">
        {search.trim() && (
          <button
            type="button"
            onClick={() =>
              setSelected({
                name: search.trim(),
                lat,
                lng,
              })
            }
            className="w-full py-3 text-left flex items-center justify-between gap-3 hover:bg-white/5 rounded-lg px-2 cursor-pointer"
          >
            <div className="min-w-0">
              <p className="text-sm font-medium text-[var(--accent)] truncate">
                Use &ldquo;{search.trim()}&rdquo;
              </p>
              <p className="text-xs text-white/55">Custom location name</p>
            </div>
            {selected?.name === search.trim() && (
              <Check className="w-4 h-4 text-[var(--accent)] shrink-0" />
            )}
          </button>
        )}

        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs text-white/60">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
            <span>Mencari lokasi di sekitar Anda...</span>
          </div>
        ) : locations.length === 0 ? (
          <div className="py-10 text-center text-xs text-white/50">
            {lat === null
              ? "Mengaktifkan GPS... atau ketik nama lokasi di Search."
              : "Tidak ada tempat ditemukan. Coba ketik di Search."}
          </div>
        ) : (
          locations.map((loc) => {
            const isSelected = selected?.name === loc.name;
            const dist = formatDistance(loc.distanceKm);
            const sub = [dist, loc.address].filter(Boolean).join(" • ");
            return (
              <button
                key={loc.id}
                type="button"
                onClick={() =>
                  setSelected({
                    name: loc.name,
                    lat: loc.lat,
                    lng: loc.lng,
                  })
                }
                className="w-full py-3 text-left flex items-center justify-between gap-3 hover:bg-white/5 px-2 rounded-lg cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white truncate">
                    {loc.name}
                  </p>
                  {sub && (
                    <p className="text-xs text-white/55 truncate mt-0.5">{sub}</p>
                  )}
                </div>
                {isSelected && (
                  <Check className="w-4 h-4 text-[var(--accent)] shrink-0" />
                )}
              </button>
            );
          })
        )}
      </div>

      {/* Bottom Confirm Button */}
      <footer className="p-4 border-t border-white/10 bg-[#0B0B0A]">
        <Button
          variant="accent"
          className="w-full h-11 rounded-xl"
          disabled={!selected}
          onClick={() => {
            if (selected) {
              onSelect(selected);
              onClose();
            }
          }}
        >
          Add location
        </Button>
      </footer>
    </div>
  );
}
