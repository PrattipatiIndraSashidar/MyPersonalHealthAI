import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '../lib/api.ts';
import type { PostureAnalysisResult } from '../types/health.ts';

async function toJpegPayload(source: File | HTMLCanvasElement): Promise<{
  base64: string;
  previewUrl: string;
}> {
  if (source instanceof HTMLCanvasElement) {
    const dataUrl = source.toDataURL('image/jpeg', 0.85);
    return { base64: dataUrl.split(',')[1] || '', previewUrl: dataUrl };
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format.'));
      img.onload = () => {
        const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas unavailable.'));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        resolve({ base64: dataUrl.split(',')[1] || '', previewUrl: dataUrl });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(source);
  });
}

export const PostureCheckModal: React.FC<{
  exerciseName: string;
  onClose: () => void;
}> = ({ exerciseName, onClose }) => {
  const [cameraOpen, setCameraOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const [imageBase64, setImageBase64] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<PostureAnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  }, []);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  const startCamera = async () => {
    setError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera unavailable in this browser. Upload a form photo instead.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to access camera.');
    }
  };

  const captureFrame = async () => {
    const v = videoRef.current;
    if (!v) return;
    const canvas = document.createElement('canvas');
    const w = v.videoWidth || 960;
    const h = v.videoHeight || 720;
    const scale = Math.min(1, 1280 / Math.max(w, h));
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    const jpeg = await toJpegPayload(canvas);
    setPreviewUrl(jpeg.previewUrl);
    setImageBase64(jpeg.base64);
    stopCamera();
    setResult(null);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const jpeg = await toJpegPayload(file);
      setPreviewUrl(jpeg.previewUrl);
      setImageBase64(jpeg.base64);
      setResult(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not read snapshot.');
    } finally {
      e.target.value = '';
    }
  };

  const runAnalysis = async () => {
    if (!imageBase64) return;
    setAnalyzing(true);
    setError(null);
    try {
      const res = await apiFetch<{ analysis: PostureAnalysisResult }>('/api/exercises/posture-check', {
        method: 'POST',
        body: JSON.stringify({
          exerciseName,
          imageBase64,
          mimeType: 'image/jpeg',
        }),
      });
      setResult(res.analysis);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Posture check failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm">
      <div className="hm-surface rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200/70 dark:border-white/10 pb-3">
          <div>
            <p className="text-xs font-semibold text-[#0F9F76] dark:text-[#20D6A1]">
              Optional AI Camera Form Check
            </p>
            <h3 className="font-display text-lg font-bold text-[#172B3A] dark:text-[#F5F8FC] mt-0.5">
              {exerciseName}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="p-1.5 text-slate-500 dark:text-[#A6B5C8] hover:text-[#172B3A] dark:hover:text-white rounded-lg cursor-pointer"
            aria-label="Close posture check"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => void handleFile(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-[#C8D4E3] bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 rounded-xl cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Form Photo</span>
          </button>
          {!cameraOpen ? (
            <button
              type="button"
              onClick={() => void startCamera()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#172B3A] hover:bg-slate-800 dark:bg-[#39C6E6] dark:text-[#08111F] rounded-xl cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Use Live Camera</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopCamera}
              className="px-3.5 py-2 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 rounded-xl cursor-pointer"
            >
              Stop Camera
            </button>
          )}
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {cameraOpen ? (
          <div className="space-y-3">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-64 object-cover rounded-xl bg-slate-900 border border-slate-200 dark:border-white/15"
            />
            <button
              type="button"
              onClick={() => void captureFrame()}
              className="w-full py-2.5 text-xs font-semibold text-white bg-[#0F9F76] hover:bg-[#0D8A66] dark:bg-[#20D6A1] dark:text-[#08111F] rounded-xl cursor-pointer"
            >
              Capture Exercise Frame
            </button>
          </div>
        ) : previewUrl ? (
          <div className="space-y-3">
            <img
              src={previewUrl}
              alt={`${exerciseName} form snapshot`}
              className="w-full max-h-64 object-contain bg-slate-50 dark:bg-[#0D1829] rounded-xl border border-slate-200 dark:border-white/15"
            />
            <button
              type="button"
              onClick={() => void runAnalysis()}
              disabled={analyzing}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-xs font-semibold text-white bg-[#0F9F76] hover:bg-[#0D8A66] dark:bg-[#20D6A1] dark:text-[#08111F] rounded-xl disabled:opacity-50 cursor-pointer"
            >
              {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
              <span>{analyzing ? 'Evaluating Joint Alignment...' : 'Analyze Posture Snapshot'}</span>
            </button>
          </div>
        ) : (
          <div className="p-6 rounded-xl border border-dashed border-slate-300 dark:border-white/20 text-center text-xs text-slate-500 dark:text-[#A6B5C8]">
            Upload a side or 45-degree snapshot or use your camera for AI form alignment feedback.
          </div>
        )}

        {result && (
          <div className="space-y-4 border-t border-slate-200/70 dark:border-white/10 pt-4">
            <div
              className={`p-3.5 rounded-xl border flex items-center gap-2.5 ${
                result.overallAlignment === 'good'
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-[#0F9F76] dark:text-[#20D6A1]'
                  : result.overallAlignment === 'stop_and_reset'
                  ? 'bg-red-50 dark:bg-red-500/15 border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300'
                  : 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-300'
              }`}
            >
              {result.overallAlignment === 'good' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <ShieldAlert className="w-4 h-4 shrink-0" />
              )}
              <span className="text-xs font-semibold capitalize">
                Alignment Assessment: {result.overallAlignment.replace(/_/g, ' ')}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <p className="font-semibold text-[#172B3A] dark:text-[#F5F8FC] mb-1">Observed Joint Positions</p>
                <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-[#A6B5C8]">
                  {result.observedJointPositions.map((p, idx) => (
                    <li key={idx}>{p}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-semibold text-[#172B3A] dark:text-[#F5F8FC] mb-1">
                  Recommended Form Adjustments
                </p>
                <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-[#A6B5C8]">
                  {result.corrections.map((c, idx) => (
                    <li key={idx}>{c}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-xs text-slate-700 dark:text-[#C8D4E3] space-y-1">
              <p>
                <span className="font-semibold text-[#172B3A] dark:text-[#F5F8FC]">Safety Cue: </span>
                {result.safetyTip}
              </p>
              <p className="text-slate-500 dark:text-[#A6B5C8] flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span>{result.uncertaintyNote}</span>
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
