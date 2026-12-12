import React from 'react';
import { LEAGUE_META } from '../game/data2015';
import {
  ALL_NATIONAL_TEAM_DEFINITIONS,
  buildNationalTeamSquad,
  nationalTeamToClub,
} from '../game/nationalTeamsEngine';
import {
  NationalTeam,
  WorldCupState,
} from '../game/recordsAndWorldCup';
import { calculateTeamStrength, getDisplayShortName } from '../game/rules';
import {
  Club,
  CompetitionId,
  Fixture,
  LeagueId,
  Player,
} from '../game/types';
import { PlayerPortrait } from './PlayerPortrait';

// ==================== 0. GLOBAL CLUB & COUNTRY PROFILE INSPECT EVENT BUS ====================
export type EntityInspectTarget =
  | { type: 'CLUB'; clubId: string }
  | { type: 'COUNTRY'; country: string };

type EntityInspectListener = (target: EntityInspectTarget) => void;
const entityInspectListeners = new Set<EntityInspectListener>();

export function emitEntityProfileInspect(target: EntityInspectTarget): void {
  entityInspectListeners.forEach((listener) => listener(target));
}

export function onEntityProfileInspect(
  listener: EntityInspectListener
): () => void {
  entityInspectListeners.add(listener);
  return () => {
    entityInspectListeners.delete(listener);
  };
}

