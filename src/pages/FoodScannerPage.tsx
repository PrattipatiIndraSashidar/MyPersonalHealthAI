import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  ScanLine,
  Trash2,
  Upload,
  Utensils,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '../context/ToastContext.tsx';
import { apiFetch } from '../lib/api.ts';
import type { FoodScanRecord, PageRoute, ScannedFoodItem } from '../types/health.ts';

type MealSlot = 'breakfast' | 'mid_morning_snack' | 'lunch' | 'evening_snack' | 'dinner';

const SLOT_OPTIONS: Array<{ value: MealSlot; label: string }> = [
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'mid_morning_snack', label: 'Mid-Morning Snack' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'evening_snack', label: 'Evening Snack' },
  { value: 'dinner', label: 'Dinner' },
];

async function compressImageToJpeg(fileOrCanvas: File | HTMLCanvasElement): Promise<{
  base64: string;
  mimeType: 'image/jpeg';
  previewUrl: string;
}> {
  if (fileOrCanvas instanceof HTMLCanvasElement) {
    const dataUrl = fileOrCanvas.toDataURL('image/jpeg', 0.85);
    return {
      base64: dataUrl.split(',')[1] || '',
      mimeType: 'image/jpeg',
      previewUrl: dataUrl,
    };
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file format.'));
      img.onload = () => {
        const maxSide = 1280;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        resolve({
          base64: dataUrl.split(',')[1] || '',
          mimeType: 'image/jpeg',
          previewUrl: dataUrl,
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(fileOrCanvas);
  });
}

export const FoodScannerPage: React.FC<{ onNavigate: (route: PageRoute) => void }> = ({
  onNavigate,
}) => {
  const { showToast } = useToast();
  const [scans, setScans] = useState<FoodScanRecord[]>([]);
  const [activeScan, setActiveScan] = useState<FoodScanRecord | null>(null);
  const [editableMealName, setEditableMealName] = useState('');
  const [editableItems, setEditableItems] = useState<ScannedFoodItem[]>([]);

  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [pendingBase64, setPendingBase64] = useState<string>('');
  const [hintText, setHintText] = useState('');
  const [targetSlot, setTargetSlot] = useState<MealSlot>('lunch');

  const [cameraOpen, setCameraOpen] = useState(false);
  const [loadingList, setLoadingList] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [loggingMeal, setLoggingMeal] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const hasInitializedRef = useRef(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const selectScan = useCallback((scan: FoodScanRecord) => {
    setActiveScan(scan);
    setEditableMealName(scan.mealName);
    setEditableItems(scan.detectedItems.map((it) => ({ ...it })));
    if (scan.imageDataUrl) {
      setPreviewUrl(scan.imageDataUrl);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await apiFetch<{ scans: FoodScanRecord[] }>('/api/food-scanner');
      setScans(res.scans);
      if (res.scans.length > 0 && !hasInitializedRef.current) {
        hasInitializedRef.current = true;
        selectScan(res.scans[0]);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load food scan history.');
    } finally {
      setLoadingList(false);
    }
  }, [selectScan]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const startCamera = async () => {
    setError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera access is not supported in this browser. Upload a photo instead.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      });
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Camera permission was denied. You can upload a meal image file directly.'
      );
    }
  };

  const captureSnapshot = async () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    const w = video.videoWidth || 960;
    const h = video.videoHeight || 720;
    const scale = Math.min(1, 1280 / Math.max(w, h));
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const compressed = await compressImageToJpeg(canvas);
    setPreviewUrl(compressed.previewUrl);
    setPendingBase64(compressed.base64);
    stopCamera();
    setStatusMsg('Photo captured. Click "Analyze Meal Photo" to estimate portions and macros.');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setStatusMsg(null);
    try {
      const compressed = await compressImageToJpeg(file);
      setPreviewUrl(compressed.previewUrl);
      setPendingBase64(compressed.base64);
      setStatusMsg('Meal photo ready. Click "Analyze Meal Photo" to detect items and nutrition.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to process image.');
    } finally {
      e.target.value = '';
    }
  };

  const analyzePhoto = async () => {
    if (!pendingBase64) {
      setError('Upload or capture a meal photograph first.');
      return;
    }
    setAnalyzing(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ scan: FoodScanRecord }>('/api/food-scanner/analyze', {
        method: 'POST',
        body: JSON.stringify({
          imageBase64: pendingBase64,
          mimeType: 'image/jpeg',
          hintText: hintText.trim() || undefined,
        }),
      });
      setScans((prev) => [res.scan, ...prev]);
      selectScan(res.scan);
      setPendingBase64('');
      setHintText('');
      setStatusMsg(
        'Meal analyzed. Review and adjust any item name or gram quantity below before logging.'
      );
      showToast('Meal photo analyzed.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Food photo analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const updateItemField = (
    idx: number,
    patch: Partial<Pick<ScannedFoodItem, 'name' | 'state' | 'quantity' | 'unit'>>
  ) => {
    setEditableItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const addBlankIngredient = () => {
    setEditableItems((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}`,
        name: 'Cooked Dal',
        state: 'cooked',
        quantity: 150,
        unit: 'g',
        calories: 147,
        proteinG: 8.1,
        carbsG: 24,
        fatG: 1.5,
        fiberG: 6,
        confidence: 'medium',
        verificationSource: 'IFCT 2017 / USDA Verified',
      },
    ]);
  };

  const removeIngredient = (idx: number) => {
    setEditableItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const saveCorrections = async () => {
    if (!activeScan || editableItems.length === 0) return;
    setRecalculating(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ scan: FoodScanRecord }>(`/api/food-scanner/${activeScan.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          mealName: editableMealName.trim() || activeScan.mealName,
          detectedItems: editableItems.map((it) => ({
            id: it.id,
            name: it.name.trim() || 'Food Item',
            state: it.state,
            quantity: Math.max(1, Number(it.quantity) || 50),
            unit: it.unit,
          })),
        }),
      });
      setScans((prev) => prev.map((s) => (s.id === res.scan.id ? res.scan : s)));
      selectScan(res.scan);
      setStatusMsg('Quantities updated and nutrition recalculated from verified IFCT/USDA tables.');
      showToast('Meal portions recalculated.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to recalculate meal items.');
    } finally {
      setRecalculating(false);
    }
  };

  const logToTodayMeal = async () => {
    if (!activeScan) return;
    setLoggingMeal(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ scan: FoodScanRecord }>(
        `/api/food-scanner/${activeScan.id}/log-to-meal`,
        {
          method: 'POST',
          body: JSON.stringify({ slot: targetSlot }),
        }
      );
      setScans((prev) => prev.map((s) => (s.id === res.scan.id ? res.scan : s)));
      selectScan(res.scan);
      setStatusMsg(`Logged "${res.scan.mealName}" to today's ${targetSlot.replace(/_/g, ' ')}!`);
      showToast(`Logged to today's ${targetSlot.replace(/_/g, ' ')}.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to log meal.');
    } finally {
      setLoggingMeal(false);
    }
  };

  const deleteScan = async (scanId: number) => {
    try {
      await apiFetch(`/api/food-scanner/${scanId}`, { method: 'DELETE' });
      const remaining = scans.filter((s) => s.id !== scanId);
      setScans(remaining);
      if (activeScan?.id === scanId) {
        if (remaining.length > 0) {
          selectScan(remaining[0]);
        } else {
          setActiveScan(null);
          setEditableItems([]);
          setPreviewUrl('');
        }
      }
      showToast('Scan removed.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to remove scan.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="hm-glass hm-card-nutrition rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#172B3A] dark:text-[#F5F8FC]">
            AI Food Photo Scanner &amp; Portion Estimator
          </h2>
          <p className="text-sm text-slate-600 dark:text-[#A6B5C8] mt-1">
            Snap or upload a plate photo to detect dishes and ingredients, correct gram weights inline,
            and log verified nutrition into your daily tracker.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('nutrition')}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#172B3A] dark:text-[#F5F8FC] hm-surface rounded-xl cursor-pointer"
        >
          <Utensils className="w-3.5 h-3.5" />
          <span>Open Nutrition Planner</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-600 dark:text-red-300">
          {error}
        </div>
      )}
      {statusMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-sm text-[#0F9F76] dark:text-[#20D6A1]">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Capture & Upload */}
        <div className="lg:col-span-5 space-y-5">
          <div className="hm-glass rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-[#172B3A] dark:text-[#F5F8FC]">
                1. Capture or Upload Meal
              </h3>
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handleFileChange(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#172B3A] dark:text-[#F5F8FC] hm-surface rounded-xl cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload</span>
                </button>
                {!cameraOpen ? (
                  <button
                    type="button"
                    onClick={() => void startCamera()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white dark:text-[#08111F] bg-[#172B3A] dark:bg-[#20D6A1] hover:opacity-90 rounded-xl cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Camera</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="px-3 py-1.5 text-xs font-semibold text-red-600 dark:text-red-300 bg-red-500/10 border border-red-500/30 rounded-xl cursor-pointer"
                  >
                    Stop Camera
                  </button>
                )}
              </div>
            </div>

            {cameraOpen ? (
              <div className="space-y-3">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-60 object-cover rounded-xl bg-slate-900 border border-slate-200 dark:border-white/10"
                />
                <button
                  type="button"
                  onClick={() => void captureSnapshot()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white dark:text-[#08111F] bg-[#0F9F76] dark:bg-[#20D6A1] hover:opacity-90 rounded-xl cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Capture Meal Photo</span>
                </button>
              </div>
            ) : previewUrl ? (
              <img
                src={previewUrl}
                alt="Meal preview"
                className="w-full h-60 object-cover rounded-xl border border-slate-200 dark:border-white/10"
              />
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full h-56 border-2 border-dashed border-slate-300 dark:border-white/20 hover:border-[#0F9F76] dark:hover:border-[#20D6A1] rounded-xl flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-[#A6B5C8] hover:text-[#0F9F76] dark:hover:text-[#20D6A1] transition-colors cursor-pointer"
              >
                <ScanLine className="w-8 h-8" />
                <span className="text-sm font-semibold">Click to upload a food photo</span>
                <span className="text-xs text-slate-400 dark:text-[#7E90A6]">
                  JPEG, PNG, or WebP · Indian thalis &amp; global meals
                </span>
              </button>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#A6B5C8] mb-1">
                Optional Dish Context (helps accuracy)
              </label>
              <input
                type="text"
                value={hintText}
                onChange={(e) => setHintText(e.target.value)}
                placeholder="e.g., 2 whole wheat rotis, 150g paneer bhurji, curd bowl"
                className="w-full px-3 py-2 text-sm hm-input rounded-xl"
              />
            </div>

            <button
              type="button"
              onClick={() => void analyzePhoto()}
              disabled={analyzing || !pendingBase64}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white dark:text-[#08111F] bg-[#0F9F76] dark:bg-[#20D6A1] hover:opacity-90 rounded-xl disabled:opacity-50 cursor-pointer"
            >
              {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanLine className="w-4 h-4" />}
              <span>{analyzing ? 'Analyzing Ingredients & Portions...' : 'Analyze Meal Photo'}</span>
            </button>
          </div>

          {/* Scan History */}
          <div className="hm-glass rounded-2xl p-5">
            <h3 className="font-display text-sm font-bold text-[#172B3A] dark:text-[#F5F8FC] mb-3">
              Recent Food Scans
            </h3>
            {loadingList ? (
              <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">Loading recent scans...</p>
            ) : scans.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">
                No scans yet. Upload or capture a plate photo above to start.
              </p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {scans.map((scan) => {
                  const selected = activeScan?.id === scan.id;
                  return (
                    <div
                      key={scan.id}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                        selected
                          ? 'bg-emerald-500/15 border-[#0F9F76]/40 dark:border-[#20D6A1]/40'
                          : 'hm-surface'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => selectScan(scan)}
                        className="text-left min-w-0 flex-1 cursor-pointer"
                      >
                        <p className="text-sm font-semibold text-[#172B3A] dark:text-[#F5F8FC] truncate">
                          {scan.mealName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-[#A6B5C8] font-mono-num mt-0.5">
                          {Math.round(scan.totalCalories)} kcal · {scan.totalProteinG}g P ·{' '}
                          {scan.detectedItems.length} items
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteScan(scan.id)}
                        className="p-1.5 text-slate-400 hover:text-red-500 rounded cursor-pointer"
                        aria-label="Delete scan"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: Editable Analysis & Meal Logging */}
        <div className="lg:col-span-7">
          {!activeScan ? (
            <div className="hm-glass rounded-2xl p-10 text-center text-slate-500 dark:text-[#A6B5C8]">
              <ScanLine className="w-10 h-10 mx-auto text-slate-300 dark:text-white/20 mb-3" />
              <p className="text-sm font-semibold text-[#172B3A] dark:text-[#F5F8FC]">No meal selected yet</p>
              <p className="text-xs text-slate-500 dark:text-[#A6B5C8] mt-1">
                Upload or capture a meal photo on the left to inspect detected ingredients, adjust gram
                quantities, and log verified nutrition.
              </p>
            </div>
          ) : (
            <div className="hm-glass rounded-2xl p-6 space-y-5">
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                  <span className="font-semibold">Visual Estimation Notice ({activeScan.overallConfidence} confidence): </span>
                  {activeScan.uncertaintyNote}
                </div>
              </div>

              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex-1 min-w-[220px]">
                  <label className="block text-xs font-medium text-slate-500 dark:text-[#A6B5C8] mb-1">
                    Detected Meal Name (Editable)
                  </label>
                  <input
                    type="text"
                    value={editableMealName}
                    onChange={(e) => setEditableMealName(e.target.value)}
                    className="w-full px-3 py-2 text-base font-display font-bold hm-input rounded-xl"
                  />
                </div>
                {activeScan.loggedSlot && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/15 text-[#0F9F76] dark:text-[#20D6A1] text-xs font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Logged to {activeScan.loggedSlot.replace(/_/g, ' ')}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="p-3 rounded-xl hm-surface">
                  <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">Calories</p>
                  <p className="text-lg font-display font-bold text-[#172B3A] dark:text-[#F5F8FC] font-mono-num">
                    {Math.round(activeScan.totalCalories)}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30">
                  <p className="text-xs text-[#0F9F76] dark:text-[#20D6A1]">Protein</p>
                  <p className="text-lg font-display font-bold text-[#0F9F76] dark:text-[#20D6A1] font-mono-num">
                    {activeScan.totalProteinG} g
                  </p>
                </div>
                <div className="p-3 rounded-xl hm-surface">
                  <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">Carbs</p>
                  <p className="text-lg font-display font-bold text-[#172B3A] dark:text-[#F5F8FC] font-mono-num">
                    {activeScan.totalCarbsG} g
                  </p>
                </div>
                <div className="p-3 rounded-xl hm-surface">
                  <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">Fats</p>
                  <p className="text-lg font-display font-bold text-[#172B3A] dark:text-[#F5F8FC] font-mono-num">
                    {activeScan.totalFatG} g
                  </p>
                </div>
                <div className="p-3 rounded-xl hm-surface">
                  <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">Fiber</p>
                  <p className="text-lg font-display font-bold text-[#172B3A] dark:text-[#F5F8FC] font-mono-num">
                    {activeScan.totalFiberG} g
                  </p>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="font-display text-sm font-bold text-[#172B3A] dark:text-[#F5F8FC]">
                    Detected Items &amp; Portion Quantities
                  </h4>
                  <button
                    type="button"
                    onClick={addBlankIngredient}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#0F9F76] dark:text-[#20D6A1] bg-emerald-500/15 hover:bg-emerald-500/25 rounded-lg cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>

                <div className="overflow-x-auto border border-slate-200/80 dark:border-white/10 rounded-xl">
                  <table className="w-full text-xs text-left">
                    <thead className="hm-surface text-slate-600 dark:text-[#A6B5C8] border-b border-slate-200/80 dark:border-white/10">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Food / Ingredient</th>
                        <th className="px-3 py-2 font-semibold">State</th>
                        <th className="px-3 py-2 font-semibold">Qty</th>
                        <th className="px-3 py-2 font-semibold">Unit</th>
                        <th className="px-3 py-2 font-semibold text-right">kcal / P</th>
                        <th className="px-2 py-2" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-white/10">
                      {editableItems.map((it, idx) => (
                        <tr key={it.id || idx}>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={it.name}
                              onChange={(e) => updateItemField(idx, { name: e.target.value })}
                              className="w-full min-w-[140px] px-2 py-1 text-xs hm-input rounded-lg"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={it.state}
                              onChange={(e) =>
                                updateItemField(idx, {
                                  state: e.target.value as ScannedFoodItem['state'],
                                })
                              }
                              className="px-2 py-1 text-xs hm-input rounded-lg"
                            >
                              <option value="cooked">cooked</option>
                              <option value="raw">raw</option>
                              <option value="dry">dry</option>
                              <option value="liquid">liquid</option>
                              <option value="spice">spice</option>
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              min={1}
                              max={3000}
                              value={it.quantity}
                              onChange={(e) =>
                                updateItemField(idx, { quantity: Number(e.target.value) || 0 })
                              }
                              className="w-20 px-2 py-1 text-xs font-mono-num hm-input rounded-lg"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={it.unit}
                              onChange={(e) =>
                                updateItemField(idx, { unit: e.target.value as 'g' | 'ml' })
                              }
                              className="px-2 py-1 text-xs hm-input rounded-lg"
                            >
                              <option value="g">g</option>
                              <option value="ml">ml</option>
                            </select>
                          </td>
                          <td className="px-3 py-2 text-right font-mono-num text-slate-700 dark:text-[#A6B5C8] whitespace-nowrap">
                            {it.calories} kcal · {it.proteinG}g
                          </td>
                          <td className="px-2 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => removeIngredient(idx)}
                              disabled={editableItems.length <= 1}
                              className="p-1 text-slate-400 hover:text-red-500 disabled:opacity-30 cursor-pointer"
                              aria-label="Remove item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => void saveCorrections()}
                    disabled={recalculating || editableItems.length === 0}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#172B3A] dark:text-[#F5F8FC] hm-surface rounded-xl cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${recalculating ? 'animate-spin' : ''}`} />
                    <span>Recalculate &amp; Save Corrections</span>
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={targetSlot}
                      onChange={(e) => setTargetSlot(e.target.value as MealSlot)}
                      className="px-3 py-2 text-xs hm-input rounded-xl"
                    >
                      {SLOT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => void logToTodayMeal()}
                      disabled={loggingMeal}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white dark:text-[#08111F] bg-[#0F9F76] dark:bg-[#20D6A1] hover:opacity-90 rounded-xl disabled:opacity-50 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{loggingMeal ? 'Logging...' : 'Log to Today’s Meal'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
