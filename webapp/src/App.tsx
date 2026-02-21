import { useState, useEffect, useRef } from 'react';
import { Send, Plus, Globe, FileText, Database, MessageSquare, RefreshCw, Mic, MicOff, Volume2, VolumeX, Menu, Trash2, Settings, SmilePlus } from 'lucide-react';

interface Message {
    role: 'user' | 'assistant';
    content: string;
}

/* ─────────────────────────────────────────────
   Orb canvas — reacts to listening / speaking
───────────────────────────────────────────── */
function OrbVisualizer({
    isListening,
    isSpeaking,
    audioLevel,
}: {
    isListening: boolean;
    isSpeaking: boolean;
    audioLevel: number;
}) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const animRef = useRef<number>(0);
    const particlesRef = useRef<any[]>([]);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d')!;
        const W = (canvas.width = 420);
        const H = (canvas.height = 420);
        const cx = W / 2, cy = H / 2, R = 150;

        const NUM = 520;
        particlesRef.current = Array.from({ length: NUM }, () => {
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos(2 * Math.random() - 1);
            return {
                theta, phi,
                baseTheta: theta,
                basePhi: phi,
                speed: (Math.random() - 0.5) * 0.003,
                size: Math.random() * 2 + 0.5,
                brightness: Math.random(),
            };
        });

        let t = 0;
        function draw() {
            t += 0.012;
            ctx.clearRect(0, 0, W, H);

            const dynamicBump = isListening ? audioLevel * 0.12 : 0;
            const basePulse = (isListening || isSpeaking) ? Math.sin(t * 3) * 0.04 : 0;
            const pulseScale = 1 + basePulse + dynamicBump;
            const glowR = R * pulseScale;

            // Outermost diffuse glow
            const outerGlow = ctx.createRadialGradient(cx, cy, glowR * 0.5, cx, cy, glowR * 1.8);
            outerGlow.addColorStop(0, 'rgba(30,20,180,0.18)');
            outerGlow.addColorStop(0.5, 'rgba(60,40,255,0.10)');
            outerGlow.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.beginPath();
            ctx.arc(cx, cy, glowR * 1.8, 0, Math.PI * 2);
            ctx.fillStyle = outerGlow;
            ctx.fill();

            // Listening: red tint ring
            if (isListening) {
                const listenGlow = ctx.createRadialGradient(cx, cy, glowR * 0.9, cx, cy, glowR * 1.3);
                listenGlow.addColorStop(0, `rgba(255,60,60,${0.15 + audioLevel * 0.2})`);
                listenGlow.addColorStop(1, 'rgba(0,0,0,0)');
                ctx.beginPath();
                ctx.arc(cx, cy, glowR * 1.3, 0, Math.PI * 2);
                ctx.fillStyle = listenGlow;
                ctx.fill();
            }

            // Mid glow ring
            const midGlow = ctx.createRadialGradient(cx, cy, glowR * 0.75, cx, cy, glowR * 1.25);
            midGlow.addColorStop(0, 'rgba(0,0,0,0)');
            midGlow.addColorStop(0.4, 'rgba(80,60,255,0.35)');
            midGlow.addColorStop(0.7, 'rgba(100,80,255,0.55)');
            midGlow.addColorStop(0.85, 'rgba(60,40,220,0.45)');
            midGlow.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.beginPath();
            ctx.arc(cx, cy, glowR * 1.25, 0, Math.PI * 2);
            ctx.fillStyle = midGlow;
            ctx.fill();

            // Dark sphere
            const sphereGrad = ctx.createRadialGradient(cx - 30, cy - 30, 10, cx, cy, glowR);
            sphereGrad.addColorStop(0, 'rgba(15,10,40,1)');
            sphereGrad.addColorStop(1, 'rgba(5,5,15,1)');
            ctx.beginPath();
            ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
            ctx.fillStyle = sphereGrad;
            ctx.fill();

            // Particles
            ctx.save();
            ctx.beginPath();
            ctx.arc(cx, cy, glowR - 1, 0, Math.PI * 2);
            ctx.clip();

            for (const p of particlesRef.current) {
                p.theta += p.speed;
                const wobble = isSpeaking ? Math.sin(t * 8 + p.basePhi * 5) * 0.08 : 0;
                const voiceWobble = isListening ? Math.sin(t * 12 + p.theta * 3) * audioLevel * 0.12 : 0;
                const r = R + (wobble + voiceWobble) * 20;

                const x = cx + r * Math.sin(p.phi) * Math.cos(p.theta);
                const y = cy + r * Math.sin(p.phi) * Math.sin(p.theta) * 0.4;
                const z = Math.cos(p.phi);
                if (z < -0.1) continue;

                const depth = (z + 1) / 2;
                const alpha = depth * 0.85 + 0.1;
                const size = p.size * (0.5 + depth * 0.8) * pulseScale;
                const blue = Math.floor(180 + depth * 75);
                const green = Math.floor(40 + depth * 40);

                ctx.beginPath();
                ctx.arc(x, y, size, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(30,${green},${blue},${alpha * p.brightness})`;
                ctx.fill();
            }
            ctx.restore();

            animRef.current = requestAnimationFrame(draw);
        }

        draw();
        return () => cancelAnimationFrame(animRef.current);
    }, [isListening, isSpeaking, audioLevel]);

    return (
        <canvas
            ref={canvasRef}
            width={420}
            height={420}
            style={{ width: 360, height: 360 }}
            className="select-none"
        />
    );
}

/* ─────────────────────────────────────────────
   Animated mic button with ripple rings
───────────────────────────────────────────── */
function MicButton({ isRecording, onClick }: { isRecording: boolean; onClick: () => void }) {
    return (
        <div className="relative flex items-center justify-center mt-2 mb-1">
            <style>{`
                @keyframes ripple {
                    0%   { transform: scale(1);   opacity: 1; }
                    100% { transform: scale(2.4); opacity: 0; }
                }
            `}</style>
            {isRecording && (
                <>
                    <span className="absolute rounded-full border border-red-500/60" style={{ width: 56, height: 56, animation: 'ripple 1.5s ease-out infinite' }} />
                    <span className="absolute rounded-full border border-red-500/35" style={{ width: 56, height: 56, animation: 'ripple 1.5s ease-out infinite 0.5s' }} />
                    <span className="absolute rounded-full border border-red-500/15" style={{ width: 56, height: 56, animation: 'ripple 1.5s ease-out infinite 1s' }} />
                </>
            )}
            <button
                onClick={onClick}
                className="relative z-10 w-14 h-14 rounded-full flex items-center justify-center focus:outline-none transition-all duration-300"
                style={{
                    background: isRecording
                        ? 'radial-gradient(circle, #ef4444 0%, #b91c1c 100%)'
                        : 'radial-gradient(circle, #3b3b60 0%, #1e1e35 100%)',
                    boxShadow: isRecording
                        ? '0 0 28px rgba(239,68,68,0.7), 0 0 8px rgba(239,68,68,0.4)'
                        : '0 0 14px rgba(80,80,255,0.35)',
                    transform: isRecording ? 'scale(1.1)' : 'scale(1)',
                }}
            >
                <Mic size={22} className={`transition-all duration-300 ${isRecording ? 'text-white animate-pulse' : 'text-indigo-300'}`} />
            </button>
        </div>
    );
}

/* ─────────────────────────────────────────────
   Main App
───────────────────────────────────────────── */
export default function App() {
    const [isRecording, setIsRecording]       = useState(false);
    const [isSpeaking, setIsSpeaking]         = useState(false);
    const [ttsEnabled, setTtsEnabled]         = useState(true);
    const [audioLevel, setAudioLevel]         = useState(0);
    const [interimText, setInterimText]       = useState('');
    const [finalText, setFinalText]           = useState('');

    const [messages, setMessages]             = useState<Message[]>([]);
    const [input, setInput]                   = useState('');
    const [isLoading, setIsLoading]           = useState(false);
    const [view, setView]                     = useState<'orb' | 'chat' | 'ingest'>('orb');
    const [ingestInput, setIngestInput]       = useState('');
    const [ingestType, setIngestType]         = useState<'text' | 'url' | 'file'>('text');
    const [stats, setStats]                   = useState({ facts: 0, memories: 0 });
    const [sidebarOpen, setSidebarOpen]       = useState(false);
    const [voiceSupported, setVoiceSupported] = useState(true);

    const scrollRef      = useRef<HTMLDivElement>(null);
    const recognitionRef = useRef<any>(null);
    const synthRef       = useRef<SpeechSynthesis | null>(null);
    const audioCtxRef    = useRef<AudioContext | null>(null);
    const analyserRef    = useRef<AnalyserNode | null>(null);
    const micStreamRef   = useRef<MediaStream | null>(null);
    const levelRafRef    = useRef<number>(0);

    /* ── init speech ── */
    useEffect(() => {
        fetchStats();
        if ('speechSynthesis' in window) synthRef.current = window.speechSynthesis;

        const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        if (!SR) { setVoiceSupported(false); return; }

        const recognition = new SR();
        recognition.continuous     = true;
        recognition.interimResults = true;
        recognition.lang           = 'en-US';

        recognition.onresult = (event: any) => {
            let interim = '', final = '';
            for (let i = event.resultIndex; i < event.results.length; i++) {
                const t = event.results[i][0].transcript;
                if (event.results[i].isFinal) final += t;
                else interim += t;
            }
            if (interim) setInterimText(interim);
            if (final) {
                setFinalText(final);
                setInterimText('');
                setTimeout(() => {
                    handleSendWithInput(final);
                    setFinalText('');
                }, 500);
            }
        };

        recognition.onerror = (e: any) => {
            console.error('Speech error', e.error);
            stopRecording();
        };

        // Chrome stops on silence — auto-restart if still active
        recognition.onend = () => {
            if (recognitionRef.current?._active) {
                try { recognition.start(); } catch (_) {}
            }
        };

        recognitionRef.current = recognition;
    }, []);

    useEffect(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }, [messages]);

    /* ── mic audio level via Web Audio API ── */
    const startAudioLevel = async () => {
        try {
            const stream   = await navigator.mediaDevices.getUserMedia({ audio: true });
            micStreamRef.current = stream;
            const ctx      = new AudioContext();
            const src      = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            src.connect(analyser);
            audioCtxRef.current = ctx;
            analyserRef.current = analyser;

            const buf = new Uint8Array(analyser.frequencyBinCount);
            const tick = () => {
                analyser.getByteFrequencyData(buf);
                const avg = buf.reduce((a, b) => a + b, 0) / buf.length;
                setAudioLevel(Math.min(avg / 80, 1));
                levelRafRef.current = requestAnimationFrame(tick);
            };
            tick();
        } catch (e) {
            console.warn('Mic analyser denied', e);
        }
    };

    const stopAudioLevel = () => {
        cancelAnimationFrame(levelRafRef.current);
        setAudioLevel(0);
        micStreamRef.current?.getTracks().forEach(t => t.stop());
        audioCtxRef.current?.close();
        audioCtxRef.current  = null;
        analyserRef.current  = null;
        micStreamRef.current = null;
    };

    /* ── recording control ── */
    const startRecording = () => {
        if (!recognitionRef.current) return;
        try {
            recognitionRef.current._active = true;
            recognitionRef.current.start();
            setIsRecording(true);
            setInterimText('');
            setFinalText('');
            startAudioLevel();
        } catch (e) { console.error(e); }
    };

    const stopRecording = () => {
        if (!recognitionRef.current) return;
        recognitionRef.current._active = false;
        recognitionRef.current.stop();
        setIsRecording(false);
        setInterimText('');
        stopAudioLevel();
    };

    const toggleRecording = () => isRecording ? stopRecording() : startRecording();

    /* ── TTS ── */
    const speak = (text: string) => {
        if (!ttsEnabled || !synthRef.current) return;
        synthRef.current.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.rate  = 1.05;
        u.onstart = () => setIsSpeaking(true);
        u.onend   = () => setIsSpeaking(false);
        u.onerror = () => setIsSpeaking(false);
        synthRef.current.speak(u);
    };

    /* ── API ── */
    const fetchStats = async () => {
        try {
            const res  = await fetch('http://localhost:3001/api/stats');
            const data = await res.json();
            setStats(data);
        } catch (_) {}
    };

    const handleSendWithInput = async (query: string) => {
        if (!query.trim() || isLoading) return;
        if (isRecording) stopRecording();
        setMessages(prev => [...prev, { role: 'user', content: query }]);
        setInput('');
        setIsLoading(true);
        setView('chat');
        try {
            const res  = await fetch('http://localhost:3001/api/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message: query }),
            });
            const data = await res.json();
            setMessages(prev => [...prev, { role: 'assistant', content: data.response }]);
            fetchStats();
            speak(data.response);
        } catch (_) {
            setMessages(prev => [...prev, { role: 'assistant', content: 'Error: Failed to connect to local server.' }]);
        } finally {
            setIsLoading(false);
        }
    };

    const handleSend = () => handleSendWithInput(input);

    const handleIngest = async () => {
        if (!ingestInput.trim()) return;
        try {
            await fetch('http://localhost:3001/api/ingest', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ type: ingestType, payload: ingestInput }),
            });
            setIngestInput('');
            fetchStats();
            alert('Ingestion started / completed!');
        } catch (_) { alert('Failed to ingest.'); }
    };

    /* ─── render ─── */
    return (
        <div className="flex h-screen w-full bg-black text-white overflow-hidden font-sans relative">

            {/* ── Sidebar ── */}
            {sidebarOpen && (
                <div className="absolute inset-0 z-50 flex">
                    <div className="w-64 h-full bg-[#0A0A10] border-r border-[#2A2A2D] flex flex-col shadow-2xl">
                        <div className="p-4 flex items-center gap-3 border-b border-[#2A2A2D]">
                            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center">
                                <Database size={16} className="text-white" />
                            </div>
                            <span className="font-semibold text-white">Nexus DB</span>
                            <button onClick={() => setSidebarOpen(false)} className="ml-auto text-[#666] hover:text-white">✕</button>
                        </div>
                        <div className="p-3 flex-1">
                            <button onClick={() => { setView('orb'); setSidebarOpen(false); }} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-[#A0A0A5] hover:text-white hover:bg-[#1C1C20] transition-colors">
                                <MessageSquare size={16} /> Chat Space
                            </button>
                            <button onClick={() => { setView('ingest'); setSidebarOpen(false); }} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl mt-1 text-sm text-[#A0A0A5] hover:text-white hover:bg-[#1C1C20] transition-colors">
                                <Plus size={16} /> Manage Knowledge
                            </button>
                            <div className="mt-8 px-3">
                                <div className="text-xs font-semibold text-[#66666E] uppercase tracking-wider mb-3">System Stats</div>
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between text-sm">
                                        <span className="text-[#A0A0A5]">Facts</span>
                                        <span className="bg-[#1C1C20] px-2 py-0.5 rounded text-white">{stats.facts}</span>
                                    </div>
                                    <div className="flex items-center justify-between text-sm">
                                        <span className="text-[#A0A0A5]">Memories</span>
                                        <span className="bg-[#1C1C20] px-2 py-0.5 rounded text-white">{stats.memories}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div className="flex-1" onClick={() => setSidebarOpen(false)} />
                </div>
            )}

            <div className="flex-1 flex flex-col">

                {/* ── Top bar ── */}
                {view !== 'orb' && (
                    <header className="h-12 flex items-center px-4 gap-3 border-b border-[#1a1a1a] shrink-0">
                        <button onClick={() => setSidebarOpen(true)} className="text-[#666] hover:text-white transition-colors">
                            <Menu size={20} />
                        </button>
                        <span className="text-sm text-[#666]">
                            {view === 'chat' ? 'llama-3.2 (Local)' : 'Knowledge Configuration'}
                        </span>
                        {view === 'chat' && (
                            <div className="ml-auto flex items-center gap-2">
                                <button
                                    onClick={() => setTtsEnabled(!ttsEnabled)}
                                    className={`p-1.5 rounded-lg transition-colors ${ttsEnabled ? 'text-indigo-400' : 'text-[#666] hover:text-white'}`}
                                    title="Toggle TTS"
                                >
                                    {ttsEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
                                </button>
                                <button onClick={() => setMessages([])} className="p-1.5 text-[#666] hover:text-white transition-colors" title="Clear">
                                    <Trash2 size={16} />
                                </button>
                                <button onClick={() => setView('orb')} className="text-xs text-[#666] hover:text-white transition-colors px-1.5">Home</button>
                            </div>
                        )}
                    </header>
                )}

                {/* ══════════ ORB VIEW ══════════ */}
                {view === 'orb' && (
                    <div className="flex-1 flex flex-col items-center justify-center relative pb-28">
                        <button onClick={() => setSidebarOpen(true)} className="absolute top-6 left-6 text-[#444] hover:text-white transition-colors">
                            <Menu size={22} />
                        </button>

                        {/* Orb */}
                        <OrbVisualizer isListening={isRecording} isSpeaking={isSpeaking} audioLevel={audioLevel} />

                        {/* Status / transcript label */}
                        <p
                            className="mt-3 text-xl font-light tracking-wide select-none transition-all duration-300 px-8 text-center max-w-sm"
                            style={{ fontFamily: 'Georgia, serif', color: isRecording ? '#fca5a5' : '#ffffff' }}
                        >
                            {isRecording
                                ? (interimText || finalText || 'Listening…')
                                : isSpeaking
                                ? 'Speaking…'
                                : isLoading
                                ? 'Thinking…'
                                : 'Ask me anything'}
                        </p>

                        {/* Confirmed transcript bubble (briefly shown before sending) */}
                        {isRecording && finalText && (
                            <div
                                className="mt-2 max-w-xs px-4 py-2 rounded-2xl text-sm text-center"
                                style={{
                                    background: 'rgba(239,68,68,0.08)',
                                    border: '1px solid rgba(239,68,68,0.3)',
                                    color: '#fca5a5',
                                }}
                            >
                                ✓ {finalText}
                            </div>
                        )}

                        {/* Large mic button */}
                        {voiceSupported && (
                            <div className="mt-5 flex flex-col items-center">
                                <MicButton isRecording={isRecording} onClick={toggleRecording} />
                                <p className="text-center text-xs text-[#3a3a4a] mt-2 select-none">
                                    {isRecording ? 'tap to stop' : 'tap to speak'}
                                </p>
                            </div>
                        )}

                        {/* Text input bar */}
                        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 w-full max-w-lg px-6">
                            <div
                                className="flex items-center gap-2 rounded-full px-5 py-3.5"
                                style={{
                                    background: 'rgba(10,10,20,0.9)',
                                    border: '1.5px solid rgba(80,80,255,0.7)',
                                    boxShadow: '0 0 18px rgba(80,80,255,0.35), 0 0 60px rgba(60,60,200,0.15)',
                                }}
                            >
                                <input
                                    type="text"
                                    value={input}
                                    onChange={e => setInput(e.target.value)}
                                    onKeyDown={e => { if (e.key === 'Enter') handleSend(); }}
                                    placeholder="or type here …"
                                    className="flex-1 bg-transparent outline-none text-[#ccc] placeholder-[#444] text-sm"
                                    disabled={isLoading || isRecording}
                                />
                                <button className="text-[#555] hover:text-[#aaa] transition-colors">
                                    <SmilePlus size={18} />
                                </button>
                                <button onClick={() => setView('ingest')} className="text-[#555] hover:text-[#aaa] transition-colors">
                                    <Settings size={18} />
                                </button>
                                {input.trim() && (
                                    <button onClick={handleSend} disabled={isLoading} className="ml-1 text-indigo-400 hover:text-indigo-300 transition-colors">
                                        {isLoading ? <RefreshCw size={18} className="animate-spin" /> : <Send size={18} />}
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {/* ══════════ CHAT VIEW ══════════ */}
                {view === 'chat' && (
                    <div className="flex-1 flex flex-col min-h-0 relative">
                        <div
                            ref={scrollRef}
                            className="flex-1 overflow-y-auto p-6 space-y-5 pb-36"
                            style={{ scrollbarWidth: 'thin', scrollbarColor: '#222 transparent' }}
                        >
                            {messages.map((m, i) => (
                                <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                                    <div className={`flex gap-3 max-w-[78%] ${m.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                                        <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${m.role === 'user' ? 'bg-[#2A2A2D]' : 'bg-indigo-600'}`}>
                                            {m.role === 'user' ? <span className="text-[10px] font-bold">ME</span> : <Database size={12} className="text-white" />}
                                        </div>
                                        <div className={`px-4 py-3 rounded-2xl text-sm leading-relaxed ${m.role === 'user' ? 'bg-[#1e1e28] text-white rounded-tr-sm' : 'bg-transparent border border-[#2a2a2d] text-[#ddd] rounded-tl-sm'}`}>
                                            <div className="whitespace-pre-wrap">{m.content}</div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                            {isLoading && (
                                <div className="flex justify-start">
                                    <div className="flex gap-3">
                                        <div className="w-7 h-7 rounded-full bg-indigo-600 flex items-center justify-center shrink-0">
                                            <Database size={12} className="text-white" />
                                        </div>
                                        <div className="px-4 py-3 rounded-2xl border border-[#2a2a2d] flex gap-1.5 items-center">
                                            {[0, 150, 300].map(d => (
                                                <div key={d} className="w-1.5 h-1.5 bg-[#666] rounded-full animate-bounce" style={{ animationDelay: `${d}ms` }} />
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Chat input */}
                        <div className="absolute bottom-0 left-0 right-0 p-4" style={{ background: 'linear-gradient(to top, #000 70%, transparent)' }}>
                            {/* Live voice transcript strip */}
                            {isRecording && (interimText || finalText) && (
                                <div
                                    className="max-w-2xl mx-auto mb-2 px-4 py-1.5 rounded-xl text-xs flex items-center gap-2"
                                    style={{
                                        background: 'rgba(239,68,68,0.07)',
                                        border: '1px solid rgba(239,68,68,0.2)',
                                        color: '#fca5a5',
                                    }}
                                >
                                    <Mic size={12} className="animate-pulse shrink-0" />
                                    <span className="truncate">{finalText || interimText}</span>
                                </div>
                            )}
                            <div
                                className="max-w-2xl mx-auto flex items-end gap-2 rounded-2xl px-4 py-2.5 transition-all duration-300"
                                style={{
                                    background: 'rgba(10,10,20,0.95)',
                                    border: `1.5px solid ${isRecording ? 'rgba(239,68,68,0.55)' : 'rgba(80,80,255,0.5)'}`,
                                    boxShadow: isRecording ? '0 0 16px rgba(239,68,68,0.18)' : '0 0 16px rgba(80,80,255,0.18)',
                                }}
                            >
                                <button
                                    onClick={toggleRecording}
                                    disabled={isLoading}
                                    title={isRecording ? 'Stop recording' : 'Voice input'}
                                    className={`p-2 rounded-xl transition-all duration-200 ${isRecording ? 'text-red-400 bg-red-400/10' : 'text-[#555] hover:text-white hover:bg-[#1a1a2a]'}`}
                                >
                                    {isRecording ? <Mic size={18} className="animate-pulse" /> : <MicOff size={18} />}
                                </button>
                                <textarea
                                    value={input}
                                    onChange={e => setInput(e.target.value)}
                                    onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
                                    placeholder={isRecording ? 'Listening…' : 'Ask anything…'}
                                    className="flex-1 bg-transparent outline-none resize-none text-sm text-[#ddd] placeholder-[#555] py-2 max-h-40 min-h-[36px]"
                                    rows={1}
                                    disabled={isLoading || isRecording}
                                />
                                <button
                                    onClick={handleSend}
                                    disabled={isLoading || !input.trim()}
                                    className="p-2 rounded-xl bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-40 transition-colors"
                                >
                                    {isLoading ? <RefreshCw size={16} className="animate-spin" /> : <Send size={16} />}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* ══════════ INGEST VIEW ══════════ */}
                {view === 'ingest' && (
                    <div className="flex-1 p-8 overflow-y-auto">
                        <div className="max-w-xl mx-auto">
                            <div className="flex items-center gap-3 mb-8">
                                <button onClick={() => setView('orb')} className="text-[#666] hover:text-white text-sm transition-colors">← Back</button>
                                <h2 className="text-xl font-semibold">Inject Knowledge</h2>
                            </div>
                            <div className="flex gap-1 p-1 bg-[#111] rounded-lg mb-6 border border-[#222]">
                                {(['text', 'url', 'file'] as const).map(type => (
                                    <button
                                        key={type}
                                        onClick={() => setIngestType(type)}
                                        className={`flex-1 py-2 text-sm rounded-md capitalize transition-colors flex items-center justify-center gap-1.5 ${ingestType === type ? 'bg-[#222] text-white' : 'text-[#666] hover:text-white'}`}
                                    >
                                        {type === 'url' ? <Globe size={14} /> : type === 'file' ? <FileText size={14} /> : <Plus size={14} />}
                                        {type}
                                    </button>
                                ))}
                            </div>
                            <textarea
                                value={ingestInput}
                                onChange={e => setIngestInput(e.target.value)}
                                placeholder={ingestType === 'url' ? 'https://example.com/article' : ingestType === 'file' ? '/path/to/file.txt' : 'Paste text to embed…'}
                                className="w-full h-44 bg-[#0a0a10] border border-[#222] rounded-xl p-4 outline-none resize-none text-sm text-[#ccc] placeholder-[#444] focus:border-indigo-600 transition-colors mb-4"
                            />
                            <div className="flex justify-end">
                                <button
                                    onClick={handleIngest}
                                    disabled={!ingestInput.trim()}
                                    className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-2 disabled:opacity-40"
                                >
                                    <Database size={14} /> Process & Embed
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
// import express        from "express";
// import cors           from "cors";
// import bodyParser     from "body-parser";
// import fetch          from "node-fetch";
// import { ChromaClient, Collection } from "chromadb";
// import { pipeline }   from "@xenova/transformers";
// import fs             from "fs";
// import path           from "path";
// import { fileURLToPath } from "url";

// const __dirname = path.dirname(fileURLToPath(import.meta.url));

// // ── Config ──────────────────────────────────
// const PORT          = 3001;
// const OLLAMA_URL    = process.env.OLLAMA_URL    || "http://localhost:11434";
// const OLLAMA_MODEL  = process.env.OLLAMA_MODEL  || "llama3.2";
// const CHROMA_URL    = process.env.CHROMA_URL    || "http://localhost:8000";
// const COLLECTION    = "nexus_knowledge";
// const TOP_K         = 5;   // how many context chunks to retrieve

// // ── Express setup ────────────────────────────
// const app = express();
// app.use(cors());
// app.use(bodyParser.json({ limit: "10mb" }));

// // ── Globals (initialised on startup) ─────────
// let embedder   = null;   // Xenova/transformers embedding pipeline
// let chroma     = null;   // ChromaDB client
// let collection = null;   // ChromaDB collection

// // ─────────────────────────────────────────────
// // Initialisation
// // ─────────────────────────────────────────────
// async function init() {
//     console.log("⚙  Loading embedding model (all-MiniLM-L6-v2)…");
//     embedder = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2");
//     console.log("✓  Embedder ready");

//     console.log("⚙  Connecting to ChromaDB…");
//     chroma     = new ChromaClient({ path: CHROMA_URL });
//     collection = await chroma.getOrCreateCollection({
//         name: COLLECTION,
//         metadata: { "hnsw:space": "cosine" },
//     });
//     console.log(`✓  ChromaDB collection '${COLLECTION}' ready`);

//     app.listen(PORT, () => {
//         console.log(`\n🚀  Nexus API running → http://localhost:${PORT}\n`);
//     });
// }

// // ─────────────────────────────────────────────
// // Helpers
// // ─────────────────────────────────────────────

// /** Embed text with Xenova — returns flat float array. */
// async function embed(text) {
//     const out = await embedder(text, { pooling: "mean", normalize: true });
//     return Array.from(out.data);
// }

// /** Chunk text into overlapping segments for better retrieval. */
// function chunkText(text, chunkSize = 300, overlap = 50) {
//     const words  = text.split(/\s+/);
//     const chunks = [];
//     let i = 0;
//     while (i < words.length) {
//         chunks.push(words.slice(i, i + chunkSize).join(" "));
//         i += chunkSize - overlap;
//     }
//     return chunks;
// }

// /** Retrieve the top-K most relevant chunks for a query. */
// async function retrieve(query, k = TOP_K) {
//     const qEmbed = await embed(query);
//     const results = await collection.query({
//         queryEmbeddings: [qEmbed],
//         nResults: Math.min(k, await collection.count()),
//     });
//     const docs  = results.documents[0]  || [];
//     const metas = results.metadatas[0]  || [];
//     return docs.map((doc, i) => ({ text: doc, meta: metas[i] }));
// }

// /** Send a prompt to Ollama and return the response text. */
// async function llm(prompt, system = "") {
//     const messages = [];
//     if (system) messages.push({ role: "system", content: system });
//     messages.push({ role: "user", content: prompt });

//     const res  = await fetch(`${OLLAMA_URL}/api/chat`, {
//         method : "POST",
//         headers: { "Content-Type": "application/json" },
//         body   : JSON.stringify({
//             model   : OLLAMA_MODEL,
//             messages,
//             stream  : false,
//         }),
//     });

//     if (!res.ok) throw new Error(`Ollama error: ${res.status}`);
//     const data = await res.json();
//     return data.message?.content?.trim() || "";
// }

// /** Build a RAG prompt from retrieved context + user query. */
// function buildRAGPrompt(context, query) {
//     const contextStr = context.length
//         ? context.map((c, i) => `[${i + 1}] ${c.text}`).join("\n\n")
//         : "No relevant context found.";

//     return `You are a helpful AI assistant with access to a personal knowledge base.
// Use the context below to answer the question. If the context is insufficient, 
// answer from your general knowledge and say so.

// CONTEXT:
// ${contextStr}

// QUESTION: ${query}

// ANSWER:`;
// }

// // ─────────────────────────────────────────────
// // Routes
// // ─────────────────────────────────────────────

// // ── POST /api/ingest ─────────────────────────
// // Body: { type: "text"|"url"|"file", payload: string, source?: string, timestamp?: string }
// app.post("/api/ingest", async (req, res) => {
//     const { type, payload, source = "ui", timestamp } = req.body;

//     if (!payload || !payload.trim()) {
//         return res.status(400).json({ error: "Empty payload" });
//     }

//     try {
//         let rawText = payload;

//         // If it's a local file path, read it
//         if (type === "file") {
//             try {
//                 rawText = fs.readFileSync(payload, "utf8");
//             } catch (e) {
//                 return res.status(400).json({ error: `Cannot read file: ${e.message}` });
//             }
//         }

//         // If it's a URL, fetch the page text (basic)
//         if (type === "url") {
//             const pageRes = await fetch(payload);
//             rawText       = await pageRes.text();
//             // Strip HTML tags roughly
//             rawText = rawText.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
//         }

//         const chunks = chunkText(rawText);
//         const now    = timestamp || new Date().toISOString();
//         const ids    = [];
//         const embeds = [];
//         const docs   = [];
//         const metas  = [];

//         for (let i = 0; i < chunks.length; i++) {
//             const chunk = chunks[i].trim();
//             if (!chunk) continue;

//             const id = `${source}-${now}-${i}`;
//             ids.push(id);
//             embeds.push(await embed(chunk));
//             docs.push(chunk);
//             metas.push({ source, timestamp: now, chunk: i, type });
//         }

//         if (ids.length === 0) {
//             return res.status(400).json({ error: "No content to ingest after processing" });
//         }

//         await collection.add({ ids, embeddings: embeds, documents: docs, metadatas: metas });

//         console.log(`✓  Ingested ${ids.length} chunks from '${source}' (${type})`);
//         return res.json({ ok: true, chunks: ids.length, source });

//     } catch (err) {
//         console.error("Ingest error:", err);
//         return res.status(500).json({ error: err.message });
//     }
// });

// // ── POST /api/chat  (used by App.tsx) ────────
// // Body: { message: string }
// app.post("/api/chat", async (req, res) => {
//     const { message } = req.body;
//     if (!message?.trim()) return res.status(400).json({ error: "No message" });

//     try {
//         const context  = await retrieve(message);
//         const prompt   = buildRAGPrompt(context, message);
//         const response = await llm(prompt);
//         return res.json({ response });
//     } catch (err) {
//         console.error("Chat error:", err);
//         return res.status(500).json({ error: err.message });
//     }
// });

// // ── POST /ask  (used by assistant.py) ────────
// // Body: { question: string }
// app.post("/ask", async (req, res) => {
//     const { question } = req.body;
//     if (!question?.trim()) return res.status(400).json({ error: "No question" });

//     try {
//         const context = await retrieve(question);
//         const prompt  = buildRAGPrompt(context, question);
//         const answer  = await llm(prompt);
//         return res.json({ answer });
//     } catch (err) {
//         console.error("Ask error:", err);
//         return res.status(500).json({ error: err.message });
//     }
// });

// // ── GET /api/stats ───────────────────────────
// app.get("/api/stats", async (req, res) => {
//     try {
//         const total = await collection.count();
//         // rough split: treat conversation-mode chunks as "memories", rest as "facts"
//         return res.json({
//             facts      : Math.ceil(total * 0.6),
//             memories   : Math.floor(total * 0.4),
//             conversations: total,
//         });
//     } catch (err) {
//         return res.json({ facts: 0, memories: 0, conversations: 0 });
//     }
// });

// // ── Health check ─────────────────────────────
// app.get("/health", (_req, res) => res.json({ status: "ok", model: OLLAMA_MODEL }));

// // ─────────────────────────────────────────────
// // Start
// // ─────────────────────────────────────────────
// init().catch(err => {
//     console.error("Fatal init error:", err);
//     process.exit(1);
// });