// ==================== 1. COUNTRY & LEAGUE FLAGS (SVG + CLICKABLE TIMNAS PROFILE) ====================
export function CountryFlag({
  country,
  className = 'w-5 h-3.5',
  interactive = true,
  onClick,
}: {
  country: string;
  className?: string;
  interactive?: boolean;
  onClick?: (e: React.MouseEvent) => void;
}) {
  const c = country.trim().toLowerCase();
  const interactiveCls = interactive
    ? 'cursor-pointer hover:ring-1 hover:ring-emerald-400/80 hover:scale-110 transition-transform'
    : '';
  const handleFlagClick = interactive
    ? (e: React.MouseEvent) => {
        e.stopPropagation();
        if (onClick) {
          onClick(e);
        } else {
          emitEntityProfileInspect({ type: 'COUNTRY', country });
        }
      }
    : undefined;
  const wrapFlag = (svgNode: React.ReactNode) => {
    if (!interactive) return <>{svgNode}</>;
    return (
      <span
        data-testid={`country-flag-trigger-${c.replace(/[^a-z0-9]/g, '-')}`}
        title={`Klik untuk lihat Profil Timnas ${country}`}
        onClick={handleFlagClick}
        className={`inline-flex items-center justify-center shrink-0 ${interactiveCls}`}
      >
        {svgNode}
      </span>
    );
  };

  // Multi-country Euro Elite (Germany · Italy · France)
  if (c.includes('jerman') && c.includes('italia')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect x="0" y="0" width="8" height="5.3" fill="#111111" />
        <rect x="0" y="5.3" width="8" height="5.3" fill="#DD0000" />
        <rect x="0" y="10.6" width="8" height="5.4" fill="#FFCE00" />
        <rect x="8" y="0" width="2.7" height="16" fill="#009246" />
        <rect x="10.7" y="0" width="2.6" height="16" fill="#FFFFFF" />
        <rect x="13.3" y="0" width="2.7" height="16" fill="#CE2B37" />
        <rect x="16" y="0" width="2.7" height="16" fill="#002395" />
        <rect x="18.7" y="0" width="2.6" height="16" fill="#FFFFFF" />
        <rect x="21.3" y="0" width="2.7" height="16" fill="#ED2939" />
      </svg>
    );
  }

  // Spain / ESP / La Liga
  if (c === 'esp' || c.includes('spanyol') || c.includes('spain')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="16" fill="#AA151B" />
        <rect y="4" width="24" height="8" fill="#F1BF00" />
        <circle cx="7" cy="8" r="2.2" fill="#AA151B" />
        <rect x="6.2" y="6.8" width="1.6" height="2.4" fill="#F1BF00" />
      </svg>
    );
  }

  // England / ENG / Premier League
  if (c === 'eng' || c.includes('inggris') || c.includes('england')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="16" fill="#FFFFFF" />
        <rect x="10.2" width="3.6" height="16" fill="#CE1124" />
        <rect y="6.2" width="24" height="3.6" fill="#CE1124" />
      </svg>
    );
  }

  // Germany / GER
  if (c === 'ger' || c.includes('jerman') || c.includes('germany')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="5.33" fill="#111111" />
        <rect y="5.33" width="24" height="5.33" fill="#DD0000" />
        <rect y="10.66" width="24" height="5.34" fill="#FFCE00" />
      </svg>
    );
  }

  // Italy / ITA
  if (c === 'ita' || c.includes('italia') || c.includes('italy')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="8" height="16" fill="#009246" />
        <rect x="8" width="8" height="16" fill="#FFFFFF" />
        <rect x="16" width="8" height="16" fill="#CE2B37" />
      </svg>
    );
  }

  // France / FRA
  if (c === 'fra' || c.includes('prancis') || c.includes('france')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="8" height="16" fill="#002395" />
        <rect x="8" width="8" height="16" fill="#FFFFFF" />
        <rect x="16" width="8" height="16" fill="#ED2939" />
      </svg>
    );
  }

  // Argentina / ARG
  if (c === 'arg' || c.includes('argentina')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="16" fill="#74ACDF" />
        <rect y="5.2" width="24" height="5.6" fill="#FFFFFF" />
        <circle cx="12" cy="8" r="2" fill="#F6B40E" />
      </svg>
    );
  }

  // Brazil / BRA
  if (c === 'bra' || c.includes('brasil') || c.includes('brazil')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="16" fill="#009B3A" />
        <polygon points="12,2 21,8 12,14 3,8" fill="#FEDF00" />
        <circle cx="12" cy="8" r="3.2" fill="#002776" />
      </svg>
    );
  }

  // Portugal / POR
  if (c === 'por' || c.includes('portugal')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="9.5" height="16" fill="#006600" />
        <rect x="9.5" width="14.5" height="16" fill="#FF0000" />
        <circle cx="9.5" cy="8" r="2.6" fill="#FFCC00" />
      </svg>
    );
  }

  // Netherlands / NED
  if (c === 'ned' || c.includes('belanda') || c.includes('netherlands')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="5.33" fill="#AE1C28" />
        <rect y="5.33" width="24" height="5.33" fill="#FFFFFF" />
        <rect y="10.66" width="24" height="5.34" fill="#21468B" />
      </svg>
    );
  }

  // Belgium / BEL
  if (c === 'bel' || c.includes('belgia') || c.includes('belgium')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="8" height="16" fill="#000000" />
        <rect x="8" width="8" height="16" fill="#FDDA24" />
        <rect x="16" width="8" height="16" fill="#EF3340" />
      </svg>
    );
  }

  // Uruguay / URU
  if (c === 'uru' || c.includes('uruguay')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="16" fill="#FFFFFF" />
        <rect y="2" width="24" height="2" fill="#0038A8" />
        <rect y="6" width="24" height="2" fill="#0038A8" />
        <rect y="10" width="24" height="2" fill="#0038A8" />
        <rect y="14" width="24" height="2" fill="#0038A8" />
        <rect width="9" height="8" fill="#FFFFFF" />
        <circle cx="4.5" cy="4" r="2.2" fill="#FCD116" />
      </svg>
    );
  }

  // Croatia / CRO
  if (c === 'cro' || c.includes('kroasia') || c.includes('croatia')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="5.3" fill="#FF0000" />
        <rect y="5.3" width="24" height="5.3" fill="#FFFFFF" />
        <rect y="10.6" width="24" height="5.4" fill="#171796" />
        <rect
          x="9.5"
          y="4.5"
          width="5"
          height="6"
          fill="#FF0000"
          stroke="#FFFFFF"
          strokeWidth="0.8"
        />
      </svg>
    );
  }

  // Colombia / COL
  if (c === 'col' || c.includes('kolombia') || c.includes('colombia')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="8" fill="#FCD116" />
        <rect y="8" width="24" height="4" fill="#003893" />
        <rect y="12" width="24" height="4" fill="#CE1126" />
      </svg>
    );
  }

  // Chile / CHI
  if (c === 'chi' || c.includes('chile') || c.includes('cile')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="8" fill="#FFFFFF" />
        <rect width="8" height="8" fill="#0039A6" />
        <rect y="8" width="24" height="8" fill="#D52B1E" />
        <circle cx="4" cy="4" r="1.5" fill="#FFFFFF" />
      </svg>
    );
  }

  // Wales / WAL
  if (c === 'wal' || c.includes('wales')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="8" fill="#FFFFFF" />
        <rect y="8" width="24" height="8" fill="#00AB39" />
        <path d="M6 11 L11 5 L18 6 L16 12 Z" fill="#D30731" />
      </svg>
    );
  }

  // Poland / POL
  if (c === 'pol' || c.includes('polandia') || c.includes('poland')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="8" fill="#FFFFFF" />
        <rect y="8" width="24" height="8" fill="#DC143C" />
      </svg>
    );
  }

  // Sweden / SWE
  if (c === 'swe' || c.includes('swedia') || c.includes('sweden')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="16" fill="#006AA7" />
        <rect x="7" width="3" height="16" fill="#FECC02" />
        <rect y="6.5" width="24" height="3" fill="#FECC02" />
      </svg>
    );
  }

  // Ivory Coast / CIV
  if (c === 'civ' || c.includes('ivory') || c.includes('gading')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="8" height="16" fill="#F77F00" />
        <rect x="8" width="8" height="16" fill="#FFFFFF" />
        <rect x="16" width="8" height="16" fill="#009E60" />
      </svg>
    );
  }

  // Turkey / TUR
  if (c === 'tur' || c.includes('turki') || c.includes('turkey')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="16" fill="#E30A17" />
        <circle cx="9" cy="8" r="4.2" fill="#FFFFFF" />
        <circle cx="10.2" cy="8" r="3.4" fill="#E30A17" />
        <polygon
          points="13.5,8 15,6.5 14.5,8.5 16,8 14.5,9 15,10.5 13.5,9.2 12.5,10 13,8.5"
          fill="#FFFFFF"
        />
      </svg>
    );
  }

  // Monaco / MON
  if (c === 'mon' || c.includes('monaco')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="8" fill="#CE1126" />
        <rect y="8" width="24" height="8" fill="#FFFFFF" />
      </svg>
    );
  }

  // Switzerland / SUI
  if (c === 'sui' || c.includes('swiss') || c.includes('switzerland')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="16" fill="#FF0000" />
        <rect x="10" y="4" width="4" height="8" fill="#FFFFFF" />
        <rect x="7" y="6" width="10" height="4" fill="#FFFFFF" />
      </svg>
    );
  }

  // Greece / GRE
  if (c === 'gre' || c.includes('yunani') || c.includes('greece')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="16" fill="#0D5EAF" />
        <rect y="1.7" width="24" height="1.8" fill="#FFFFFF" />
        <rect y="5.3" width="24" height="1.8" fill="#FFFFFF" />
        <rect y="8.9" width="24" height="1.8" fill="#FFFFFF" />
        <rect y="12.5" width="24" height="1.8" fill="#FFFFFF" />
        <rect width="9" height="9" fill="#0D5EAF" />
        <rect x="3.6" width="1.8" height="9" fill="#FFFFFF" />
        <rect y="3.6" width="9" height="1.8" fill="#FFFFFF" />
      </svg>
    );
  }

  // Indonesia / IDN
  if (c === 'idn' || c === 'ina' || c.includes('indonesia')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="8" fill="#CE1126" />
        <rect y="8" width="24" height="8" fill="#FFFFFF" />
      </svg>
    );
  }

  // Thailand / THA
  if (c === 'tha' || c.includes('thailand')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="16" fill="#A51931" />
        <rect y="2.7" width="24" height="10.6" fill="#F4F5F8" />
        <rect y="5.3" width="24" height="5.4" fill="#2D2A4A" />
      </svg>
    );
  }

  // Vietnam / VIE
  if (c === 'vie' || c.includes('vietnam')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="16" fill="#DA251D" />
        <polygon
          points="12,3.5 13.3,7.3 17.3,7.3 14,9.6 15.3,13.3 12,11 8.7,13.3 10,9.6 6.7,7.3 10.7,7.3"
          fill="#FFFF00"
        />
      </svg>
    );
  }

  // Malaysia / MAS
  if (c === 'mas' || c.includes('malaysia')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="16" fill="#FFFFFF" />
        <rect y="0" width="24" height="2.3" fill="#CC0001" />
        <rect y="4.6" width="24" height="2.3" fill="#CC0001" />
        <rect y="9.2" width="24" height="2.3" fill="#CC0001" />
        <rect y="13.8" width="24" height="2.2" fill="#CC0001" />
        <rect width="12" height="9.2" fill="#010066" />
        <circle cx="5.2" cy="4.6" r="2.6" fill="#FFCC00" />
        <circle cx="6.2" cy="4.6" r="2.1" fill="#010066" />
      </svg>
    );
  }

  // Singapore / SIN
  if (c === 'sin' || c === 'sgp' || c.includes('singapura') || c.includes('singapore')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="8" fill="#EF3340" />
        <rect y="8" width="24" height="8" fill="#FFFFFF" />
        <circle cx="5.5" cy="4" r="2.3" fill="#FFFFFF" />
        <circle cx="6.5" cy="4" r="1.9" fill="#EF3340" />
      </svg>
    );
  }

  // Philippines / PHI
  if (c === 'phi' || c.includes('filipina') || c.includes('philippines')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="8" fill="#0038A8" />
        <rect y="8" width="24" height="8" fill="#CE1126" />
        <polygon points="0,0 10.5,8 0,16" fill="#FFFFFF" />
        <circle cx="3.8" cy="8" r="1.7" fill="#FCD116" />
      </svg>
    );
  }

  // Myanmar / MYA
  if (c === 'mya' || c.includes('myanmar')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="5.3" fill="#FECB00" />
        <rect y="5.3" width="24" height="5.3" fill="#34B233" />
        <rect y="10.6" width="24" height="5.4" fill="#EA2839" />
        <polygon
          points="12,3.8 13.1,7.1 16.5,7.1 13.7,9.1 14.8,12.4 12,10.3 9.2,12.4 10.3,9.1 7.5,7.1 10.9,7.1"
          fill="#FFFFFF"
        />
      </svg>
    );
  }

  // Laos / LAO
  if (c === 'lao' || c.includes('laos')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="16" fill="#CE1126" />
        <rect y="4" width="24" height="8" fill="#002868" />
        <circle cx="12" cy="8" r="2.8" fill="#FFFFFF" />
      </svg>
    );
  }

  // Japan / JPN
  if (c === 'jpn' || c.includes('jepang') || c.includes('japan')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="16" fill="#FFFFFF" />
        <circle cx="12" cy="8" r="4.4" fill="#BC002D" />
      </svg>
    );
  }

  // South Korea / KOR
  if (c === 'kor' || c.includes('korea')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="16" fill="#FFFFFF" />
        <circle cx="12" cy="8" r="3.8" fill="#CD2E3A" />
        <path d="M8.2,8 A3.8,3.8 0 0,0 15.8,8 Z" fill="#0047A0" />
        <rect x="4" y="3" width="3" height="1" fill="#111111" />
        <rect x="17" y="12" width="3" height="1" fill="#111111" />
      </svg>
    );
  }

  // Australia / AUS
  if (c === 'aus' || c.includes('australia')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="16" fill="#00008B" />
        <rect width="10" height="7.5" fill="#012169" />
        <rect x="4.2" width="1.6" height="7.5" fill="#FFFFFF" />
        <rect y="3" width="10" height="1.5" fill="#FFFFFF" />
        <rect x="4.5" width="1" height="7.5" fill="#C8102E" />
        <rect y="3.3" width="10" height="0.9" fill="#C8102E" />
        <circle cx="17" cy="5" r="1" fill="#FFFFFF" />
        <circle cx="19" cy="9" r="1" fill="#FFFFFF" />
        <circle cx="15" cy="11" r="1" fill="#FFFFFF" />
      </svg>
    );
  }

  // Iran / IRN
  if (c === 'irn' || c.includes('iran')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="5.3" fill="#239F40" />
        <rect y="5.3" width="24" height="5.4" fill="#FFFFFF" />
        <rect y="10.7" width="24" height="5.3" fill="#DA0000" />
        <circle cx="12" cy="8" r="1.4" fill="#DA0000" />
      </svg>
    );
  }

  // Denmark / DEN
  if (c === 'den' || c.includes('denmark')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="16" fill="#C8102E" />
        <rect x="7" width="2.8" height="16" fill="#FFFFFF" />
        <rect y="6.6" width="24" height="2.8" fill="#FFFFFF" />
      </svg>
    );
  }

  // Ecuador / ECU
  if (c === 'ecu' || c.includes('ekuador') || c.includes('ecuador')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="8" fill="#FFD100" />
        <rect y="8" width="24" height="4" fill="#0072CE" />
        <rect y="12" width="24" height="4" fill="#EF3340" />
        <circle cx="12" cy="8" r="1.8" fill="#8B5A2B" />
      </svg>
    );
  }

  // Peru / PER
  if (c === 'per' || c.includes('peru')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="8" height="16" fill="#D91023" />
        <rect x="8" width="8" height="16" fill="#FFFFFF" />
        <rect x="16" width="8" height="16" fill="#D91023" />
      </svg>
    );
  }

  // Paraguay / PAR
  if (c === 'par' || c.includes('paraguay')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="5.3" fill="#D52B1E" />
        <rect y="5.3" width="24" height="5.4" fill="#FFFFFF" />
        <rect y="10.7" width="24" height="5.3" fill="#0038A8" />
        <circle cx="12" cy="8" r="1.4" fill="#FCD116" />
      </svg>
    );
  }

  // Venezuela / VEN
  if (c === 'ven' || c.includes('venezuela')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="5.3" fill="#FCE300" />
        <rect y="5.3" width="24" height="5.4" fill="#00247D" />
        <rect y="10.7" width="24" height="5.3" fill="#CF142B" />
        <circle cx="12" cy="8" r="1.2" fill="#FFFFFF" />
      </svg>
    );
  }

  // Bolivia / BOL
  if (c === 'bol' || c.includes('bolivia')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="5.3" fill="#DA291C" />
        <rect y="5.3" width="24" height="5.4" fill="#F4E400" />
        <rect y="10.7" width="24" height="5.3" fill="#007A33" />
      </svg>
    );
  }

  // Nigeria / NGA
  if (c === 'nga' || c.includes('nigeria')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="8" height="16" fill="#008751" />
        <rect x="8" width="8" height="16" fill="#FFFFFF" />
        <rect x="16" width="8" height="16" fill="#008751" />
      </svg>
    );
  }

  // Ghana / GHA
  if (c === 'gha' || c.includes('ghana')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="5.3" fill="#CF0921" />
        <rect y="5.3" width="24" height="5.4" fill="#FCD116" />
        <rect y="10.7" width="24" height="5.3" fill="#006B3F" />
        <circle cx="12" cy="8" r="1.4" fill="#000000" />
      </svg>
    );
  }

  // Cameroon / CMR
  if (c === 'cmr' || c.includes('kamerun') || c.includes('cameroon')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="8" height="16" fill="#007A5E" />
        <rect x="8" width="8" height="16" fill="#CE1126" />
        <rect x="16" width="8" height="16" fill="#FCD116" />
        <circle cx="12" cy="8" r="1.3" fill="#FCD116" />
      </svg>
    );
  }

  // Algeria / ALG
  if (c === 'alg' || c.includes('aljazair') || c.includes('algeria')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="12" height="16" fill="#006233" />
        <rect x="12" width="12" height="16" fill="#FFFFFF" />
        <circle cx="12" cy="8" r="2.8" fill="#D21034" />
        <circle cx="12.9" cy="8" r="2.2" fill="#FFFFFF" />
      </svg>
    );
  }

  // Egypt / EGY
  if (c === 'egy' || c.includes('mesir') || c.includes('egypt')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="5.3" fill="#CE1126" />
        <rect y="5.3" width="24" height="5.4" fill="#FFFFFF" />
        <rect y="10.7" width="24" height="5.3" fill="#000000" />
        <circle cx="12" cy="8" r="1.3" fill="#C09300" />
      </svg>
    );
  }

  // Mexico / MEX
  if (c === 'mex' || c.includes('meksiko') || c.includes('mexico')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="8" height="16" fill="#006847" />
        <rect x="8" width="8" height="16" fill="#FFFFFF" />
        <rect x="16" width="8" height="16" fill="#CE1126" />
        <circle cx="12" cy="8" r="1.7" fill="#7A5230" />
      </svg>
    );
  }

  // USA
  if (c === 'usa' || c.includes('amerika') || c.includes('united states')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="16" fill="#FFFFFF" />
        <rect y="0" width="24" height="2.3" fill="#B22234" />
        <rect y="4.6" width="24" height="2.3" fill="#B22234" />
        <rect y="9.2" width="24" height="2.3" fill="#B22234" />
        <rect y="13.8" width="24" height="2.2" fill="#B22234" />
        <rect width="10.5" height="8.5" fill="#3C3B6E" />
      </svg>
    );
  }

  // Costa Rica / CRC
  if (c === 'crc' || c.includes('kosta rika') || c.includes('costa rica')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="24" height="16" fill="#002B7F" />
        <rect y="2.6" width="24" height="10.8" fill="#FFFFFF" />
        <rect y="5.3" width="24" height="5.4" fill="#CE1126" />
      </svg>
    );
  }

  // Canada / CAN
  if (c === 'can' || c.includes('kanada') || c.includes('canada')) {
    return wrapFlag(
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
        aria-label={country}
      >
        <rect width="6" height="16" fill="#FF0000" />
        <rect x="6" width="12" height="16" fill="#FFFFFF" />
        <rect x="18" width="6" height="16" fill="#FF0000" />
        <polygon points="12,4 13.8,8 16,8 13,10 14,12.5 12,11 10,12.5 11,10 8,8 10.2,8" fill="#FF0000" />
      </svg>
    );
  }

  // Default European / International Flag
  return wrapFlag(
    <svg
      viewBox="0 0 24 16"
      className={`inline-block shrink-0 rounded-[2px] border border-white/25 shadow-xs ${className}`}
      aria-label={country}
    >
      <rect width="24" height="16" fill="#003399" />
      <circle
        cx="12"
        cy="8"
        r="4.8"
        fill="none"
        stroke="#FFCC00"
        strokeWidth="1.4"
        strokeDasharray="1.5 1.6"
      />
    </svg>
  );
}

