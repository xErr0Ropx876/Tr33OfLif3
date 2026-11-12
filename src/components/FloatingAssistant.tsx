import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';

export const FloatingAssistant: React.FC = () => {
  const { lang, t } = useApp();
  const location = useLocation();
  const navigate = useNavigate();

  // Assistant positioning state
  const [position, setPosition] = useState<{ x: number; y: number }>({ x: 0, y: 560 });
  const [edge, setEdge] = useState<'left' | 'right'>('left');
  const [isSunken, setIsSunken] = useState<boolean>(true);
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  // Chat conversation state
  const [inputMessage, setInputMessage] = useState<string>('');
  const [chatLog, setChatLog] = useState<Array<{ sender: 'farmer' | 'ai'; text: string; actions?: any[] }>>([
    {
      sender: 'ai',
      text: lang === 'kn'
        ? "ನಮಸ್ಕಾರ ರಮೇಶ್ ಅವರೇ. ನಾನು ನಿಮ್ಮ ಕೃಷಿ ಜ್ಞಾನ ಸಹಾಯಕ. ಬೆಳೆ ರೋಗ, ಮಂಡಿ ಬೆಲೆ ಅಥವಾ ನಗದು ಹರಿವಿನ ಕುರಿತು ಕೇಳಿ."
        : "Namaskara Ramesh. I am your Tree of Life agri assistant. Ask me about crop diagnosis, live mandi prices, or cash flow."
    }
  ]);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const idleTimerRef = useRef<any>(null);
  const dragStartRef = useRef<{ startX: number; startY: number; initialX: number; initialY: number }>({
    startX: 0,
    startY: 0,
    initialX: 0,
    initialY: 0
  });

  // Reset 3s idle timer to sink into edge peek tab
  const resetIdleTimer = () => {
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    if (!isOpen && !isDragging) {
      idleTimerRef.current = setTimeout(() => {
        setIsSunken(true);
      }, 3000);
    }
  };

  useEffect(() => {
    resetIdleTimer();
    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, [isOpen, isDragging]);

  // Touch / Pointer Drag handlers
  const handlePointerDown = (e: React.PointerEvent) => {
    setIsDragging(true);
    setIsSunken(false);
    dragStartRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initialX: position.x,
      initialY: position.y
    };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging) return;
    const deltaX = e.clientX - dragStartRef.current.startX;
    const deltaY = e.clientY - dragStartRef.current.startY;
    setPosition({
      x: dragStartRef.current.initialX + deltaX,
      y: Math.max(100, Math.min(window.innerHeight - 180, dragStartRef.current.initialY + deltaY))
    });
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!isDragging) return;
    setIsDragging(false);

    // Edge snap logic: snap to left (0) or right (window edge)
    const midX = window.innerWidth / 2;
    if (e.clientX < midX) {
      setPosition(prev => ({ x: 0, y: prev.y }));
      setEdge('left');
    } else {
      setPosition(prev => ({ x: window.innerWidth - 64, y: prev.y }));
      setEdge('right');
    }

    // Start 3-second idle timer
    resetIdleTimer();
  };

  const handleAssistantClick = () => {
    if (isSunken) {
      setIsSunken(false);
      resetIdleTimer();
    } else {
      setIsOpen(true);
      setIsSunken(false);
    }
  };

  // Web Speech API: Text-to-Speech (free browser voice)
  const speakText = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang === 'kn' ? 'kn-IN' : 'en-IN';
    utterance.rate = 0.95;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  // Web Speech API: Speech-to-Text
  const startSpeechRecognition = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Speech recognition is not supported in this browser.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = lang === 'kn' ? 'kn-IN' : 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);

    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      setInputMessage(transcript);
      sendMessage(transcript);
    };

    recognition.start();
  };

  // Send message to server assistant endpoint
  const sendMessage = async (messageText?: string) => {
    const textToSend = messageText || inputMessage;
    if (!textToSend.trim()) return;

    setChatLog(prev => [...prev, { sender: 'farmer', text: textToSend }]);
    setInputMessage('');
    setIsLoading(true);

    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userMessage: textToSend,
          screenName: location.pathname,
          lang
        })
      });

      if (res.ok) {
        const data = await res.json();
        setChatLog(prev => [...prev, { sender: 'ai', text: data.reply, actions: data.actions }]);
        speakText(data.reply);
      } else {
        const fallbackText = lang === 'kn'
          ? "ಕ್ಷಮಿಸಿ, ಜಾಲಬಂಧ ತೊಂದರೆಯಾಗಿದೆ. ನಿಮ್ಮ ಭತ್ತದ ಬೆಳೆಗೆ ಇಂದು ಸಂಜೆ ಟ್ರೈಸೈಕ್ಲಜೋಲ್ ಸಿಂಪಡಿಸಿ."
          : "Network busy. For rice blast, apply Tricyclazole 75 WP at 120g/acre between 4-6 PM.";
        setChatLog(prev => [...prev, { sender: 'ai', text: fallbackText }]);
        speakText(fallbackText);
      }
    } catch (_) {
      const fallbackText = "Offline response: Check your July cash flow plan or scan crop leaf.";
      setChatLog(prev => [...prev, { sender: 'ai', text: fallbackText }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      {/* 10% SUNKEN EDGE PEEK TAB & DRAGGABLE BUTTON */}
      <div
        className="fixed z-40 transition-transform duration-300 ease-out select-none"
        style={{
          left: `${position.x}px`,
          top: `${position.y}px`,
          transform: isSunken
            ? edge === 'left'
              ? 'translateX(-85%)'
              : 'translateX(85%)'
            : 'translateX(0)'
        }}
      >
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onClick={handleAssistantClick}
          className="flex items-center cursor-pointer group"
          title="Tree of Life AI Assistant (Drag to move, click to chat)"
        >
          {/* Main Brutalist Round Button */}
          <div className="w-14 h-14 rounded-full bg-hot-coral border-2 border-ink shadow-sticker flex items-center justify-center text-cream relative hover:scale-105 active:scale-95 transition-transform">
            <span className="material-symbols-outlined text-[28px]">psychology</span>
            <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-pastel-mint border border-ink"></span>
          </div>

          {/* Peek Tab Label */}
          {!isSunken && (
            <div className="ml-2 px-2.5 py-1 bg-pastel-butter text-ink font-mono text-xs font-bold border-2 border-ink shadow-sticker rounded-r-lg whitespace-nowrap">
              {t('assistant_tab')}
            </div>
          )}
        </div>
      </div>

      {/* FULL ASSISTANT RETRO-OS MODAL DIALOG */}
      {isOpen && (
        <div className="fixed inset-0 z-50 bg-ink/40 flex items-end justify-center backdrop-blur-[2px]">
          <div className="w-full max-w-[390px] max-h-[85vh] bg-cream border-t-2 border-x-2 border-ink rounded-t-2xl shadow-[0_-4px_20px_rgba(0,0,0,0.35)] flex flex-col overflow-hidden animate-in slide-in-from-bottom-5">
            
            {/* Modal Header */}
            <div className="p-3 bg-pastel-butter border-b-2 border-ink flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-hot-coral border border-ink flex items-center justify-center text-cream">
                  <span className="material-symbols-outlined text-[18px]">psychology</span>
                </div>
                <div>
                  <h3 className="font-headline font-bold text-xs text-ink leading-none">KRISHI_ASSISTANT.EXE</h3>
                  <span className="font-mono text-[9px] text-[#555]">Context-Aware Agronomy Intelligence</span>
                </div>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="w-7 h-7 rounded bg-white border border-ink flex items-center justify-center text-ink hover:bg-pastel-pink shadow-sticker-sm"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            </div>

            {/* Chat History View */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3 font-mono text-xs">
              {chatLog.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex ${msg.sender === 'farmer' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] p-2.5 rounded-xl border-2 border-ink shadow-sticker-sm ${
                      msg.sender === 'farmer'
                        ? 'bg-pastel-mint text-ink font-medium'
                        : 'bg-white text-ink'
                    }`}
                  >
                    <p className="leading-relaxed font-body text-xs">{msg.text}</p>

                    {/* AI Action Chips */}
                    {msg.actions && msg.actions.length > 0 && (
                      <div className="mt-2.5 pt-2 border-t border-ink/20 flex flex-wrap gap-1.5">
                        {msg.actions.map((act: any, aIdx: number) => (
                          <button
                            key={aIdx}
                            onClick={() => {
                              setIsOpen(false);
                              navigate(act.route);
                            }}
                            className="px-2 py-1 bg-pastel-butter hover:bg-pastel-peach border border-ink text-ink font-mono text-[10px] font-bold rounded shadow-sticker-sm flex items-center gap-1"
                          >
                            <span>{act.label}</span>
                            <span className="material-symbols-outlined text-[12px]">arrow_forward</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {isLoading && (
                <div className="p-2.5 bg-white border-2 border-ink rounded-lg font-mono text-xs text-[#555] inline-flex items-center gap-2">
                  <span className="material-symbols-outlined text-[16px] animate-spin">sync</span>
                  <span>Consulting agronomy models...</span>
                </div>
              )}
            </div>

            {/* Input Bar */}
            <div className="p-3 bg-cream border-t-2 border-ink flex items-center gap-2">
              <button
                onClick={startSpeechRecognition}
                className={`w-10 h-10 rounded-lg border-2 border-ink flex items-center justify-center transition-colors shadow-sticker-sm ${
                  isListening ? 'bg-hot-coral text-cream animate-pulse' : 'bg-pastel-butter text-ink hover:bg-pastel-peach'
                }`}
                title="Voice input (Kannada or English)"
              >
                <span className="material-symbols-outlined text-[20px]">mic</span>
              </button>

              <input
                type="text"
                value={inputMessage}
                onChange={e => setInputMessage(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && sendMessage()}
                placeholder={lang === 'kn' ? "ಪ್ರಶ್ನೆ ಕೇಳಿ..." : "Ask about crops, prices, cash flow..."}
                className="flex-1 px-3 py-2 bg-white border-2 border-ink rounded-lg font-mono text-xs text-ink focus:outline-none shadow-sticker-sm"
              />

              <button
                onClick={() => sendMessage()}
                className="w-10 h-10 rounded-lg bg-hot-coral border-2 border-ink text-cream flex items-center justify-center shadow-sticker-sm hover:scale-105 active:scale-95 transition-transform"
              >
                <span className="material-symbols-outlined text-[20px]">send</span>
              </button>
            </div>

          </div>
        </div>
      )}
    </>
  );
};
