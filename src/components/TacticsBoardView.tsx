import React, { useRef, useState } from 'react';
import { soundEngine } from '../game/audio';
import {
  detectFormationShapeFromLineup,
  FM_MASTER_GRID,
  FM_MASTER_SLOT_IDS,
  FORMATION_ACTIVE_SLOTS,
  FORMATION_LIST,
  getClubLineupMap,
  getRoleCompatibilityMultiplier,
} from '../game/formations';
import {
  autoAssignOptimalTeamRoles,
  calculatePlayerEffectiveRating,
  calculateTeamStrength,
  computeOpponentVulnerability,
  getDisplayShortName,
  getPlayerHeightCmAndAerialBonus,
  getStartersInOrder,
  pickTargetMan,
} from '../game/rules';
import {
  AttackFocusStyle,
  AttackWidth,
  Club,
  CornerRoutineStyle,
  CreativeFreedomStyle,
  DefensiveLine,
  FmSlotId,
  FormationId,
  GkDistributionStyle,
  MarkingStyle,
  Mentality,
  PassingStyle,
  Player,
  PressingStyle,
  TacklingIntensity,
  TeamTactics,
  TempoStyle,
  TimeWastingStyle,
} from '../game/types';
import {
  ClubBadge,
  CountryFlag,
  LeagueLogo,
  RF16PlayerCard,
} from './EmblemsAndCards';
import { PlayerPortrait } from './PlayerPortrait';

// ==================== FM 2024 UNIFIED PLAYER TOKEN COMPONENT ====================
// Rule 5 & 6: Combines jersey number circle, rating badge, and slot role + name plate
// into a single PlayerToken component positioned with transform: translate(-50%, -50%).
// Role label belongs to the SLOT (slotId), not the player's natural position.
function getPitchDisplayCoords(xPct: number, yPct: number): {
  xPct: number;
  yPct: number;
} {
  // Compress extreme left/right wing positions slightly inward (14%..86%) so mobile tokens never clip pitch borders
  const displayX = 14 + ((xPct - 11) / (89 - 11)) * 72;
  // Separate vertical lines evenly with full bottom/top safety margin inside pitch box
  let displayY = yPct;
  if (yPct >= 88) {
    displayY = 88.5;
  } else if (yPct >= 73) {
    displayY = 71.5;
  } else if (yPct >= 58) {
    displayY = 56;
  } else if (yPct >= 42) {
    displayY = 41;
  } else if (yPct >= 25) {
    displayY = 25.5;
  } else {
    displayY = 10.5;
  }
  return { xPct: displayX, yPct: displayY };
}

export interface PlayerTokenProps {
  player: Player;
  slotId: FmSlotId;
  club: Club;
  xPct?: number;
  yPct?: number;
  isSelected?: boolean;
  isDraggingSource?: boolean;
  isDropTarget?: boolean;
  isFloatingGhost?: boolean;
  onPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
  onClick?: () => void;
}