// ==================== 2. OFFICIAL COMPETITION LOGOS (LOCAL OFFLINE SVG/PNG + FALLBACK) ====================
export const OFFICIAL_COMPETITION_LOGOS: Record<string, { src: string; label: string }> = {
  LA_LIGA: {
    src: '/logos/competitions/la_liga.svg',
    label: 'Logo Resmi La Liga',
  },
  PREMIER_LEAGUE: {
    src: '/logos/competitions/premier_league.svg',
    label: 'Logo Resmi Premier League',
  },
  SERIE_A: {
    src: '/logos/competitions/serie_a.svg',
    label: 'Logo Resmi Serie A',
  },
  BUNDESLIGA: {
    src: '/logos/competitions/bundesliga.svg',
    label: 'Logo Resmi Bundesliga',
  },
  EURO_ELITE: {
    src: '/logos/competitions/ligue_1.svg',
    label: 'Logo Resmi Ligue 1 Prancis',
  },
  LIGUE_1: {
    src: '/logos/competitions/ligue_1.svg',
    label: 'Logo Resmi Ligue 1 Prancis',
  },
  PRIMEIRA_LIGA: {
    src: '/logos/competitions/primeira_liga.svg',
    label: 'Logo Resmi Primeira Liga Portugal',
  },
  EREDIVISIE: {
    src: '/logos/competitions/eredivisie.svg',
    label: 'Logo Resmi Eredivisie Belanda',
  },
  SUPER_LIG: {
    src: '/logos/competitions/super_lig.svg',
    label: 'Logo Resmi Süper Lig Turki',
  },
  UEL: {
    src: '/logos/competitions/uel.png',
    label: 'Logo Resmi UEFA Europa League',
  },
  UCL: {
    src: '/logos/competitions/ucl.svg',
    label: 'Logo Resmi UEFA Champions League',
  },
  UCL_GROUP: {
    src: '/logos/competitions/ucl.svg',
    label: 'Logo Resmi UEFA Champions League',
  },
  UCL_R16: {
    src: '/logos/competitions/ucl.svg',
    label: 'Logo Resmi UEFA Champions League',
  },
  UCL_QF: {
    src: '/logos/competitions/ucl.svg',
    label: 'Logo Resmi UEFA Champions League',
  },
  UCL_SF: {
    src: '/logos/competitions/ucl.svg',
    label: 'Logo Resmi UEFA Champions League',
  },
  UCL_FINAL: {
    src: '/logos/competitions/ucl.svg',
    label: 'Logo Resmi UEFA Champions League',
  },
};

export function LeagueLogo({
  competitionId,
  size = 'md',
}: {
  competitionId: LeagueId | CompetitionId | 'UCL' | 'UEL' | 'LIGUE_1';
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const [imgFailed, setImgFailed] = React.useState(false);

  React.useEffect(() => {
    setImgFailed(false);
  }, [competitionId]);

  const sizeClasses = {
    xs: 'w-4 h-4',
    sm: 'w-6 h-6',
    md: 'w-8 h-8',
    lg: 'w-11 h-11',
  }[size];

  const compStr = String(competitionId);
  if (compStr === 'DOMESTIC_CUP') {
    return (
      <span
        data-testid="competition-logo-domestic_cup"
        className={`inline-flex items-center justify-center shrink-0 aspect-square select-none ${sizeClasses}`}
        title="Piala Domestik Resmi"
      >
        <svg viewBox="0 0 48 48" className="w-full h-full drop-shadow">
          <defs>
            <linearGradient id="cupGold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FDE047" />
              <stop offset="100%" stopColor="#D97706" />
            </linearGradient>
          </defs>
          <path
            d="M24 3 L42 10 L42 25 C42 35 34 42 24 45 C14 42 6 35 6 25 L6 10 Z"
            fill="#111827"
            stroke="url(#cupGold)"
            strokeWidth="2.4"
          />
          <path
            d="M17 14 H31 V20 C31 24.5 28 27.5 24 28.5 C20 27.5 17 24.5 17 20 Z"
            fill="url(#cupGold)"
          />
          <path d="M17 16 H13 C13 21 15 23 17 23" fill="none" stroke="#FACC15" strokeWidth="1.8" />
          <path d="M31 16 H35 C35 21 33 23 31 23" fill="none" stroke="#FACC15" strokeWidth="1.8" />
          <rect x="22" y="28" width="4" height="5" fill="#FACC15" />
          <rect x="18" y="33" width="12" height="3" rx="1" fill="#FDE047" />
        </svg>
      </span>
    );
  }

  if (compStr.startsWith('INTL_') || ['WORLD_CUP', 'AFF_CUP', 'COPA_AMERICA', 'EURO_CUP', 'ASIAN_CUP', 'AFCON'].includes(compStr)) {
    return (
      <span
        data-testid={`competition-logo-${compStr.toLowerCase()}`}
        className={`inline-flex items-center justify-center shrink-0 aspect-square select-none ${sizeClasses}`}
        title="Turnamen Resmi Tim Nasional"
      >
        <svg viewBox="0 0 48 48" className="w-full h-full drop-shadow">
          <defs>
            <linearGradient id="intlGold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FDE047" />
              <stop offset="100%" stopColor="#D97706" />
            </linearGradient>
          </defs>
          <circle cx="24" cy="24" r="21" fill="#0F172A" stroke="url(#intlGold)" strokeWidth="2.5" />
          <circle cx="24" cy="24" r="14" fill="none" stroke="#FBBF24" strokeWidth="1.5" />
          <ellipse cx="24" cy="24" rx="7" ry="14" fill="none" stroke="#FBBF24" strokeWidth="1.3" />
          <line x1="10" y1="24" x2="38" y2="24" stroke="#FBBF24" strokeWidth="1.3" />
          <line x1="12" y1="17" x2="36" y2="17" stroke="#FBBF24" strokeWidth="1" opacity="0.7" />
          <line x1="12" y1="31" x2="36" y2="31" stroke="#FBBF24" strokeWidth="1" opacity="0.7" />
        </svg>
      </span>
    );
  }

  const meta =
    OFFICIAL_COMPETITION_LOGOS[competitionId] ||
    OFFICIAL_COMPETITION_LOGOS.UCL;

  if (!imgFailed && meta) {
    return (
      <span
        data-testid={`competition-logo-${String(competitionId).toLowerCase()}`}
        className={`inline-flex items-center justify-center shrink-0 aspect-square select-none ${sizeClasses}`}
        title={meta.label}
      >
        <img
          src={meta.src}
          alt={meta.label}
          loading="eager"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]"
        />
      </span>
    );
  }

  // Neutral Competition Shield Fallback if local asset is unavailable
  return (
    <svg
      viewBox="0 0 48 48"
      className={`inline-block shrink-0 drop-shadow ${sizeClasses}`}
      aria-label={meta?.label || String(competitionId)}
    >
      <path
        d="M24 3 L42 10 L42 26 C42 36 34 43 24 45 C14 43 6 36 6 26 L6 10 Z"
        fill="#0F172A"
        stroke="#10B981"
        strokeWidth="2.5"
      />
      <text
        x="24"
        y="27"
        textAnchor="middle"
        fill="#F8FAFC"
        fontSize="9"
        fontWeight="800"
        fontFamily="JetBrains Mono, monospace"
      >
        {String(competitionId).slice(0, 3)}
      </text>
    </svg>
  );
}

