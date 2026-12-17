import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { DEPARTMENT_ORDER, type DepartmentRole } from '@iradi/shared';
import { Bot, Check, PenLine } from 'lucide-react';
import {
  type BoardroomCharacterInput,
  type BoardroomMode,
  BoardroomScene3D,
  type ProjectedAnchor,
} from './BoardroomScene3D';

export interface BoardroomOneShotTrigger {
  id: string;
  role: DepartmentRole;
  anim: 'TABLE_SLAM' | 'STAMP_APPROVE' | 'WRITING' | 'CELEBRATE';
  shake?: boolean;
  durationMs?: number;
}

interface BoardroomViewportProps {
  mode: BoardroomMode;
  myRole?: DepartmentRole;
  characters: BoardroomCharacterInput[];
  culpritRoles?: DepartmentRole[];
  crisisMode?: boolean;
  oneShotTrigger?: BoardroomOneShotTrigger | null;
  className?: string;
  children?: ReactNode;
}

const ROLE_BADGES: Record<DepartmentRole, { labelAr: string; dotHex: string }> = {
  finance: { labelAr: 'المالية', dotHex: '#1B5E3A' },
  supplyChain: { labelAr: 'الإمداد', dotHex: '#1D4ED8' },
  salesMarketing: { labelAr: 'المبيعات', dotHex: '#B9382C' },
  procurement: { labelAr: 'المشتريات', dotHex: '#B8860B' },
};

export function BoardroomViewport({
  mode,
  myRole = 'finance',
  characters,
  culpritRoles = [],
  crisisMode = false,
  oneShotTrigger = null,
  className = '',
  children,
}: BoardroomViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<BoardroomScene3D | null>(null);
  const anchorRefs = useRef<Record<DepartmentRole, HTMLDivElement | null>>({
    finance: null,
    supplyChain: null,
    salesMarketing: null,
    procurement: null,
  });
  const lastTriggerIdRef = useRef<string | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const charByRole = useMemo(() => {
    const map = new Map<DepartmentRole, BoardroomCharacterInput>();
    for (const c of characters) {
      map.set(c.role, c);
    }
    return map;
  }, [characters]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let instance: BoardroomScene3D | null = null;
    try {
      instance = new BoardroomScene3D({
        container,
        mode,
        myRole,
        onAnchorsUpdate: (anchors: ProjectedAnchor[]) => {
          for (const anchor of anchors) {
            const el = anchorRefs.current[anchor.role];
            if (!el) continue;
            if (!anchor.visible || !anchor.inView) {
              el.style.opacity = '0';
              continue;
            }
            el.style.opacity = '1';
            el.style.transform = `translate3d(${Math.round(anchor.x)}px, ${Math.round(anchor.y)}px, 0) translate(-50%, -100%)`;
          }
        },
      });
      sceneRef.current = instance;
      setWebglFailed(false);
    } catch {
      setWebglFailed(true);
    }

    return () => {
      sceneRef.current = null;
      if (instance) {
        instance.dispose();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  useEffect(() => {
    if (!sceneRef.current) return;
    sceneRef.current.setMyRole(myRole, true);
  }, [myRole]);

  useEffect(() => {
    if (!sceneRef.current) return;
    sceneRef.current.syncState({
      characters,
      culpritRoles,
      crisisMode,
    });
  }, [characters, culpritRoles, crisisMode]);

  useEffect(() => {
    if (!sceneRef.current || !oneShotTrigger) return;
    if (oneShotTrigger.id === lastTriggerIdRef.current) return;
    lastTriggerIdRef.current = oneShotTrigger.id;
    sceneRef.current.triggerOneShot(
      oneShotTrigger.role,
      oneShotTrigger.anim,
      oneShotTrigger.durationMs ?? 1100
    );
    if (oneShotTrigger.shake) {
      sceneRef.current.triggerCameraShake(0.16);
    }
  }, [oneShotTrigger]);

  const hasPositionClass = /\b(fixed|absolute|sticky|relative)\b/.test(className);

  return (
    <div
      className={`${hasPositionClass ? '' : 'relative '}overflow-hidden bg-[#C7BAA4] select-none ${className}`}
    >
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-amber-950/15 via-transparent to-[#2D1B0E]/30"
      />

      {webglFailed ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#D6CFC2] p-6 text-center text-[#1C1917]">
          <div className="rounded-xl border-2 border-[#1C1917] bg-[#FFFDF7] px-5 py-3 shadow-[3px_3px_0px_#1C1917]">
            <p className="font-display text-sm font-bold tracking-normal">
              قاعة الاجتماعات — العرض الثلاثي الأبعاد غير متاح على هذا المتصفح
            </p>
          </div>
        </div>
      ) : null}

      {mode !== 'entry' && !webglFailed ? (
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          {DEPARTMENT_ORDER.map((role) => {
            const info = charByRole.get(role);
            const badge = ROLE_BADGES[role];
            const isWriting = info?.state === 'WRITING';
            const speech = info?.speechText;
            const tone = info?.speechTone ?? 'normal';

            const bubbleColors =
              tone === 'angry' || tone === 'panic'
                ? 'border-[#991B1B] bg-[#FEE2E2] text-[#7F1D1D]'
                : tone === 'approved'
                  ? 'border-[#166534] bg-[#DCFCE7] text-[#14532D]'
                  : 'border-[#1C1917] bg-[#FFFDF7] text-[#1C1917]';

            return (
              <div
                key={role}
                ref={(el) => {
                  anchorRefs.current[role] = el;
                }}
                style={{ opacity: 0, left: 0, top: 0, willChange: 'transform' }}
                className="absolute flex flex-col items-center gap-1 transition-opacity duration-150"
              >
                {speech ? (
                  <div
                    className={`relative max-w-[148px] rounded-xl border-2 px-2.5 py-1 text-center font-sans text-[11px] font-bold leading-tight tracking-normal shadow-[2px_2px_0px_#1C1917] ${bubbleColors}`}
                  >
                    <span>{speech}</span>
                    <span
                      aria-hidden="true"
                      className="absolute -bottom-[6px] left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-b-2 border-r-2 border-current bg-inherit"
                    />
                  </div>
                ) : null}

                <div className="flex items-center gap-1.5 rounded-full border-2 border-[#1C1917] bg-[#FFFDF7]/95 px-2.5 py-0.5 shadow-[2px_2px_0px_#1C1917]">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full border border-[#1C1917]/50"
                    style={{ backgroundColor: badge.dotHex }}
                  />
                  <span className="max-w-[90px] truncate font-sans text-[10px] font-bold tracking-normal text-[#1C1917]">
                    {info?.occupantName && !info.isBot
                      ? `${info.occupantName} • ${badge.labelAr}`
                      : badge.labelAr}
                  </span>
                  {info?.isBot ? (
                    <Bot size={10} strokeWidth={2.4} className="shrink-0 text-[#1B5E3A]" />
                  ) : null}
                  {info?.disconnected ? (
                    <span className="rounded bg-[#FEE2E2] px-1 font-sans text-[8px] font-bold tracking-normal text-[#991B1B]">
                      منقطع
                    </span>
                  ) : info?.approved ? (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-[#15803D] px-1.5 py-0.2 font-sans text-[9px] font-bold tracking-normal text-white">
                      <Check size={9} strokeWidth={3} />
                      <span>معتمد</span>
                    </span>
                  ) : isWriting ? (
                    <PenLine size={10} strokeWidth={2.4} className="text-[#B45309]" />
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {children ? <div className="relative z-20 h-full w-full pointer-events-none">{children}</div> : null}
    </div>
  );
}
