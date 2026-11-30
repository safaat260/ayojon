import { useCallback, useEffect, useRef, useState } from 'react';

// html5-qrcode runs the camera. It cannot read every ticket, so jsQR reads the same frames too.
const loadLibraries = async () => {
  const [camera, reader] = await Promise.all([import('html5-qrcode'), import('jsqr')]);
  return { ...camera, jsQR: reader.default };
};
const MAX_WIDTH = 800;
const READ_EVERY_MS = 150;

/** Reads a QR code from a video frame or picture. Returns null when there is none. */
function readQr(jsQR, source, width, height, canvas) {
  if (!width || !height) return null;
  const scale = Math.min(1, MAX_WIDTH / width);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' })?.data || null;
}

function cameraError(error) {
  const text = String(error?.name || error);
  if (!navigator.mediaDevices?.getUserMedia) return 'The camera only works on a secure (https) address or on localhost.';
  if (text.includes('NotAllowed')) return 'Allow the camera for this site in the browser settings, then try again.';
  if (text.includes('NotFound') || text.includes('Overconstrained')) return 'No camera was found on this device.';
  if (text.includes('NotReadable')) return 'Another app is using the camera. Close it and try again.';
  return 'The camera could not be started.';
}

/**
 * Shows the camera inside the element and calls onCode(text) for every QR code it sees.
 * A code that stays in view is reported once.
 */
export function useQrCamera(elementId, onCode) {
  const [status, setStatus] = useState('starting'); // starting, on, error
  const [message, setMessage] = useState('');
  const [cameras, setCameras] = useState([]);
  const [cameraId, setCameraId] = useState(null); // null is the back camera
  const [attempt, setAttempt] = useState(0);
  const [torch, setTorch] = useState(null); // null when the camera has no light
  const queue = useRef(Promise.resolve());
  const scanner = useRef(null);
  const handler = useRef(onCode);
  handler.current = onCode;

  useEffect(() => {
    let active = true;
    let timer = null;
    const last = { text: null, seen: 0 };

    const onScan = (text) => {
      if (!active) return;
      const time = Date.now();
      const isSame = text === last.text && time - last.seen < 2000;
      last.text = text;
      last.seen = time;
      if (!isSame) handler.current(text);
    };

    const start = async () => {
      if (!active) return;
      setStatus('starting');
      setTorch(null);
      try {
        const { Html5Qrcode, Html5QrcodeSupportedFormats, jsQR } = await loadLibraries();
        if (!active) return;
        const instance = new Html5Qrcode(elementId, { formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE], verbose: false });
        await instance.start(cameraId || { facingMode: 'environment' }, { fps: 10, aspectRatio: 4 / 3, disableFlip: false }, onScan, () => {});
        scanner.current = instance;
        if (!active) return;
        const canvas = document.createElement('canvas');
        timer = setInterval(() => {
          const video = document.querySelector(`#${elementId} video`);
          const text = video && readQr(jsQR, video, video.videoWidth, video.videoHeight, canvas);
          if (text) onScan(text);
        }, READ_EVERY_MS);
        setStatus('on');
        setCameras(await Html5Qrcode.getCameras().catch(() => []));
        if (instance.getRunningTrackCameraCapabilities().torchFeature().isSupported()) setTorch(false);
      } catch (error) {
        if (!active) return;
        setMessage(cameraError(error));
        setStatus('error');
      }
    };

    const stop = async () => {
      const instance = scanner.current;
      scanner.current = null;
      if (!instance) return;
      try {
        await instance.stop();
        instance.clear();
      } catch {
        // the camera is already off
      }
    };

    // one after the other, because the library cannot start and stop at the same time
    queue.current = queue.current.then(start);
    return () => {
      active = false;
      clearInterval(timer);
      queue.current = queue.current.then(stop);
    };
  }, [elementId, cameraId, attempt]);

  const switchCamera = useCallback(() => {
    const current = scanner.current?.getRunningTrackSettings?.().deviceId ?? cameraId;
    const index = cameras.findIndex((camera) => camera.id === current);
    setCameraId(cameras[(index + 1) % cameras.length].id);
  }, [cameras, cameraId]);

  const toggleTorch = useCallback(async () => {
    try {
      await scanner.current.getRunningTrackCameraCapabilities().torchFeature().apply(!torch);
      setTorch(!torch);
    } catch {
      setTorch(null);
    }
  }, [torch]);

  return {
    status,
    message,
    retry: () => setAttempt((n) => n + 1),
    switchCamera: cameras.length > 1 ? switchCamera : null,
    torch,
    toggleTorch,
  };
}

/** Reads a QR code from a picture. Returns null when there is none. */
export async function readQrFromFile(file, elementId) {
  const { Html5Qrcode, jsQR } = await loadLibraries();
  try {
    const picture = await createImageBitmap(file);
    const text = readQr(jsQR, picture, picture.width, picture.height, document.createElement('canvas'));
    if (text) return text;
  } catch {
    return null; // not a picture
  }
  const reader = new Html5Qrcode(elementId, false);
  try {
    return await reader.scanFile(file, false);
  } catch {
    return null;
  } finally {
    reader.clear();
  }
}
