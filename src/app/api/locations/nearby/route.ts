import { NextResponse } from "next/server";
import { requireOwnerApi } from "@/lib/auth/owner";

export interface NearbyLocationOption {
  id: string;
  name: string;
  address: string | null;
  lat: number;
  lng: number;
  distanceKm: number | null;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

const OSM_HEADERS = {
  "User-Agent": "MEMORA-Archive/1.0 (https://memora.local)",
  Accept: "application/json",
};

export async function GET(request: Request) {
  const { owner, response } = await requireOwnerApi();
  if (response || !owner) return response!;

  const { searchParams } = new URL(request.url);
  const lat = Number.parseFloat(searchParams.get("lat") || "");
  const lng = Number.parseFloat(searchParams.get("lng") || "");
  const query = searchParams.get("q")?.trim() || "";

  const hasCoords = Number.isFinite(lat) && Number.isFinite(lng);
  const results: NearbyLocationOption[] = [];
  const seenNames = new Set<string>();

  const pushUnique = (item: NearbyLocationOption) => {
    const key = item.name.toLowerCase().trim();
    if (!key || seenNames.has(key)) return;
    seenNames.add(key);
    results.push(item);
  };

  try {
    if (query) {
      const viewbox = hasCoords
        ? `&viewbox=${lng - 0.15},${lat + 0.15},${lng + 0.15},${lat - 0.15}`
        : "";
      const nomUrl = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
        query
      )}&limit=15&addressdetails=1${viewbox}`;
      const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(
        query
      )}&limit=15${hasCoords ? `&lat=${lat}&lon=${lng}` : ""}`;

      const [nomRes, photonRes] = await Promise.all([
        fetch(nomUrl, { headers: OSM_HEADERS }).catch(() => null),
        fetch(photonUrl, { headers: OSM_HEADERS }).catch(() => null),
      ]);

      if (photonRes?.ok) {
        const pData = (await photonRes.json()) as {
          features?: Array<{
            geometry?: { coordinates?: [number, number] };
            properties?: {
              osm_id?: number;
              name?: string;
              street?: string;
              district?: string;
              city?: string;
              country?: string;
            };
          }>;
        };
        for (const f of pData.features || []) {
          const coords = f.geometry?.coordinates;
          const name = f.properties?.name;
          if (!name || !coords || coords.length < 2) continue;
          const [rLng, rLat] = coords;
          const addr =
            [f.properties?.street, f.properties?.district, f.properties?.city]
              .filter(Boolean)
              .join(", ") || null;
          pushUnique({
            id: `pho-${f.properties?.osm_id ?? name}`,
            name,
            address: addr,
            lat: rLat,
            lng: rLng,
            distanceKm: hasCoords ? haversineKm(lat, lng, rLat, rLng) : null,
          });
        }
      }

      if (nomRes?.ok) {
        const list = (await nomRes.json()) as Array<{
          place_id: number;
          name?: string;
          display_name?: string;
          lat: string;
          lon: string;
          address?: {
            road?: string;
            suburb?: string;
            city?: string;
            town?: string;
            country?: string;
          };
        }>;
        for (const row of list) {
          const rLat = Number.parseFloat(row.lat);
          const rLng = Number.parseFloat(row.lon);
          const name =
            row.name ||
            row.display_name?.split(",")[0] ||
            "Unknown place";
          const addr =
            [row.address?.road, row.address?.suburb, row.address?.city || row.address?.town]
              .filter(Boolean)
              .join(", ") || row.display_name || null;
          pushUnique({
            id: `nom-${row.place_id}`,
            name,
            address: addr,
            lat: rLat,
            lng: rLng,
            distanceKm: hasCoords ? haversineKm(lat, lng, rLat, rLng) : null,
          });
        }
      }

      if (hasCoords) {
        results.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
      }
    } else if (hasCoords) {
      // 1. Reverse geocode current city/street first
      const revUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&addressdetails=1`;
      const revPromise = fetch(revUrl, { headers: OSM_HEADERS })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);

      // 2. Overpass API for nearby named POIs within 800m (up to 100 items, then sorted by closest distance)
      const overpassQuery = `[out:json][timeout:8];nwr["name"](around:800,${lat},${lng});out center 100;`;
      const overPromise = fetch("https://overpass-api.de/api/interpreter", {
        method: "POST",
        headers: {
          ...OSM_HEADERS,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: `data=${encodeURIComponent(overpassQuery)}`,
      })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);

      const [revData, overData] = await Promise.all([revPromise, overPromise]);

      if (revData && typeof revData === "object") {
        const addr = (revData as {
          address?: {
            road?: string;
            suburb?: string;
            city?: string;
            town?: string;
            county?: string;
            country?: string;
          };
        }).address;
        const cityLabel = [
          addr?.city || addr?.town || addr?.county,
          addr?.country,
        ]
          .filter(Boolean)
          .join(", ");
        if (cityLabel) {
          pushUnique({
            id: "current-city",
            name: cityLabel,
            address: addr?.suburb || null,
            lat,
            lng,
            distanceKm: 0,
          });
        }
        if (addr?.road) {
          pushUnique({
            id: "current-road",
            name: addr.road,
            address: addr.suburb || cityLabel || null,
            lat,
            lng,
            distanceKm: 0.05,
          });
        }
      }

      const elements = (
        overData as {
          elements?: Array<{
            id: number;
            lat?: number;
            lon?: number;
            center?: { lat: number; lon: number };
            tags?: Record<string, string>;
          }>;
        } | null
      )?.elements;

      if (Array.isArray(elements)) {
        const pois: NearbyLocationOption[] = [];
        for (const el of elements) {
          const name = el.tags?.name;
          const pLat = el.lat ?? el.center?.lat;
          const pLng = el.lon ?? el.center?.lon;
          if (!name || typeof pLat !== "number" || typeof pLng !== "number") {
            continue;
          }
          const street = el.tags?.["addr:street"];
          const house = el.tags?.["addr:housenumber"];
          const addr = street
            ? `${street}${house ? ` No.${house}` : ""}`
            : el.tags?.amenity || el.tags?.shop || null;
          pois.push({
            id: `osm-${el.id}`,
            name,
            address: addr,
            lat: pLat,
            lng: pLng,
            distanceKm: haversineKm(lat, lng, pLat, pLng),
          });
        }
        pois.sort((a, b) => (a.distanceKm ?? 99) - (b.distanceKm ?? 99));
        for (const poi of pois) {
          pushUnique(poi);
        }
      }
    }

    return NextResponse.json({ locations: results.slice(0, 30) });
  } catch {
    return NextResponse.json({ locations: results });
  }
}
