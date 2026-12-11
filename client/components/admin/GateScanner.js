"use client";

import { useEffect, useRef, useState } from "react";

// Shows the camera and calls onScan(text) whenever it reads a QR code
export default function GateScanner({ onScan }) {
  const videoRef = useRef(null);
  const onScanRef = useRef(onScan);
  const lastScanRef = useRef({ text: "", time: 0 });
  const [cameraError, setCameraError] = useState("");

  // Always call the newest onScan (it changes when the chosen event changes)
  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  // Start the camera once, and stop it when this component goes away
  useEffect(() => {
    let controls = null;
    let stopped = false;

    async function startCamera() {
      try {
        // Load the QR reader only on this page, only when the camera starts
        const { BrowserQRCodeReader } = await import("@zxing/browser");
        const reader = new BrowserQRCodeReader();

        const scannerControls = await reader.decodeFromConstraints(
          { video: { facingMode: "environment" } },
          videoRef.current,
          (result) => {
            if (!result) return; // no QR code in this frame

            // The camera sees the same QR many times a second: ignore repeats for 3 seconds
            const text = result.getText();
            const now = Date.now();
            if (text === lastScanRef.current.text && now - lastScanRef.current.time < 3000) return;

            lastScanRef.current = { text, time: now };
            onScanRef.current(text);
          }
        );

        // The page closed while the camera was starting: turn it straight off
        if (stopped) scannerControls.stop();
        else controls = scannerControls;
      } catch (err) {
        if (err.name === "NotAllowedError") {
          setCameraError("Camera permission was blocked. Allow it in your browser settings, or type the booking reference below.");
        } else if (err.name === "NotFoundError") {
          setCameraError("No camera found on this device. Type the booking reference below.");
        } else {
          setCameraError("Could not start the camera. Type the booking reference below.");
        }
      }
    }

    startCamera();

    return () => {
      stopped = true;
      controls?.stop();
    };
  }, []);

  if (cameraError) {
    return (
      <div role="alert" className="flex aspect-square items-center justify-center rounded-3xl bg-ink p-8 text-center text-white/80">
        {cameraError}
      </div>
    );
  }

  return (
    <div className="relative aspect-square overflow-hidden rounded-3xl bg-ink">
      <video ref={videoRef} muted playsInline className="h-full w-full object-cover" />
      {/* The aiming square (the huge shadow darkens everything around it) */}
      <div
        aria-hidden="true"
        className="absolute inset-[18%] rounded-3xl border-4 border-white shadow-[0_0_0_999px_rgba(14,16,20,0.45)]"
      />
      <p className="absolute inset-x-0 bottom-4 text-center text-sm font-semibold text-white">
        Point the camera at the ticket&apos;s QR code
      </p>
    </div>
  );
}