// ==================== 3. OFFICIAL 80 CLUB LOGOS (LOCAL OFFLINE SVG/PNG + NEUTRAL FALLBACK) ====================
export const OFFICIAL_CLUB_LOGOS: Record<string, string> = {
  // 1. La Liga (10 Clubs)
  barcelona: '/logos/clubs/barcelona.svg',
  realmadrid: '/logos/clubs/realmadrid.svg',
  atletico: '/logos/clubs/atletico.svg',
  valencia: '/logos/clubs/valencia.svg',
  sevilla: '/logos/clubs/sevilla.png',
  villarreal: '/logos/clubs/villarreal.svg',
  athletic: '/logos/clubs/athletic.svg',
  realsociedad: '/logos/clubs/realsociedad.svg',
  malaga: '/logos/clubs/malaga.svg',
  celta: '/logos/clubs/celta.svg',

  // 2. Premier League (10 Clubs)
  chelsea: '/logos/clubs/chelsea.svg',
  mancity: '/logos/clubs/mancity.svg',
  arsenal: '/logos/clubs/arsenal.svg',
  manutd: '/logos/clubs/manutd.svg',
  liverpool: '/logos/clubs/liverpool.svg',
  tottenham: '/logos/clubs/tottenham.svg',
  everton: '/logos/clubs/everton.svg',
  southampton: '/logos/clubs/southampton.svg',
  swansea: '/logos/clubs/swansea.svg',
  newcastle: '/logos/clubs/newcastle.svg',

  // 3. Serie A (10 Clubs)
  juventus: '/logos/clubs/juventus.svg',
  roma: '/logos/clubs/roma.svg',
  milan: '/logos/clubs/milan.svg',
  inter: '/logos/clubs/inter.svg',
  napoli: '/logos/clubs/napoli.svg',
  lazio: '/logos/clubs/lazio.svg',
  fiorentina: '/logos/clubs/fiorentina.svg',
  sampdoria: '/logos/clubs/sampdoria.svg',
  torino: '/logos/clubs/torino.svg',
  udinese: '/logos/clubs/udinese.svg',

  // 4. Bundesliga (10 Clubs)
  bayern: '/logos/clubs/bayern.svg',
  dortmund: '/logos/clubs/dortmund.svg',
  wolfsburg: '/logos/clubs/wolfsburg.svg',
  leverkusen: '/logos/clubs/leverkusen.svg',
  schalke: '/logos/clubs/schalke.svg',
  gladbach: '/logos/clubs/gladbach.svg',
  hoffenheim: '/logos/clubs/hoffenheim.svg',
  augsburg: '/logos/clubs/augsburg.svg',
  bremen: '/logos/clubs/bremen.svg',
  frankfurt: '/logos/clubs/frankfurt.svg',

  // 5. Ligue 1 Prancis (10 Clubs)
  psg: '/logos/clubs/psg.svg',
  monaco: '/logos/clubs/monaco.svg',
  lyon: '/logos/clubs/lyon.svg',
  marseille: '/logos/clubs/marseille.svg',
  saintetienne: '/logos/clubs/saintetienne.svg',
  lille: '/logos/clubs/lille.svg',
  bordeaux: '/logos/clubs/bordeaux.svg',
  montpellier: '/logos/clubs/montpellier.svg',
  rennes: '/logos/clubs/rennes.svg',
  nice: '/logos/clubs/nice.svg',

  // 6. Primeira Liga Portugal (10 Clubs)
  porto: '/logos/clubs/porto.svg',
  benfica: '/logos/clubs/benfica.svg',
  sporting: '/logos/clubs/sporting.svg',
  braga: '/logos/clubs/braga.svg',
  vitoriasc: '/logos/clubs/vitoriasc.svg',
  rioave: '/logos/clubs/rioave.svg',
  maritimo: '/logos/clubs/maritimo.svg',
  belenenses: '/logos/clubs/belenenses.svg',
  boavista: '/logos/clubs/boavista.svg',
  estoril: '/logos/clubs/estoril.svg',

  // 7. Eredivisie Belanda (10 Clubs)
  ajax: '/logos/clubs/ajax.png',
  psv: '/logos/clubs/psv.svg',
  feyenoord: '/logos/clubs/feyenoord.svg',
  azalkmaar: '/logos/clubs/azalkmaar.svg',
  vitesse: '/logos/clubs/vitesse.svg',
  peczwolle: '/logos/clubs/peczwolle.svg',
  twente: '/logos/clubs/twente.svg',
  heerenveen: '/logos/clubs/heerenveen.svg',
  groningen: '/logos/clubs/groningen.svg',
  utrecht: '/logos/clubs/utrecht.svg',

  // 8. Süper Lig Turki (10 Clubs)
  galatasaray: '/logos/clubs/galatasaray.svg',
  fenerbahce: '/logos/clubs/fenerbahce.svg',
  besiktas: '/logos/clubs/besiktas.svg',
  trabzonspor: '/logos/clubs/trabzonspor.svg',
  basaksehir: '/logos/clubs/basaksehir.svg',
  bursaspor: '/logos/clubs/bursaspor.svg',
  konyaspor: '/logos/clubs/konyaspor.svg',
  genclerbirligi: '/logos/clubs/genclerbirligi.svg',
  gaziantep: '/logos/clubs/gaziantep.svg',
  kasimpasa: '/logos/clubs/kasimpasa.svg',
};

