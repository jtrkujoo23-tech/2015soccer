import { useMemo, useState } from 'react';
import { soundEngine } from '../game/audio';
import {
  cupMatchToFixture,
  DomesticCupCompetition,
  DomesticCupMatch,
  DomesticSuperCupTie,
  findUserActiveDomesticCupMatch,
  getDomesticCupRoundLabel,
  getDomesticCupRoundWeekMilestone,
  isDomesticCupRoundPlayableAtWeek,
} from '../game/domesticCups';
import { Club } from '../game/types';
import { ClubBadge, CountryFlag, LeagueLogo } from './EmblemsAndCards';
import { MatchReplayModal } from './MatchReplayModal';

interface DomesticCupViewProps {
  cups: DomesticCupCompetition[];
  clubs: Club[];
  userClubId: string;
  currentSeasonWeek: number;
  enableOptional3D?: boolean;
}

export function DomesticCupView({
  cups,
  clubs,
  userClubId,
  currentSeasonWeek,
  enableOptional3D = false,
}: DomesticCupViewProps) {
  const userClub = useMemo(
    () => clubs.find((c) => c.id === userClubId) || clubs[0],
    [clubs, userClubId]
  );

  const defaultCup = useMemo(
    () => cups.find((c) => c.leagueId === userClub.leagueId) || cups[0],
    [cups, userClub.leagueId]
  );

  const [selectedCupId, setSelectedCupId] = useState<string>(defaultCup.cupId);
  const [replayCupMatch, setReplayCupMatch] = useState<DomesticCupMatch | null>(
    null
  );

  const activeCup = useMemo(
    () => cups.find((c) => c.cupId === selectedCupId) || defaultCup,
    [cups, selectedCupId, defaultCup]
  );

  const uefaSuperCupTie = useMemo(
    () => cups.find((c) => c.uefaSuperCup)?.uefaSuperCup || null,
    [cups]
  );

  const clubMap = useMemo(() => new Map(clubs.map((c) => [c.id, c])), [clubs]);

  const userActiveTie = useMemo(
    () => findUserActiveDomesticCupMatch(cups, userClubId),
    [cups, userClubId]
  );

  const championClub = activeCup.championClubId
    ? clubMap.get(activeCup.championClubId)
    : null;

  const rounds: {
    id: Exclude<DomesticCupCompetition['currentRound'], 'COMPLETED'>;
    title: string;
  }[] = [
    { id: 'PLAY_IN', title: 'Babak Penyisihan' },
    { id: 'QF', title: 'Perempat Final' },
    { id: 'SF', title: 'Semifinal' },
    { id: 'FINAL', title: 'Grand Final' },
  ];

  const isUserCup = activeCup.leagueId === userClub.leagueId;
  const userInCurrentCupBye =
    activeCup.currentRound === 'PLAY_IN' &&
    activeCup.byeClubIds.includes(userClubId);

  const superCupCards: {
    tie: DomesticSuperCupTie;
    badgeLabel: string;
    themeClass: string;
  }[] = [
    ...(activeCup.superCup
      ? [
          {
            tie: activeCup.superCup,
            badgeLabel: `PIALA SUPER DOMESTIK · ${activeCup.country.toUpperCase()}`,
            themeClass:
              'from-amber-500/15 via-[#0B1324]/95 to-rose-500/10 border-amber-400/35',
          },
        ]
      : []),
    ...(uefaSuperCupTie
      ? [
          {
            tie: uefaSuperCupTie,
            badgeLabel: 'PIALA SUPER EROPA · UEFA SUPER CUP',
            themeClass:
              'from-sky-500/15 via-[#0B1324]/95 to-indigo-500/15 border-sky-400/35',
          },
        ]
      : []),
  ];

  return (
    <div
      data-testid="domestic-cup-view"
      className="relative w-full h-full overflow-y-auto overflow-x-hidden p-2.5 sm:p-5 pb-20 md:pb-6 bg-[#070911]"
    >
      {/* Atmospheric Domestic Cup Backdrop (Crimson-Gold Royal Stadium Lights) */}
      <div
        data-testid="domestic-cup-atmosphere-backdrop"
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 md:left-52 z-0 overflow-hidden opacity-85"
        style={{
          background:
            'radial-gradient(ellipse 80% 45% at 50% 0%, rgba(225, 29, 72, 0.16), transparent 65%), radial-gradient(ellipse 60% 45% at 85% 20%, rgba(245, 158, 11, 0.12), transparent 60%)',
        }}
      >
        <svg
          viewBox="0 0 1200 500"
          className="w-full h-72 object-cover opacity-20"
          preserveAspectRatio="xMidYMin slice"
        >
          <path
            d="M150 0 L340 360 M1050 0 L860 360 M420 0 L520 340 M780 0 L680 340"
            stroke="#FBBF24"
            strokeWidth="1.5"
            strokeDasharray="6 10"
          />
          <circle cx="600" cy="140" r="110" fill="none" stroke="#F43F5E" strokeWidth="1" />
        </svg>
      </div>

      <div className="relative z-10 max-w-[1380px] mx-auto flex flex-col gap-4">
        {/* Top Hero Banner + 8 Cup Switcher */}
        <div className="bg-gradient-to-r from-[#170A16]/95 via-[#0E1324]/95 to-[#16120A]/95 backdrop-blur border border-rose-500/25 rounded-2xl p-3.5 sm:p-5 shadow-2xl space-y-3.5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <div className="shrink-0 mt-0.5 sm:mt-0">
                <LeagueLogo competitionId="DOMESTIC_CUP" size="md" />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] font-mono uppercase tracking-wider text-amber-400 leading-snug">
                  <span>PIALA DOMESTIK &amp; PIALA SUPER EROPA</span>
                  <span className="text-slate-600">·</span>
                  <span>SISTEM GUGUR</span>
                  <span className="text-slate-600">·</span>
                  <span className="text-amber-300 font-bold">{activeCup.country}</span>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide leading-tight">
                  {activeCup.name}
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Final di {activeCup.venueFinal} · Babak Saat Ini:{' '}
                  <strong className="text-amber-300 whitespace-nowrap">
                    {getDomesticCupRoundLabel(activeCup.currentRound)}
                  </strong>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto shrink-0">
              {activeCup.currentRound !== 'COMPLETED' && (
                <div
                  data-testid="cup-auto-schedule-badge"
                  className="w-full sm:w-auto px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/10 text-[11px] font-mono text-slate-300 inline-flex items-center justify-center sm:justify-start gap-2"
                >
                  <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                  <span>
                    Target Babak: Pekan{' '}
                    <strong className="text-amber-300">
                      {getDomesticCupRoundWeekMilestone(activeCup.currentRound)}
                    </strong>{' '}
                    · Kini Pkn {currentSeasonWeek}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* 8 Domestic Cups Tabs — Wrapped Cleanly Without Truncation */}
          <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-white/[0.08]">
            {cups.map((cup) => {
              const isSelected = cup.cupId === activeCup.cupId;
              const isHomeCup = cup.leagueId === userClub.leagueId;
              return (
                <button
                  key={cup.cupId}
                  type="button"
                  data-testid={`cup-select-${cup.cupId}`}
                  onClick={() => {
                    soundEngine.playUiClick();
                    setSelectedCupId(cup.cupId);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5 border whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'bg-rose-500/20 border-rose-400/60 text-rose-100 font-bold shadow-sm'
                      : 'bg-[#080C17]/80 text-slate-300 hover:text-white border-white/[0.08]'
                  }`}
                >
                  <svg
                    viewBox="0 0 24 24"
                    className={`w-3.5 h-3.5 fill-current shrink-0 ${
                      isSelected ? 'text-amber-300' : 'text-amber-400/75'
                    }`}
                  >
                    <path d="M19 5h-2V3H7v2H5c-1.1 0-2 .9-2 2v1c0 2.55 1.92 4.63 4.39 4.94A5.01 5.01 0 0 0 11 15.9V19H7v2h10v-2h-4v-3.1a5.01 5.01 0 0 0 3.61-2.96C19.08 12.63 21 10.55 21 8V7c0-1.1-.9-2-2-2zM5 8V7h2v3.82C5.84 10.4 5 9.3 5 8zm14 0c0 1.3-.84 2.4-2 2.82V7h2v1z" />
                  </svg>
                  <span>{cup.name}</span>
                  {isHomeCup && (
                    <span
                      className={`text-[9px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                        isSelected
                          ? 'bg-rose-400/25 text-rose-200 border border-rose-300/30'
                          : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                      }`}
                    >
                      ANDA
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Piala Super Showcase (Domestic Supercopa & UEFA Super Cup) */}
        {superCupCards.length > 0 && (
          <div
            data-testid="super-cup-showcase-section"
            className="grid grid-cols-1 lg:grid-cols-2 gap-3.5"
          >
            {superCupCards.map(({ tie, badgeLabel, themeClass }) => {
              const m = tie.match;
              const hc = clubMap.get(m.homeClubId);
              const ac = clubMap.get(m.awayClubId);
              const scWinner = tie.championClubId
                ? clubMap.get(tie.championClubId)
                : null;
              const involvesUser =
                m.homeClubId === userClubId || m.awayClubId === userClubId;

              return (
                <div
                  key={tie.id}
                  data-testid={`super-cup-card-${tie.id}`}
                  className={`bg-gradient-to-r ${themeClass} border rounded-2xl p-3.5 sm:p-4 shadow-xl flex flex-col justify-between gap-3`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-white/[0.08] pb-2.5">
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono font-bold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                        <span>🏆</span>
                        <span>{badgeLabel}</span>
                      </div>
                      <h3 className="font-display text-lg sm:text-xl font-bold text-white leading-tight mt-0.5">
                        {tie.name}
                      </h3>
                      <div className="text-[11px] text-slate-300 font-mono truncate">
                        {tie.venue} · Pembuka Musim (Pekan 1)
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[10px] font-mono font-bold">
                        Hadiah +€{tie.prizeMillion.toFixed(1)}M
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold ${
                          m.played
                            ? 'bg-amber-400/20 border border-amber-400/40 text-amber-200'
                            : 'bg-sky-500/20 border border-sky-400/40 text-sky-200'
                        }`}
                      >
                        {m.played ? 'SELESAI' : 'PEKAN 1'}
                      </span>
                    </div>
                  </div>

                  {/* Teams & Score Row */}
                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5 bg-[#060C17]/85 border border-white/[0.07] rounded-xl p-3">
                    {/* Home Club */}
                    <div className="flex items-center gap-2 min-w-0">
                      {hc && <ClubBadge club={hc} size="sm" />}
                      <div className="min-w-0">
                        <div
                          className={`font-display text-sm sm:text-base font-bold truncate ${
                            m.winnerClubId === m.homeClubId
                              ? 'text-emerald-300'
                              : 'text-white'
                          }`}
                        >
                          {hc?.name || m.homeClubId}
                        </div>
                        <div className="text-[10px] font-mono text-amber-300/90 truncate">
                          {tie.homeQualificationLabel}
                        </div>
                      </div>
                    </div>

                    {/* Score / VS */}
                    <div className="px-2.5 py-1 rounded-lg bg-slate-950 border border-white/10 text-center shrink-0">
                      {m.played ? (
                        <div className="font-mono text-base sm:text-lg font-extrabold text-white tracking-wider">
                          {m.homeGoals} - {m.awayGoals}
                        </div>
                      ) : (
                        <div className="font-mono text-xs font-bold text-amber-300">
                          VS
                        </div>
                      )}
                    </div>

                    {/* Away Club */}
                    <div className="flex items-center justify-end gap-2 min-w-0 text-right">
                      <div className="min-w-0">
                        <div
                          className={`font-display text-sm sm:text-base font-bold truncate ${
                            m.winnerClubId === m.awayClubId
                              ? 'text-emerald-300'
                              : 'text-white'
                          }`}
                        >
                          {ac?.name || m.awayClubId}
                        </div>
                        <div className="text-[10px] font-mono text-sky-300/90 truncate">
                          {tie.awayQualificationLabel}
                        </div>
                      </div>
                      {ac && <ClubBadge club={ac} size="sm" />}
                    </div>
                  </div>

                  {/* Footer Status / Champion / 2D Replay */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    {m.played && scWinner ? (
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="px-2 py-0.5 rounded bg-amber-400/20 border border-amber-400/40 text-amber-200 font-mono font-bold text-[10px]">
                          🏆 JUARA: {scWinner.name.toUpperCase()}
                        </span>
                        {m.penaltyNote && (
                          <span className="text-[10px] font-mono text-amber-300">
                            ({m.penaltyNote})
                          </span>
                        )}
                      </div>
                    ) : involvesUser ? (
                      <div className="text-[11px] font-mono text-emerald-300 flex items-center gap-1.5">
                        <span>⚽</span>
                        <span>
                          Dimainkan langsung di Menu{' '}
                          <strong>Laga &amp; Lapangan</strong> (Pekan 1)
                        </span>
                      </div>
                    ) : (
                      <div className="text-[11px] font-mono text-slate-400">
                        Simulasi otomatis pada akhir Pekan 1
                      </div>
                    )}

                    {m.played && (
                      <button
                        type="button"
                        data-testid={`btn-supercup-replay-${m.id}`}
                        onClick={() => {
                          soundEngine.playUiClick();
                          setReplayCupMatch(m);
                        }}
                        className="px-3 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 font-bold text-[10px] font-mono cursor-pointer transition-colors shrink-0"
                      >
                        🎬 Replay 2D &amp; Statistik
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* User Active Tie / Bye / Eliminated Status Strip */}
        {(isUserCup ||
          (userActiveTie &&
            userActiveTie.match.id.includes('-supercup-'))) &&
          activeCup.currentRound !== 'COMPLETED' && (
          <div className="bg-[#0B1324]/90 border border-white/[0.08] rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {userActiveTie &&
            (userActiveTie.cup.cupId === activeCup.cupId ||
              userActiveTie.match.id.includes('-supercup-')) ? (
              (() => {
                const targetRoundWeek = getDomesticCupRoundWeekMilestone(
                  userActiveTie.match.round,
                  userActiveTie.match
                );
                const isRoundOpenNow = isDomesticCupRoundPlayableAtWeek(
                  userActiveTie.match.round,
                  currentSeasonWeek,
                  userActiveTie.match
                );
                return (
                  <>
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="flex items-center -space-x-1.5 shrink-0">
                        {clubMap.get(userActiveTie.match.homeClubId) && (
                          <ClubBadge
                            club={clubMap.get(userActiveTie.match.homeClubId)!}
                            size="sm"
                          />
                        )}
                        {clubMap.get(userActiveTie.match.awayClubId) && (
                          <ClubBadge
                            club={clubMap.get(userActiveTie.match.awayClubId)!}
                            size="sm"
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] font-mono text-emerald-400 uppercase font-bold">
                          LAGA ANDA BERIKUTNYA · {userActiveTie.match.roundLabel}
                        </div>
                        <div className="font-display text-base sm:text-lg font-bold text-white truncate">
                          {clubMap.get(userActiveTie.match.homeClubId)?.name} vs{' '}
                          {clubMap.get(userActiveTie.match.awayClubId)?.name}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono">
                          {isRoundOpenNow
                            ? "Dimainkan di Menu Laga & Lapangan · Seri 90' → Extra Time & Adu Penalti 2D"
                            : `Jadwal Tanding: Pekan ${targetRoundWeek} (Kini Pekan ${currentSeasonWeek})`}
                        </div>
                      </div>
                    </div>
                    <div
                      data-testid="cup-tie-schedule-status"
                      className={`w-full sm:w-auto px-3.5 py-2 rounded-xl border font-mono text-[11px] font-semibold flex items-center justify-center gap-2 shrink-0 ${
                        isRoundOpenNow
                          ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                          : 'bg-amber-500/10 border-amber-400/35 text-amber-200'
                      }`}
                    >
                      <span>{isRoundOpenNow ? '⚽' : '⏳'}</span>
                      <span>
                        {isRoundOpenNow
                          ? `Jadwal Aktif Pekan ${targetRoundWeek}`
                          : `Terbuka Pekan ${targetRoundWeek}`}
                      </span>
                    </div>
                  </>
                );
              })()
            ) : userInCurrentCupBye ? (
              <div className="text-xs text-slate-200 flex flex-wrap items-center gap-2 leading-relaxed">
                <span className="px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 font-mono font-bold text-[10px] shrink-0">
                  UNGGULAN TOP 6 (BYE)
                </span>
                <span>
                  {userClub.name} lolos otomatis ke <strong>Perempat Final</strong>. Hasil Babak Penyisihan (peringkat 7–10) keluar otomatis setelah <strong>Pekan 2</strong> selesai.
                </span>
              </div>
            ) : (
              <div className="text-xs text-slate-400 leading-relaxed">
                {userClub.name} telah tersingkir dari {activeCup.name} musim ini. Babak tersisa berjalan otomatis mengikuti kalender musim hingga juara ditentukan.
              </div>
            )}
          </div>
        )}

        {/* Champion Spotlight Card */}
        {championClub && (
          <div
            data-testid="cup-champion-banner"
            className="bg-gradient-to-r from-amber-500/20 via-[#0E1629] to-rose-500/15 border-2 border-amber-400/50 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xl"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-amber-400/20 border border-amber-400/50 flex items-center justify-center text-2xl shrink-0">
                🏆
              </div>
              <ClubBadge club={championClub} size="md" />
              <div>
                <div className="text-[11px] font-mono font-bold text-amber-400 uppercase tracking-wider">
                  JUARA RESMI {activeCup.name.toUpperCase()}
                </div>
                <div className="font-display text-2xl sm:text-3xl font-bold text-white flex items-center gap-2">
                  <span>{championClub.name}</span>
                  <CountryFlag country={championClub.country} />
                </div>
              </div>
            </div>
            <div className="text-xs font-mono text-amber-300 bg-slate-950/80 px-3 py-2 rounded-xl border border-amber-400/30">
              {activeCup.venueFinal}
            </div>
          </div>
        )}

        {/* Seeded Bye Pool in Play-In */}
        {activeCup.currentRound === 'PLAY_IN' && (
          <div className="bg-[#0B1324]/90 border border-white/[0.08] rounded-xl p-3.5">
            <div className="text-[11px] font-mono text-slate-400 uppercase mb-2">
              6 Klub Unggulan (Bye ke Perempat Final)
            </div>
            <div className="flex flex-wrap gap-2">
              {activeCup.byeClubIds.map((cid) => {
                const c = clubMap.get(cid);
                if (!c) return null;
                return (
                  <div
                    key={cid}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs flex items-center gap-1.5 ${
                      cid === userClubId
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-white font-bold'
                        : 'bg-[#060C17] border-white/[0.07] text-slate-200'
                    }`}
                  >
                    <ClubBadge club={c} size="xs" />
                    <span>{c.shortName}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Knockout Bracket Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {rounds.map((round) => {
            const roundMatches = activeCup.matches.filter(
              (m) => m.round === round.id
            );
            const isCurrent = activeCup.currentRound === round.id;

            return (
              <div
                key={round.id}
                data-testid={`cup-round-${round.id.toLowerCase()}`}
                className={`bg-[#0A1324]/95 border rounded-2xl p-3.5 flex flex-col gap-2.5 ${
                  isCurrent
                    ? 'border-amber-400/50 shadow-lg'
                    : 'border-white/[0.08]'
                }`}
              >
                <div className="flex items-center justify-between border-b border-white/[0.08] pb-2 gap-2">
                  <div>
                    <span className="font-display text-base font-bold text-white block leading-tight">
                      {round.title}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">
                      Jadwal: Pekan {getDomesticCupRoundWeekMilestone(round.id)}
                    </span>
                  </div>
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded shrink-0 ${
                      isCurrent
                        ? 'bg-amber-400 text-slate-950 font-bold'
                        : roundMatches.length > 0 &&
                            roundMatches.every((m) => m.played)
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-900 text-slate-500'
                    }`}
                  >
                    {isCurrent
                      ? 'AKTIF'
                      : roundMatches.length > 0 &&
                          roundMatches.every((m) => m.played)
                        ? 'SELESAI'
                        : 'MENUNGGU'}
                  </span>
                </div>

                {roundMatches.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500 font-mono">
                    Menunggu pemenang babak sebelumnya
                  </div>
                ) : (
                  <div className="space-y-2">
                    {roundMatches.map((m) => {
                      const hc = clubMap.get(m.homeClubId);
                      const ac = clubMap.get(m.awayClubId);
                      const involvesUser =
                        m.homeClubId === userClubId ||
                        m.awayClubId === userClubId;

                      return (
                        <div
                          key={m.id}
                          className={`rounded-xl p-2.5 border text-xs space-y-1.5 ${
                            involvesUser
                              ? 'bg-emerald-500/10 border-emerald-500/40'
                              : 'bg-[#060C17] border-white/[0.07]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {hc && <ClubBadge club={hc} size="xs" />}
                              <span
                                className={`truncate ${
                                  m.winnerClubId === m.homeClubId
                                    ? 'font-bold text-emerald-300'
                                    : 'text-slate-200'
                                }`}
                              >
                                {hc?.shortName}
                              </span>
                            </div>
                            <span className="font-mono font-bold text-white shrink-0">
                              {m.played ? m.homeGoals : '-'}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {ac && <ClubBadge club={ac} size="xs" />}
                              <span
                                className={`truncate ${
                                  m.winnerClubId === m.awayClubId
                                    ? 'font-bold text-emerald-300'
                                    : 'text-slate-200'
                                }`}
                              >
                                {ac?.shortName}
                              </span>
                            </div>
                            <span className="font-mono font-bold text-white shrink-0">
                              {m.played ? m.awayGoals : '-'}
                            </span>
                          </div>

                          {m.penaltyNote && (
                            <div className="text-[10px] font-mono text-amber-300 pt-0.5 border-t border-white/[0.06]">
                              {m.penaltyNote}
                            </div>
                          )}

                          {!m.played && involvesUser && (
                            <div className="pt-1 border-t border-emerald-500/20 flex items-center justify-between text-[10px] font-mono text-emerald-300">
                              <span>Jadwal Klub Anda</span>
                              <span
                                className={`px-1.5 py-0.5 rounded border font-bold ${
                                  isDomesticCupRoundPlayableAtWeek(
                                    m.round,
                                    currentSeasonWeek
                                  )
                                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                                    : 'bg-amber-500/15 border-amber-400/30 text-amber-300'
                                }`}
                              >
                                Pekan {getDomesticCupRoundWeekMilestone(m.round)}
                              </span>
                            </div>
                          )}

                          {m.played && (
                            <div className="pt-1 border-t border-white/[0.06] space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono text-slate-400">
                                <span>
                                  Poss {m.homePossession ?? 50}%-
                                  {m.awayPossession ?? 50}%
                                </span>
                                <span>
                                  Shots {m.homeShots ?? m.homeGoals}-
                                  {m.awayShots ?? m.awayGoals}
                                </span>
                                <span className="text-sky-300">
                                  Umpan {m.homePassAccuracy ?? 82}%-
                                  {m.awayPassAccuracy ?? 82}%
                                </span>
                              </div>
                              <button
                                type="button"
                                data-testid={`btn-cup-replay-${m.id}`}
                                onClick={() => {
                                  soundEngine.playUiClick();
                                  setReplayCupMatch(m);
                                }}
                                className="w-full py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 font-bold text-[10px] cursor-pointer transition-colors"
                              >
                                🎬 Replay 2D &amp; Statistik
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {replayCupMatch &&
        replayCupMatch.played &&
        clubMap.get(replayCupMatch.homeClubId) &&
        clubMap.get(replayCupMatch.awayClubId) && (
          <MatchReplayModal
            fixture={cupMatchToFixture(replayCupMatch, activeCup)}
            homeClub={clubMap.get(replayCupMatch.homeClubId)!}
            awayClub={clubMap.get(replayCupMatch.awayClubId)!}
            enableOptional3D={Boolean(enableOptional3D)}
            onClose={() => setReplayCupMatch(null)}
          />
        )}
    </div>
  );
}
