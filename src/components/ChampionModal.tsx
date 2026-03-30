'use client';

import { useEffect, useRef } from 'react';
import { X, PartyPopper } from 'lucide-react';

interface ChampionModalProps {
  isOpen: boolean;
  champion: string;
  onClose: () => void;
}

export default function ChampionModal({ isOpen, champion, onClose }: ChampionModalProps) {
  const canvasRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen || !canvasRef.current) return;

    const container = canvasRef.current;
    const colors = ['#f59e0b', '#ef4444', '#8b5cf6', '#10b981', '#3b82f6', '#ec4899'];

    // Create confetti
    for (let i = 0; i < 80; i++) {
      const confetti = document.createElement('div');
      confetti.className = 'confetti-piece';
      confetti.style.cssText = `
        position: absolute;
        width: ${Math.random() * 10 + 5}px;
        height: ${Math.random() * 10 + 5}px;
        background: ${colors[Math.floor(Math.random() * colors.length)]};
        left: ${Math.random() * 100}%;
        top: -10px;
        border-radius: ${Math.random() > 0.5 ? '50%' : '2px'};
        animation: confettiFall ${Math.random() * 2 + 2}s ease-in ${Math.random() * 0.5}s forwards;
        opacity: 0.9;
      `;
      container.appendChild(confetti);
    }

    return () => {
      container.innerHTML = '';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-sm animate-fadeIn">
      <div className="relative bg-gradient-to-b from-slate-800 to-slate-900 border border-amber-500/20 rounded-3xl w-full max-w-lg mx-4 shadow-2xl shadow-amber-500/10 animate-scaleIn overflow-hidden">
        <div ref={canvasRef} className="absolute inset-0 overflow-hidden pointer-events-none" />
        <div className="relative z-10 flex flex-col items-center py-12 px-8">
          <div className="text-7xl mb-4 animate-bounce">🏆</div>
          <h2 className="text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-300 to-orange-400 mb-3">
            VÔ ĐỊCH!
          </h2>
          <div className="text-2xl font-bold text-white mb-2">{champion}</div>
          <p className="text-slate-400 mb-8 flex items-center gap-2">
            <PartyPopper className="w-4 h-4" />
            Xin chúc mừng nhà vô địch!
          </p>
          <button
            onClick={onClose}
            className="px-8 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-900 font-bold hover:from-amber-400 hover:to-orange-400 transition-all shadow-lg shadow-amber-500/20"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