export function ClubBadge({
  club,
  size = 'md',
  className = '',
  interactive = true,
  onClick,
}: {
  club: Pick<
    Club,
    'id' | 'shortName' | 'primaryColor' | 'secondaryColor' | 'accentColor'
  > & { name?: string };
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  interactive?: boolean;
  onClick?: (e: React.MouseEvent) => void;
}) {
  const [imgFailed, setImgFailed] = React.useState(false);
  const sizeClasses = {
    xs: 'w-5 h-5',
    sm: 'w-7 h-7',
    md: 'w-9 h-9',
    lg: 'w-12 h-12',
    xl: 'w-16 h-16',
  }[size];

  const id = club.id.toLowerCase();
  const logoSrc = OFFICIAL_CLUB_LOGOS[id];

  React.useEffect(() => {
    setImgFailed(false);
  }, [id]);

  const interactiveCls = interactive
    ? 'cursor-pointer hover:scale-110 transition-transform'
    : '';
  const handleBadgeClick = interactive
    ? (e: React.MouseEvent) => {
        e.stopPropagation();
        if (onClick) {
          onClick(e);
        } else if (id.startsWith('nat-')) {
          emitEntityProfileInspect({
            type: 'COUNTRY',
            country: club.shortName || id.replace(/^nat-/, ''),
          });
        } else {
          emitEntityProfileInspect({ type: 'CLUB', clubId: club.id });
        }
      }
    : undefined;

  if (id.startsWith('nat-')) {
    return (
      <span
        data-testid={`club-badge-${id}`}
        onClick={handleBadgeClick}
        className={`inline-flex items-center justify-center shrink-0 aspect-square select-none rounded-full overflow-hidden border-2 border-amber-400/75 bg-[#08101E] shadow-md ${sizeClasses} ${interactiveCls} ${className}`}
        title={`Klik untuk lihat Profil ${club.name || club.shortName}`}
      >
        <CountryFlag
          country={club.shortName}
          interactive={false}
          className="w-full h-full !rounded-none !border-0 scale-110"
        />
      </span>
    );
  }

  if (logoSrc && !imgFailed) {
    return (
      <span
        data-testid={`club-badge-${id}`}
        onClick={handleBadgeClick}
        className={`inline-flex items-center justify-center shrink-0 aspect-square select-none ${sizeClasses} ${interactiveCls} ${className}`}
        title={`Klik untuk lihat Profil ${club.name || club.shortName}`}
      >
        <img
          src={logoSrc}
          alt={`Logo ${club.name || club.shortName}`}
          loading="eager"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain drop-shadow-[0_1px_2.5px_rgba(0,0,0,0.72)]"
        />
      </span>
    );
  }

  // Neutral Vector Shield Fallback if custom/unverified club logo is not available
  const p = club.primaryColor || '#10B981';
  const s = club.secondaryColor || '#1E293B';
  const a = club.accentColor || '#FACC15';

  return (
    <span
      data-testid={`club-badge-${id}`}
      onClick={handleBadgeClick}
      className={`inline-flex items-center justify-center shrink-0 aspect-square select-none ${sizeClasses} ${interactiveCls} ${className}`}
      title={`Klik untuk lihat Profil ${club.name || club.shortName}`}
    >
      <svg
        viewBox="0 0 64 64"
        className="w-full h-full drop-shadow"
        aria-label={`Logo ${club.shortName}`}
      >
        <path
          d="M32 4 L56 12 L56 32 C56 47 45 56 32 61 C19 56 8 47 8 32 L8 12 Z"
          fill={p}
          stroke={a}
          strokeWidth="3.5"
        />
        <path
          d="M32 9 L51 15 L51 31 C51 43 42 51 32 55 L32 9 Z"
          fill={s}
        />
        <rect
          x="10"
          y="25"
          width="44"
          height="15"
          rx="3.5"
          fill="#090D16"
          fillOpacity="0.88"
          stroke={a}
          strokeWidth="1.5"
        />
        <text
          x="32"
          y="35.5"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="11.5"
          fontWeight="900"
          fontFamily="sans-serif"
          letterSpacing="0.6"
        >
          {club.shortName}
        </text>
      </svg>
    </span>
  );
}

// ==================== 3B. 5-MATCH FORM INDICATOR BADGES (M / S / K) ====================
export function getClubFormList(
  clubId: string,
  fixtures: {
    played: boolean;
    homeClubId: string;
    awayClubId: string;
    homeGoals: number;
    awayGoals: number;
    calendarWeek: number;
  }[],
  reputation2015 = 85
): ('M' | 'S' | 'K')[] {
  const playedClubMatches = fixtures
    .filter(
      (f) =>
        f.played && (f.homeClubId === clubId || f.awayClubId === clubId)
    )
    .sort((a, b) => a.calendarWeek - b.calendarWeek);

  const realResults: ('M' | 'S' | 'K')[] = playedClubMatches.map((f) => {
    const isHome = f.homeClubId === clubId;
    const myGoals = isHome ? f.homeGoals : f.awayGoals;
    const oppGoals = isHome ? f.awayGoals : f.homeGoals;
    if (myGoals > oppGoals) return 'M';
    if (myGoals < oppGoals) return 'K';
    return 'S';
  });

  if (realResults.length >= 5) {
    return realResults.slice(-5);
  }

  // Deterministic pre-season 2014/15 form seed so all 5 slots are populated from Week 1
  const seedResults: ('M' | 'S' | 'K')[] = [];
  let hash = clubId
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), reputation2015);
  for (let i = 0; i < 5 - realResults.length; i++) {
    hash = (hash * 37 + 13) % 100;
    if (reputation2015 >= 88) {
      seedResults.push(hash < 68 ? 'M' : hash < 88 ? 'S' : 'K');
    } else if (reputation2015 >= 83) {
      seedResults.push(hash < 52 ? 'M' : hash < 78 ? 'S' : 'K');
    } else {
      seedResults.push(hash < 38 ? 'M' : hash < 68 ? 'S' : 'K');
    }
  }

  return [...seedResults, ...realResults].slice(-5);
}

export function ClubFormBadges({
  clubId,
  fixtures,
  reputation2015 = 85,
  size = 'sm',
}: {
  clubId: string;
  fixtures: {
    played: boolean;
    homeClubId: string;
    awayClubId: string;
    homeGoals: number;
    awayGoals: number;
    calendarWeek: number;
  }[];
  reputation2015?: number;
  size?: 'xs' | 'sm';
}) {
  const form = getClubFormList(clubId, fixtures, reputation2015);
  const boxCls =
    size === 'xs'
      ? 'w-3.5 h-3.5 text-[8px]'
      : 'w-4 h-4 text-[9px]';

  return (
    <div
      className="inline-flex items-center gap-0.5 font-mono font-bold select-none"
      title={`Form 5 Laga Terakhir: ${form.join('-')}`}
    >
      {form.map((res, idx) => {
        const colorCls =
          res === 'M'
            ? 'bg-emerald-500 text-slate-950'
            : res === 'S'
            ? 'bg-amber-400 text-slate-950'
            : 'bg-rose-500 text-white';
        return (
          <span
            key={idx}
            className={`${boxCls} ${colorCls} rounded-[3px] inline-flex items-center justify-center leading-none shadow-xs`}
          >
            {res}
          </span>
        );
      })}
    </div>
  );
}

