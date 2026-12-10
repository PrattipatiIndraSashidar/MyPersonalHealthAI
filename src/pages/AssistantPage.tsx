import {
  AlertTriangle,
  Brain,
  FileText,
  Languages,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiFetch } from '../lib/api.ts';
import {
  getLanguageMeta,
  type LanguageCode,
  normalizeLanguageCode,
  SUPPORTED_LANGUAGES,
} from '../shared/languages.ts';
import type { ChatMessageRecord, LabReportRecord, PageRoute } from '../types/health.ts';

const QUICK_PROMPTS_EN = [
  'Create my meal plan for today.',
  'How much protein have I consumed?',
  'Suggest a high-protein vegetarian breakfast.',
  'Give me a chest and triceps workout.',
  'How can I improve my sleep?',
  'Analyze my weekly fitness progress.',
  'What foods contain iron?',
  'What should I ask my doctor about frequent headaches?',
];

const QUICK_PROMPTS_TE = [
  'ఈ రోజు నా భోజన ప్రణాళిక చెప్పండి.',
  'నేను ఈ రోజు ఎంత ప్రోటీన్ తీసుకున్నాను?',
  'తక్కువ ఖర్చుతో వెజిటేరియన్ ప్రోటీన్ అల్పాహారం చెప్పండి.',
  'మంచి నిద్ర కోసం చిట్కాలు చెప్పండి.',
  'నా వారపు ఫిట్‌నెస్ పురోగతిని విశ్లేషించండి.',
  'ఐరన్ ఎక్కువగా ఉండే ఆహారాలు ఏవి?',
];

const QUICK_PROMPTS_HI = [
  'आज के लिए मेरी डाइट योजना बताएं।',
  'आज मैंने कितना प्रोटीन लिया है?',
  'कम बजट में उच्च प्रोटीन शाकाहारी नाश्ता सुझाएं।',
  'बेहतर नींद के लिए क्या उपाय करें?',
  'मेरी साप्ताहिक फिटनेस प्रगति का विश्लेषण करें।',
  'आयरन से भरपूर खाद्य पदार्थ कौन से हैं?',
];

