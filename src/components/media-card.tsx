"use client";

import React from "react";
import { Heart, Play, Check, MapPin } from "lucide-react";
import type { SerializedMedia } from "@/lib/media/serializer";
import { getPresetAspectRatioValue } from "@/lib/constants/media";
import { cn, formatDuration } from "@/lib/utils";

interface MediaCardProps {
  media: SerializedMedia;
  layout: "MASONRY" | "GRID" | "ORIGINAL";
  galleryAspectRatio?: string;
  galleryFitMode?: "ITEM" | "FIT" | "FILL";
  selected?: boolean;
  selectionMode?: boolean;
  onSelectToggle?: (id: string) => void;
  onOpen: (media: SerializedMedia) => void;
  onToggleFavorite?: (media: SerializedMedia) => void;
}

export function MediaCard({
  media,
  layout,
  galleryAspectRatio = "ITEM",
  galleryFitMode = "ITEM",
  selected = false,
  selectionMode = false,
  onSelectToggle,
  onOpen,
  onToggleFavorite,
}: MediaCardProps) {
  const effectiveRatioId =
    galleryAspectRatio === "ITEM" ? media.displayAspectRatio : galleryAspectRatio;

  const effectiveFit =
    galleryFitMode === "ITEM" ? media.displayFitMode : galleryFitMode;

  const customRatio = media.cropConfig?.customRatio ?? null;
  const numericRatio =
    layout === "GRID" && galleryAspectRatio === "ITEM" && media.displayAspectRatio === "ORIGINAL"
      ? 1
      : getPresetAspectRatioValue(effectiveRatioId, media.aspectRatio, customRatio);

  const objectPosition = media.cropConfig
    ? `${media.cropConfig.x ?? 50}% ${media.cropConfig.y ?? 50}%`
    : "50% 50%";

  const zoomScale =
    media.cropConfig?.zoom && media.cropConfig.zoom > 1
      ? media.cropConfig.zoom
      : undefined;

  const hasLocation =
    typeof media.locationLat === "number" &&
    typeof media.locationLng === "number";
  const locationLabel = hasLocation
    ? `${media.locationLat!.toFixed(4)}, ${media.locationLng!.toFixed(4)}`
    : media.deviceInfo || null;
  const showFooter = Boolean(media.caption || locationLabel);

  return (
    <div
      className={cn(
        "group relative overflow-hidden rounded-2xl bg-[var(--surface)] border border-[var(--border)] transition-all duration-200 flex flex-col",
        selected && "ring-2 ring-[var(--accent)] border-[var(--accent)]"
      )}
    >
      {/* Media Frame (preserves exact aspect ratio) */}
      <div
        className="relative w-full overflow-hidden bg-[var(--surface-muted)]"
        style={{
          aspectRatio: numericRatio ? String(numericRatio) : "4 / 3",
        }}
      >
        <button
          type="button"
          onClick={() => {
            if (selectionMode && onSelectToggle) {
              onSelectToggle(media.id);
            } else {
              onOpen(media);
            }
          }}
          className="w-full h-full block text-left focus:outline-none cursor-pointer"
          aria-label={media.caption || media.originalFilename}
        >
          {media.thumbnailUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={media.thumbnailUrl}
              alt={media.caption || media.originalFilename}
              loading="lazy"
              className={cn(
                "w-full h-full transition-transform duration-300 group-hover:scale-[1.02]",
                effectiveFit === "FILL" || effectiveRatioId !== "ORIGINAL"
                  ? "object-cover"
                  : "object-contain"
              )}
              style={{
                objectPosition,
                transform: zoomScale ? `scale(${zoomScale})` : undefined,
              }}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-xs text-[var(--text-secondary)] p-3 text-center">
              {media.originalFilename}
            </div>
          )}
        </button>

        {/* Video Play & Duration Badge */}
        {media.mediaType === "VIDEO" && (
          <div className="pointer-events-none absolute top-2.5 right-2.5 flex items-center gap-1 rounded-full bg-black/60 backdrop-blur-xs px-2 py-1 text-[11px] font-medium text-white">
            <Play className="w-3 h-3 fill-white" />
            <span>{formatDuration(media.durationSeconds)}</span>
          </div>
        )}

        {/* Selection Checkbox */}
        {onSelectToggle && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectToggle(media.id);
            }}
            className={cn(
              "absolute top-2.5 left-2.5 w-6 h-6 rounded-full flex items-center justify-center border transition-opacity cursor-pointer",
              selected
                ? "bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-foreground)] opacity-100"
                : selectionMode
                ? "bg-black/45 border-white/70 text-transparent opacity-100"
                : "bg-black/40 border-white/70 text-transparent opacity-0 group-hover:opacity-100"
            )}
            aria-label="Select memory"
          >
            <Check className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Favorite Button */}
        {onToggleFavorite && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(media);
            }}
            className={cn(
              "absolute bottom-2.5 right-2.5 w-8 h-8 rounded-full flex items-center justify-center bg-black/45 backdrop-blur-xs text-white transition-opacity cursor-pointer",
              media.isFavorite
                ? "opacity-100"
                : "opacity-0 group-hover:opacity-100"
            )}
            aria-label={media.isFavorite ? "Remove from favorites" : "Add to favorites"}
          >
            <Heart
              className={cn(
                "w-4 h-4",
                media.isFavorite && "fill-red-500 text-red-500"
              )}
            />
          </button>
        )}
      </div>

      {/* Caption & Location Footer Below Media */}
      {showFooter && (
        <div className="px-3 py-2.5 space-y-1 bg-[var(--surface)] border-t border-[var(--border)]">
          {media.caption && (
            <p className="text-xs font-medium text-[var(--text-primary)] line-clamp-2">
              {media.caption}
            </p>
          )}
          {locationLabel && (
            <p className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)] truncate">
              <MapPin className="w-3 h-3 shrink-0 text-[var(--accent)]" />
              <span className="truncate">{locationLabel}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
