import React, { useEffect, useMemo, useState } from 'react';
import {
  fetchRealPlayerPhotoUrl,
  getCachedRealPlayerPhotoUrl,
  getPlayerPortraitDataUrl,
  serializePlayerAppearanceSig,
} from '../game/playerPortraits';
import { Club, Player, PlayerCustomAppearance } from '../game/types';

export type PlayerPortraitSize = 'xs' | 'sm' | 'md' | 'lg';

interface PlayerPortraitProps {
  player: Pick<
    Player,
    'id' | 'name' | 'nationality' | 'age' | 'overall2015' | 'position' | 'number'
  > & {
    customAppearance?: PlayerCustomAppearance;
    isCustomCreated?: boolean;
  };
  club?: Pick<Club, 'primaryColor' | 'secondaryColor'>;
  primaryColor?: string;
  secondaryColor?: string;
  size?: PlayerPortraitSize;
  rounded?: 'full' | 'xl' | 'lg';
  showNumberBadge?: boolean;
  className?: string;
}

const SIZE_MAP: Record<PlayerPortraitSize, { cls: string; px: number }> = {
  xs: { cls: 'w-6 h-6', px: 24 },
  sm: { cls: 'w-9 h-9', px: 36 },
  md: { cls: 'w-12 h-12', px: 48 },
  lg: { cls: 'w-16 h-16', px: 64 },
};

export function PlayerPortrait({
  player,
  club,
  primaryColor,
  secondaryColor,
  size = 'sm',
  rounded = 'xl',
  showNumberBadge = false,
  className = '',
}: PlayerPortraitProps) {
  const pColor = primaryColor || club?.primaryColor || '#10B981';
  const sColor = secondaryColor || club?.secondaryColor || '#0F172A';
  const customSig = serializePlayerAppearanceSig(player.customAppearance);

  const fallbackSrc = useMemo(
    () => getPlayerPortraitDataUrl(player, pColor, sColor),
    [
      player.id,
      player.name,
      player.nationality,
      player.age,
      player.overall2015,
      player.position,
      customSig,
      pColor,
      sColor,
    ]
  );

  const forceCustomFace = Boolean(
    player.isCustomCreated || player.customAppearance?.useCustomFace
  );

  const [realPhotoUrl, setRealPhotoUrl] = useState<string | null>(() =>
    forceCustomFace ? null : getCachedRealPlayerPhotoUrl(player)
  );
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setImgError(false);
    if (forceCustomFace) {
      setRealPhotoUrl(null);
      return;
    }
    const cached = getCachedRealPlayerPhotoUrl(player);
    if (cached) {
      setRealPhotoUrl(cached);
      return;
    }
    setRealPhotoUrl(null);
    fetchRealPlayerPhotoUrl(player).then((url) => {
      if (!cancelled && url) {
        setRealPhotoUrl(url);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [player.id, player.name, player.nationality, forceCustomFace]);

  const activeSrc =
    !forceCustomFace && !imgError && realPhotoUrl ? realPhotoUrl : fallbackSrc;

  const dim = SIZE_MAP[size];
  const radiusCls =
    rounded === 'full'
      ? 'rounded-full'
      : rounded === 'lg'
      ? 'rounded-lg'
      : 'rounded-xl';

  const tierBorder =
    player.overall2015 >= 88
      ? 'border-amber-400/75'
      : player.overall2015 >= 82
      ? 'border-sky-400/65'
      : 'border-white/20';

  return (
    <span
      data-testid={`player-portrait-${player.id}`}
      data-photo-mode={!forceCustomFace && !imgError && realPhotoUrl ? 'real' : 'vector'}
      className={`relative inline-flex items-center justify-center shrink-0 aspect-square select-none overflow-hidden border bg-[#060C17] shadow-sm ${dim.cls} ${radiusCls} ${tierBorder} ${className}`}
      title={`${player.name} (#${player.number} · ${player.position})`}
    >
      <img
        src={activeSrc}
        alt={`Foto ${player.name}`}
        width={dim.px}
        height={dim.px}
        loading="lazy"
        decoding="async"
        draggable={false}
        onError={() => setImgError(true)}
        className="w-full h-full object-cover object-top block"
      />
      {showNumberBadge && (
        <span className="absolute bottom-0 right-0 px-1 py-0 bg-[#060C17]/90 border-t border-l border-white/20 text-[8px] font-mono font-bold text-white leading-tight rounded-tl">
          {player.number}
        </span>
      )}
    </span>
  );
}