export function PlayerToken({
  player,
  slotId,
  club,
  xPct,
  yPct,
  isSelected = false,
  isDraggingSource = false,
  isDropTarget = false,
  isFloatingGhost = false,
  onPointerDown,
  onClick,
}: PlayerTokenProps) {
  const masterSlot = FM_MASTER_GRID[slotId];
  const eff = calculatePlayerEffectiveRating(
    player,
    masterSlot.role,
    club.tactics
  );
  const compat = getRoleCompatibilityMultiplier(
    player.position,
    masterSlot.role
  );
  const isOutRole = compat < 0.9;
  const isSuspended = (player.suspendedMatches ?? 0) > 0;

  return (
    <div
      data-testid={
        isFloatingGhost
          ? `player-token-ghost-${player.id}`
          : `player-token-${slotId}`
      }
      data-slot-id={isFloatingGhost ? undefined : slotId}
      data-player-id={player.id}
      onPointerDown={onPointerDown}
      onClick={onClick}
      style={{
        left: xPct !== undefined ? `${xPct}%` : undefined,
        top: yPct !== undefined ? `${yPct}%` : undefined,
        transform: 'translate(-50%, -50%)',
        touchAction: 'none',
      }}
      className={`absolute flex flex-col items-center select-none touch-none ${
        isFloatingGhost
          ? 'pointer-events-none z-50 scale-110 drop-shadow-[0_10px_20px_rgba(0,0,0,0.85)]'
          : isDraggingSource
          ? 'opacity-30 z-10 cursor-grabbing'
          : isDropTarget
          ? 'scale-110 z-30 ring-2 ring-emerald-400 rounded-xl bg-emerald-500/20 p-0.5 cursor-grab'
          : isSelected
          ? 'scale-110 z-25 cursor-grab'
          : 'hover:scale-105 z-20 cursor-grab'
      }`}
    >
      {/* Circular Player Portrait Photo + Jersey Number + Effective Rating Badge */}
      <div className="relative flex items-center justify-center">
        <div
          className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full overflow-hidden flex items-center justify-center shadow-lg border-2 transition-transform ${
            isSelected || isDropTarget
              ? 'ring-4 ring-amber-400/60 border-white scale-105'
              : isSuspended
              ? 'border-rose-500 opacity-85'
              : isOutRole
              ? 'border-rose-400'
              : 'border-white/90'
          }`}
          style={{
            background:
              isSelected || isDropTarget
                ? '#F59E0B'
                : `linear-gradient(135deg, ${club.primaryColor} 55%, ${club.secondaryColor} 100%)`,
          }}
        >
          <PlayerPortrait
            player={player}
            club={club}
            size="sm"
            rounded="full"
            className="w-full h-full !border-0"
          />
        </div>

        {/* Micro Jersey Number Pill */}
        <span className="absolute -bottom-1 -left-1.5 px-1 py-0 rounded bg-[#08101E]/95 border border-white/25 font-mono text-[8px] sm:text-[9px] font-bold leading-tight text-white shadow">
          {player.number}
        </span>

        {/* Effective Rating Pill or SKORS Suspension Badge */}
        {isSuspended ? (
          <span
            title={`Skorsing Kartu Merah (${player.suspendedMatches} laga)`}
            className="absolute -top-1.5 -right-3 px-1 py-0.2 rounded-md font-mono text-[8px] font-bold leading-tight bg-rose-600 text-white border border-rose-300 shadow"
          >
            🟥 SKORS
          </span>
        ) : (
          <span
            className={`absolute -top-1.5 -right-2 px-1 sm:px-1.5 py-0.2 rounded-md font-mono text-[9px] sm:text-[10px] font-bold leading-tight border shadow ${
              isOutRole
                ? 'bg-rose-600 text-white border-rose-300'
                : eff >= 88
                ? 'bg-amber-400 text-slate-950 border-amber-200'
                : 'bg-[#08101E] text-emerald-400 border-emerald-500/40'
            }`}
          >
            {eff}
          </span>
        )}
        {/* Captain / Playmaker / Set-Piece / Target Man Specialist Micro-Badge */}
        {(() => {
          const penId =
            club.tactics.penaltyTakerId || club.tactics.freeKickTakerId;
          const corId = club.tactics.cornerTakerId || club.tactics.playmakerId;
          const roleTags: string[] = [];
          if (club.tactics.captainId === player.id) roleTags.push('C');
          if (club.tactics.playmakerId === player.id) roleTags.push('PM');
          if (penId === player.id) roleTags.push('PEN');
          else if (club.tactics.freeKickTakerId === player.id)
            roleTags.push('FK');
          else if (corId === player.id) roleTags.push('COR');
          if (club.tactics.targetManId === player.id) roleTags.push('TM');
          if (roleTags.length === 0) return null;
          return (
            <span
              title={`Peran Spesialis: ${roleTags.join(' · ')}`}
              className="absolute -bottom-1 -right-2 px-1 py-0 rounded bg-amber-400 text-slate-950 font-mono text-[8px] font-black leading-tight border border-amber-200 shadow"
            >
              {roleTags.slice(0, 2).join('·')}
            </span>
          );
        })()}
      </div>

      {/* Role (Owned by Slot) + Player Short Name Label */}
      <div className="mt-0.5 sm:mt-1 px-1 sm:px-1.5 py-0.5 rounded-md bg-[#08101E]/95 text-[9px] sm:text-[10px] font-semibold text-white whitespace-nowrap border border-white/15 shadow flex items-center gap-0.5 sm:gap-1">
        <span
          data-testid={`token-role-${slotId}`}
          className={`font-mono text-[8px] sm:text-[9px] font-bold ${
            isSuspended || isOutRole ? 'text-rose-400' : 'text-emerald-400'
          }`}
        >
          {masterSlot.label}
        </span>
        <span className="truncate max-w-[54px] sm:max-w-[68px]">
          {getDisplayShortName(player.name)}
        </span>
      </div>
    </div>
  );
}

export interface FmRoleDutyInfo {
  roleName: string;
  dutyLabel: 'Bertahan (Defend)' | 'Penyeimbang (Support)' | 'Menyerang (Attack)';
  dutyBadgeColor: string;
  description: string;
  keyAttrs: { label: string; val: number }[];
}

export function getFmRoleAndDuty(
  player: Player,
  slotId: FmSlotId | null,
  tactics: TeamTactics
): FmRoleDutyInfo {
  const pos = slotId ? FM_MASTER_GRID[slotId].role : player.position;
  const ab = player.abilities;
  const isPlaymaker = tactics.playmakerId === player.id;

  if (pos === 'GK' || slotId === 'GK') {
    const isSweeper =
      ab.passing >= 72 ||
      tactics.defensiveLine === 'HIGH_LINE' ||
      tactics.passingStyle === 'TIKI_TAKA_SHORT';
    return {
      roleName: isSweeper ? 'Sweeper Keeper (SK)' : 'Shot-Stopping Goalkeeper (GK)',
      dutyLabel: isSweeper ? 'Penyeimbang (Support)' : 'Bertahan (Defend)',
      dutyBadgeColor: isSweeper
        ? 'bg-sky-500/20 text-sky-300 border-sky-400/30'
        : 'bg-amber-500/20 text-amber-300 border-amber-400/30',
      description: isSweeper
        ? 'Aktif menyapu bola terobosan di luar kotak penalti dan memulai build-up pendek.'
        : 'Fokus menjaga garis gawang, refleks jarak dekat, dan mengamankan area kotak penalti.',
      keyAttrs: [
        { label: 'REF/DEF', val: ab.defending },
        { label: 'POS/VIS', val: ab.vision },
        { label: 'PAS', val: ab.passing },
      ],
    };
  }

  if (slotId === 'LCB' || slotId === 'CB' || slotId === 'RCB') {
    const isBpd = ab.passing >= 76 && ab.vision >= 74;
    return {
      roleName: isBpd ? 'Ball-Playing Defender (BPD)' : 'Central Defender (CD)',
      dutyLabel: 'Bertahan (Defend)',
      dutyBadgeColor: 'bg-amber-500/20 text-amber-300 border-amber-400/30',
      description: isBpd
        ? 'Mematahkan serangan lawan lalu melepas umpan progresif menembus lini tengah.'
        : 'Menjaga kedisiplinan jantung pertahanan, duel udara, dan menutup ruang tembak.',
      keyAttrs: [
        { label: 'DEF', val: ab.defending },
        { label: 'PHY', val: ab.physical },
        { label: 'PAS', val: ab.passing },
      ],
    };
  }

  if (slotId === 'LB' || slotId === 'RB' || slotId === 'LWB' || slotId === 'RWB') {
    const isWingBack =
      slotId === 'LWB' ||
      slotId === 'RWB' ||
      ab.pace >= 82 ||
      tactics.mentality === 'ATTACKING' ||
      tactics.mentality === 'ALL_OUT_ATTACK';
    return {
      roleName: isWingBack ? 'Complete Wing-Back (CWB)' : 'Full-Back (FB)',
      dutyLabel: isWingBack ? 'Menyerang (Attack)' : 'Penyeimbang (Support)',
      dutyBadgeColor: isWingBack
        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30'
        : 'bg-sky-500/20 text-sky-300 border-sky-400/30',
      description: isWingBack
        ? 'Rajin melakukan overlap di sisi sayap, mengirim umpan silang, sekaligus transisi bertahan.'
        : 'Menjaga keseimbangan sisi flank, menutup winger lawan, dan membantu sirkulasi bola.',
      keyAttrs: [
        { label: 'PAC', val: ab.pace },
        { label: 'DEF', val: ab.defending },
        { label: 'PAS', val: ab.passing },
      ],
    };
  }

  if (slotId === 'LDM' || slotId === 'CDM' || slotId === 'RDM') {
    if (isPlaymaker || (ab.passing >= 83 && ab.vision >= 82)) {
      return {
        roleName: 'Deep-Lying Playmaker (DLP)',
        dutyLabel: 'Penyeimbang (Support)',
        dutyBadgeColor: 'bg-sky-500/20 text-sky-300 border-sky-400/30',
        description:
          'Pengatur ritme permainan dari depan bek tengah (Regista/Pivot), mendikte arah distribusi bola.',
        keyAttrs: [
          { label: 'PAS', val: ab.passing },
          { label: 'VIS', val: ab.vision },
          { label: 'DEF', val: ab.defending },
        ],
      };
    }
    if (ab.shooting >= 76 && ab.pace >= 76) {
      return {
        roleName: 'Segundo Volante (SV)',
        dutyLabel: 'Menyerang (Attack)',
        dutyBadgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
        description:
          'Pivot ganda modern yang agresif muncul dari lini kedua ke kotak penalti saat fase menyerang.',
        keyAttrs: [
          { label: 'PHY', val: ab.physical },
          { label: 'PAS', val: ab.passing },
          { label: 'SHO', val: ab.shooting },
        ],
      };
    }
    return {
      roleName: 'Anchor Man / Ball-Winning DM (BWM)',
      dutyLabel: 'Bertahan (Defend)',
      dutyBadgeColor: 'bg-amber-500/20 text-amber-300 border-amber-400/30',
      description:
        'Perisai utama di depan empat bek, memutus alur serangan balik dan memenangkan duel perebutan bola.',
      keyAttrs: [
        { label: 'DEF', val: ab.defending },
        { label: 'PHY', val: ab.physical },
        { label: 'STA', val: ab.stamina },
      ],
    };
  }

  if (slotId === 'LCM' || slotId === 'CM' || slotId === 'RCM') {
    if (isPlaymaker || ab.vision >= 85) {
      return {
        roleName: 'Advanced Playmaker / Mezzala (AP)',
        dutyLabel: 'Menyerang (Attack)',
        dutyBadgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
        description:
          'Bergerak di half-space untuk membongkar pertahanan rapat lawan dengan umpan kunci dan kreasi peluang.',
        keyAttrs: [
          { label: 'VIS', val: ab.vision },
          { label: 'PAS', val: ab.passing },
          { label: 'DRI', val: ab.dribbling },
        ],
      };
    }
    return {
      roleName: 'Box-to-Box Midfielder (BBM)',
      dutyLabel: 'Penyeimbang (Support)',
      dutyBadgeColor: 'bg-sky-500/20 text-sky-300 border-sky-400/30',
      description:
        'Mesin penggerak dua kotak penalti yang menjelajah lapangan tanpa henti saat menyerang maupun bertahan.',
      keyAttrs: [
        { label: 'STA', val: ab.stamina },
        { label: 'PAS', val: ab.passing },
        { label: 'PHY', val: ab.physical },
      ],
    };
  }

  if (slotId === 'LM' || slotId === 'RM') {
    return {
      roleName: 'Wide Midfielder / Winger (WM)',
      dutyLabel: 'Penyeimbang (Support)',
      dutyBadgeColor: 'bg-sky-500/20 text-sky-300 border-sky-400/30',
      description:
        'Menjaga kelebaran permainan di sisi sayap, membantu full-back, dan mengirim umpan silang akurat.',
      keyAttrs: [
        { label: 'PAC', val: ab.pace },
        { label: 'PAS', val: ab.passing },
        { label: 'DRI', val: ab.dribbling },
      ],
    };
  }

  if (slotId === 'CAM') {
    const isShadowStriker = ab.shooting >= 82 && ab.pace >= 80;
    return {
      roleName: isShadowStriker
        ? 'Shadow Striker (SS)'
        : 'Enganche / Advanced Playmaker (AM)',
      dutyLabel: 'Menyerang (Attack)',
      dutyBadgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
      description: isShadowStriker
        ? 'Gelandang serang tajam yang menusuk ke belakang garis bek lawan layaknya penyerang bayangan.'
        : 'Otak serangan di belakang striker (No. 10) yang menghubungkan lini tengah dan lini depan.',
      keyAttrs: [
        { label: 'VIS', val: ab.vision },
        { label: 'PAS', val: ab.passing },
        { label: 'SHO', val: ab.shooting },
      ],
    };
  }

  if (slotId === 'LAM' || slotId === 'RAM' || pos === 'LW' || pos === 'RW') {
    const isInsideForward = ab.shooting >= 80;
    return {
      roleName: isInsideForward ? 'Inside Forward (IF)' : 'Inverted Winger (IW)',
      dutyLabel: 'Menyerang (Attack)',
      dutyBadgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
      description: isInsideForward
        ? 'Menusuk diagonal dari sayap ke kotak penalti untuk melepaskan tembakan langsung ke gawang.'
        : 'Menggiring bola memotong ke dalam untuk menciptakan keunggulan jumlah pemain dan umpan terobosan.',
      keyAttrs: [
        { label: 'PAC', val: ab.pace },
        { label: 'DRI', val: ab.dribbling },
        { label: 'SHO', val: ab.shooting },
      ],
    };
  }

  // Strikers (LST, ST, RST)
  if (ab.passing >= 82 && ab.vision >= 82 && ab.dribbling >= 84) {
    return {
      roleName: 'False Nine / Complete Forward (CF)',
      dutyLabel: 'Penyeimbang (Support)',
      dutyBadgeColor: 'bg-sky-500/20 text-sky-300 border-sky-400/30',
      description:
        'Turun menjemput bola untuk menarik bek tengah lawan keluar posisi dan membuka ruang bagi winger.',
      keyAttrs: [
        { label: 'DRI', val: ab.dribbling },
        { label: 'VIS', val: ab.vision },
        { label: 'SHO', val: ab.shooting },
      ],
    };
  }
  if (ab.physical >= 84 && ab.pace < 82) {
    return {
      roleName: 'Target Forward / Poacher (TF)',
      dutyLabel: 'Menyerang (Attack)',
      dutyBadgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
      description:
        'Ujung tombak fisik di kotak penalti untuk memenangkan bola atas, memantulkan bola, dan penyelesaian akhir.',
      keyAttrs: [
        { label: 'SHO', val: ab.shooting },
        { label: 'PHY', val: ab.physical },
        { label: 'POS', val: ab.vision },
      ],
    };
  }
  return {
    roleName: 'Advanced Forward (AF)',
    dutyLabel: 'Menyerang (Attack)',
    dutyBadgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
    description:
      'Ujung tombak utama yang mengeksploitasi ruang di belakang garis pertahanan lawan dan menyelesaikan peluang.',
    keyAttrs: [
      { label: 'SHO', val: ab.shooting },
      { label: 'PAC', val: ab.pace },
      { label: 'DRI', val: ab.dribbling },
    ],
  };
}

interface DragSessionState {
  playerId: string;
  sourceSlotId: FmSlotId | 'BENCH';
  clientX: number;
  clientY: number;
  startX: number;
  startY: number;
  hasMoved: boolean;
  hoveredSlotId: FmSlotId | null;
  hoveredBenchPlayerId: string | null;
}

interface TacticsBoardViewProps {
  club: Club;
  opponentClub?: Club | null;
  opponentStageLabel?: string;
  onUpdateTactics: (patch: Partial<TeamTactics>) => void;
  onSwapPlayers: (playerAId: string, playerBId: string) => void;
  onDropPlayerToSlot: (draggedPlayerId: string, targetSlotId: FmSlotId) => void;
  onAutoFillLineup?: () => void;
  onPlayMatch2D?: () => void;
}

export function TacticsBoardView({
  club,
  opponentClub,
  opponentStageLabel,
  onUpdateTactics,
  onSwapPlayers,
  onDropPlayerToSlot,
  onAutoFillLineup,
  onPlayMatch2D,
}: TacticsBoardViewProps) {
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<DragSessionState | null>(null);
  const pitchRef = useRef<HTMLDivElement | null>(null);

  const lineupMap = getClubLineupMap(club);
  const activeFormationSlots =
    FORMATION_ACTIVE_SLOTS[club.tactics.formation] ||
    FORMATION_ACTIVE_SLOTS['4-3-3'];
  const activeSet = new Set<FmSlotId>(activeFormationSlots);

  const starters = getStartersInOrder(club);
  const assignedPlayerIds = new Set<string>(
    Object.values(lineupMap).filter((id): id is string => Boolean(id))
  );
  const bench = club.players
    .filter((p) => !assignedPlayerIds.has(p.id))
    .sort((a, b) => b.overall2015 - a.overall2015 || a.slotIndex - b.slotIndex);

  const strength = calculateTeamStrength(club);
  const starterCount = assignedPlayerIds.size;
  const detectedFormation = detectFormationShapeFromLineup(
    lineupMap,
    club.tactics.formation
  );
  const vacantActiveSlots =
    starterCount < 11
      ? activeFormationSlots.filter((slotId) => !lineupMap[slotId])
      : [];

  // Resolve which FM Master Grid slot or Bench card is under (clientX, clientY)
  const resolveDropTargetAtPoint = (
    clientX: number,
    clientY: number
  ): { slotId: FmSlotId | null; benchPlayerId: string | null } => {
    if (typeof document !== 'undefined') {
      const elements = document.elementsFromPoint(clientX, clientY);
      for (const el of elements) {
        const slotContainer = (el as HTMLElement).closest?.('[data-slot-id]');
        if (slotContainer) {
          const slotId = slotContainer.getAttribute(
            'data-slot-id'
          ) as FmSlotId | null;
          if (slotId && FM_MASTER_GRID[slotId]) {
            return { slotId, benchPlayerId: null };
          }
        }
        const benchContainer = (el as HTMLElement).closest?.(
          '[data-bench-player-id]'
        );
        if (benchContainer) {
          const benchPlayerId = benchContainer.getAttribute(
            'data-bench-player-id'
          );
          if (benchPlayerId) {
            return { slotId: null, benchPlayerId };
          }
        }
      }
    }

    // Proximity fallback inside the 2D pitch container (snaps to closest of 20 FM Master Grid positions within 11% radius)
    if (pitchRef.current) {
      const rect = pitchRef.current.getBoundingClientRect();
      if (
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom
      ) {
        const relX = ((clientX - rect.left) / rect.width) * 100;
        const relY = ((clientY - rect.top) / rect.height) * 100;
        let closestSlot: FmSlotId | null = null;
        let bestDist = 11.5;
        for (const slotId of FM_MASTER_SLOT_IDS) {
          const slot = FM_MASTER_GRID[slotId];
          const displayCoords = getPitchDisplayCoords(slot.xPct, slot.yPct);
          const d = Math.hypot(
            relX - displayCoords.xPct,
            relY - displayCoords.yPct
          );
          if (d < bestDist) {
            bestDist = d;
            closestSlot = slotId;
          }
        }
        if (closestSlot) {
          return { slotId: closestSlot, benchPlayerId: null };
        }
      }
    }

    return { slotId: null, benchPlayerId: null };
  };

  const handleStartPointerDrag = (
    e: React.PointerEvent<HTMLElement>,
    player: Player,
    sourceSlotId: FmSlotId | 'BENCH'
  ) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture error on synthetic events
    }

    setDragState({
      playerId: player.id,
      sourceSlotId,
      clientX: e.clientX,
      clientY: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
      hasMoved: false,
      hoveredSlotId: sourceSlotId === 'BENCH' ? null : sourceSlotId,
      hoveredBenchPlayerId: null,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState) return;
    const dist = Math.hypot(
      e.clientX - dragState.startX,
      e.clientY - dragState.startY
    );
    const hasMoved = dragState.hasMoved || dist > 5;
    const target = resolveDropTargetAtPoint(e.clientX, e.clientY);

    setDragState((prev) =>
      prev
        ? {
            ...prev,
            clientX: e.clientX,
            clientY: e.clientY,
            hasMoved,
            hoveredSlotId: target.slotId,
            hoveredBenchPlayerId: target.benchPlayerId,
          }
        : null
    );
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState) return;
    const currentDrag = dragState;
    setDragState(null);

    if (!currentDrag.hasMoved) {
      // Tap / Click behavior: select player or swap with selected player
      soundEngine.playUiClick();
      if (!selectedPlayerId) {
        setSelectedPlayerId(currentDrag.playerId);
      } else if (selectedPlayerId === currentDrag.playerId) {
        setSelectedPlayerId(null);
      } else {
        if (currentDrag.sourceSlotId !== 'BENCH') {
          onDropPlayerToSlot(selectedPlayerId, currentDrag.sourceSlotId);
        } else {
          onSwapPlayers(selectedPlayerId, currentDrag.playerId);
        }
        setSelectedPlayerId(null);
      }
      return;
    }

    const finalTarget = resolveDropTargetAtPoint(e.clientX, e.clientY);
    const targetSlotId = finalTarget.slotId ?? currentDrag.hoveredSlotId;
    const targetBenchId =
      finalTarget.benchPlayerId ?? currentDrag.hoveredBenchPlayerId;

    if (targetSlotId) {
      if (targetSlotId !== currentDrag.sourceSlotId) {
        soundEngine.playUiClick(1.08);
        onDropPlayerToSlot(currentDrag.playerId, targetSlotId);
        setSelectedPlayerId(null);
      }
      return;
    }

    if (targetBenchId && targetBenchId !== currentDrag.playerId) {
      soundEngine.playUiClick(1.05);
      onSwapPlayers(currentDrag.playerId, targetBenchId);
      setSelectedPlayerId(null);
    }
    // Rule 7: If dropped outside any valid slot, snaps back to original position automatically.
  };

  const handleEmptySlotClick = (slotId: FmSlotId) => {
    if (!selectedPlayerId) return;
    soundEngine.playUiClick(1.08);
    onDropPlayerToSlot(selectedPlayerId, slotId);
    setSelectedPlayerId(null);
  };

  const draggingPlayer = dragState
    ? club.players.find((p) => p.id === dragState.playerId) || null
    : null;

  const ghostRoleSlot: FmSlotId =
    dragState?.hoveredSlotId ||
    (dragState?.sourceSlotId && dragState.sourceSlotId !== 'BENCH'
      ? dragState.sourceSlotId
      : 'ST');

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUpOrCancel}
      onPointerCancel={handlePointerUpOrCancel}
      className="w-full h-full overflow-y-auto overflow-x-hidden p-2.5 sm:p-5 pb-20 md:pb-6 bg-[#060C18]"
    >
      <div className="max-w-[1380px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left 5 Cols: Interactive 2D FM 2024 Master Grid Pitch */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-3.5 sm:p-4 shadow-xl">
            {/* Club Header + Chemistry */}
            <div className="flex items-center justify-between gap-3 mb-3.5 pb-3 border-b border-white/[0.07]">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <ClubBadge club={club} size="md" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <LeagueLogo
                      competitionId={
                        club.id.startsWith('nat-') ? 'INTL_GROUP' : club.leagueId
                      }
                      size="xs"
                    />
                    <CountryFlag country={club.country} className="w-4 h-3" />
                    <span className="text-[11px] font-medium text-slate-400 truncate">
                      Papan Taktik · {starterCount}/11 Starter
                    </span>
                  </div>
                  <h2 className="font-display text-lg sm:text-2xl font-bold text-white tracking-wide truncate leading-tight">
                    {club.name}
                  </h2>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {onPlayMatch2D && (
                  <button
                    type="button"
                    data-testid="tactics-go-match2d-btn"
                    onClick={() => {
                      soundEngine.playWhistle(false);
                      onPlayMatch2D();
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono text-[11px] font-bold whitespace-nowrap cursor-pointer shadow"
                  >
                    ⚽ Laga 2D →
                  </button>
                )}
                <div className="bg-[#060C17] border border-white/[0.07] rounded-xl px-2.5 sm:px-3 py-1.5 text-right font-mono tabular-nums shrink-0">
                  <div className="text-[10px] font-semibold text-slate-400">
                    Chemistry
                  </div>
                  <div className="text-base font-bold text-emerald-400">
                    {strength.chemistry}%
                  </div>
                </div>
              </div>
            </div>

            {/* Free Formation Header + 12 Preset Formations Grid */}
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-1.5 text-[11px]">
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 font-mono font-bold">
                  formasi: {detectedFormation.label}
                </span>
                <span className="text-slate-400 hidden sm:inline">
                  · Bebas geser/ketuk pemain ke 22 titik posisi lapangan
                </span>
              </div>
              {onAutoFillLineup && (
                <button
                  type="button"
                  data-testid="btn-quick-autofill-xi"
                  onClick={() => {
                    soundEngine.playUiClick(1.08);
                    onAutoFillLineup();
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[11px] font-mono font-semibold text-emerald-300 cursor-pointer"
                >
                  ⚡ Susun XI Terbaik
                </button>
              )}
            </div>

            <div
              role="group"
              aria-label="Pilih Formasi"
              className="grid grid-cols-3 sm:grid-cols-4 gap-1 mb-3 bg-[#060C17] p-1 rounded-xl border border-white/[0.07]"
            >
              {FORMATION_LIST.map((fmt: FormationId) => {
                const isDoublePivot =
                  fmt === '4-2-3-1' ||
                  fmt === '4-2-2-2' ||
                  fmt === '3-4-2-1' ||
                  fmt === '4-2-4';
                const isSelectedPreset =
                  detectedFormation.matchedPreset === fmt ||
                  (!detectedFormation.isCustom &&
                    club.tactics.formation === fmt);
                return (
                  <button
                    key={fmt}
                    type="button"
                    data-testid={`formation-btn-${fmt}`}
                    onClick={() => {
                      soundEngine.playUiClick();
                      onUpdateTactics({ formation: fmt });
                    }}
                    className={`py-1.5 px-1.5 text-xs font-mono font-bold rounded-lg transition-all whitespace-nowrap cursor-pointer flex items-center justify-center gap-1 ${
                      isSelectedPreset
                        ? 'bg-emerald-500 text-slate-950 shadow-sm'
                        : 'text-slate-400 hover:text-white hover:bg-white/[0.05]'
                    }`}
                  >
                    <span>{fmt}</span>
                    {isDoublePivot && (
                      <span
                        className={`text-[9px] px-1 py-0.2 rounded font-sans font-extrabold ${
                          isSelectedPreset
                            ? 'bg-slate-950/25 text-slate-950'
                            : 'bg-emerald-500/15 text-emerald-400'
                        }`}
                      >
                        2DM
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Custom / Free Formation Active Callout */}
            {detectedFormation.isCustom && starterCount === 11 && (
              <div
                data-testid="custom-formation-active-banner"
                className="mb-3 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-400/35 flex items-center justify-between gap-2 text-xs"
              >
                <div className="text-emerald-200 leading-tight">
                  <span className="font-bold text-emerald-300">
                    ✨ Mode Formasi Bebas ({detectedFormation.shortLabel})
                  </span>{' '}
                  — 11 pemain tersusun bebas di 22 slot Master Grid.
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onUpdateTactics({ formation: club.tactics.formation });
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] border border-white/10 text-slate-200 font-mono text-[10px] font-bold shrink-0 cursor-pointer"
                >
                  Reset {club.tactics.formation}
                </button>
              </div>
            )}

            {/* Alert Bar only when fewer than 11 starters are on the pitch */}
            {vacantActiveSlots.length > 0 && (
              <div
                data-testid="vacant-slots-alert"
                className="mb-3 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-400/35 flex items-center justify-between gap-2 text-xs"
              >
                <div className="text-amber-200 leading-tight">
                  <span className="font-bold text-amber-300">
                    {11 - starterCount} Pemain Kurang di Lapangan (
                    {vacantActiveSlots.slice(0, 11 - starterCount).join(', ')})
                  </span>{' '}
                  — tarik pemain cadangan ke slot kosong di lapangan.
                </div>
                {onAutoFillLineup && (
                  <button
                    type="button"
                    data-testid="btn-autofill-lineup"
                    onClick={() => {
                      soundEngine.playUiClick(1.1);
                      onAutoFillLineup();
                    }}
                    className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-mono text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    Isi Otomatis
                  </button>
                )}
              </div>
            )}

            {/* Pro Tactical 2D Formation Pitch with 22 FM Master Grid Positions */}
            <div
              ref={pitchRef}
              data-testid="tactics-master-pitch"
              className="relative w-full h-[435px] sm:h-[450px] rounded-xl overflow-hidden border border-emerald-400/25 shadow-inner select-none touch-none"
              style={{
                background:
                  'repeating-linear-gradient(to bottom, #0E4D2D 0px, #0E4D2D 36px, #0B4125 36px, #0B4125 72px)',
                touchAction: 'none',
              }}
            >
              {/* Crisp Pitch Markings */}
              <div className="absolute inset-3 border border-white/30 rounded-sm pointer-events-none">
                <div className="absolute left-0 right-0 top-1/2 h-px bg-white/30" />
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-20 h-20 rounded-full border border-white/30" />
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-white/40" />
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-36 h-14 border-b border-x border-white/30" />
                <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-36 h-14 border-t border-x border-white/30" />
              </div>

              {/* Render all 22 FM Master Grid Slots */}
              {FM_MASTER_SLOT_IDS.map((slotId) => {
                const slot = FM_MASTER_GRID[slotId];
                const displayCoords = getPitchDisplayCoords(slot.xPct, slot.yPct);
                const assignedPlayerId = lineupMap[slotId];
                const assignedPlayer = assignedPlayerId
                  ? club.players.find((p) => p.id === assignedPlayerId)
                  : undefined;
                const isActiveFormationSlot = activeSet.has(slotId);
                const isHoveredTarget = dragState?.hoveredSlotId === slotId;
                const isDraggingThisSlot =
                  dragState?.hasMoved && dragState?.sourceSlotId === slotId;

                if (assignedPlayer) {
                  return (
                    <PlayerToken
                      key={slotId}
                      player={assignedPlayer}
                      slotId={slotId}
                      club={club}
                      xPct={displayCoords.xPct}
                      yPct={displayCoords.yPct}
                      isSelected={selectedPlayerId === assignedPlayer.id}
                      isDraggingSource={Boolean(isDraggingThisSlot)}
                      isDropTarget={Boolean(
                        isHoveredTarget &&
                          dragState?.playerId !== assignedPlayer.id
                      )}
                      onPointerDown={(e) =>
                        handleStartPointerDrag(e, assignedPlayer, slotId)
                      }
                    />
                  );
                }

                // Empty Slot in the 22-Position Master Grid (All 22 slots clearly accessible for Free Formation)
                const isTrulyMissingSlot =
                  isActiveFormationSlot && starterCount < 11;
                return (
                  <button
                    key={slotId}
                    type="button"
                    data-testid={`master-slot-empty-${slotId}`}
                    data-slot-id={slotId}
                    title={`Pindah pemain ke posisi ${slot.label}`}
                    onClick={() => handleEmptySlotClick(slotId)}
                    style={{
                      left: `${displayCoords.xPct}%`,
                      top: `${displayCoords.yPct}%`,
                      transform: 'translate(-50%, -50%)',
                      touchAction: 'none',
                    }}
                    className={`absolute flex flex-col items-center justify-center select-none touch-none transition-all cursor-pointer ${
                      isHoveredTarget
                        ? 'z-30 scale-115'
                        : isTrulyMissingSlot
                        ? 'z-15 opacity-95 hover:scale-105'
                        : dragState || selectedPlayerId
                        ? 'z-15 opacity-95 hover:scale-110'
                        : 'z-10 opacity-65 hover:opacity-100 hover:scale-105'
                    }`}
                  >
                    <div
                      className={`rounded-full flex items-center justify-center font-mono font-bold transition-all ${
                        isHoveredTarget
                          ? 'w-9 h-9 bg-emerald-400/35 border-2 border-emerald-300 text-white ring-4 ring-emerald-400/40 shadow-lg text-[10px]'
                          : isTrulyMissingSlot
                          ? 'w-8 h-8 bg-[#08101E]/85 border-2 border-dashed border-amber-400/80 text-amber-300 shadow text-[9px]'
                          : dragState || selectedPlayerId
                          ? 'w-7 h-7 bg-emerald-950/85 border border-dashed border-emerald-400/80 text-emerald-300 shadow text-[8px]'
                          : 'w-7 h-7 bg-[#08101E]/70 border border-dashed border-white/40 text-slate-200 text-[8px]'
                      }`}
                    >
                      {slot.label}
                    </div>
                    {(isTrulyMissingSlot || isHoveredTarget) && (
                      <span
                        className={`mt-0.5 px-1.5 py-0.2 rounded text-[8px] font-mono font-bold uppercase ${
                          isHoveredTarget
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-[#08101E]/90 text-amber-300 border border-amber-400/30'
                        }`}
                      >
                        {isHoveredTarget ? 'Lepas' : 'Kosong'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Drag & Drop Hint Bar */}
            <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-400 px-1">
              <span>
                Ketuk pemain lalu ketuk titik posisi mana saja (22 posisi bebas)
              </span>
              <span className="font-mono text-emerald-400 font-semibold">
                {detectedFormation.label}
              </span>
            </div>

            {/* Team Strength Summary Strip */}
            <div className="grid grid-cols-4 gap-2 mt-3 text-center font-mono tabular-nums">
              <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-2">
                <div className="text-[10px] text-slate-400">ATT</div>
                <div className="text-base font-bold text-emerald-400">
                  {strength.attack}
                </div>
              </div>
              <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-2">
                <div className="text-[10px] text-slate-400">MID</div>
                <div className="text-base font-bold text-sky-400">
                  {strength.midfield}
                </div>
              </div>
              <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-2">
                <div className="text-[10px] text-slate-400">DEF</div>
                <div className="text-base font-bold text-amber-400">
                  {strength.defense}
                </div>
              </div>
              <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-2">
                <div className="text-[10px] text-slate-400">OVR</div>
                <div className="text-base font-bold text-white">
                  {strength.overall}
                </div>
              </div>
            </div>
            {/* FM Selected Player Role & Duty Dossier Bar */}
            {(() => {
              const inspectedPlayer =
                (selectedPlayerId
                  ? club.players.find((p) => p.id === selectedPlayerId)
                  : null) ||
                club.players.find((p) => p.id === club.tactics.playmakerId) ||
                starters[0] ||
                club.players[0];

              if (!inspectedPlayer) return null;

              const assignedEntry = (
                Object.entries(lineupMap) as [FmSlotId, string | undefined][]
              ).find(([, pid]) => pid === inspectedPlayer.id);
              const assignedSlotId = assignedEntry ? assignedEntry[0] : null;
              const masterSlot = assignedSlotId
                ? FM_MASTER_GRID[assignedSlotId]
                : null;
              const roleInfo = getFmRoleAndDuty(
                inspectedPlayer,
                assignedSlotId,
                club.tactics
              );
              const compat = masterSlot
                ? Math.round(
                    getRoleCompatibilityMultiplier(
                      inspectedPlayer.position,
                      masterSlot.role
                    ) * 100
                  )
                : 100;
              const effRtg = calculatePlayerEffectiveRating(
                inspectedPlayer,
                masterSlot ? masterSlot.role : inspectedPlayer.position,
                club.tactics
              );

              return (
                <div
                  data-testid="fm-tactical-role-dossier"
                  className="mt-3 bg-[#060C17] border border-emerald-500/25 rounded-xl p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <PlayerPortrait
                        player={inspectedPlayer}
                        club={club}
                        size="xs"
                        rounded="full"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                          <span className="font-mono text-emerald-400">
                            #{inspectedPlayer.number}
                          </span>
                          <span className="truncate">{inspectedPlayer.name}</span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-white/10 font-mono text-[10px] text-amber-300">
                            Eff {effRtg}
                          </span>
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 truncate">
                          Slot: {masterSlot ? masterSlot.label : 'Bangku Cadangan'} · Natural:{' '}
                          {inspectedPlayer.position} · Kecocokan {compat}%
                        </div>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold shrink-0 ${roleInfo.dutyBadgeColor}`}
                    >
                      {roleInfo.dutyLabel}
                    </span>
                  </div>

                  <div className="bg-[#0A1324] border border-white/[0.06] rounded-lg p-2">
                    <div className="text-[11px] font-bold text-emerald-300 font-mono">
                      📋 Peran FM: {roleInfo.roleName}
                    </div>
                    <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                      {roleInfo.description}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 mt-2 pt-1.5 border-t border-white/[0.06]">
                      <div className="flex items-center gap-1.5">
                        {roleInfo.keyAttrs.map((ka) => (
                          <span
                            key={ka.label}
                            className="px-1.5 py-0.5 rounded bg-[#060C17] border border-white/10 font-mono text-[10px] text-slate-300"
                          >
                            {ka.label}:{' '}
                            <strong className="text-white">{ka.val}</strong>
                          </span>
                        ))}
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            onUpdateTactics({ captainId: inspectedPlayer.id });
                          }}
                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold cursor-pointer transition-colors ${
                            club.tactics.captainId === inspectedPlayer.id
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-slate-900 text-slate-300 hover:text-white border border-white/10'
                          }`}
                        >
                          {club.tactics.captainId === inspectedPlayer.id
                            ? '© Kapten Aktif'
                            : 'Set Kapten'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            onUpdateTactics({ playmakerId: inspectedPlayer.id });
                          }}
                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold cursor-pointer transition-colors ${
                            club.tactics.playmakerId === inspectedPlayer.id
                              ? 'bg-sky-400 text-slate-950'
                              : 'bg-slate-900 text-slate-300 hover:text-white border border-white/10'
                          }`}
                        >
                          {club.tactics.playmakerId === inspectedPlayer.id
                            ? '🎯 Playmaker'
                            : 'Set PM'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>

        {/* Right 7 Cols: Deep Tactical Instructions & Substitute Rotation */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          {/* Substitutes & Squad Rotation Card (Placed on top on mobile for easy drag to pitch) */}
          <div className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 sm:p-5 shadow-xl">
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-white/[0.07]">
              <div>
                <h3 className="font-display text-lg sm:text-xl font-bold text-white tracking-wide">
                  Bangku Cadangan &amp; Rotasi ({bench.length})
                </h3>
                <p className="text-xs text-slate-400">
                  Ketuk atau tarik pemain ke slot lapangan
                </p>
              </div>
              {selectedPlayerId && (
                <span className="px-2.5 py-1 rounded-lg bg-amber-400/15 border border-amber-400/30 text-xs font-mono font-semibold text-amber-300">
                  Pilih slot / pemain tujuan...
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2.5">
              {bench.map((sub) => {
                const isDraggingSub =
                  dragState?.hasMoved && dragState?.playerId === sub.id;
                const isHoveredSub =
                  dragState?.hoveredBenchPlayerId === sub.id &&
                  dragState?.playerId !== sub.id;

                return (
                  <div
                    key={sub.id}
                    data-bench-player-id={sub.id}
                    onPointerDown={(e) =>
                      handleStartPointerDrag(e, sub, 'BENCH')
                    }
                    style={{ touchAction: 'none' }}
                    className={`transition-all select-none touch-none ${
                      isDraggingSub
                        ? 'opacity-30 scale-95'
                        : isHoveredSub
                        ? 'ring-2 ring-emerald-400 rounded-xl scale-[1.03]'
                        : ''
                    }`}
                  >
                    <RF16PlayerCard
                      player={sub}
                      club={club}
                      compact
                      selected={selectedPlayerId === sub.id || isHoveredSub}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Tactical Instructions Card */}
          <div className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 sm:p-5 shadow-xl">
            <div className="flex items-center justify-between mb-3.5 pb-2.5 border-b border-white/[0.07]">
              <div>
                <h3 className="font-display text-lg sm:text-xl font-bold text-white tracking-wide">
                  Instruksi Taktik &amp; Filosofi Permainan
                </h3>
                <p className="text-xs text-slate-400">
                  Pilih preset filosofi FM atau racik detail instruksi tim
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 font-mono text-xs font-bold text-emerald-400">
                {detectedFormation.label}
              </span>
            </div>

            {/* FM 2024 Tactical Philosophy Presets */}
            <div className="mb-3.5 bg-[#060C17] border border-white/[0.07] rounded-xl p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-emerald-400 font-mono uppercase tracking-wider">
                  ⚡ Preset Filosofi Taktik FM
                </span>
                <span className="text-[10px] text-slate-400">
                  1-Klik konfigurasi penuh
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                {[
                  {
                    id: 'GEGENPRESS',
                    label: '⚡ Gegenpress',
                    sub: 'High Press · Cepat',
                    patch: {
                      mentality: 'ATTACKING' as Mentality,
                      passingStyle: 'MIXED' as PassingStyle,
                      pressing: 'GEGENPRESS' as PressingStyle,
                      tempo: 'FAST_INTENSE' as TempoStyle,
                      defensiveLine: 'HIGH_LINE' as DefensiveLine,
                      width: 'BALANCED' as AttackWidth,
                    },
                  },
                  {
                    id: 'TIKI_TAKA',
                    label: '🎯 Tiki-Taka',
                    sub: 'Umpan Pendek · Tinggi',
                    patch: {
                      mentality: 'ATTACKING' as Mentality,
                      passingStyle: 'TIKI_TAKA_SHORT' as PassingStyle,
                      pressing: 'GEGENPRESS' as PressingStyle,
                      tempo: 'SLOW_CONTROL' as TempoStyle,
                      defensiveLine: 'HIGH_LINE' as DefensiveLine,
                      width: 'NARROW_CENTRAL' as AttackWidth,
                    },
                  },
                  {
                    id: 'CONTROL',
                    label: '👑 Control Ball',
                    sub: 'Seimbang · Dominan',
                    patch: {
                      mentality: 'BALANCED' as Mentality,
                      passingStyle: 'TIKI_TAKA_SHORT' as PassingStyle,
                      pressing: 'MID_BLOCK' as PressingStyle,
                      tempo: 'STANDARD' as TempoStyle,
                      defensiveLine: 'STANDARD' as DefensiveLine,
                      width: 'WIDE_WINGS' as AttackWidth,
                    },
                  },
                  {
                    id: 'DIRECT_COUNTER',
                    label: '🚀 Fluid Counter',
                    sub: 'Direct · Sayap Cepat',
                    patch: {
                      mentality: 'BALANCED' as Mentality,
                      passingStyle: 'DIRECT_COUNTER' as PassingStyle,
                      pressing: 'MID_BLOCK' as PressingStyle,
                      tempo: 'FAST_INTENSE' as TempoStyle,
                      defensiveLine: 'DEEP' as DefensiveLine,
                      width: 'WIDE_WINGS' as AttackWidth,
                    },
                  },
                  {
                    id: 'CATENACCIO',
                    label: '🧱 Catenaccio',
                    sub: 'Blok Rendah · Disiplin',
                    patch: {
                      mentality: 'DEFENSIVE' as Mentality,
                      passingStyle: 'DIRECT_COUNTER' as PassingStyle,
                      pressing: 'LOW_BLOCK' as PressingStyle,
                      tempo: 'SLOW_CONTROL' as TempoStyle,
                      defensiveLine: 'DEEP' as DefensiveLine,
                      width: 'NARROW_CENTRAL' as AttackWidth,
                    },
                  },
                ].map((preset) => {
                  const isActivePreset =
                    club.tactics.mentality === preset.patch.mentality &&
                    club.tactics.passingStyle === preset.patch.passingStyle &&
                    club.tactics.pressing === preset.patch.pressing &&
                    club.tactics.defensiveLine === preset.patch.defensiveLine;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`fm-tactic-preset-${preset.id}`}
                      onClick={() => {
                        soundEngine.playUiClick();
                        onUpdateTactics(preset.patch);
                      }}
                      className={`p-2 rounded-xl text-left border transition-all cursor-pointer ${
                        isActivePreset
                          ? 'bg-emerald-500/20 border-emerald-400 text-white shadow'
                          : 'bg-[#0A1324] border-white/[0.06] text-slate-300 hover:text-white hover:border-white/15'
                      }`}
                    >
                      <div className="text-xs font-bold truncate">
                        {preset.label}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate mt-0.5">
                        {preset.sub}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* Mentality */}
              <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-3">
                <div className="text-xs font-semibold text-slate-300 mb-2">
                  Mentalitas Tim
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'DEFENSIVE', label: 'Parkir Bus / Bertahan' },
                      { id: 'BALANCED', label: 'Seimbang (Balanced)' },
                      { id: 'ATTACKING', label: 'Menyerang (Attack)' },
                      { id: 'ALL_OUT_ATTACK', label: 'Total Football' },
                    ] as { id: Mentality; label: string }[]
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onUpdateTactics({ mentality: item.id });
                      }}
                      className={`px-2.5 py-2 rounded-lg text-xs font-medium text-left transition-colors whitespace-nowrap truncate cursor-pointer ${
                        club.tactics.mentality === item.id
                          ? 'bg-emerald-500 text-slate-950 font-bold'
                          : 'bg-[#0A1324] text-slate-300 hover:text-white hover:bg-white/[0.06] border border-white/[0.05]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Passing Style */}
              <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-3">
                <div className="text-xs font-semibold text-slate-300 mb-2">
                  Gaya Umpan &amp; Build-Up
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {(
                    [
                      {
                        id: 'TIKI_TAKA_SHORT',
                        label: 'Tiki-Taka (Umpan Pendek)',
                      },
                      {
                        id: 'MIXED',
                        label: 'Kombinasi Seimbang',
                      },
                      {
                        id: 'DIRECT_COUNTER',
                        label: 'Serangan Balik Cepat',
                      },
                    ] as { id: PassingStyle; label: string }[]
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onUpdateTactics({ passingStyle: item.id });
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium text-left transition-colors whitespace-nowrap truncate cursor-pointer ${
                        club.tactics.passingStyle === item.id
                          ? 'bg-sky-400 text-slate-950 font-bold'
                          : 'bg-[#0A1324] text-slate-300 hover:text-white hover:bg-white/[0.06] border border-white/[0.05]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Pressing Intensity */}
              <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-3">
                <div className="text-xs font-semibold text-slate-300 mb-2">
                  Intensitas Pressing
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'LOW_BLOCK', label: 'Low Block' },
                      { id: 'MID_BLOCK', label: 'Mid Block' },
                      { id: 'GEGENPRESS', label: 'Gegenpress' },
                    ] as { id: PressingStyle; label: string }[]
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onUpdateTactics({ pressing: item.id });
                      }}
                      className={`px-2 py-2 rounded-lg text-xs font-medium text-center transition-colors whitespace-nowrap cursor-pointer ${
                        club.tactics.pressing === item.id
                          ? 'bg-amber-400 text-slate-950 font-bold'
                          : 'bg-[#0A1324] text-slate-300 hover:text-white hover:bg-white/[0.06] border border-white/[0.05]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tempo & Defensive Line */}
              <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-3">
                <div className="text-xs font-semibold text-slate-300 mb-2">
                  Tempo &amp; Garis Pertahanan
                </div>
                <div className="grid grid-cols-3 gap-1.5 mb-1.5">
                  {(
                    [
                      { id: 'SLOW_CONTROL', label: 'Tempo Lambat' },
                      { id: 'STANDARD', label: 'Tempo Normal' },
                      { id: 'FAST_INTENSE', label: 'Tempo Cepat' },
                    ] as { id: TempoStyle; label: string }[]
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onUpdateTactics({ tempo: item.id });
                      }}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        club.tactics.tempo === item.id
                          ? 'bg-emerald-500 text-slate-950 font-bold'
                          : 'bg-[#0A1324] text-slate-300 hover:text-white border border-white/[0.05]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'DEEP', label: 'Garis Dalam' },
                      { id: 'STANDARD', label: 'Garis Normal' },
                      { id: 'HIGH_LINE', label: 'High Line' },
                    ] as { id: DefensiveLine; label: string }[]
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onUpdateTactics({ defensiveLine: item.id });
                      }}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        club.tactics.defensiveLine === item.id
                          ? 'bg-sky-400 text-slate-950 font-bold'
                          : 'bg-[#0A1324] text-slate-300 hover:text-white border border-white/[0.05]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Opponent Scouting & Counter-Strategy Card (when opponentClub is available) */}
            {opponentClub && (() => {
              const oppStrength = calculateTeamStrength(opponentClub);
              const oppVuln = computeOpponentVulnerability(opponentClub);
              const recommendedFocus: AttackFocusStyle =
                oppVuln.recommendedAttackFocus === 'LEFT'
                  ? 'LEFT_WING'
                  : oppVuln.recommendedAttackFocus === 'RIGHT'
                  ? 'RIGHT_WING'
                  : oppVuln.recommendedAttackFocus === 'CENTRAL'
                  ? 'CENTRAL'
                  : 'BALANCED';
              const counterPatch: Partial<TeamTactics> = {
                attackFocus: recommendedFocus,
                width:
                  recommendedFocus === 'CENTRAL'
                    ? 'NARROW_CENTRAL'
                    : recommendedFocus === 'LEFT_WING' || recommendedFocus === 'RIGHT_WING'
                    ? 'WIDE_WINGS'
                    : 'BALANCED',
                passingStyle:
                  opponentClub.tactics.defensiveLine === 'HIGH_LINE' ||
                  opponentClub.tactics.pressing === 'GEGENPRESS'
                    ? 'DIRECT_COUNTER'
                    : opponentClub.tactics.pressing === 'LOW_BLOCK'
                    ? 'TIKI_TAKA_SHORT'
                    : 'MIXED',
                counterAttack:
                  opponentClub.tactics.defensiveLine === 'HIGH_LINE' ||
                  opponentClub.tactics.mentality === 'ALL_OUT_ATTACK',
                pressing:
                  oppStrength.overall > strength.overall + 3
                    ? 'MID_BLOCK'
                    : 'GEGENPRESS',
              };
              return (
                <div
                  data-testid="tactics-opponent-scout-card"
                  className="mt-3.5 bg-gradient-to-r from-amber-500/10 via-[#071120] to-sky-500/10 border border-amber-400/25 rounded-xl p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ClubBadge club={opponentClub} size="sm" />
                      <div className="min-w-0">
                        <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300 font-bold">
                          🔍 Laporan Scout Lawan {opponentStageLabel ? `· ${opponentStageLabel}` : ''}
                        </div>
                        <div className="text-xs font-extrabold text-white truncate">
                          vs {opponentClub.name}{' '}
                          <span className="text-amber-300 font-mono">
                            (OVR {oppStrength.overall} · Formasi {opponentClub.tactics.formation})
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-300 mt-0.5">
                          Gaya Lawan:{' '}
                          <span className="text-sky-300 font-semibold">
                            {opponentClub.tactics.mentality} · {opponentClub.tactics.passingStyle} · {opponentClub.tactics.pressing}
                          </span>{' '}
                          — Rekomendasi: <span className="text-emerald-300 font-semibold">{oppVuln.summary}</span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="apply-counter-strategy-btn"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onUpdateTactics(counterPatch);
                      }}
                      className="px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs transition-all cursor-pointer shadow shrink-0"
                    >
                      🎯 Terapkan Counter-Strategi Lawan
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* Complete Match Strategy: Attack Focus, Set-Piece Corner Routine, GK Distribution */}
            <div
              data-testid="complete-strategy-section"
              className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-3.5 pt-3.5 border-t border-white/[0.07]"
            >
              {/* Fokus Area Serangan */}
              <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-3">
                <div className="text-xs font-semibold text-emerald-300 mb-2">
                  🧭 Fokus Area Serangan (Attack Focus)
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'LEFT_WING', label: '⬅️ Sayap Kiri' },
                      { id: 'BALANCED', label: '⚖️ Seimbang' },
                      { id: 'CENTRAL', label: '🎯 Koridor Tengah' },
                      { id: 'RIGHT_WING', label: '➡️ Sayap Kanan' },
                    ] as { id: AttackFocusStyle; label: string }[]
                  ).map((item) => {
                    const activeFocus = club.tactics.attackFocus || 'BALANCED';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-testid={`strategy-attack-focus-${item.id}`}
                        onClick={() => {
                          soundEngine.playUiClick();
                          onUpdateTactics({ attackFocus: item.id });
                        }}
                        className={`px-2 py-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap truncate cursor-pointer ${
                          activeFocus === item.id
                            ? 'bg-emerald-500 text-slate-950 font-bold'
                            : 'bg-[#0A1324] text-slate-300 hover:text-white border border-white/[0.05]'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Skema Sepak Pojok & Bola Mati */}
              <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-3">
                <div className="text-xs font-semibold text-amber-300 mb-2">
                  🚩 Skema Sepak Pojok (Set-Piece)
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {(
                    [
                      { id: 'NEAR_POST', label: 'Tiang Dekat (Flick-On Cepat)' },
                      { id: 'FAR_POST', label: 'Tiang Jauh (Target Man Udara)' },
                      { id: 'SHORT_CORNER', label: 'Corner Pendek (Kombinasi Taktis)' },
                    ] as { id: CornerRoutineStyle; label: string }[]
                  ).map((item) => {
                    const activeCorner = club.tactics.cornerRoutine || 'NEAR_POST';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-testid={`strategy-corner-${item.id}`}
                        onClick={() => {
                          soundEngine.playUiClick();
                          onUpdateTactics({ cornerRoutine: item.id });
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-left transition-colors whitespace-nowrap truncate cursor-pointer ${
                          activeCorner === item.id
                            ? 'bg-amber-400 text-slate-950 font-bold'
                            : 'bg-[#0A1324] text-slate-300 hover:text-white border border-white/[0.05]'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Distribusi Bola Kiper */}
              <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-3">
                <div className="text-xs font-semibold text-sky-300 mb-2">
                  🧤 Distribusi Bola Kiper (GK Build-Up)
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {(
                    [
                      { id: 'SHORT_BUILD', label: 'Build-Up Pendek ke Bek' },
                      { id: 'FAST_COUNTER', label: 'Lemparan Counter Cepat' },
                      { id: 'LONG_TARGET', label: 'Tendangan Jauh ke Striker' },
                    ] as { id: GkDistributionStyle; label: string }[]
                  ).map((item) => {
                    const activeGk = club.tactics.gkDistribution || 'SHORT_BUILD';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-testid={`strategy-gk-${item.id}`}
                        onClick={() => {
                          soundEngine.playUiClick();
                          onUpdateTactics({ gkDistribution: item.id });
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-left transition-colors whitespace-nowrap truncate cursor-pointer ${
                          activeGk === item.id
                            ? 'bg-sky-400 text-slate-950 font-bold'
                            : 'bg-[#0A1324] text-slate-300 hover:text-white border border-white/[0.05]'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Defensive Marking, Tackling Intensity, Creative Freedom & Special Tactical Toggles */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-3">
              {/* Sistem Marking & Tekel */}
              <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-3">
                <div className="text-xs font-semibold text-slate-300 mb-2">
                  🛡️ Sistem Marking &amp; Tekel
                </div>
                <div className="grid grid-cols-3 gap-1.5 mb-1.5">
                  {(
                    [
                      { id: 'ZONAL', label: 'Zonal' },
                      { id: 'MAN_TO_MAN', label: 'Man-to-Man' },
                      { id: 'HYBRID', label: 'Hybrid' },
                    ] as { id: MarkingStyle; label: string }[]
                  ).map((item) => {
                    const activeMarking = club.tactics.markingStyle || 'ZONAL';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onUpdateTactics({ markingStyle: item.id });
                        }}
                        className={`px-2 py-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          activeMarking === item.id
                            ? 'bg-emerald-500 text-slate-950 font-bold'
                            : 'bg-[#0A1324] text-slate-300 hover:text-white border border-white/[0.05]'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'CAUTIOUS', label: 'Tekel Aman' },
                      { id: 'BALANCED', label: 'Tekel Normal' },
                      { id: 'AGGRESSIVE', label: 'Tekel Keras' },
                    ] as { id: TacklingIntensity; label: string }[]
                  ).map((item) => {
                    const activeTackle = club.tactics.tacklingIntensity || 'BALANCED';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onUpdateTactics({ tacklingIntensity: item.id });
                        }}
                        className={`px-2 py-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          activeTackle === item.id
                            ? 'bg-amber-400 text-slate-950 font-bold'
                            : 'bg-[#0A1324] text-slate-300 hover:text-white border border-white/[0.05]'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Kebebasan Kreatif & Manajemen Waktu */}
              <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-3">
                <div className="text-xs font-semibold text-slate-300 mb-2">
                  🎨 Kreativitas &amp; Manajemen Waktu
                </div>
                <div className="grid grid-cols-3 gap-1.5 mb-1.5">
                  {(
                    [
                      { id: 'DISCIPLINED', label: 'Disiplin' },
                      { id: 'BALANCED', label: 'Seimbang' },
                      { id: 'EXPRESSIVE', label: 'Bebas/Kreatif' },
                    ] as { id: CreativeFreedomStyle; label: string }[]
                  ).map((item) => {
                    const activeCreative = club.tactics.creativeFreedom || 'BALANCED';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onUpdateTactics({ creativeFreedom: item.id });
                        }}
                        className={`px-2 py-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          activeCreative === item.id
                            ? 'bg-sky-400 text-slate-950 font-bold'
                            : 'bg-[#0A1324] text-slate-300 hover:text-white border border-white/[0.05]'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'NEVER', label: 'Main Cepat' },
                      { id: 'SOMETIMES', label: 'Situasional' },
                      { id: 'HOLD_LEAD', label: 'Ulur Waktu' },
                    ] as { id: TimeWastingStyle; label: string }[]
                  ).map((item) => {
                    const activeTw = club.tactics.timeWasting || 'NEVER';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onUpdateTactics({ timeWasting: item.id });
                        }}
                        className={`px-2 py-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          activeTw === item.id
                            ? 'bg-emerald-500 text-slate-950 font-bold'
                            : 'bg-[#0A1324] text-slate-300 hover:text-white border border-white/[0.05]'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Instruksi Taktis Khusus (Counter-Attack & Offside Trap) */}
              <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-3">
                <div className="text-xs font-semibold text-slate-300 mb-2">
                  ⚡ Instruksi Taktis Khusus
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  <button
                    type="button"
                    data-testid="toggle-counter-attack-btn"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onUpdateTactics({
                        counterAttack: !club.tactics.counterAttack,
                      });
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                      club.tactics.counterAttack
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'bg-[#0A1324] text-slate-300 hover:text-white border border-white/[0.05]'
                    }`}
                  >
                    <span>🚀 Transisi Counter-Attack Kilat</span>
                    <span className="font-mono text-[10px]">
                      {club.tactics.counterAttack ? 'AKTIF' : 'NONAKTIF'}
                    </span>
                  </button>
                  <button
                    type="button"
                    data-testid="toggle-offside-trap-btn"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onUpdateTactics({
                        offsideTrap: !club.tactics.offsideTrap,
                      });
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                      club.tactics.offsideTrap
                        ? 'bg-amber-400 text-slate-950 font-bold'
                        : 'bg-[#0A1324] text-slate-300 hover:text-white border border-white/[0.05]'
                    }`}
                  >
                    <span>🚩 Jebakan Offside (Offside Trap)</span>
                    <span className="font-mono text-[10px]">
                      {club.tactics.offsideTrap ? 'AKTIF' : 'NONAKTIF'}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Attack Width & Specialist Roles (Captain, Playmaker, Set-Piece, Penalty, Corner, Target Man) */}
            <div
              data-testid="specialist-roles-section"
              className="mt-3.5 pt-3.5 border-t border-white/[0.07] space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold text-amber-300 uppercase tracking-wider">
                    🎯 Spesialis Bola Mati &amp; Peran Kapten (Set-Piece Takers &amp; Team Roles)
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Pemain yang ditunjuk otomatis mengambil bola mati &amp; duel udara di simulasi 2D
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="auto-assign-specialists-btn"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onUpdateTactics(autoAssignOptimalTeamRoles(club));
                  }}
                  className="px-3 py-1.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/50 text-amber-200 font-bold text-xs cursor-pointer transition-colors shrink-0"
                >
                  ✨ Pilih Otomatis Spesialis Terbaik
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="select-captain"
                    className="block text-xs text-slate-400 mb-1"
                  >
                    © Kapten Tim (Leader &amp; Mentalitas)
                  </label>
                  <select
                    id="select-captain"
                    data-testid="select-captain"
                    value={club.tactics.captainId}
                    onChange={(e) =>
                      onUpdateTactics({ captainId: e.target.value })
                    }
                    className="w-full bg-[#060C17] border border-amber-500/30 rounded-xl px-3 py-2 text-xs text-amber-300 font-semibold"
                  >
                    {starters.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (OVR {p.overall2015} · VIS {p.abilities.vision})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="select-playmaker"
                    className="block text-xs text-slate-400 mb-1"
                  >
                    🎯 Playmaker Utama (Pengatur Serangan)
                  </label>
                  <select
                    id="select-playmaker"
                    data-testid="select-playmaker"
                    value={club.tactics.playmakerId}
                    onChange={(e) =>
                      onUpdateTactics({ playmakerId: e.target.value })
                    }
                    className="w-full bg-[#060C17] border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-sky-300 font-semibold"
                  >
                    {starters.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (PAS {p.abilities.passing} · VIS{' '}
                        {p.abilities.vision})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="select-pen-taker"
                    className="block text-xs text-slate-400 mb-1"
                  >
                    🥅 Eksekutor Penalti Utama
                  </label>
                  <select
                    id="select-pen-taker"
                    data-testid="select-pen-taker"
                    value={
                      club.tactics.penaltyTakerId ||
                      club.tactics.freeKickTakerId
                    }
                    onChange={(e) =>
                      onUpdateTactics({
                        penaltyTakerId: e.target.value,
                      })
                    }
                    className="w-full bg-[#060C17] border border-rose-500/30 rounded-xl px-3 py-2 text-xs text-rose-300 font-semibold"
                  >
                    {starters.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (PEN {p.abilities.penalty_taking} · SHO{' '}
                        {p.abilities.shooting})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="select-fk"
                    className="block text-xs text-slate-400 mb-1"
                  >
                    ⚡ Eksekutor Tendangan Bebas
                  </label>
                  <select
                    id="select-fk"
                    data-testid="select-fk-taker"
                    value={club.tactics.freeKickTakerId}
                    onChange={(e) =>
                      onUpdateTactics({ freeKickTakerId: e.target.value })
                    }
                    className="w-full bg-[#060C17] border border-emerald-500/30 rounded-xl px-3 py-2 text-xs text-emerald-300 font-semibold"
                  >
                    {starters.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (SHO {p.abilities.shooting} · PAS{' '}
                        {p.abilities.passing})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="select-corner-taker"
                    className="block text-xs text-slate-400 mb-1"
                  >
                    🚩 Eksekutor Sepak Pojok (Corner)
                  </label>
                  <select
                    id="select-corner-taker"
                    data-testid="select-corner-taker"
                    value={
                      club.tactics.cornerTakerId || club.tactics.playmakerId
                    }
                    onChange={(e) =>
                      onUpdateTactics({ cornerTakerId: e.target.value })
                    }
                    className="w-full bg-[#060C17] border border-purple-500/30 rounded-xl px-3 py-2 text-xs text-purple-300 font-semibold"
                  >
                    {starters.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (PAS {p.abilities.passing} · VIS{' '}
                        {p.abilities.vision})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="select-target-man"
                    className="block text-xs text-slate-400 mb-1"
                  >
                    🗼 Target Man Udara (Sundulan Box)
                  </label>
                  <select
                    id="select-target-man"
                    data-testid="select-target-man"
                    value={
                      club.tactics.targetManId ||
                      pickTargetMan(
                        starters.filter((p, i) => i > 0 && p.position !== 'GK')
                      ).id
                    }
                    onChange={(e) =>
                      onUpdateTactics({ targetManId: e.target.value })
                    }
                    className="w-full bg-[#060C17] border border-orange-500/30 rounded-xl px-3 py-2 text-xs text-orange-300 font-semibold"
                  >
                    {starters.map((p) => {
                      const h = getPlayerHeightCmAndAerialBonus(p).heightCm;
                      return (
                        <option key={p.id} value={p.id}>
                          {p.name} (PHY {p.abilities.physical} · {h}cm)
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="select-width"
                    className="block text-xs text-slate-400 mb-1"
                  >
                    ↔️ Lebar Serangan (Attack Width)
                  </label>
                  <select
                    id="select-width"
                    value={club.tactics.width}
                    onChange={(e) =>
                      onUpdateTactics({ width: e.target.value as AttackWidth })
                    }
                    className="w-full bg-[#060C17] border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-medium"
                  >
                    <option value="NARROW_CENTRAL">Fokus Tengah (Narrow)</option>
                    <option value="BALANCED">Seimbang (Balanced)</option>
                    <option value="WIDE_WINGS">
                      Eksploitasi Sayap (Wide Wings)
                    </option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Rule 7: Floating Ghost Token that tracks pointer/finger during active drag */}
      {dragState?.hasMoved && draggingPlayer && (
        <div
          style={{
            position: 'fixed',
            left: `${dragState.clientX}px`,
            top: `${dragState.clientY}px`,
            pointerEvents: 'none',
            zIndex: 9999,
          }}
        >
          <PlayerToken
            player={draggingPlayer}
            slotId={ghostRoleSlot}
            club={club}
            isFloatingGhost
          />
        </div>
      )}
    </div>
  );
}