export const AssistantPage: React.FC<{
  onNavigate: (route: PageRoute) => void;
}> = ({ onNavigate }) => {
  const { preferredLanguage, updatePreferences } = useAuth();
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<'chat' | 'lab'>('chat');
  const [language, setLanguage] = useState<LanguageCode>(preferredLanguage);

  // Chat & Voice state
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [recordingAudio, setRecordingAudio] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  // Lab Report Interpreter state
  const [reports, setReports] = useState<LabReportRecord[]>([]);
  const [selectedReport, setSelectedReport] = useState<LabReportRecord | null>(null);
  const [reportTitle, setReportTitle] = useState('');
  const [reportText, setReportText] = useState('');
  const [reportFileName, setReportFileName] = useState('');
  const [reportFileBase64, setReportFileBase64] = useState('');
  const [reportMimeType, setReportMimeType] = useState<
    'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf' | ''
  >('');
  const [analyzingReport, setAnalyzingReport] = useState(false);
  const reportFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setLanguage(preferredLanguage);
  }, [preferredLanguage]);

  const langMeta = getLanguageMeta(language);

  const loadHistory = useCallback(async () => {
    try {
      const [chatRes, memRes, labRes] = await Promise.all([
        apiFetch<{ messages: ChatMessageRecord[] }>('/api/chat'),
        apiFetch<{ preferences: { preferredLanguage?: string } }>('/api/memory'),
        apiFetch<{ reports: LabReportRecord[] }>('/api/health-info/reports'),
      ]);
      setMessages(chatRes.messages || []);
      if (memRes.preferences?.preferredLanguage) {
        setLanguage(normalizeLanguageCode(memRes.preferences.preferredLanguage));
      }
      setReports(labRes.reports || []);
      if (labRes.reports?.length) {
        setSelectedReport((prev) => prev ?? labRes.reports[0]);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load assistant workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
    return () => {
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [loadHistory]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleLanguageChange = async (nextLang: LanguageCode) => {
    setLanguage(nextLang);
    try {
      await updatePreferences({ preferredLanguage: nextLang });
      showToast(`Assistant language set to ${getLanguageMeta(nextLang).name}`);
    } catch {
      // Non-fatal preference sync error
    }
  };

  const sendMessage = async (text: string, regenerate = false) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setError(null);
    setSending(true);
    if (!regenerate) {
      setInput('');
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now(),
          role: 'user',
          agentName: 'User',
          content: trimmed,
          createdAt: new Date().toISOString(),
        },
      ]);
    }

    try {
      const res = await apiFetch<{ message: ChatMessageRecord }>('/api/chat', {
        method: 'POST',
        body: JSON.stringify({ message: trimmed, regenerate, language }),
      });
      setMessages((prev) => [...prev, res.message]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'AI coordinator request failed.');
    } finally {
      setSending(false);
    }
  };

  const handleRegenerateLast = () => {
    const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user');
    if (lastUserMsg) {
      void sendMessage(lastUserMsg.content, true);
    }
  };

  const handleClear = async () => {
    await apiFetch('/api/chat', { method: 'DELETE' });
    setMessages([]);
    showToast('Conversation cleared.');
  };

  const handleSpeak = async (msgId: number, text: string) => {
    setError(null);
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    setSpeakingMsgId(msgId);
    try {
      const res = await apiFetch<{ audioBase64: string; mimeType: string }>('/api/assistant/tts', {
        method: 'POST',
        body: JSON.stringify({ text: text.slice(0, 900), language }),
      });
      const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
      audioPlayerRef.current = audio;
      audio.onended = () => setSpeakingMsgId(null);
      audio.onerror = () => setSpeakingMsgId(null);
      await audio.play();
    } catch {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = language;
        utterance.rate = 0.98;
        utterance.onend = () => setSpeakingMsgId(null);
        utterance.onerror = () => setSpeakingMsgId(null);
        window.speechSynthesis.speak(utterance);
      } else {
        setSpeakingMsgId(null);
      }
    }
  };

  const handleBrowserVoiceInput = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
    };

    const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Recognition) {
      setError('Quick speech recognition is unavailable here—use "Voice AI" recording instead.');
      return;
    }

    const rec = new Recognition();
    rec.lang = language;
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript;
      if (transcript) setInput(transcript);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  const toggleGeminiAudioRecording = async () => {
    setError(null);
    if (recordingAudio && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecordingAudio(false);
      return;
    }

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Microphone recording is not available in this browser.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : 'audio/ogg';
      const recorder = new MediaRecorder(stream, { mimeType: preferredMime });
      audioChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: preferredMime });
        if (blob.size < 200) return;

        setTranscribing(true);
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = () => reject(new Error('Could not read audio clip.'));
            reader.onload = () => {
              const s = String(reader.result);
              resolve(s.split(',')[1] || '');
            };
            reader.readAsDataURL(blob);
          });
          const res = await apiFetch<{ transcript: string }>('/api/assistant/transcribe', {
            method: 'POST',
            body: JSON.stringify({
              audioBase64: base64,
              mimeType: preferredMime,
              language,
            }),
          });
          if (res.transcript) {
            setInput((prev) => (prev ? `${prev} ${res.transcript}` : res.transcript));
          }
        } catch (err: unknown) {
          setError(err instanceof Error ? err.message : 'Audio transcription failed.');
        } finally {
          setTranscribing(false);
        }
      };

      recorder.start();
      setRecordingAudio(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not access microphone.');
    }
  };

  const handleReportFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowed.includes(file.type)) {
      setError('Upload a JPEG, PNG, WebP image or PDF lab report.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      setReportFileName(file.name);
      setReportFileBase64(dataUrl.split(',')[1] || '');
      setReportMimeType(
        file.type as 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf'
      );
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAnalyzeLabReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportText.trim() && !reportFileBase64) {
      setError('Paste lab report text or upload a lab report image/PDF.');
      return;
    }
    setAnalyzingReport(true);
    setError(null);
    try {
      const res = await apiFetch<{ report: LabReportRecord }>('/api/health-info/analyze-report', {
        method: 'POST',
        body: JSON.stringify({
          title: reportTitle.trim() || reportFileName || undefined,
          reportText: reportText.trim() || undefined,
          fileBase64: reportFileBase64 || undefined,
          mimeType: reportMimeType || undefined,
          language,
        }),
      });
      setReports((prev) => [res.report, ...prev]);
      setSelectedReport(res.report);
      setReportTitle('');
      setReportText('');
      setReportFileName('');
      setReportFileBase64('');
      setReportMimeType('');
      showToast('Lab report interpreted.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to interpret lab report.');
    } finally {
      setAnalyzingReport(false);
    }
  };

  const handleDeleteLabReport = async (id: number) => {
    try {
      await apiFetch(`/api/health-info/reports/${id}`, { method: 'DELETE' });
      const remaining = reports.filter((r) => r.id !== id);
      setReports(remaining);
      if (selectedReport?.id === id) {
        setSelectedReport(remaining[0] ?? null);
      }
      showToast('Lab report summary removed.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to delete report.');
    }
  };

  const actionLabelMap: Record<string, { label: string; route: PageRoute }> = {
    open_nutrition: { label: 'Open Nutrition Planner', route: 'nutrition' },
    open_protein: { label: 'Open Protein & Recipes', route: 'protein' },
    open_macros: { label: 'Open Macro Calculator', route: 'macros' },
    open_workout: { label: 'Open Workout Planner', route: 'workouts' },
    open_hydration: { label: 'Open Hydration Tracker', route: 'hydration' },
    open_walking: { label: 'Open Walking Tracker', route: 'walking' },
    open_reports: { label: 'Open Progress Reports', route: 'reports' },
  };

  const prompts =
    language === 'te-IN'
      ? QUICK_PROMPTS_TE
      : language === 'hi-IN'
      ? QUICK_PROMPTS_HI
      : QUICK_PROMPTS_EN;

  return (
    <div className="space-y-4">
      <div className="hm-glass hm-card-ai rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-bold text-[#172B3A] dark:text-[#F5F8FC]">
            HealthMate 12-Language Voice AI &amp; Lab Report Assistant
          </h2>
          <p className="text-xs text-slate-600 dark:text-[#A6B5C8]">
            Powered by 16 specialist agents · Active: {langMeta.name} ({langMeta.nativeName}) ·{' '}
            {langMeta.sttNote}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1.5 hm-input rounded-xl px-2.5 py-1.5">
            <Languages className="w-3.5 h-3.5 text-[#0F9F76] dark:text-[#20D6A1] shrink-0" />
            <select
              aria-label="Select AI assistant language"
              value={language}
              onChange={(e) => void handleLanguageChange(e.target.value as LanguageCode)}
              className="bg-transparent text-xs font-semibold text-[#172B3A] dark:text-[#F5F8FC] focus:outline-none cursor-pointer"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option
                  key={l.code}
                  value={l.code}
                  className="bg-white dark:bg-[#0D1829] text-[#172B3A] dark:text-[#F5F8FC]"
                >
                  {l.name} ({l.nativeName})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('memory')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium hm-surface text-[#172B3A] dark:text-[#F5F8FC] rounded-xl cursor-pointer"
          >
            <Brain className="w-3.5 h-3.5 text-[#0F9F76] dark:text-[#20D6A1]" />
            <span>AI Memory</span>
          </button>

          {activeTab === 'chat' && (
            <>
              <button
                type="button"
                disabled={sending || messages.length === 0}
                onClick={handleRegenerateLast}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium hm-surface text-[#172B3A] dark:text-[#F5F8FC] rounded-xl disabled:opacity-50 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Regenerate</span>
              </button>
              <button
                type="button"
                disabled={messages.length === 0}
                onClick={handleClear}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium hm-surface text-slate-600 dark:text-[#A6B5C8] rounded-xl disabled:opacity-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="border-b border-slate-200/80 dark:border-white/10 flex items-center gap-1">
        <button
          type="button"
          onClick={() => setActiveTab('chat')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 cursor-pointer ${
            activeTab === 'chat'
              ? 'border-[#0F9F76] dark:border-[#20D6A1] text-[#0F9F76] dark:text-[#20D6A1]'
              : 'border-transparent text-slate-500 dark:text-[#A6B5C8] hover:text-[#172B3A] dark:hover:text-white'
          }`}
        >
          Voice &amp; Multi-Agent Chat ({langMeta.nativeName})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('lab')}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold border-b-2 cursor-pointer ${
            activeTab === 'lab'
              ? 'border-[#0F9F76] dark:border-[#20D6A1] text-[#0F9F76] dark:text-[#20D6A1]'
              : 'border-transparent text-slate-500 dark:text-[#A6B5C8] hover:text-[#172B3A] dark:hover:text-white'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Lab Report Interpreter ({reports.length})</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300">
          {error}
        </div>
      )}

      {activeTab === 'chat' ? (
        <div className="hm-glass rounded-2xl flex flex-col h-[560px]">
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {loading ? (
              <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">Loading conversation history...</p>
            ) : messages.length === 0 ? (
              <div className="space-y-4">
                <p
                  dir={langMeta.rtl ? 'rtl' : 'ltr'}
                  className="text-sm text-slate-600 dark:text-[#A6B5C8]"
                >
                  Ask anything about your daily meals, protein intake, workouts, hydration, sleep, or
                  general health in{' '}
                  <span className="font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
                    {langMeta.name} ({langMeta.nativeName})
                  </span>
                  :
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {prompts.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void sendMessage(q)}
                      className="text-left px-3.5 py-2.5 text-xs font-medium text-[#172B3A] dark:text-[#F5F8FC] hm-surface hover:border-[#0F9F76]/50 dark:hover:border-[#20D6A1]/40 rounded-xl transition-colors cursor-pointer"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === 'user';
                const meta = msg.structuredMeta;
                const actionBtn =
                  meta?.actionHint && actionLabelMap[meta.actionHint]
                    ? actionLabelMap[meta.actionHint]
                    : null;
                const msgRtl = getLanguageMeta(meta?.languageUsed || language).rtl;

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      dir={msgRtl ? 'rtl' : 'ltr'}
                      className={`max-w-3xl rounded-2xl p-4 text-sm leading-relaxed space-y-2.5 ${
                        isUser
                          ? 'bg-[#172B3A] dark:bg-[#20D6A1] text-white dark:text-[#08111F]'
                          : 'hm-surface text-[#172B3A] dark:text-[#F5F8FC]'
                      }`}
                    >
                      {!isUser && (
                        <div className="flex items-center justify-between gap-4 text-xs text-slate-500 dark:text-[#A6B5C8] border-b border-slate-200/70 dark:border-white/10 pb-2">
                          <span className="font-semibold text-[#0F9F76] dark:text-[#20D6A1] inline-flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>{msg.agentName}</span>
                            {meta?.languageUsed && (
                              <span className="text-[11px] font-mono-num text-slate-400 dark:text-[#7E90A6]">
                                · {getLanguageMeta(meta.languageUsed).nativeName}
                              </span>
                            )}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleSpeak(msg.id, msg.content)}
                            className="inline-flex items-center gap-1 text-slate-600 dark:text-[#A6B5C8] hover:text-[#172B3A] dark:hover:text-white cursor-pointer"
                            title="Listen in selected language"
                          >
                            {speakingMsgId === msg.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F9F76] dark:text-[#20D6A1]" />
                            ) : (
                              <Volume2 className="w-3.5 h-3.5" />
                            )}
                            <span>{speakingMsgId === msg.id ? 'Speaking...' : 'Listen'}</span>
                          </button>
                        </div>
                      )}

                      {meta?.medicalEscalation && (
                        <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                          <span>Medical Advisory: Consult a qualified physician for clinical evaluation.</span>
                        </div>
                      )}

                      <div className="whitespace-pre-wrap">{msg.content}</div>

                      {actionBtn && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => onNavigate(actionBtn.route)}
                            className="px-3 py-1.5 text-xs font-semibold text-white dark:text-[#08111F] bg-[#0F9F76] dark:bg-[#20D6A1] hover:opacity-90 rounded-lg cursor-pointer"
                          >
                            {actionBtn.label}
                          </button>
                        </div>
                      )}

                      {!isUser && meta?.suggestedFollowUps && meta.suggestedFollowUps.length > 0 && (
                        <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap gap-2">
                          {meta.suggestedFollowUps.map((f, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => void sendMessage(f)}
                              className="px-2.5 py-1 text-xs text-slate-700 dark:text-[#F5F8FC] hm-glass hover:border-[#0F9F76]/50 rounded-lg cursor-pointer"
                            >
                              {f}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            {sending && (
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#A6B5C8]">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F9F76] dark:text-[#20D6A1]" />
                <span>Coordinating specialist agents in {langMeta.name}...</span>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Animated Voice Recording Bar */}
          {recordingAudio && (
            <div className="mx-4 mb-2 px-4 py-2 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-between text-xs text-red-600 dark:text-red-300">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                <span>Recording voice clip ({langMeta.nativeName}) — click Stop Mic when finished</span>
              </div>
              <div className="flex items-end gap-1 h-4" aria-hidden="true">
                <span className="w-1 bg-red-500 rounded-full animate-pulse h-2" />
                <span className="w-1 bg-red-500 rounded-full animate-pulse h-4" />
                <span className="w-1 bg-red-500 rounded-full animate-pulse h-3" />
                <span className="w-1 bg-red-500 rounded-full animate-pulse h-4" />
              </div>
            </div>
          )}

          {/* Input Form with Browser Voice + Gemini Audio Recorder */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="p-4 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap sm:flex-nowrap items-center gap-2"
          >
            <button
              type="button"
              onClick={handleBrowserVoiceInput}
              className={`p-2.5 rounded-xl border cursor-pointer ${
                listening
                  ? 'bg-red-500/15 border-red-500/40 text-red-600 dark:text-red-300'
                  : 'hm-surface text-slate-600 dark:text-[#A6B5C8]'
              }`}
              aria-label="Quick speech dictation"
              title="Quick speech recognition"
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => void toggleGeminiAudioRecording()}
              disabled={transcribing}
              className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded-xl border whitespace-nowrap cursor-pointer ${
                recordingAudio
                  ? 'bg-red-500/15 border-red-500/40 text-red-600 dark:text-red-300'
                  : 'hm-surface text-[#172B3A] dark:text-[#F5F8FC]'
              }`}
              title={`Record voice note for Gemini ${langMeta.name} transcription`}
            >
              {transcribing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : recordingAudio ? (
                <Square className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Mic className="w-3.5 h-3.5 text-[#0F9F76] dark:text-[#20D6A1]" />
              )}
              <span>
                {transcribing ? 'Transcribing...' : recordingAudio ? 'Stop Mic' : 'Voice AI'}
              </span>
            </button>

            <input
              type="text"
              dir={langMeta.rtl ? 'rtl' : 'ltr'}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Ask HealthMate AI in ${langMeta.name} (${langMeta.nativeName})...`}
              className="flex-1 min-w-[180px] px-4 py-2.5 text-sm hm-input rounded-xl"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white dark:text-[#08111F] bg-[#0F9F76] dark:bg-[#20D6A1] hover:opacity-90 rounded-xl disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send</span>
            </button>
          </form>
        </div>
      ) : (
        /* TAB 2: LAB REPORT INTERPRETER */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-5">
            <form
              onSubmit={(e) => void handleAnalyzeLabReport(e)}
              className="hm-glass rounded-2xl p-5 space-y-4"
            >
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <span>
                  Educational Lab Interpreter only: Explains biomarkers in plain language and prepares doctor questions. Never diagnoses disease or prescribes/changes medications.
                </span>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-[#A6B5C8] mb-1">
                  Report Title (Optional)
                </label>
                <input
                  type="text"
                  value={reportTitle}
                  onChange={(e) => setReportTitle(e.target.value)}
                  placeholder="e.g., Complete Blood Count & Vitamin D Panel"
                  className="w-full px-3 py-2 text-xs hm-input rounded-xl"
                />
              </div>

              <div>
                <input
                  ref={reportFileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={handleReportFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => reportFileRef.current?.click()}
                  className="w-full py-3 px-4 border-2 border-dashed border-slate-300 dark:border-white/20 hover:border-[#0F9F76] dark:hover:border-[#20D6A1] rounded-xl text-xs font-semibold text-slate-700 dark:text-[#F5F8FC] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-[#0F9F76] dark:text-[#20D6A1]" />
                  <span>
                    {reportFileName ? `Attached: ${reportFileName}` : 'Upload Lab Report Image or PDF'}
                  </span>
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-[#A6B5C8] mb-1">
                  Or Paste Lab Report Values / Notes
                </label>
                <textarea
                  rows={5}
                  value={reportText}
                  onChange={(e) => setReportText(e.target.value)}
                  placeholder="e.g., Hemoglobin: 11.2 g/dL (Ref: 13.0–17.0), Fasting Glucose: 108 mg/dL (Ref: 70–99), Vitamin D: 16 ng/mL"
                  className="w-full px-3 py-2 text-xs hm-input rounded-xl"
                />
              </div>

              <button
                type="submit"
                disabled={analyzingReport || (!reportText.trim() && !reportFileBase64)}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-xs font-semibold text-white dark:text-[#08111F] bg-[#0F9F76] dark:bg-[#20D6A1] hover:opacity-90 rounded-xl disabled:opacity-50 cursor-pointer"
              >
                {analyzingReport ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
                <span>
                  {analyzingReport
                    ? 'Interpreting Lab Report...'
                    : `Explain Lab Report (${langMeta.nativeName})`}
                </span>
              </button>
            </form>

            {/* Saved Reports List */}
            <div className="hm-glass rounded-2xl p-5">
              <h3 className="font-display text-sm font-bold text-[#172B3A] dark:text-[#F5F8FC] mb-3">
                Saved Report Summaries ({reports.length})
              </h3>
              {reports.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">No interpreted reports saved yet.</p>
              ) : (
                <div className="space-y-2">
                  {reports.map((rep) => (
                    <div
                      key={rep.id}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                        selectedReport?.id === rep.id
                          ? 'bg-emerald-500/15 border-[#0F9F76]/40 dark:border-[#20D6A1]/40'
                          : 'hm-surface'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedReport(rep)}
                        className="text-left min-w-0 flex-1 cursor-pointer"
                      >
                        <p className="text-xs font-bold text-[#172B3A] dark:text-[#F5F8FC] truncate">
                          {rep.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-[#A6B5C8] font-mono-num">
                          {rep.reportDate} · {rep.markers.length} markers
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteLabReport(rep.id)}
                        className="p-1 text-slate-400 hover:text-red-500 cursor-pointer"
                        aria-label="Delete lab summary"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: Structured Plain-Language Explanation */}
          <div className="lg:col-span-7">
            {!selectedReport ? (
              <div className="hm-glass rounded-2xl p-10 text-center text-slate-500 dark:text-[#A6B5C8]">
                <FileText className="w-10 h-10 mx-auto text-slate-300 dark:text-white/20 mb-3" />
                <p className="text-sm font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
                  Upload or paste a lab report
                </p>
                <p className="text-xs text-slate-500 dark:text-[#A6B5C8] mt-1">
                  HealthMate AI will break down each marker, highlight values outside reference ranges, and list helpful questions for your next doctor visit.
                </p>
              </div>
            ) : (
              <div
                dir={getLanguageMeta(selectedReport.language).rtl ? 'rtl' : 'ltr'}
                className="hm-glass rounded-2xl p-6 space-y-5"
              >
                <div className="flex items-start justify-between gap-3 border-b border-slate-200/70 dark:border-white/10 pb-3">
                  <div>
                    <p className="text-xs font-medium text-[#0F9F76] dark:text-[#20D6A1]">
                      {selectedReport.reportDate} · {getLanguageMeta(selectedReport.language).name} Summary
                    </p>
                    <h3 className="font-display text-lg font-bold text-[#172B3A] dark:text-[#F5F8FC] mt-0.5">
                      {selectedReport.title}
                    </h3>
                  </div>
                </div>

                <p className="text-sm text-[#172B3A] dark:text-[#F5F8FC] leading-relaxed">
                  {selectedReport.plainSummary}
                </p>

                {selectedReport.markers.length > 0 && (
                  <div className="overflow-x-auto border border-slate-200/80 dark:border-white/10 rounded-xl">
                    <table className="w-full text-xs text-left">
                      <thead className="hm-surface border-b border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-[#A6B5C8]">
                        <tr>
                          <th className="px-3 py-2 font-semibold">Marker</th>
                          <th className="px-3 py-2 font-semibold">Observed</th>
                          <th className="px-3 py-2 font-semibold">Ref Range</th>
                          <th className="px-3 py-2 font-semibold">Status</th>
                          <th className="px-3 py-2 font-semibold">Plain Meaning</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/70 dark:divide-white/10">
                        {selectedReport.markers.map((mk, idx) => (
                          <tr key={idx}>
                            <td className="px-3 py-2.5 font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
                              {mk.name}
                            </td>
                            <td className="px-3 py-2.5 font-mono-num font-semibold">{mk.observedValue}</td>
                            <td className="px-3 py-2.5 font-mono-num text-slate-500 dark:text-[#A6B5C8]">
                              {mk.referenceRange}
                            </td>
                            <td className="px-3 py-2.5 capitalize">
                              <span
                                className={`px-2 py-0.5 rounded font-semibold ${
                                  mk.status === 'within_range'
                                    ? 'bg-emerald-500/15 text-[#0F9F76] dark:text-[#20D6A1]'
                                    : mk.status === 'out_of_range'
                                    ? 'bg-red-500/15 text-red-600 dark:text-red-300'
                                    : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                }`}
                              >
                                {mk.status.replace(/_/g, ' ')}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-slate-600 dark:text-[#A6B5C8]">{mk.plainMeaning}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1.5">
                    <p className="font-bold text-amber-900 dark:text-amber-300">
                      Warning Signs for Prompt Medical Review
                    </p>
                    <ul className="list-disc pl-4 space-y-1 text-amber-900 dark:text-amber-200">
                      {selectedReport.warningSigns.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-1.5">
                    <p className="font-bold text-[#0F9F76] dark:text-[#20D6A1]">
                      Questions to Ask Your Doctor
                    </p>
                    <ul className="list-disc pl-4 space-y-1 text-[#172B3A] dark:text-[#F5F8FC]">
                      {selectedReport.doctorQuestions.map((q, i) => (
                        <li key={i}>{q}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="p-3 rounded-xl hm-surface text-xs text-slate-600 dark:text-[#A6B5C8]">
                  {selectedReport.safetyDisclaimer}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
