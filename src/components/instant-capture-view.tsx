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
  Upload,
  FolderHeart,
  Heart,
  Settings,
} from "lucide-react";
import { uploadMediaFile } from "@/lib/upload/client-uploader";
import { Button } from "@/components/ui/button";

export function InstantCaptureView() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  const [facingMode, setFacingMode] = useState<"environment" | "user">("user");
  const [mirrored, setMirrored] = useState(true);
  const [mode, setMode] = useState<"PHOTO" | "VIDEO">("PHOTO");
  const [recording, setRecording] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraAspectRatio, setCameraAspectRatio] = useState<number | null>(null);

  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [capturedPreviewUrl, setCapturedPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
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

  const startCamera = useCallback(
    async (targetFacing: "environment" | "user") => {
      setCameraError(null);

      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          "Kamera tidak didukung di browser ini. Gunakan halaman Upload untuk mengunggah media."
        );
        return;
      }

      stopCamera();

      try {
        // Request video once; avoid re-prompting when switching Photo/Video mode
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: targetFacing },
          audio: false,
        });
        streamRef.current = stream;
        attachStreamToVideo();
      } catch (err) {
        const msg =
          err instanceof DOMException && err.name === "NotAllowedError"
            ? "Izin kamera ditolak. Izinkan akses kamera di pengaturan browser Anda."
            : "Kamera tidak dapat diakses di perangkat ini.";
        setCameraError(msg);
      }
    },
    [attachStreamToVideo, stopCamera]
  );

  // Start camera once on mount and only restart when facingMode changes
  useEffect(() => {
    startCamera(facingMode);
    return () => stopCamera();
  }, [facingMode, startCamera, stopCamera]);

  // Re-attach existing stream after Retake without calling getUserMedia again
  useEffect(() => {
    if (!capturedFile) {
      attachStreamToVideo();
    }
  }, [capturedFile, attachStreamToVideo]);

  function capturePhoto() {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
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
        const file = new File(
          [blob],
          `memora-capture-${Date.now()}.jpg`,
          { type: "image/jpeg" }
        );
        setCapturedFile(file);
        setCapturedPreviewUrl(URL.createObjectURL(blob));
      },
      "image/jpeg",
      0.95
    );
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

    const recorder = new MediaRecorder(streamRef.current, { mimeType });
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
        { caption: caption.trim() || undefined },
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

  return (
    <div className="min-h-screen bg-[#0B0B0A] text-white flex flex-col justify-between px-4 py-5 sm:py-7">
      {/* Top Bar (Locket-inspired) */}
      <header className="w-full max-w-md mx-auto flex items-center justify-between">
        <Link
          href="/upload"
          className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center transition-colors"
          title="Upload File"
          aria-label="Upload File"
        >
          <Upload className="w-4 h-4" />
        </Link>

        <div className="flex flex-col items-center gap-1">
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
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/archive"
            className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center transition-colors"
            title="Archive Gallery"
            aria-label="Archive Gallery"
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
              className="w-full rounded-[38px] overflow-hidden bg-black border border-white/10 shadow-2xl"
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
                maxHeight: "56vh",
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
              <div className="space-y-3">
                <input
                  type="text"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Tambah keterangan momen..."
                  disabled={uploading}
                  className="w-full h-11 px-4 rounded-2xl border border-white/15 bg-white/10 text-sm text-white placeholder:text-white/50 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />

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

                <div className="flex items-center gap-3">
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

      {/* Bottom Quick Pill Bar */}
      <footer className="w-full max-w-md mx-auto flex items-center justify-center">
        <nav className="inline-flex items-center gap-1 rounded-full bg-white/10 backdrop-blur-md px-3 py-1.5 text-xs">
          <Link
            href="/archive"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full hover:bg-white/10 text-white/90"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Archive</span>
          </Link>
          <Link
            href="/albums"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full hover:bg-white/10 text-white/90"
          >
            <FolderHeart className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Albums</span>
          </Link>
          <Link
            href="/favorites"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full hover:bg-white/10 text-white/90"
          >
            <Heart className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Favorites</span>
          </Link>
          <Link
            href="/settings"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full hover:bg-white/10 text-white/90"
          >
            <Settings className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Settings</span>
          </Link>
        </nav>
      </footer>
    </div>
  );
}