// ==================== 4. GAMELOFT REAL FOOTBALL 2016 8-AXIS RADAR GRAPH (SINGLE & HEAD-TO-HEAD) ====================
export function RF16RadarChart({
  player,
  comparePlayer,
  size = 210,
}: {
  player: Player;
  comparePlayer?: Player | null;
  size?: number;
}) {
  const cx = size / 2;
  const cy = size / 2;
  const maxR = size * 0.34;

  const axes = [
    {
      key: 'PAC',
      val: player.abilities.pace,
      compVal: comparePlayer?.abilities.pace,
    },
    {
      key: 'SHO',
      val: player.abilities.shooting,
      compVal: comparePlayer?.abilities.shooting,
    },
    {
      key: 'PAS',
      val: player.abilities.passing,
      compVal: comparePlayer?.abilities.passing,
    },
    {
      key: 'DRI',
      val: player.abilities.dribbling,
      compVal: comparePlayer?.abilities.dribbling,
    },
    {
      key: 'VIS',
      val: player.abilities.vision,
      compVal: comparePlayer?.abilities.vision,
    },
    {
      key: 'STA',
      val: player.abilities.stamina,
      compVal: comparePlayer?.abilities.stamina,
    },
    {
      key: 'PHY',
      val: player.abilities.physical,
      compVal: comparePlayer?.abilities.physical,
    },
    {
      key: 'DEF',
      val: player.abilities.defending,
      compVal: comparePlayer?.abilities.defending,
    },
  ];

  const getPoint = (idx: number, radiusRatio: number) => {
    const angle = (Math.PI * 2 * idx) / axes.length - Math.PI / 2;
    return {
      x: cx + Math.cos(angle) * maxR * radiusRatio,
      y: cy + Math.sin(angle) * maxR * radiusRatio,
    };
  };

  const rings = [0.25, 0.5, 0.75, 1.0];
  const playerPolygonPoints = axes
    .map((ax, i) => {
      const ratio = Math.max(0.18, Math.min(1, ax.val / 99));
      const pt = getPoint(i, ratio);
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    })
    .join(' ');

  const comparePolygonPoints = comparePlayer
    ? axes
        .map((ax, i) => {
          const ratio = Math.max(0.18, Math.min(1, (ax.compVal ?? 70) / 99));
          const pt = getPoint(i, ratio);
          return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
        })
        .join(' ')
    : '';

  const isGold = player.overall2015 >= 88;
  const strokeColor = isGold ? '#FACC15' : '#10B981';
  const fillColor = isGold
    ? 'rgba(250, 204, 21, 0.28)'
    : 'rgba(16, 185, 129, 0.28)';

  const compStroke = '#38BDF8';
  const compFill = 'rgba(56, 189, 248, 0.26)';

  return (
    <div
      data-testid="rf16-radar-chart"
      className="relative flex flex-col items-center justify-center bg-[#08101E] border border-white/[0.08] rounded-xl p-3"
    >
      <div className="w-full flex items-center justify-between px-1 pb-2 mb-1 border-b border-white/[0.06] gap-2">
        <span className="text-xs font-semibold text-slate-300 truncate">
          {comparePlayer ? 'Radar Perbandingan' : 'Profil Atribut Pemain'}
        </span>
        {comparePlayer ? (
          <div className="flex items-center gap-2 text-[11px] font-mono font-semibold shrink-0 tabular-nums">
            <span className="text-amber-300">
              {getDisplayShortName(player.name)} ({player.overall2015})
            </span>
            <span className="text-slate-600">/</span>
            <span className="text-sky-300">
              {getDisplayShortName(comparePlayer.name)} ({comparePlayer.overall2015})
            </span>
          </div>
        ) : (
          <span className="text-xs font-mono text-emerald-400 font-bold tabular-nums">
            OVR {player.overall2015}
          </span>
        )}
      </div>

      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="overflow-visible select-none max-w-full h-auto"
      >
        {/* Concentric octagonal web rings */}
        {rings.map((r) => {
          const pts = axes
            .map((_, i) => {
              const p = getPoint(i, r);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <polygon
              key={r}
              points={pts}
              fill="none"
              stroke={r === 1 ? '#334155' : '#1E293B'}
              strokeWidth={r === 1 ? '1.5' : '1'}
              strokeDasharray={r === 0.75 ? '2 2' : undefined}
            />
          );
        })}

        {/* Axis spokes */}
        {axes.map((_, i) => {
          const outer = getPoint(i, 1);
          return (
            <line
              key={i}
              x1={cx}
              y1={cy}
              x2={outer.x}
              y2={outer.y}
              stroke="#1E293B"
              strokeWidth="1"
            />
          );
        })}

        {/* Compare Player Polygon (Drawn underneath with cyan stroke) */}
        {comparePlayer && (
          <polygon
            points={comparePolygonPoints}
            fill={compFill}
            stroke={compStroke}
            strokeWidth="2"
          />
        )}

        {/* Primary Player Ability Polygon */}
        <polygon
          points={playerPolygonPoints}
          fill={fillColor}
          stroke={strokeColor}
          strokeWidth="2.2"
        />

        {/* Vertex Dots & Labels */}
        {axes.map((ax, i) => {
          const ratio = Math.max(0.18, Math.min(1, ax.val / 99));
          const dot = getPoint(i, ratio);
          const compDot =
            comparePlayer && typeof ax.compVal === 'number'
              ? getPoint(i, Math.max(0.18, Math.min(1, ax.compVal / 99)))
              : null;
          const lbl = getPoint(i, 1.28);
          const valColor =
            ax.val >= 90
              ? '#FACC15'
              : ax.val >= 82
              ? '#34D399'
              : ax.val >= 74
              ? '#38BDF8'
              : '#94A3B8';

          return (
            <g key={ax.key}>
              {compDot && (
                <circle
                  cx={compDot.x}
                  cy={compDot.y}
                  r="3"
                  fill={compStroke}
                  stroke="#090D16"
                  strokeWidth="1.2"
                />
              )}
              <circle
                cx={dot.x}
                cy={dot.y}
                r="3.2"
                fill={strokeColor}
                stroke="#090D16"
                strokeWidth="1.2"
              />
              <text
                x={lbl.x}
                y={lbl.y - 3}
                textAnchor="middle"
                fill="#94A3B8"
                fontSize="8.5"
                fontWeight="700"
                fontFamily="monospace"
              >
                {ax.key}
              </text>
              <text
                x={lbl.x}
                y={lbl.y + 7}
                textAnchor="middle"
                fill={valColor}
                fontSize="9"
                fontWeight="900"
                fontFamily="monospace"
              >
                {comparePlayer && typeof ax.compVal === 'number'
                  ? `${ax.val}/${ax.compVal}`
                  : ax.val}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// ==================== 5. PRO FOOTBALL MANAGER PLAYER CARD ====================
export function getRF16Stars(ovr: number): number {
  if (ovr >= 89) return 5;
  if (ovr >= 83) return 4;
  if (ovr >= 76) return 3;
  return 2;
}

export function RF16PlayerCard({
  player,
  club,
  compact = false,
  selected = false,
  effectiveOvr,
  roleLabel,
  onClick,
}: {
  player: Player;
  club: Club;
  compact?: boolean;
  selected?: boolean;
  effectiveOvr?: number;
  roleLabel?: string;
  onClick?: () => void;
}) {
  const displayOvr = effectiveOvr ?? player.overall2015;
  const isLegendGold = player.overall2015 >= 88;
  const isEliteCyan = player.overall2015 >= 82 && player.overall2015 < 88;

  const borderStyle = selected
    ? 'border-emerald-400 ring-2 ring-emerald-400/35 bg-[#0D1A30]'
    : isLegendGold
    ? 'border-amber-400/40 bg-[#0A1324] hover:border-amber-400/70'
    : isEliteCyan
    ? 'border-sky-400/35 bg-[#0A1324] hover:border-sky-400/65'
    : 'border-white/10 bg-[#0A1324] hover:border-white/25';

  const headerBg = isLegendGold
    ? 'linear-gradient(135deg, rgba(120,53,15,0.45) 0%, rgba(15,23,42,0.95) 100%)'
    : isEliteCyan
    ? 'linear-gradient(135deg, rgba(3,105,161,0.38) 0%, rgba(15,23,42,0.95) 100%)'
    : 'linear-gradient(135deg, rgba(6,78,59,0.38) 0%, rgba(15,23,42,0.95) 100%)';

  const ovrColor = isLegendGold
    ? 'text-amber-300'
    : isEliteCyan
    ? 'text-sky-300'
    : 'text-emerald-300';

  if (compact) {
    return (
      <div
        onClick={onClick}
        data-testid={`rf16-card-${player.id}`}
        className={`relative rounded-xl border ${borderStyle} overflow-hidden transition-all duration-150 ${
          onClick ? 'cursor-pointer hover:-translate-y-0.5 active:scale-[0.99]' : ''
        }`}
      >
        {/* Top Player Header */}
        <div
          className="px-3 py-2.5 flex items-center justify-between gap-2 border-b border-white/[0.07]"
          style={{ background: headerBg }}
        >
          {/* Left: OVR + Position */}
          <div className="flex flex-col items-start leading-none">
            <div className={`font-display text-2xl font-bold ${ovrColor} tabular-nums`}>
              {displayOvr}
            </div>
            <span className="mt-1 text-[10px] font-mono font-bold text-slate-300 tracking-wider">
              {roleLabel || player.position}
            </span>
          </div>

          {/* Center: Low-Res Footballer Portrait Photo */}
          <PlayerPortrait
            player={player}
            club={club}
            size="md"
            rounded="xl"
            showNumberBadge
          />

          {/* Right: Club Crest & Country Flag */}
          <div className="flex flex-col items-end gap-1.5">
            <ClubBadge club={club} size="xs" />
            <CountryFlag country={player.nationality} className="w-4 h-3" />
          </div>
        </div>

        {/* Name & Condition Row */}
        <div className="px-3 py-1.5 bg-[#070E1B] flex items-center justify-between gap-2 border-b border-white/[0.06]">
          <div className="font-semibold text-xs text-white truncate">
            {getDisplayShortName(player.name)}
          </div>
          {(player.suspendedMatches ?? 0) > 0 ? (
            <span className="px-1.5 py-0.2 rounded bg-rose-500/20 border border-rose-400/40 text-[9px] font-mono font-bold text-rose-300 shrink-0">
              🟥 SKORS
            </span>
          ) : (
            <span className="text-[10px] font-mono text-slate-400 tabular-nums shrink-0">
              #{player.number}
            </span>
          )}
        </div>

        {/* Clean 6-Attribute Tabular Grid */}
        <div className="px-2.5 py-2 bg-[#08101E] grid grid-cols-3 gap-x-2.5 gap-y-1 font-mono text-[10px] tabular-nums">
          <div className="flex items-center justify-between">
            <span className="text-slate-500">PAC</span>
            <span className="font-bold text-slate-200">{player.abilities.pace}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">SHO</span>
            <span className="font-bold text-amber-300">{player.abilities.shooting}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">PAS</span>
            <span className="font-bold text-sky-300">{player.abilities.passing}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">DRI</span>
            <span className="font-bold text-emerald-300">{player.abilities.dribbling}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">DEF</span>
            <span className="font-bold text-slate-200">{player.abilities.defending}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">PHY</span>
            <span className="font-bold text-slate-200">{player.abilities.physical}</span>
          </div>
        </div>
      </div>
    );
  }

  // FULL SHOWCASE PLAYER CARD (Used in Inspector / Squad Detail)
  return (
    <div
      data-testid="rf16-showcase-card"
      className={`rounded-2xl border ${borderStyle} bg-[#08101E] overflow-hidden shadow-xl`}
    >
      {/* Top Banner */}
      <div
        className="p-4 relative border-b border-white/[0.08]"
        style={{ background: headerBg }}
      >
        <div className="flex items-center justify-between gap-3">
          {/* Left OVR + Position */}
          <div className="flex flex-col items-center bg-slate-950/70 border border-white/10 rounded-xl px-3 py-2">
            <span className="text-[9px] font-mono text-slate-400 tracking-wider">
              RATING
            </span>
            <span className={`font-display text-3xl font-bold leading-none mt-0.5 ${ovrColor} tabular-nums`}>
              {displayOvr}
            </span>
            <span className="mt-1 text-[11px] font-mono font-bold text-emerald-400">
              {player.position}
            </span>
          </div>

          {/* Center Player Portrait Photo & Identity */}
          <div className="flex-1 flex flex-col items-center text-center min-w-0">
            <PlayerPortrait
              player={player}
              club={club}
              size="lg"
              rounded="xl"
              showNumberBadge
            />
            <h3 className="font-display text-xl font-bold text-white leading-tight truncate max-w-full mt-1.5">
              {player.name}
            </h3>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-300 mt-0.5">
              <CountryFlag country={player.nationality} className="w-3.5 h-2.5" />
              <span>{player.nationality}</span>
              <span className="text-slate-600">·</span>
              <span>{player.age} Thn</span>
              <span className="text-slate-600">·</span>
              <span className="text-emerald-400 font-mono">Fit {player.condition}%</span>
            </div>
          </div>

          {/* Right Club Crest & League Badge */}
          <div className="flex flex-col items-center gap-1.5 bg-slate-950/60 border border-white/10 rounded-xl p-2">
            <ClubBadge club={club} size="md" />
            <LeagueLogo
              competitionId={
                club.id.startsWith('nat-') ? 'INTL_GROUP' : club.leagueId
              }
              size="xs"
            />
          </div>
        </div>
      </div>

      {/* Clean Attribute Progress Bars */}
      <div className="p-3.5 space-y-2 bg-[#08101E]">
        {[
          { label: 'Dribbling & Kontrol (DRI)', val: player.abilities.dribbling },
          { label: 'Passing & Umpan (PAS)', val: player.abilities.passing },
          { label: 'Shooting & Finishing (SHO)', val: player.abilities.shooting },
          { label: 'Pace & Kecepatan (PAC)', val: player.abilities.pace },
          { label: 'Vision & Playmaking (VIS)', val: player.abilities.vision },
          { label: 'Defending & Tekel (DEF)', val: player.abilities.defending },
          { label: 'Physical & Duel (PHY)', val: player.abilities.physical },
          { label: 'Stamina (STA)', val: player.abilities.stamina },
          {
            label: 'Eksekusi Penalti (PEN)',
            val: player.abilities.penalty_taking ?? player.abilities.shooting,
          },
        ].map((attr) => {
          const barColor =
            attr.val >= 90
              ? 'bg-amber-400'
              : attr.val >= 82
              ? 'bg-emerald-400'
              : attr.val >= 72
              ? 'bg-sky-400'
              : 'bg-slate-500';

          return (
            <div key={attr.label} className="text-[11px] tabular-nums">
              <div className="flex justify-between mb-1">
                <span className="text-slate-300 font-medium">{attr.label}</span>
                <span
                  className={`font-mono font-bold ${
                    attr.val >= 90
                      ? 'text-amber-300'
                      : attr.val >= 82
                      ? 'text-emerald-400'
                      : 'text-slate-200'
                  }`}
                >
                  {attr.val}
                </span>
              </div>
              <div className="w-full h-1.5 bg-slate-950 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${barColor}`}
                  style={{ width: `${attr.val}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ==================== 6. GLOBAL CLUB & NATIONAL TEAM (TIMNAS) PROFILE MODAL ====================
const COUNTRY_ALIASES: Record<string, string[]> = {
  esp: ['esp', 'spanyol', 'spain'],
  eng: ['eng', 'inggris', 'england'],
  ger: ['ger', 'jerman', 'germany'],
  ita: ['ita', 'italia', 'italy'],
  fra: ['fra', 'prancis', 'france'],
  por: ['por', 'portugal'],
  ned: ['ned', 'belanda', 'netherlands'],
  tur: ['tur', 'turki', 'turkey'],
  arg: ['arg', 'argentina'],
  bra: ['bra', 'brasil', 'brazil'],
  bel: ['bel', 'belgia', 'belgium'],
  uru: ['uru', 'uruguay'],
  cro: ['cro', 'kroasia', 'croatia'],
  col: ['col', 'kolombia', 'colombia'],
  chi: ['chi', 'chile', 'cile'],
  wal: ['wal', 'wales'],
  pol: ['pol', 'polandia', 'poland'],
  swe: ['swe', 'swedia', 'sweden'],
  sui: ['sui', 'swiss', 'switzerland'],
  idn: ['idn', 'ina', 'indonesia'],
  tha: ['tha', 'thailand'],
  vie: ['vie', 'vietnam'],
  mas: ['mas', 'malaysia'],
  jpn: ['jpn', 'jepang', 'japan'],
  kor: ['kor', 'korea', 'korea selatan'],
  mex: ['mex', 'meksiko', 'mexico'],
  usa: ['usa', 'amerika', 'united states'],
};

function resolveNationalTeamForCountry(
  rawCountry: string,
  worldCup: WorldCupState | undefined,
  clubs: Club[]
): NationalTeam | null {
  const q = rawCountry.trim().toLowerCase().replace(/^nat-/, '');
  if (!q) return worldCup?.teams?.[0] || null;
  const aliasGroup = Object.entries(COUNTRY_ALIASES).find(
    ([key, list]) =>
      key === q || list.some((item) => q.includes(item) || item.includes(q))
  );
  const canonicalId = aliasGroup ? aliasGroup[0] : q;
  const searchTerms = aliasGroup ? aliasGroup[1] : [q];

  if (worldCup?.teams?.length) {
    const matchedWc = worldCup.teams.find((t) => {
      const tid = (t.id || '').toLowerCase();
      const tcode = (t.code || '').toLowerCase();
      const tname = (t.name || '').toLowerCase();
      return (
        tid === canonicalId ||
        tcode === canonicalId ||
        searchTerms.some(
          (term) =>
            tid === term ||
            tcode === term ||
            tname.includes(term) ||
            (tcode && term.includes(tcode))
        )
      );
    });
    if (matchedWc) return matchedWc;
  }

  const defMatch = ALL_NATIONAL_TEAM_DEFINITIONS.find((d) => {
    const did = d.id.toLowerCase();
    const dcode = d.code.toLowerCase();
    const dname = d.name.toLowerCase();
    return (
      did === canonicalId ||
      dcode === canonicalId ||
      searchTerms.some(
        (term) =>
          did === term ||
          dcode === term ||
          dname.includes(term) ||
          term.includes(dcode)
      )
    );
  });

  if (defMatch) {
    const squadData = buildNationalTeamSquad(defMatch, clubs);
    return {
      id: defMatch.id,
      code: defMatch.code,
      name: defMatch.name,
      confederation: defMatch.confederation,
      isAff: defMatch.isAff,
      primaryColor: defMatch.primaryColor,
      secondaryColor: defMatch.secondaryColor,
      accentColor: defMatch.accentColor,
      worldTitles: defMatch.worldTitles,
      overall: defMatch.baseOvr,
      managerName: defMatch.managerName,
      stadium: defMatch.stadium,
      tactics: squadData.tactics,
      lineup: squadData.lineup,
      players: squadData.players,
      starPlayers: squadData.starPlayers,
    };
  }

  const matchingClubPlayers = clubs
    .flatMap((c) => c.players)
    .filter((p) => {
      const nat = (p.nationality || '').toLowerCase();
      return searchTerms.some((term) => nat === term || nat.includes(term));
    })
    .sort((a, b) => b.overall2015 - a.overall2015);

  if (matchingClubPlayers.length > 0) {
    const squadPlayers = matchingClubPlayers.slice(0, 16).map((p, idx) => ({
      ...p,
      id: `nat-synth-${canonicalId}-${idx}`,
      isStarter: idx < 11,
    }));
    const avgOvr = Math.round(
      squadPlayers.reduce((sum, p) => sum + p.overall2015, 0) /
        squadPlayers.length
    );
    return {
      id: canonicalId.slice(0, 3),
      code: canonicalId.slice(0, 3).toUpperCase(),
      name: rawCountry,
      confederation: 'UEFA',
      primaryColor: '#10B981',
      secondaryColor: '#0F172A',
      accentColor: '#FACC15',
      managerName: 'Pelatih Kepala Nasional',
      stadium: `Stadion Nasional ${rawCountry}`,
      worldTitles: 0,
      overall: avgOvr,
      tactics: {
        formation: '4-3-3',
        mentality: 'BALANCED',
        passingStyle: 'MIXED',
        pressing: 'MID_BLOCK',
        tempo: 'STANDARD',
        width: 'BALANCED',
        defensiveLine: 'STANDARD',
        captainId: squadPlayers[0]?.id || '',
        playmakerId: squadPlayers[0]?.id || '',
        freeKickTakerId: squadPlayers[0]?.id || '',
      },
      lineup: {},
      players: squadPlayers,
      starPlayers: [],
    };
  }

  return worldCup?.teams?.[0] || null;
}

export function GlobalTeamProfileModal({
  clubs,
  worldCup,
  fixtures,
}: {
  clubs: Club[];
  worldCup?: WorldCupState;
  fixtures: Fixture[];
}) {
  const [inspectTarget, setInspectTarget] =
    React.useState<EntityInspectTarget | null>(null);
  const [selectedPlayerId, setSelectedPlayerId] = React.useState<string | null>(
    null
  );

  React.useEffect(() => {
    return onEntityProfileInspect((target) => {
      setInspectTarget(target);
      setSelectedPlayerId(null);
    });
  }, []);

  if (!inspectTarget) return null;

  const isClubMode = inspectTarget.type === 'CLUB';
  const matchedClub = isClubMode
    ? clubs.find(
        (c) =>
          c.id.toLowerCase() === inspectTarget.clubId.toLowerCase() ||
          c.shortName.toLowerCase() === inspectTarget.clubId.toLowerCase()
      ) || null
    : null;

  const matchedNatTeam = !isClubMode
    ? resolveNationalTeamForCountry(inspectTarget.country, worldCup, clubs)
    : inspectTarget.type === 'CLUB' &&
      inspectTarget.clubId.toLowerCase().startsWith('nat-')
    ? resolveNationalTeamForCountry(
        inspectTarget.clubId.replace(/^nat-/i, ''),
        worldCup,
        clubs
      )
    : null;

  const activeClubObj: Club | null = matchedClub
    ? matchedClub
    : matchedNatTeam
    ? nationalTeamToClub(matchedNatTeam)
    : null;

  if (!activeClubObj) return null;

  const strength = calculateTeamStrength(activeClubObj);
  const inspectedPlayer =
    activeClubObj.players.find((p) => p.id === selectedPlayerId) || null;
  const leagueInfo = !matchedNatTeam
    ? LEAGUE_META[activeClubObj.leagueId]
    : null;

  return (
    <div
      data-testid="global-team-profile-modal"
      className="fixed inset-0 z-[120] bg-black/82 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-5"
      onClick={() => {
        setInspectTarget(null);
        setSelectedPlayerId(null);
      }}
    >
      <div
        className="w-full max-w-3xl max-h-[90dvh] bg-[#08101E] border border-emerald-400/40 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Banner Header */}
        <div
          className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 shrink-0"
          style={{
            background: `linear-gradient(135deg, ${activeClubObj.primaryColor}33 0%, #0A1426 65%, #070E1B 100%)`,
          }}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            {matchedNatTeam ? (
              <div className="w-14 h-10 rounded-lg overflow-hidden border-2 border-amber-400/75 shadow-lg shrink-0 flex items-center justify-center bg-slate-950">
                <CountryFlag
                  country={matchedNatTeam.code}
                  interactive={false}
                  className="w-full h-full !rounded-none !border-0"
                />
              </div>
            ) : (
              <ClubBadge club={activeClubObj} size="lg" interactive={false} />
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-[10px] font-mono font-bold text-emerald-300 uppercase tracking-wider">
                  {matchedNatTeam
                    ? `PROFIL TIMNAS · ${matchedNatTeam.confederation}`
                    : `PROFIL KLUB RESMI · ${activeClubObj.shortName}`}
                </span>
                {matchedNatTeam && matchedNatTeam.worldTitles > 0 && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-[10px] font-mono font-bold text-amber-300">
                    🏆 {matchedNatTeam.worldTitles}x Juara Dunia
                  </span>
                )}
                {!matchedNatTeam && activeClubObj.inChampionsLeague && (
                  <span className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-[10px] font-mono font-bold text-sky-300">
                    ★ Kontestan UCL Grup {activeClubObj.uclGroup}
                  </span>
                )}
              </div>

              <h3
                data-testid="global-team-profile-title"
                className="font-display text-xl sm:text-2xl font-bold text-white leading-tight truncate mt-0.5"
              >
                {matchedNatTeam ? `Timnas ${matchedNatTeam.name}` : activeClubObj.name}
              </h3>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 mt-0.5">
                {!matchedNatTeam && (
                  <button
                    type="button"
                    data-testid="team-profile-switch-to-country-btn"
                    onClick={() => {
                      setSelectedPlayerId(null);
                      setInspectTarget({
                        type: 'COUNTRY',
                        country: activeClubObj.country,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white/[0.06] hover:bg-emerald-500/20 border border-white/15 hover:border-emerald-400/50 text-[11px] font-mono text-emerald-300 cursor-pointer transition-colors"
                    title={`Klik untuk lihat Profil Timnas ${activeClubObj.country}`}
                  >
                    <CountryFlag
                      country={activeClubObj.country}
                      interactive={false}
                      className="w-4 h-2.5"
                    />
                    <span>Negara: {activeClubObj.country} (Lihat Timnas ▸)</span>
                  </button>
                )}
                {leagueInfo && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-300">
                    <LeagueLogo
                      competitionId={activeClubObj.leagueId}
                      size="xs"
                    />
                    <span>{leagueInfo.name}</span>
                  </span>
                )}
                <span className="text-[11px] text-slate-400">
                  🏟️ {activeClubObj.stadium}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            data-testid="close-global-team-profile-modal"
            onClick={() => {
              setInspectTarget(null);
              setSelectedPlayerId(null);
            }}
            className="w-8 h-8 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] border border-white/15 text-slate-200 hover:text-white font-bold text-xs cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>

        {/* Summary Dossier Strip */}
        <div className="px-4 py-2.5 bg-[#060C18] border-b border-white/[0.07] grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs font-mono shrink-0">
          <div className="p-2 rounded-xl bg-[#0A1324] border border-white/[0.06]">
            <div className="text-[9px] text-slate-400 uppercase">
              OVERALL &amp; LINI
            </div>
            <div className="text-sm font-bold text-amber-300 mt-0.5">
              OVR {strength.overall}{' '}
              <span className="text-[10px] text-slate-400 font-normal">
                ({strength.attack}/{strength.midfield}/{strength.defense})
              </span>
            </div>
          </div>

          <div className="p-2 rounded-xl bg-[#0A1324] border border-white/[0.06]">
            <div className="text-[9px] text-slate-400 uppercase">
              MANAJER / PELATIH
            </div>
            <div className="text-xs font-bold text-white truncate mt-0.5">
              {activeClubObj.manager2015}
            </div>
          </div>

          <div className="p-2 rounded-xl bg-[#0A1324] border border-white/[0.06]">
            <div className="text-[9px] text-slate-400 uppercase">
              TAKTIK &amp; FORMASI
            </div>
            <div className="text-xs font-bold text-emerald-300 truncate mt-0.5">
              {activeClubObj.tactics.formation} ·{' '}
              {activeClubObj.tactics.passingStyle === 'TIKI_TAKA_SHORT'
                ? 'Tiki-Taka'
                : activeClubObj.tactics.passingStyle === 'DIRECT_COUNTER'
                ? 'Counter'
                : 'Seimbang'}
            </div>
          </div>

          <div className="p-2 rounded-xl bg-[#0A1324] border border-white/[0.06]">
            <div className="text-[9px] text-slate-400 uppercase">
              {matchedNatTeam ? 'KONFEDERASI' : 'ANGGARAN TRANSFER'}
            </div>
            <div className="text-xs font-bold text-sky-300 truncate mt-0.5">
              {matchedNatTeam
                ? `${matchedNatTeam.confederation} · Kode ${matchedNatTeam.code}`
                : `€${Math.round(activeClubObj.budgetMillion)}M`}
            </div>
          </div>

          <div className="p-2 rounded-xl bg-[#0A1324] border border-white/[0.06] col-span-2 sm:col-span-1 flex flex-col justify-between">
            <div className="text-[9px] text-slate-400 uppercase">
              FORM 5 LAGA
            </div>
            <div className="mt-0.5">
              <ClubFormBadges
                clubId={activeClubObj.id}
                fixtures={fixtures}
                reputation2015={activeClubObj.reputation2015}
                size="xs"
              />
            </div>
          </div>
        </div>

        {/* Body Content: Either Inspected Player Detail or Full 16-Player Squad List */}
        <div className="p-3.5 sm:p-4 overflow-y-auto space-y-3">
          {inspectedPlayer ? (
            <div className="space-y-3" data-testid="team-profile-player-detail">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  data-testid="team-profile-back-to-squad-btn"
                  onClick={() => setSelectedPlayerId(null)}
                  className="px-3 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-xs font-mono font-bold text-emerald-300 cursor-pointer"
                >
                  ← Kembali ke Daftar Skuad ({activeClubObj.players.length}{' '}
                  Pemain)
                </button>
                <span className="text-[11px] font-mono text-slate-400">
                  Klik bendera kebangsaan pemain untuk beralih ke Timnas
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
                <div className="md:col-span-7">
                  <RF16PlayerCard
                    player={inspectedPlayer}
                    club={activeClubObj}
                    compact={false}
                  />
                </div>
                <div className="md:col-span-5">
                  <RF16RadarChart player={inspectedPlayer} size={220} />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-mono text-slate-400 px-1">
                <span>
                  DAFTAR SKUAD RESMI ({activeClubObj.players.length} PEMAIN) —
                  KLIK PEMAIN UNTUK DETAIL PROFIL &amp; FOTO ASLI
                </span>
                <span className="text-emerald-400 font-bold">
                  {activeClubObj.players.filter((p) => p.isStarter).length} INTI ·{' '}
                  {activeClubObj.players.filter((p) => !p.isStarter).length}{' '}
                  CADANGAN
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {activeClubObj.players.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    data-testid={`team-profile-player-row-${p.id}`}
                    onClick={() => setSelectedPlayerId(p.id)}
                    className="p-2.5 rounded-xl bg-[#0A1324] hover:bg-emerald-500/10 border border-white/[0.08] hover:border-emerald-400/50 flex items-center justify-between gap-2.5 text-left transition-all cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PlayerPortrait
                        player={p}
                        club={activeClubObj}
                        size="sm"
                        rounded="lg"
                        showNumberBadge
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-xs text-white truncate">
                            {p.name}
                          </span>
                          {p.isStarter && (
                            <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 font-mono text-[9px] font-bold shrink-0">
                              XI
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-mono mt-0.5">
                          <span className="text-emerald-400 font-bold">
                            {p.position}
                          </span>
                          <span>·</span>
                          <CountryFlag
                            country={p.nationality}
                            className="w-3.5 h-2.5"
                          />
                          <span>{p.nationality}</span>
                          <span>·</span>
                          <span>{p.age} thn</span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right font-mono shrink-0">
                      <div className="text-sm font-bold text-amber-300 tabular-nums">
                        {p.overall2015}
                      </div>
                      <div className="text-[9px] text-slate-400">
                        PEN {p.abilities.penalty_taking ?? p.abilities.shooting}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

