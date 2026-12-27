"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  SwitchCamera,
  RotateCcw,
  CloudUpload,
  CheckCircle2,
  AlertCircle,
  Square,
  FlipHorizontal2,
  LayoutGrid,
  Camera,
  Settings,
  Zap,
  ZapOff,
  MapPin,
} from "lucide-react";
import { uploadMediaFile } from "@/lib/upload/client-uploader";
import { Button } from "@/components/ui/button";
import { LocationPickerModal } from "@/components/location-picker-modal";

type MediaTrackCapabilitiesWithExtras = MediaTrackCapabilities & {
  torch?: boolean;
  zoom?: { min: number; max: number; step: number };
};

export function InstantCaptureView() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  const [facingMode, setFacingMode] = useState<"environment" | "user">("user");
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [ultrawideDeviceId, setUltrawideDeviceId] = useState<string | null>(null);
  const [mainRearDeviceId, setMainRearDeviceId] = useState<string | null>(null);

  const [mirrored, setMirrored] = useState(true);
  const [mode, setMode] = useState<"PHOTO" | "VIDEO">("PHOTO");
  const [recording, setRecording] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraAspectRatio, setCameraAspectRatio] = useState<number | null>(null);

  // Flash & Zoom capabilities
  const [flashOn, setFlashOn] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [screenFlashActive, setScreenFlashActive] = useState(false);
  const [zoomRange, setZoomRange] = useState<{ min: number; max: number } | null>(null);
  const [activeZoom, setActiveZoom] = useState<number>(1);

  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [capturedPreviewUrl, setCapturedPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [locationName, setLocationName] = useState("");
  const [locationLat, setLocationLat] = useState<number | null>(null);
  const [locationLng, setLocationLng] = useState<number | null>(null);
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const attachStreamToVideo = useCallback(() => {
    if (videoRef.current && streamRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
      }
      videoRef.current.play().catch(() => {});
    }
  }, []);

  const detectLensesAndCapabilities = useCallback((stream: MediaStream) => {
    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack && typeof videoTrack.getCapabilities === "function") {
      const caps = videoTrack.getCapabilities() as MediaTrackCapabilitiesWithExtras;
      setTorchSupported(Boolean(caps.torch));
      if (caps.zoom && typeof caps.zoom.min === "number" && typeof caps.zoom.max === "number") {
        setZoomRange({ min: caps.zoom.min, max: caps.zoom.max });
      } else {
        setZoomRange(null);
      }
    } else {
      setTorchSupported(false);
      setZoomRange(null);
    }

    if (navigator.mediaDevices?.enumerateDevices) {
      navigator.mediaDevices
        .enumerateDevices()
        .then((devices) => {
          const videoInputs = devices.filter((d) => d.kind === "videoinput");
          const ultra = videoInputs.find((d) =>
            /ultra|0\.5|wide\s*angle/i.test(d.label)
          );
          const rearMain = videoInputs.find(
            (d) =>
              /back|rear|environment/i.test(d.label) &&
              !/ultra|0\.5|tele/i.test(d.label)
          );
          setUltrawideDeviceId(ultra?.deviceId ?? null);
          setMainRearDeviceId(rearMain?.deviceId ?? null);
        })
        .catch(() => {});
    }
  }, []);

  const startCamera = useCallback(
    async (targetFacing: "environment" | "user", deviceId?: string | null) => {
      setCameraError(null);

      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          "Kamera tidak didukung di browser ini. Gunakan halaman Upload untuk mengunggah media."
        );
        return;
      }

      stopCamera();

      try {
        const videoConstraint: MediaTrackConstraints = deviceId
          ? {
              deviceId: { exact: deviceId },
              width: { ideal: 3840 },
              height: { ideal: 2160 },
            }
          : {
              facingMode: targetFacing,
              width: { ideal: 3840 },
              height: { ideal: 2160 },
            };

        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraint,
          audio: false,
        });
        streamRef.current = stream;
        setFlashOn(false);
        setActiveZoom(1);
        detectLensesAndCapabilities(stream);
        attachStreamToVideo();
      } catch (err) {
        const msg =
          err instanceof DOMException && err.name === "NotAllowedError"
            ? "Izin kamera ditolak. Izinkan akses kamera di pengaturan browser Anda."
            : "Kamera tidak dapat diakses di perangkat ini.";
        setCameraError(msg);
      }
    },
    [attachStreamToVideo, detectLensesAndCapabilities, stopCamera]
  );

  useEffect(() => {
    startCamera(facingMode, selectedDeviceId);
    return () => stopCamera();
  }, [facingMode, selectedDeviceId, startCamera, stopCamera]);

  useEffect(() => {
    if (!capturedFile) {
      attachStreamToVideo();
    }
  }, [capturedFile, attachStreamToVideo]);

  const detectAndroidLocation = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setLocationLat(lat);
        setLocationLng(lng);

        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`
          );
          if (res.ok) {
            const data = (await res.json()) as {
              name?: string;
              address?: {
                amenity?: string;
                road?: string;
                suburb?: string;
                city?: string;
                town?: string;
              };
            };
            const label =
              data.name ||
              data.address?.amenity ||
              [data.address?.road, data.address?.suburb || data.address?.city || data.address?.town]
                .filter(Boolean)
                .join(", ");
            if (label) {
              setLocationName((prev) => prev || label);
            }
          }
        } catch {
          // Reverse-geocoding optional; coordinates remain saved
        }
      },
      () => {},
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 60_000 }
    );
  }, []);

  useEffect(() => {
    if (capturedFile && locationLat === null) {
      detectAndroidLocation();
    }
  }, [capturedFile, locationLat, detectAndroidLocation]);

  async function toggleFlash() {
    const next = !flashOn;
    setFlashOn(next);
    const track = streamRef.current?.getVideoTracks()[0];
    if (track && torchSupported) {
      try {
        await track.applyConstraints({
          advanced: [{ torch: next } as MediaTrackConstraintSet],
        });
      } catch {
        // Ignore if hardware torch constraint fails
      }
    }
  }

  async function handleSelectLens(preset: 0.5 | 1 | 2) {
    if (preset === 0.5 && ultrawideDeviceId) {
      setFacingMode("environment");
      setMirrored(false);
      setSelectedDeviceId(ultrawideDeviceId);
      return;
    }

    if (preset === 1 && selectedDeviceId && mainRearDeviceId && selectedDeviceId === ultrawideDeviceId) {
      setSelectedDeviceId(mainRearDeviceId);
      return;
    }

    const track = streamRef.current?.getVideoTracks()[0];
    if (track && zoomRange) {
      const clamped = Math.min(zoomRange.max, Math.max(zoomRange.min, preset));
      try {
        await track.applyConstraints({
          advanced: [{ zoom: clamped } as MediaTrackConstraintSet],
        });
        setActiveZoom(preset);
      } catch {
        // Ignore unsupported zoom constraint
      }
    }
  }

  async function capturePhoto() {
    if (!videoRef.current) return;

    // Trigger screen flash briefly if flash is ON and hardware torch is unavailable (e.g. front cam)
    if (flashOn && !torchSupported) {
      setScreenFlashActive(true);
      await new Promise((r) => setTimeout(r, 140));
    }

    try {
      const track = streamRef.current?.getVideoTracks()[0];
      const ImageCaptureCtor = (
        window as unknown as {
          ImageCapture?: new (track: MediaStreamTrack) => {
            takePhoto: () => Promise<Blob>;
          };
        }
      ).ImageCapture;

      // Prefer native full-sensor HD photo capture when not mirrored
      if (!mirrored && track && ImageCaptureCtor) {
        try {
          const imageCapture = new ImageCaptureCtor(track);
          const blob = await imageCapture.takePhoto();
          const file = new File([blob], `memora-hd-${Date.now()}.jpg`, {
            type: blob.type || "image/jpeg",
          });
          setCapturedFile(file);
          setCapturedPreviewUrl(URL.createObjectURL(blob));
          return;
        } catch {
          // Fallback to high-res canvas capture below
        }
      }

      const video = videoRef.current;
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth || 1920;
      canvas.height = video.videoHeight || 1080;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      if (mirrored) {
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      canvas.toBlob(
        (blob) => {
          if (!blob) return;
          const file = new File([blob], `memora-hd-${Date.now()}.jpg`, {
            type: "image/jpeg",
          });
          setCapturedFile(file);
          setCapturedPreviewUrl(URL.createObjectURL(blob));
        },
        "image/jpeg",
        1.0
      );
    } finally {
      setScreenFlashActive(false);
    }
  }

  function startVideoRecording() {
    if (!streamRef.current || typeof MediaRecorder === "undefined") {
      setCameraError("Perekaman video tidak didukung di browser ini.");
      return;
    }
    recordedChunksRef.current = [];
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";

    const recorder = new MediaRecorder(streamRef.current, {
      mimeType,
      videoBitsPerSecond: 6_000_000,
    });
    mediaRecorderRef.current = recorder;

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) recordedChunksRef.current.push(e.data);
    };

    recorder.onstop = () => {
      const blob = new Blob(recordedChunksRef.current, { type: "video/webm" });
      const file = new File([blob], `memora-video-${Date.now()}.webm`, {
        type: "video/webm",
      });
      setCapturedFile(file);
      setCapturedPreviewUrl(URL.createObjectURL(blob));
      setRecording(false);
    };

    recorder.start();
    setRecording(true);
  }

  function stopVideoRecording() {
    mediaRecorderRef.current?.stop();
  }

  function handleRetake() {
    if (capturedPreviewUrl) URL.revokeObjectURL(capturedPreviewUrl);
    setCapturedFile(null);
    setCapturedPreviewUrl(null);
    setCaption("");
    setLocationName("");
    setUploadSuccess(false);
    setUploadError(null);
    setUploadProgress(0);
  }

  async function handleUpload() {
    if (!capturedFile) return;
    setUploading(true);
    setUploadError(null);
    setUploadProgress(0);

    try {
      await uploadMediaFile(
        capturedFile,
        {
          caption: caption.trim() || undefined,
          locationName: locationName.trim() || undefined,
          locationLat: locationLat ?? undefined,
          locationLng: locationLng ?? undefined,
        },
        { onProgress: (pct) => setUploadProgress(pct) }
      );
      setUploadSuccess(true);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Gagal mengunggah ke cloud."
      );
    } finally {
      setUploading(false);
    }
  }

  const showUltrawideOption =
    Boolean(ultrawideDeviceId) || (zoomRange !== null && zoomRange.min < 1);

  return (
    <div className="min-h-dvh overscroll-none bg-[#0B0B0A] text-white flex flex-col justify-between px-4 py-5 sm:py-7">
      {screenFlashActive && (
        <div className="fixed inset-0 z-50 bg-white pointer-events-none" />
      )}

      {/* Top Bar */}
      <header className="w-full max-w-md mx-auto flex items-center justify-between">
        <button
          type="button"
          onClick={toggleFlash}
          disabled={Boolean(capturedFile)}
          className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            flashOn
              ? "bg-[var(--accent)] text-[var(--accent-foreground)]"
              : "bg-white/10 hover:bg-white/15 text-white"
          }`}
          title={flashOn ? "Flash On" : "Flash Off"}
          aria-label="Toggle Flash"
        >
          {flashOn ? <Zap className="w-4 h-4" /> : <ZapOff className="w-4 h-4" />}
        </button>

        <div className="inline-flex rounded-full bg-white/10 p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setMode("PHOTO")}
            disabled={recording || Boolean(capturedFile)}
            className={`px-3 py-1 rounded-full transition-colors cursor-pointer ${
              mode === "PHOTO"
                ? "bg-[var(--accent)] text-[var(--accent-foreground)] font-semibold"
                : "text-white/70"
            }`}
          >
            Photo
          </button>
          <button
            type="button"
            onClick={() => setMode("VIDEO")}
            disabled={recording || Boolean(capturedFile)}
            className={`px-3 py-1 rounded-full transition-colors cursor-pointer ${
              mode === "VIDEO"
                ? "bg-[var(--accent)] text-[var(--accent-foreground)] font-semibold"
                : "text-white/70"
            }`}
          >
            Video
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/archive"
            className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center transition-colors"
            title="Gallery"
            aria-label="Gallery"
          >
            <LayoutGrid className="w-4 h-4" />
          </Link>
          <Link
            href="/settings"
            className="w-10 h-10 rounded-full overflow-hidden border border-white/20 hover:border-[var(--accent)] transition-colors"
            title="Settings"
            aria-label="Settings"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.jpg"
              alt="MEMORA"
              className="w-full h-full object-cover"
            />
          </Link>
        </div>
      </header>

      {/* Center Camera / Preview Frame */}
      <main className="w-full max-w-md mx-auto my-auto py-4 flex flex-col items-center gap-5">
        {cameraError ? (
          <div className="w-full rounded-[36px] border border-white/15 bg-white/5 p-8 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-[var(--accent)] mx-auto" />
            <p className="text-sm text-white/90">{cameraError}</p>
            <Link href="/upload">
              <Button variant="accent" size="sm">
                Buka Upload Center
              </Button>
            </Link>
          </div>
        ) : !capturedFile ? (
          <>
            <div
              className="relative w-full rounded-[38px] overflow-hidden bg-black border border-white/10 shadow-2xl"
              style={{
                aspectRatio: cameraAspectRatio ? String(cameraAspectRatio) : "4 / 5",
                maxHeight: "62vh",
              }}
            >
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                onLoadedMetadata={() => {
                  if (videoRef.current?.videoWidth && videoRef.current?.videoHeight) {
                    setCameraAspectRatio(
                      videoRef.current.videoWidth / videoRef.current.videoHeight
                    );
                  }
                }}
                className={`w-full h-full object-cover ${
                  mirrored ? "-scale-x-100" : ""
                }`}
              />

              {/* Lens / Zoom Selector Pill (0.5x / 1x / 2x) */}
              {(showUltrawideOption || (zoomRange && zoomRange.max >= 2)) && (
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 rounded-full bg-black/55 backdrop-blur-md px-2 py-1 text-[11px]">
                  {showUltrawideOption && (
                    <button
                      type="button"
                      onClick={() => handleSelectLens(0.5)}
                      className={`px-2 py-0.5 rounded-full cursor-pointer ${
                        activeZoom < 1 ||
                        (ultrawideDeviceId && selectedDeviceId === ultrawideDeviceId)
                          ? "bg-[var(--accent)] text-[var(--accent-foreground)] font-semibold"
                          : "text-white/80"
                      }`}
                    >
                      0.5x
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleSelectLens(1)}
                    className={`px-2 py-0.5 rounded-full cursor-pointer ${
                      activeZoom === 1 &&
                      (!ultrawideDeviceId || selectedDeviceId !== ultrawideDeviceId)
                        ? "bg-[var(--accent)] text-[var(--accent-foreground)] font-semibold"
                        : "text-white/80"
                    }`}
                  >
                    1x
                  </button>
                  {zoomRange && zoomRange.max >= 2 && (
                    <button
                      type="button"
                      onClick={() => handleSelectLens(2)}
                      className={`px-2 py-0.5 rounded-full cursor-pointer ${
                        activeZoom >= 2
                          ? "bg-[var(--accent)] text-[var(--accent-foreground)] font-semibold"
                          : "text-white/80"
                      }`}
                    >
                      2x
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Shutter Row */}
            <div className="w-full flex items-center justify-center gap-8 pt-1">
              <button
                type="button"
                onClick={() => setMirrored((m) => !m)}
                disabled={recording}
                className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  mirrored
                    ? "bg-white/20 text-[var(--accent)]"
                    : "bg-white/10 text-white"
                }`}
                title="Mirror Camera"
                aria-label="Mirror Camera"
              >
                <FlipHorizontal2 className="w-5 h-5" />
              </button>

              {mode === "PHOTO" ? (
                <button
                  type="button"
                  onClick={capturePhoto}
                  className="w-20 h-20 rounded-full p-1.5 border-4 border-[var(--accent)]/80 hover:border-[var(--accent)] transition-all active:scale-95 cursor-pointer"
                  aria-label="Capture Photo"
                >
                  <span className="w-full h-full rounded-full bg-white block" />
                </button>
              ) : !recording ? (
                <button
                  type="button"
                  onClick={startVideoRecording}
                  className="w-20 h-20 rounded-full p-1.5 border-4 border-red-500 transition-all active:scale-95 cursor-pointer"
                  aria-label="Start Recording"
                >
                  <span className="w-full h-full rounded-full bg-red-500 block" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopVideoRecording}
                  className="w-20 h-20 rounded-full border-4 border-white bg-red-600 animate-pulse flex items-center justify-center cursor-pointer"
                  aria-label="Stop Recording"
                >
                  <Square className="w-6 h-6 fill-white text-white" />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  const nextMode =
                    facingMode === "environment" ? "user" : "environment";
                  setSelectedDeviceId(null);
                  setFacingMode(nextMode);
                  setMirrored(nextMode === "user");
                }}
                disabled={recording}
                className="w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                title="Switch Camera"
                aria-label="Switch Camera"
              >
                <SwitchCamera className="w-5 h-5" />
              </button>
            </div>
          </>
        ) : (
          <div className="w-full space-y-4">
            <div
              className="w-full rounded-[36px] overflow-hidden bg-black border border-white/15"
              style={{
                aspectRatio: cameraAspectRatio ? String(cameraAspectRatio) : "4 / 5",
                maxHeight: "54vh",
              }}
            >
              {capturedFile.type.startsWith("video/") ? (
                <video
                  src={capturedPreviewUrl || undefined}
                  controls
                  playsInline
                  className="w-full h-full object-contain"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={capturedPreviewUrl || ""}
                  alt="Captured preview"
                  className="w-full h-full object-contain"
                />
              )}
            </div>

            {uploadSuccess ? (
              <div className="rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent)]/15 p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-sm">
                  <CheckCircle2 className="w-5 h-5 text-[var(--accent)]" />
                  <span>Tersimpan ke arsip cloud!</span>
                </div>
                <Button size="sm" variant="accent" onClick={handleRetake}>
                  Ambil Lagi
                </Button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <input
                  type="text"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Tambah keterangan momen..."
                  disabled={uploading}
                  className="w-full h-11 px-4 rounded-2xl border border-white/15 bg-white/10 text-sm text-white placeholder:text-white/50 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />

                <button
                  type="button"
                  onClick={() => setShowLocationPicker(true)}
                  disabled={uploading}
                  className="w-full h-10 px-3.5 rounded-2xl border border-white/15 bg-white/10 hover:bg-white/15 text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <MapPin className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    <span className={locationName ? "text-white truncate" : "text-white/55 truncate"}>
                      {locationName || "Pilih lokasi di sekitar Anda..."}
                    </span>
                  </span>
                  <span className="text-[11px] text-[var(--accent)] shrink-0">
                    {locationName ? "Ganti" : "Pilih"}
                  </span>
                </button>

                {uploadError && (
                  <p className="text-xs text-red-400 text-center">{uploadError}</p>
                )}

                {uploading && (
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[var(--accent)] transition-all"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                )}

                <div className="flex items-center gap-3 pt-1">
                  <Button
                    variant="outline"
                    className="flex-1 border-white/20 bg-white/10 text-white hover:bg-white/20"
                    onClick={handleRetake}
                    disabled={uploading}
                  >
                    <RotateCcw className="w-4 h-4" />
                    Retake
                  </Button>
                  <Button
                    variant="accent"
                    className="flex-1"
                    onClick={handleUpload}
                    disabled={uploading}
                  >
                    <CloudUpload className="w-4 h-4" />
                    {uploading ? `Uploading ${uploadProgress}%` : "Keep in Cloud"}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Bottom 3-Item Simple Navbar: Camera, Gallery, Settings */}
      <footer className="w-full max-w-md mx-auto flex items-center justify-center">
        <nav className="inline-flex items-center gap-1.5 rounded-full bg-white/10 backdrop-blur-md px-3 py-1.5 text-xs">
          <Link
            href="/"
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--accent)] text-[var(--accent-foreground)] font-semibold"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Camera</span>
          </Link>
          <Link
            href="/archive"
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full hover:bg-white/10 text-white/90"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Gallery</span>
          </Link>
          <Link
            href="/settings"
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full hover:bg-white/10 text-white/90"
          >
            <Settings className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Settings</span>
          </Link>
        </nav>
      </footer>
      {showLocationPicker && (
        <LocationPickerModal
          initialLat={locationLat}
          initialLng={locationLng}
          initialLocationName={locationName}
          onSelect={(picked) => {
            setLocationName(picked.name);
            if (picked.lat !== null) setLocationLat(picked.lat);
            if (picked.lng !== null) setLocationLng(picked.lng);
          }}
          onClose={() => setShowLocationPicker(false)}
        />
      )}
    </div>
  );
}
