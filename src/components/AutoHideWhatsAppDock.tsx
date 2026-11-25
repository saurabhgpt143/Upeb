import React, { useEffect, useRef, useState, useCallback } from 'react';
import { ChevronLeft } from 'lucide-react';

export const IMMERSIVE_MODE_EVENT = 'upeb-immersive-mode';

export function dispatchImmersiveMode(active: boolean) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(IMMERSIVE_MODE_EVENT, { detail: active }));
  }
}

export function useAutoHideFloatingBubbles(paused: boolean) {
  const [isImmersive, setIsImmersive] = useState(false);
  const [isAutoHidden, setIsAutoHidden] = useState(false);
  const idleTimerRef = useRef<number | null>(null);
  const lastScrollYRef = useRef<number>(typeof window !== 'undefined' ? window.scrollY : 0);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const scheduleAutoHide = useCallback((delayMs = 4500) => {
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (pausedRef.current) return;
    idleTimerRef.current = window.setTimeout(() => {
      if (!pausedRef.current) {
        setIsAutoHidden(true);
      }
    }, delayMs);
  }, []);

  const revealBubbles = useCallback(
    (delayMs = 4500) => {
      setIsAutoHidden(false);
      scheduleAutoHide(delayMs);
    },
    [scheduleAutoHide]
  );

  // When paused (hovered or chat drawer open), keep visible; resume countdown on leave/close
  useEffect(() => {
    if (paused) {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
      setIsAutoHidden(false);
    } else {
      scheduleAutoHide(4000);
    }
  }, [paused, scheduleAutoHide]);

  // Listen for AR / VR / Fullscreen immersive mode
  useEffect(() => {
    const onImmersive = (e: Event) => {
      const detail = Boolean((e as CustomEvent).detail);
      setIsImmersive(detail);
    };
    const onFullscreenChange = () => {
      setIsImmersive(Boolean(document.fullscreenElement));
    };
    window.addEventListener(IMMERSIVE_MODE_EVENT, onImmersive);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      window.removeEventListener(IMMERSIVE_MODE_EVENT, onImmersive);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, []);

  // Auto-hide on scroll down or 3D canvas interaction; reveal on scroll up
  useEffect(() => {
    scheduleAutoHide(4500);

    const onScroll = () => {
      if (pausedRef.current) return;
      const y = window.scrollY;
      const delta = y - lastScrollYRef.current;
      lastScrollYRef.current = y;

      if (delta > 16 && y > 60) {
        setIsAutoHidden(true);
      } else if (delta < -16 || y <= 32) {
        revealBubbles(4500);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (pausedRef.current) return;
      const target = e.target as HTMLElement | null;
      if (target && target.tagName === 'CANVAS') {
        setIsAutoHidden(true);
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });

    return () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [scheduleAutoHide, revealBubbles]);

  return {
    isImmersive,
    isAutoHidden,
    revealBubbles,
    hideNow: () => setIsAutoHidden(true),
  };
}

export function AutoHideWhatsAppBubble({
  autoHidden,
  hiddenCompletely,
  onReveal,
  onHoverChange,
}: {
  autoHidden: boolean;
  hiddenCompletely: boolean;
  onReveal: () => void;
  onHoverChange: (hovering: boolean) => void;
}) {
  if (hiddenCompletely) return null;

  return (
    <>
      {/* Main Floating WhatsApp Bubble (auto-slides out to the right edge when hidden) */}
      <a
        href="https://wa.me/916232101154"
        target="_blank"
        rel="noopener noreferrer"
        onMouseEnter={() => onHoverChange(true)}
        onMouseLeave={() => onHoverChange(false)}
        onFocus={() => onHoverChange(true)}
        onBlur={() => onHoverChange(false)}
        className={`fixed bottom-6 right-6 bg-[#25D366] hover:bg-[#128C7E] text-white shadow-xl shadow-[#25D366]/30 px-5 py-3 rounded-full font-semibold flex items-center gap-2 transition-all duration-300 ease-out z-50 hover:scale-105 hover:-translate-y-1 ${
          autoHidden
            ? 'translate-x-[140%] opacity-0 pointer-events-none'
            : 'translate-x-0 opacity-100 pointer-events-auto'
        }`}
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="w-6 h-6 fill-current shrink-0">
          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413" />
        </svg>
        <span>Chat with us</span>
      </a>

      {/* Subtle right-edge peek handle when auto-hidden so users can recall chat bubbles in one tap/hover */}
      <button
        type="button"
        onClick={onReveal}
        onMouseEnter={onReveal}
        aria-label="Show WhatsApp & Chat bubbles"
        title="Show WhatsApp & Chat"
        className={`fixed bottom-7 right-0 z-40 flex items-center gap-0.5 pl-1.5 pr-1 py-2.5 rounded-l-full bg-[#25D366]/85 hover:bg-[#25D366] text-white shadow-lg border border-r-0 border-white/25 transition-all duration-300 ease-out ${
          autoHidden
            ? 'translate-x-0 opacity-85 hover:opacity-100 pointer-events-auto'
            : 'translate-x-full opacity-0 pointer-events-none'
        }`}
      >
        <ChevronLeft className="w-3.5 h-3.5" />
      </button>
    </>
  );
}
