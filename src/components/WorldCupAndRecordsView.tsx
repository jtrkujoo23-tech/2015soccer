import { useMemo, useState } from 'react';
import { soundEngine } from '../game/audio';
import { LEAGUE_META } from '../game/data2015';
import { DomesticCupCompetition } from '../game/domesticCups';
import { detectFormationShapeFromLineup } from '../game/formations';
import {
  INTL_TOURNAMENT_LIST,
  intlMatchToFixture,
  IntlTournamentType,
  nationalTeamToClub,
} from '../game/nationalTeamsEngine';
import { calculateClubSeasonFinancialSummary } from '../game/transferMarket';
import {
  AutoDrawNotification,
  buildAllTimeRecords,
  calculateBallonDorAndSeasonAwards,
  calculateWorldCupGroupStandings,
  calculateWorldCupQualStandings,
  CareerHistoryArchive,
  findUserActiveWorldCupMatch,
  formatSeasonLabel,
  getCareerCycleRoadmapForTeam,
  getMatchRealWorldDateBadge,
  getNextCareerCycleTournament,
  getQualZoneLabel,
  getRealWorldStageScheduleInfo,
  getSeasonSummerTournamentForYear,
  INTL_TOURNAMENT_BRAND_REGISTRY,
  QualGroupId,
  WorldCupGroupId,
  WorldCupMatch,
  WorldCupState,
} from '../game/recordsAndWorldCup';
import {
  getPlayerHeightCmAndAerialBonus,
  getPlayerPreferredFoot,
} from '../game/rules';
import {
  Club,
  Fixture,
  FmSlotId,
  GameSettings,
  LiveMatchOverridePayload,
  Player,
  TeamTactics,
} from '../game/types';
import {
  ClubBadge,
  CountryFlag,
  LeagueLogo,
  RF16PlayerCard,
  RF16RadarChart,
} from './EmblemsAndCards';
import { MatchPitch2D } from './MatchPitch2D';
import { MatchReplayModal } from './MatchReplayModal';
import { PlayerPortrait } from './PlayerPortrait';
import { TacticsBoardView } from './TacticsBoardView';

// ==================== 1. AUTOMATIC UCL DRAW NOTIFICATION MODAL ====================
export function AutoDrawNotificationModal({
  notification,
  onClose,
  onOpenUclTab,
}: {
  notification: AutoDrawNotification;
  onClose: () => void;
  onOpenUclTab: () => void;
}) {
  return (
    <div
      data-testid="auto-draw-notification-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auto-draw-modal-title"
      className="fixed inset-0 z-50 bg-black/82 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-[#0A1324] border border-emerald-500/35 rounded-2xl p-4 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/[0.08]">
          <div className="flex items-center gap-3 min-w-0">
            <LeagueLogo competitionId="UCL" size="md" />
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold text-emerald-400 uppercase tracking-wider">
                <span>🎱 UNDIAN OTOMATIS UEFA</span>
                <span>·</span>
                <span>PEKAN {notification.weekNumber}</span>
              </div>
              <h2
                id="auto-draw-modal-title"
                className="font-display text-xl sm:text-2xl font-bold text-white leading-tight truncate"
              >
                {notification.title}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {notification.subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="btn-close-auto-draw-modal"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            className="px-3 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/15 text-xs font-semibold text-slate-200 cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>

        {/* User Highlight Callout */}
        <div className="px-3.5 py-2.5 rounded-xl bg-emerald-500/12 border border-emerald-500/35 flex items-center justify-between gap-2">
          <span className="text-xs sm:text-sm font-semibold text-emerald-200">
            ★ {notification.userHighlightText}
          </span>
          <span className="px-2 py-0.5 rounded bg-emerald-500 text-slate-950 font-mono text-[10px] font-bold shrink-0">
            RESMI
          </span>
        </div>

        {/* Group Stage Draw Grid */}
        {notification.groups && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {notification.groups.map((grp) => (
              <div
                key={grp.group}
                className={`rounded-xl p-3 border ${
                  grp.involvesUser
                    ? 'bg-emerald-950/25 border-emerald-400/50'
                    : 'bg-[#070E1B] border-white/[0.07]'
                }`}
              >
                <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-white/[0.06]">
                  <span className="font-display text-base font-bold text-white">
                    Grup {grp.group}
                  </span>
                  {grp.involvesUser && (
                    <span className="text-[10px] font-mono font-bold text-emerald-400">
                      GRUP ANDA
                    </span>
                  )}
                </div>
                <div className="space-y-1.5">
                  {grp.clubs.map((c, idx) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-[10px] text-slate-500 w-3">
                          {idx + 1}.
                        </span>
                        <ClubBadge club={c} size="xs" />
                        <span className="text-slate-100 font-medium truncate">
                          {c.name}
                        </span>
                      </div>
                      <CountryFlag country={c.country} className="w-3.5 h-2.5" />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Knockout Ties Grid */}
        {notification.pairs && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {notification.pairs.map((pair) => (
              <div
                key={pair.id}
                className={`rounded-xl p-3 border flex flex-col gap-2 ${
                  pair.InvolvesUser
                    ? 'bg-emerald-950/30 border-emerald-400/50'
                    : 'bg-[#070E1B] border-white/[0.07]'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                  <span>{pair.label}</span>
                  {pair.InvolvesUser && (
                    <span className="text-emerald-400 font-bold">
                      LAGA KLUB ANDA
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-white">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <ClubBadge club={pair.homeClub} size="xs" />
                    <span className="truncate">{pair.homeClub.name}</span>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-white/[0.06] font-mono text-[10px] text-amber-300 shrink-0">
                    VS
                  </span>
                  <div className="flex items-center justify-end gap-2 min-w-0 flex-1 text-right">
                    <span className="truncate">{pair.awayClub.name}</span>
                    <ClubBadge club={pair.awayClub} size="xs" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex flex-col sm:flex-row justify-end gap-2.5 pt-2 border-t border-white/[0.08]">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onOpenUclTab();
              onClose();
            }}
            className="px-4 py-2.5 rounded-xl bg-white/[0.07] hover:bg-white/12 text-xs font-semibold text-white cursor-pointer"
          >
            Lihat Bagan Liga Champions
          </button>
          <button
            type="button"
            data-testid="btn-confirm-auto-draw"
            onClick={() => {
              soundEngine.playUiClick(1.08);
              onClose();
            }}
            className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display text-base font-bold tracking-wide cursor-pointer"
          >
            LANJUTKAN KOMPETISI →
          </button>
        </div>
      </div>
    </div>
  );
}

// ==================== 2. END-OF-SEASON BALLON D'OR GALA & SUMMARY MODAL ====================
export function SeasonEndBallonDorModal({
  clubs,
  fixtures,
  userClub,
  userRank,
  userPoints,
  userGf,
  userGa,
  seasonLabel,
  seasonYear = 2014,
  domesticCups = [],
  onStartNextSeason,
  onInspectRecords,
  onResetFreshCareer,
  onPlaySummerTournament,
}: {
  clubs: Club[];
  fixtures: Fixture[];
  userClub: Club;
  userRank: number;
  userPoints: number;
  userGf: number;
  userGa: number;
  seasonLabel: string;
  seasonYear?: number;
  domesticCups?: DomesticCupCompetition[];
  onStartNextSeason: () => void;
  onInspectRecords: () => void;
  onResetFreshCareer: () => void;
  onPlaySummerTournament?: (tournamentType: IntlTournamentType) => void;
}) {
  const awards = useMemo(
    () => calculateBallonDorAndSeasonAwards(clubs, fixtures, seasonLabel),
    [clubs, fixtures, seasonLabel]
  );

  const financialSummary = useMemo(
    () =>
      calculateClubSeasonFinancialSummary(
        userClub,
        clubs,
        fixtures,
        domesticCups
      ),
    [userClub, clubs, fixtures, domesticCups]
  );

  const summerTournamentAgenda = useMemo(
    () => getSeasonSummerTournamentForYear(seasonYear),
    [seasonYear]
  );

  const winner = awards.ballonDorTop10[0];
  const silver = awards.ballonDorTop10[1];
  const bronze = awards.ballonDorTop10[2];

  return (
    <div
      data-testid="season-end-ballon-dor-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gameover-modal-title"
      className="fixed inset-0 z-50 bg-black/88 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div className="w-full max-w-4xl bg-[#0A1324] border border-amber-400/35 rounded-2xl p-4 sm:p-6 shadow-2xl space-y-5 max-h-[92vh] overflow-y-auto">
        {/* Top Gala Banner */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-white/[0.08]">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-mono font-bold text-amber-400 uppercase tracking-wider">
              <span>🏆 GALA PENGHARGAAN AKHIR MUSIM {seasonLabel}</span>
              <span>·</span>
              <span>ZÜRICH &amp; BERLIN</span>
            </div>
            <h2
              id="gameover-modal-title"
              className="font-display text-2xl sm:text-4xl font-bold text-white mt-0.5"
            >
              Penghargaan FIFA Ballon d&apos;Or &amp; Rekapitulasi Musim
            </h2>
          </div>
          <div className="flex items-center gap-2.5 bg-[#070E1B] border border-white/10 rounded-xl px-3 py-2 shrink-0">
            <ClubBadge club={userClub} size="sm" />
            <div className="text-xs font-mono">
              <div className="text-white font-bold">{userClub.name}</div>
              <div className="text-emerald-400">
                Peringkat #{userRank} · {userPoints} Pts ({userGf}-{userGa})
              </div>
            </div>
          </div>
        </div>

        {/* Ballon d'Or Top 3 Podium */}
        {winner && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* 1st Place Gold Ballon d'Or */}
            <div
              data-testid="ballon-dor-winner-card"
              className="md:col-span-1 bg-gradient-to-br from-amber-500/25 via-[#0E1A32] to-[#08101E] border-2 border-amber-400/70 rounded-2xl p-4 flex flex-col justify-between shadow-lg"
            >
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-0.5 rounded-md bg-amber-400 text-slate-950 font-mono text-[10px] font-black uppercase">
                  🥇 PEMENANG BALLON D&apos;OR
                </span>
                <span className="font-mono text-xs font-bold text-amber-300">
                  {winner.voteSharePct}% Suara
                </span>
              </div>
              <div className="my-3 flex items-center gap-3">
                <PlayerPortrait
                  player={winner.player}
                  club={winner.club}
                  size="lg"
                  rounded="xl"
                  showNumberBadge
                />
                <div className="min-w-0">
                  <div className="font-display text-2xl font-bold text-white truncate">
                    {winner.player.name}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-slate-300">
                    <ClubBadge club={winner.club} size="xs" />
                    <CountryFlag
                      country={winner.player.nationality}
                      className="w-4 h-3"
                    />
                    <span className="truncate">{winner.club.name}</span>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5 pt-2.5 border-t border-white/10 text-center font-mono text-xs">
                <div className="bg-slate-950/60 rounded-lg py-1.5">
                  <div className="text-[9px] text-slate-400">GOL</div>
                  <div className="font-bold text-amber-300">{winner.goals}</div>
                </div>
                <div className="bg-slate-950/60 rounded-lg py-1.5">
                  <div className="text-[9px] text-slate-400">ASSIST</div>
                  <div className="font-bold text-emerald-300">
                    {winner.assists}
                  </div>
                </div>
                <div className="bg-slate-950/60 rounded-lg py-1.5">
                  <div className="text-[9px] text-slate-400">POIN SKOR</div>
                  <div className="font-bold text-white">{winner.points}</div>
                </div>
              </div>
            </div>

            {/* 2nd Place Silver Ballon d'Or */}
            {silver && (
              <div className="bg-[#070E1B] border border-slate-400/35 rounded-2xl p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded bg-slate-300 text-slate-950 font-mono text-[10px] font-bold">
                    🥈 PERINGKAT #2 (SILVER)
                  </span>
                  <span className="font-mono text-xs font-semibold text-slate-300">
                    {silver.voteSharePct}% Suara
                  </span>
                </div>
                <div className="my-3 flex items-center gap-3">
                  <PlayerPortrait
                    player={silver.player}
                    club={silver.club}
                    size="md"
                    rounded="xl"
                  />
                  <div className="min-w-0">
                    <div className="font-display text-xl font-bold text-white truncate">
                      {silver.player.name}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-slate-400 truncate">
                      <ClubBadge club={silver.club} size="xs" />
                      <span className="truncate">
                        {silver.club.name} · OVR {silver.player.overall2015}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-white/[0.07] font-mono text-xs text-slate-300">
                  <span>{silver.goals} Gol</span>
                  <span>{silver.assists} Assist</span>
                  <span className="text-emerald-400">{silver.points} Pts</span>
                </div>
              </div>
            )}

            {/* 3rd Place Bronze Ballon d'Or */}
            {bronze && (
              <div className="bg-[#070E1B] border border-amber-700/40 rounded-2xl p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded bg-amber-600 text-white font-mono text-[10px] font-bold">
                    🥉 PERINGKAT #3 (BRONZE)
                  </span>
                  <span className="font-mono text-xs font-semibold text-amber-400/90">
                    {bronze.voteSharePct}% Suara
                  </span>
                </div>
                <div className="my-3 flex items-center gap-3">
                  <PlayerPortrait
                    player={bronze.player}
                    club={bronze.club}
                    size="md"
                    rounded="xl"
                  />
                  <div className="min-w-0">
                    <div className="font-display text-xl font-bold text-white truncate">
                      {bronze.player.name}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-slate-400 truncate">
                      <ClubBadge club={bronze.club} size="xs" />
                      <span className="truncate">
                        {bronze.club.name} · OVR {bronze.player.overall2015}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-white/[0.07] font-mono text-xs text-slate-300">
                  <span>{bronze.goals} Gol</span>
                  <span>{bronze.assists} Assist</span>
                  <span className="text-emerald-400">{bronze.points} Pts</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Complete Individual Trophies Strip (Golden Boot, Playmaker, Yashin, Kopa) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="bg-[#070E1B] border border-white/[0.07] rounded-xl p-3">
            <div className="text-[10px] font-mono font-bold text-amber-400 uppercase">
              👟 Sepatu Emas Eropa
            </div>
            <div className="flex items-center gap-2 mt-1.5">
              <PlayerPortrait
                player={awards.goldenBoot.player}
                club={awards.goldenBoot.club}
                size="sm"
                rounded="lg"
              />
              <div className="min-w-0 flex-1">
                <div className="font-bold text-sm text-white truncate">
                  {awards.goldenBoot.player.name}
                </div>
                <div className="text-xs text-slate-400 flex items-center justify-between mt-0.5">
                  <span className="truncate">{awards.goldenBoot.club.shortName}</span>
                  <span className="font-mono font-bold text-emerald-400">
                    {awards.goldenBoot.goals} Gol
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-[#070E1B] border border-white/[0.07] rounded-xl p-3">
            <div className="text-[10px] font-mono font-bold text-sky-400 uppercase">
              🎯 Playmaker Terbaik
            </div>
            <div className="flex items-center gap-2 mt-1.5">
              <PlayerPortrait
                player={awards.goldenPlaymaker.player}
                club={awards.goldenPlaymaker.club}
                size="sm"
                rounded="lg"
              />
              <div className="min-w-0 flex-1">
                <div className="font-bold text-sm text-white truncate">
                  {awards.goldenPlaymaker.player.name}
                </div>
                <div className="text-xs text-slate-400 flex items-center justify-between mt-0.5">
                  <span className="truncate">
                    {awards.goldenPlaymaker.club.shortName}
                  </span>
                  <span className="font-mono font-bold text-sky-300">
                    {awards.goldenPlaymaker.assists} Assist
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-[#070E1B] border border-white/[0.07] rounded-xl p-3">
            <div className="text-[10px] font-mono font-bold text-emerald-400 uppercase">
              🧤 Yashin Trophy (GK)
            </div>
            <div className="flex items-center gap-2 mt-1.5">
              <PlayerPortrait
                player={awards.yashinTrophy.player}
                club={awards.yashinTrophy.club}
                size="sm"
                rounded="lg"
              />
              <div className="min-w-0 flex-1">
                <div className="font-bold text-sm text-white truncate">
                  {awards.yashinTrophy.player.name}
                </div>
                <div className="text-xs text-slate-400 flex items-center justify-between mt-0.5">
                  <span className="truncate">
                    {awards.yashinTrophy.club.shortName}
                  </span>
                  <span className="font-mono font-bold text-emerald-400">
                    {awards.yashinTrophy.cleanSheets} Clean Sheet
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-[#070E1B] border border-white/[0.07] rounded-xl p-3">
            <div className="text-[10px] font-mono font-bold text-purple-400 uppercase">
              🌟 Kopa Trophy (U-23)
            </div>
            <div className="flex items-center gap-2 mt-1.5">
              <PlayerPortrait
                player={awards.kopaTrophy.player}
                club={awards.kopaTrophy.club}
                size="sm"
                rounded="lg"
              />
              <div className="min-w-0 flex-1">
                <div className="font-bold text-sm text-white truncate">
                  {awards.kopaTrophy.player.name} ({awards.kopaTrophy.age} Thn)
                </div>
                <div className="text-xs text-slate-400 flex items-center justify-between mt-0.5">
                  <span className="truncate">{awards.kopaTrophy.club.shortName}</span>
                  <span className="font-mono font-bold text-amber-300">
                    {awards.kopaTrophy.goals}G · {awards.kopaTrophy.assists}A
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Champions Summary Row */}
        <div className="bg-[#070E1B] border border-white/[0.07] rounded-xl p-3.5">
          <div className="text-xs font-semibold text-slate-300 mb-2 flex items-center justify-between">
            <span>Daftar Juara Kompetisi Eropa Musim {seasonLabel}</span>
            {awards.uclChampion && (
              <span className="text-amber-300 font-mono text-xs font-bold">
                ★ Juara UCL: {awards.uclChampion.name}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {awards.leagueChampions.map((lc) => (
              <div
                key={lc.leagueId}
                className="bg-[#0A1324] border border-white/[0.06] rounded-lg p-2 flex items-center gap-2 min-w-0"
              >
                <ClubBadge club={lc.club} size="xs" />
                <div className="min-w-0">
                  <div className="text-[9px] text-slate-400 truncate">
                    {LEAGUE_META[lc.leagueId].name}
                  </div>
                  <div className="text-xs font-bold text-white truncate">
                    {lc.club.shortName} ({lc.points}p)
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* End-of-Season Financial Rewards & Next Season Transfer Budget */}
        <div
          data-testid="season-end-financial-card"
          className="bg-[#070E1B] border border-emerald-500/25 rounded-xl p-3.5 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-mono font-bold text-emerald-400">
                Laporan Keuangan &amp; Dana Transfer Musim Depan
              </div>
              <div className="text-xs text-slate-300 mt-0.5">
                {financialSummary.boardVerdict}
              </div>
            </div>
            <div className="text-right font-mono tabular-nums">
              <div className="text-[10px] text-slate-400">
                PROYEKSI KAS TRANSFER BARU
              </div>
              <div className="text-lg font-bold text-emerald-300">
                €{financialSummary.projectedNextBudgetMillion.toFixed(1)}M{' '}
                <span className="text-xs text-slate-400 font-normal">
                  ({financialSummary.netBudgetDeltaMillion >= 0 ? '+' : ''}
                  {financialSummary.netBudgetDeltaMillion.toFixed(1)}M)
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t border-white/[0.06] font-mono text-xs tabular-nums">
            <div className="bg-[#0A1324] rounded-lg px-2.5 py-2">
              <div className="text-[10px] text-slate-400">
                Hadiah Liga (#{financialSummary.leagueRank})
              </div>
              <div className="font-bold text-white mt-0.5">
                +€{financialSummary.leaguePrizeMillion.toFixed(1)}M
              </div>
            </div>
            <div className="bg-[#0A1324] rounded-lg px-2.5 py-2">
              <div className="text-[10px] text-slate-400 truncate">
                {financialSummary.uclStageReached}
              </div>
              <div className="font-bold text-sky-300 mt-0.5">
                +€{financialSummary.uclPrizeMillion.toFixed(1)}M
              </div>
            </div>
            <div className="bg-[#0A1324] rounded-lg px-2.5 py-2">
              <div className="text-[10px] text-slate-400 truncate">
                {financialSummary.cupStageReached}
              </div>
              <div className="font-bold text-amber-300 mt-0.5">
                +€{financialSummary.cupPrizeMillion.toFixed(1)}M
              </div>
            </div>
            <div className="bg-[#0A1324] rounded-lg px-2.5 py-2">
              <div className="text-[10px] text-slate-400">Hak Siar TV</div>
              <div className="font-bold text-emerald-300 mt-0.5">
                +€{financialSummary.tvRightsMillion.toFixed(1)}M
              </div>
            </div>
            <div className="bg-[#0A1324] rounded-lg px-2.5 py-2 col-span-2 sm:col-span-1">
              <div className="text-[10px] text-slate-400">Operasional &amp; Gaji</div>
              <div className="font-bold text-rose-300 mt-0.5">
                -€{financialSummary.annualUpkeepMillion.toFixed(1)}M
              </div>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-white/[0.08]">
          <button
            type="button"
            data-testid="btn-next-season-career"
            onClick={() => {
              soundEngine.playWhistle(false);
              onStartNextSeason();
            }}
            className="flex-1 py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display text-lg font-bold tracking-wide transition-colors cursor-pointer"
          >
            LANJUT KE MUSIM BERIKUTNYA (SIMPAN REKOR &amp; BALLON D&apos;OR) →
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onInspectRecords();
            }}
            className="py-3 px-4 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-300 text-xs font-semibold transition-colors cursor-pointer"
          >
            Lihat Hall of Fame &amp; Ballon d&apos;Or
          </button>
          <button
            type="button"
            onClick={onResetFreshCareer}
            className="py-3 px-4 rounded-xl bg-white/[0.06] hover:bg-white/10 text-slate-300 text-xs font-medium transition-colors cursor-pointer"
          >
            Reset Karier dari Awal
          </button>
        </div>
      </div>
    </div>
  );
}

// ==================== 3. DEDICATED STANDALONE NATIONAL TEAM & WORLD CUP MODE ====================
export function WorldCupView({
  worldCup,
  settings,
  onSelectUserTeam,
  onSelectTournament,
  onSimulateNextStage,
  onRedrawTournament,
  onUpdateTeamTactics,
  onSwapPlayers,
  onDropPlayerToSlot,
  onAutoFillLineup,
  onDismissNotification,
  onSwitchToClubCareer,
  onBackToTitle,
}: {
  worldCup: WorldCupState;
  settings: GameSettings;
  onSelectUserTeam: (teamId: string) => void;
  onSelectTournament: (tournamentType: IntlTournamentType) => void;
  onSimulateNextStage: (liveOverride?: LiveMatchOverridePayload) => void;
  onRedrawTournament: () => void;
  onUpdateTeamTactics: (patch: Partial<TeamTactics>) => void;
  onSwapPlayers: (playerAId: string, playerBId: string) => void;
  onDropPlayerToSlot: (draggedPlayerId: string, targetSlotId: FmSlotId) => void;
  onAutoFillLineup: () => void;
  onDismissNotification: () => void;
  onSwitchToClubCareer?: () => void;
  onBackToTitle?: () => void;
}) {
  const [subTab, setSubTab] = useState<
    'TOURNAMENT' | 'SCHEDULE' | 'MATCH_2D' | 'TACTICS' | 'SQUAD' | 'HISTORY'
  >('TOURNAMENT');
  const [selectedQualZone, setSelectedQualZone] = useState<QualGroupId | null>(
    null
  );
  const [lastPlayedIntlMatchId, setLastPlayedIntlMatchId] = useState<
    string | null
  >(null);
  const [scheduleStageFilter, setScheduleStageFilter] = useState<
    'ALL' | 'QUALIFIER' | 'GROUP' | 'QUARTER_FINAL' | 'SEMI_FINAL' | 'FINAL'
  >('ALL');
  const [scheduleGroupFilter, setScheduleGroupFilter] = useState<string>('ALL');
  const [scheduleOnlyUser, setScheduleOnlyUser] = useState<boolean>(false);
  const [scheduleSearch, setScheduleSearch] = useState<string>('');
  const [inspectedScheduleMatchId, setInspectedScheduleMatchId] = useState<
    string | null
  >(null);
  const [replayIntlMatch, setReplayIntlMatch] =
    useState<WorldCupMatch | null>(null);
  const [selectedProfilePlayer, setSelectedProfilePlayer] = useState<{
    player: Player;
    club: Club;
  } | null>(null);
  const [squadSortBy, setSquadSortBy] = useState<
    'LINEUP' | 'RATING' | 'GOALS' | 'PASSES'
  >('LINEUP');
  const [leaderTab, setLeaderTab] = useState<
    'GOALS' | 'ASSISTS' | 'PASSES' | 'RATING'
  >('GOALS');
  const [showNationPickerModal, setShowNationPickerModal] =
    useState<boolean>(false);
  const [nationConfedFilter, setNationConfedFilter] = useState<
    'ALL' | 'UEFA' | 'CONMEBOL' | 'AFC' | 'CAF' | 'CONCACAF'
  >('ALL');
  const [nationSearchQuery, setNationSearchQuery] = useState<string>('');

  const userTeam =
    worldCup.teams.find((t) => t.id === worldCup.userTeamId) ||
    worldCup.teams[0];
  const userTeamClub = useMemo(
    () => nationalTeamToClub(userTeam),
    [userTeam]
  );
  const userFormationShape = useMemo(
    () =>
      detectFormationShapeFromLineup(
        userTeam.lineup,
        userTeam.tactics.formation
      ),
    [userTeam.lineup, userTeam.tactics.formation]
  );
  const intlClubs = useMemo(
    () => worldCup.teams.map((t) => nationalTeamToClub(t)),
    [worldCup.teams]
  );
  const teamMap = useMemo(
    () => new Map(worldCup.teams.map((t) => [t.id, t])),
    [worldCup.teams]
  );
  const intlClubMap = useMemo(
    () => new Map(intlClubs.map((c) => [c.id, c])),
    [intlClubs]
  );

  const activeTournamentMeta = useMemo(
    () =>
      INTL_TOURNAMENT_LIST.find((t) => t.id === worldCup.tournamentType) ||
      INTL_TOURNAMENT_LIST[0],
    [worldCup.tournamentType]
  );

  const activeBrandMeta = useMemo(
    () =>
      INTL_TOURNAMENT_BRAND_REGISTRY[worldCup.tournamentType] ||
      INTL_TOURNAMENT_BRAND_REGISTRY.WORLD_CUP_FULL,
    [worldCup.tournamentType]
  );

  const activeScheduleWindow = useMemo(
    () =>
      getRealWorldStageScheduleInfo(
        worldCup.tournamentType,
        worldCup.currentStage
      ),
    [worldCup.tournamentType, worldCup.currentStage]
  );

  const careerCycleRoadmap = useMemo(
    () => getCareerCycleRoadmapForTeam(userTeam, worldCup.tournamentType),
    [userTeam, worldCup.tournamentType]
  );

  const nextCareerCycle = useMemo(
    () => getNextCareerCycleTournament(worldCup.tournamentType, userTeam),
    [worldCup.tournamentType, userTeam]
  );

  const championTeam = worldCup.championTeamId
    ? worldCup.teams.find((t) => t.id === worldCup.championTeamId)
    : null;

  const isUserParticipating = useMemo(() => {
    if (worldCup.tournamentType === 'WORLD_CUP_FULL') {
      return Boolean(userTeam.qualGroup);
    }
    return Boolean(userTeam.group);
  }, [worldCup.tournamentType, userTeam]);

  const activeUserMatch = useMemo(
    () => findUserActiveWorldCupMatch(worldCup),
    [worldCup]
  );

  const allIntlFixtures = useMemo(
    () =>
      worldCup.matches.map((m) =>
        intlMatchToFixture(m, m.stage !== 'QUALIFIER' && m.stage !== 'GROUP')
      ),
    [worldCup.matches]
  );

  const displayedIntlMatch = useMemo(() => {
    if (lastPlayedIntlMatchId) {
      const m = worldCup.matches.find((x) => x.id === lastPlayedIntlMatchId);
      if (m) return m;
    }
    return activeUserMatch;
  }, [lastPlayedIntlMatchId, worldCup.matches, activeUserMatch]);

  const displayedFixture = useMemo(() => {
    if (!displayedIntlMatch) return null;
    const isKo =
      displayedIntlMatch.stage !== 'QUALIFIER' &&
      displayedIntlMatch.stage !== 'GROUP';
    return intlMatchToFixture(displayedIntlMatch, isKo);
  }, [displayedIntlMatch]);

  const displayedHomeClub = useMemo(() => {
    if (!displayedIntlMatch) return userTeamClub;
    return (
      intlClubMap.get(`nat-${displayedIntlMatch.homeTeamId}`) || userTeamClub
    );
  }, [displayedIntlMatch, intlClubMap, userTeamClub]);

  const displayedAwayClub = useMemo(() => {
    if (!displayedIntlMatch) return intlClubs[1] || userTeamClub;
    return (
      intlClubMap.get(`nat-${displayedIntlMatch.awayTeamId}`) ||
      intlClubs[1] ||
      userTeamClub
    );
  }, [displayedIntlMatch, intlClubMap, intlClubs, userTeamClub]);

  const currentStageMeta = useMemo(() => {
    switch (worldCup.currentStage) {
      case 'QUAL_MD1':
        return { stepKey: 'QUAL', title: 'Babak Kualifikasi · Matchday 1/3' };
      case 'QUAL_MD2':
        return { stepKey: 'QUAL', title: 'Babak Kualifikasi · Matchday 2/3' };
      case 'QUAL_MD3':
        return { stepKey: 'QUAL', title: 'Babak Kualifikasi · Matchday 3/3 (Penentuan)' };
      case 'GROUP_MD1':
        return { stepKey: 'GROUP', title: 'Fase Grup Putaran Final · Matchday 1/3' };
      case 'GROUP_MD2':
        return { stepKey: 'GROUP', title: 'Fase Grup Putaran Final · Matchday 2/3' };
      case 'GROUP_MD3':
        return { stepKey: 'GROUP', title: 'Fase Grup Putaran Final · Matchday 3/3 (Penentuan)' };
      case 'QUARTER_FINAL':
        return { stepKey: 'QF', title: 'Babak Gugur · Perempat Final (8 Besar)' };
      case 'SEMI_FINAL':
        return { stepKey: 'SF', title: 'Babak Gugur · Semifinal (4 Besar)' };
      case 'FINAL':
        return { stepKey: 'FINAL', title: 'Grand Final & Perebutan Juara 3' };
      case 'COMPLETED':
      default:
        return { stepKey: 'DONE', title: 'Turnamen Selesai · Juara Resmi Terpilih' };
    }
  }, [worldCup.currentStage]);

  const stagePipeline = useMemo(() => {
    const base = [
      { key: 'GROUP', label: 'Fase Grup' },
      { key: 'QF', label: '8 Besar' },
      { key: 'SF', label: 'Semifinal' },
      { key: 'FINAL', label: 'Final' },
    ];
    return activeTournamentMeta.hasQualification
      ? [{ key: 'QUAL', label: 'Kualifikasi' }, ...base]
      : base;
  }, [activeTournamentMeta.hasQualification]);

  const userStandingStatus = useMemo(() => {
    if (championTeam?.id === userTeam.id) {
      return { badge: '🏆 Juara Turnamen', tone: 'text-amber-300', detail: 'Kampiun Resmi' };
    }
    if (!isUserParticipating) {
      return { badge: 'Tidak Berpartisipasi', tone: 'text-slate-400', detail: 'Zona turnamen berbeda' };
    }
    if (
      worldCup.currentStage === 'QUARTER_FINAL' ||
      worldCup.currentStage === 'SEMI_FINAL' ||
      worldCup.currentStage === 'FINAL' ||
      worldCup.currentStage === 'COMPLETED'
    ) {
      if (activeUserMatch) {
        return {
          badge: `Lolos ${currentStageMeta.title.split('·').pop()?.trim() || 'Fase Gugur'}`,
          tone: 'text-emerald-300',
          detail: 'Aktif di Babak Gugur',
        };
      }
      return {
        badge: 'Tersingkir',
        tone: 'text-rose-300',
        detail: 'Perjalanan Timnas berakhir',
      };
    }
    if (worldCup.currentStage.startsWith('QUAL_') && userTeam.qualGroup) {
      const qRows = calculateWorldCupQualStandings(
        worldCup.teams,
        worldCup.matches,
        userTeam.qualGroup
      );
      const rank = qRows.findIndex((r) => r.teamId === userTeam.id) + 1;
      const row = qRows[rank - 1];
      return {
        badge: `Zona ${userTeam.qualGroup} · Peringkat #${rank || '-'} (${row?.points ?? 0} Pts)`,
        tone: rank > 0 && rank <= 2 ? 'text-emerald-300' : 'text-amber-300',
        detail: rank > 0 && rank <= 2 ? 'Jalur Lolos Putaran Final' : 'Kejar Top 2 Zona',
      };
    }
    if (userTeam.group) {
      const gRows = calculateWorldCupGroupStandings(
        worldCup.teams,
        worldCup.matches,
        userTeam.group
      );
      const rank = gRows.findIndex((r) => r.teamId === userTeam.id) + 1;
      const row = gRows[rank - 1];
      return {
        badge: `Grup ${userTeam.group} · Peringkat #${rank || '-'} (${row?.points ?? 0} Pts)`,
        tone: rank > 0 && rank <= 2 ? 'text-emerald-300' : 'text-amber-300',
        detail: rank > 0 && rank <= 2 ? 'Zona Lolos 8 Besar' : 'Kejar Top 2 Grup',
      };
    }
    return { badge: 'Siap Bertanding', tone: 'text-slate-300', detail: worldCup.editionLabel };
  }, [
    championTeam,
    userTeam,
    isUserParticipating,
    worldCup.currentStage,
    worldCup.teams,
    worldCup.matches,
    worldCup.editionLabel,
    activeUserMatch,
    currentStageMeta.title,
  ]);

  const stageShortName =
    worldCup.currentStage === 'QUAL_MD1'
      ? 'Kualifikasi MD 1'
      : worldCup.currentStage === 'QUAL_MD2'
        ? 'Kualifikasi MD 2'
        : worldCup.currentStage === 'QUAL_MD3'
          ? 'Kualifikasi MD 3'
          : worldCup.currentStage === 'GROUP_MD1'
            ? 'Grup MD 1'
            : worldCup.currentStage === 'GROUP_MD2'
              ? 'Grup MD 2'
              : worldCup.currentStage === 'GROUP_MD3'
                ? 'Grup MD 3'
                : worldCup.currentStage === 'QUARTER_FINAL'
                  ? 'Perempat Final'
                  : worldCup.currentStage === 'SEMI_FINAL'
                    ? 'Semifinal'
                    : worldCup.currentStage === 'FINAL'
                      ? 'Grand Final'
                      : 'Edisi Baru';

  const stageButtonLabel =
    worldCup.currentStage === 'COMPLETED'
      ? '🔄 Gelar Edisi Baru'
      : activeUserMatch && !activeUserMatch.played
        ? `⚽ Mainkan ${stageShortName} (2D)`
        : `⏭️ Lanjutkan ${stageShortName}`;

  const topScorersList = Object.values(worldCup.topScorers).sort(
    (a, b) => b.goals - a.goals
  );

  const tournamentLeaderboards = useMemo(() => {
    const entries = worldCup.teams.flatMap((t) =>
      t.players.map((p) => {
        const apps = p.stats.apps;
        const passAtt = p.stats.passesAttempted;
        const passComp = p.stats.passesCompleted;
        const passAcc = passAtt > 0 ? Math.round((passComp / passAtt) * 100) : 0;
        const avgRating = apps > 0 ? p.stats.ratingSum / apps : 0;
        return {
          player: p,
          team: t,
          apps,
          goals: p.stats.goals,
          assists: p.stats.assists,
          passAtt,
          passComp,
          passAcc,
          avgRating,
        };
      })
    );
    return {
      assists: [...entries]
        .filter((e) => e.assists > 0)
        .sort((a, b) => b.assists - a.assists || b.goals - a.goals)
        .slice(0, 14),
      passes: [...entries]
        .filter((e) => e.passComp > 0)
        .sort((a, b) => b.passComp - a.passComp || b.passAcc - a.passAcc)
        .slice(0, 14),
      ratings: [...entries]
        .filter((e) => e.apps > 0)
        .sort((a, b) => b.avgRating - a.avgRating || b.goals - a.goals)
        .slice(0, 14),
    };
  }, [worldCup.teams]);

  const sortedUserSquad = useMemo(() => {
    const list = [...userTeam.players];
    if (squadSortBy === 'RATING') {
      return list.sort((a, b) => {
        const ra = a.stats.apps > 0 ? a.stats.ratingSum / a.stats.apps : 0;
        const rb = b.stats.apps > 0 ? b.stats.ratingSum / b.stats.apps : 0;
        return rb - ra || b.overall2015 - a.overall2015;
      });
    }
    if (squadSortBy === 'GOALS') {
      return list.sort(
        (a, b) => b.stats.goals - a.stats.goals || b.stats.assists - a.stats.assists
      );
    }
    if (squadSortBy === 'PASSES') {
      return list.sort(
        (a, b) =>
          b.stats.passesCompleted - a.stats.passesCompleted ||
          b.abilities.passing - a.abilities.passing
      );
    }
    return list;
  }, [userTeam.players, squadSortBy]);

  const hasQualMatches = worldCup.matches.some((m) => m.stage === 'QUALIFIER');
  const hasGroupMatches = worldCup.matches.some((m) => m.stage === 'GROUP');
  const effectiveQualZone: QualGroupId =
    selectedQualZone && worldCup.activeQualGroups.includes(selectedQualZone)
      ? selectedQualZone
      : userTeam.qualGroup || 'Q1';

  const scheduleGroupOptions = useMemo(() => {
    const opts: string[] = [];
    for (const q of worldCup.activeQualGroups) opts.push(`QUAL:${q}`);
    for (const g of worldCup.activeGroups) opts.push(`GRP:${g}`);
    return opts;
  }, [worldCup.activeQualGroups, worldCup.activeGroups]);

  const filteredScheduleMatches = useMemo(() => {
    const q = scheduleSearch.trim().toLowerCase();
    return worldCup.matches
      .filter((m) => {
        if (scheduleStageFilter !== 'ALL') {
          if (scheduleStageFilter === 'FINAL') {
            if (m.stage !== 'FINAL' && m.stage !== 'THIRD_PLACE') return false;
          } else if (m.stage !== scheduleStageFilter) {
            return false;
          }
        }
        if (scheduleGroupFilter !== 'ALL') {
          if (scheduleGroupFilter.startsWith('QUAL:')) {
            if (m.qualGroup !== scheduleGroupFilter.slice(5)) return false;
          } else if (scheduleGroupFilter.startsWith('GRP:')) {
            if (m.group !== scheduleGroupFilter.slice(4)) return false;
          }
        }
        if (scheduleOnlyUser) {
          if (
            m.homeTeamId !== worldCup.userTeamId &&
            m.awayTeamId !== worldCup.userTeamId
          ) {
            return false;
          }
        }
        if (q) {
          const ht = teamMap.get(m.homeTeamId);
          const at = teamMap.get(m.awayTeamId);
          const hay = `${ht?.name || ''} ${ht?.code || ''} ${at?.name || ''} ${at?.code || ''} ${m.stageLabel}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const stageOrder = (st: WorldCupMatch['stage']) =>
          st === 'QUALIFIER'
            ? 1
            : st === 'GROUP'
              ? 2
              : st === 'QUARTER_FINAL'
                ? 3
                : st === 'SEMI_FINAL'
                  ? 4
                  : st === 'THIRD_PLACE'
                    ? 5
                    : 6;
        const diff = stageOrder(a.stage) - stageOrder(b.stage);
        if (diff !== 0) return diff;
        return a.matchday - b.matchday;
      });
  }, [
    worldCup.matches,
    worldCup.userTeamId,
    scheduleStageFilter,
    scheduleGroupFilter,
    scheduleOnlyUser,
    scheduleSearch,
    teamMap,
  ]);

  const inspectedScheduleMatch = useMemo(() => {
    if (inspectedScheduleMatchId) {
      const exact = worldCup.matches.find((m) => m.id === inspectedScheduleMatchId);
      if (exact) return exact;
    }
    return (
      activeUserMatch ||
      filteredScheduleMatches.find((m) => m.played) ||
      filteredScheduleMatches[0] ||
      worldCup.matches[0] ||
      null
    );
  }, [
    inspectedScheduleMatchId,
    worldCup.matches,
    activeUserMatch,
    filteredScheduleMatches,
  ]);

  const inspectedScheduleFixture = useMemo(() => {
    if (!inspectedScheduleMatch) return null;
    const isKo =
      inspectedScheduleMatch.stage !== 'QUALIFIER' &&
      inspectedScheduleMatch.stage !== 'GROUP';
    return intlMatchToFixture(inspectedScheduleMatch, isKo);
  }, [inspectedScheduleMatch]);

  const groupedNations = useMemo(
    () => [
      {
        label: 'AFC & Asia Tenggara (AFF)',
        teams: worldCup.teams.filter((t) => t.confederation === 'AFC'),
      },
      {
        label: 'UEFA (Eropa)',
        teams: worldCup.teams.filter((t) => t.confederation === 'UEFA'),
      },
      {
        label: 'CONMEBOL (Amerika Selatan)',
        teams: worldCup.teams.filter((t) => t.confederation === 'CONMEBOL'),
      },
      {
        label: 'CAF (Afrika)',
        teams: worldCup.teams.filter((t) => t.confederation === 'CAF'),
      },
      {
        label: 'CONCACAF (Amerika Utara)',
        teams: worldCup.teams.filter((t) => t.confederation === 'CONCACAF'),
      },
    ],
    [worldCup.teams]
  );

  const isFullscreenTab = subTab === 'MATCH_2D' || subTab === 'TACTICS';

  return (
    <div
      data-testid="world-cup-view"
      className="relative w-full max-w-full h-[100dvh] overflow-hidden bg-[#050C17] flex flex-col select-none text-slate-100"
    >
      {/* Atmospheric World Cup Golden-Emerald Stadium Backdrop */}
      <div
        data-testid="wc-atmosphere-backdrop"
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden opacity-90"
        style={{
          background:
            'radial-gradient(ellipse 80% 45% at 50% 0%, rgba(250, 204, 21, 0.14), transparent 62%), radial-gradient(ellipse 65% 45% at 80% 15%, rgba(16, 185, 129, 0.14), transparent 60%)',
        }}
      >
        <svg
          viewBox="0 0 1200 420"
          className="w-full h-72 object-cover opacity-20"
          preserveAspectRatio="xMidYMin slice"
        >
          <circle cx="600" cy="145" r="130" fill="none" stroke="#FACC15" strokeWidth="1.2" />
          <ellipse cx="600" cy="145" rx="65" ry="130" fill="none" stroke="#34D399" strokeWidth="1" />
          <line x1="470" y1="145" x2="730" y2="145" stroke="#FACC15" strokeWidth="1" strokeDasharray="4 6" />
        </svg>
      </div>

      {/* ==================== DEDICATED TIMNAS TOP BAR ==================== */}
      <header className="h-13 shrink-0 bg-[#081224]/95 backdrop-blur-md border-b border-amber-400/25 px-2.5 sm:px-5 flex items-center justify-between gap-2 z-30 w-full min-w-0">
        <button
          type="button"
          onClick={() => {
            const locked =
              worldCup.matches.some((m) => m.played) &&
              worldCup.currentStage !== 'COMPLETED';
            if (locked) return;
            soundEngine.playUiClick();
            setShowNationPickerModal(true);
          }}
          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer hover:opacity-90 transition-opacity"
        >
          <div className="w-8 h-8 rounded-lg bg-amber-400/15 border border-amber-400/40 flex items-center justify-center text-base shrink-0">
            🌍
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-mono font-bold text-amber-400 uppercase tracking-wider truncate flex items-center gap-1.5">
              <span className="px-1.5 py-0.2 rounded bg-amber-400 text-slate-950 font-black">
                {activeBrandMeta.governingBody}
              </span>
              <span className="truncate">{activeBrandMeta.officialBrandName}</span>
            </div>
            <div className="font-display text-sm sm:text-lg font-bold text-white leading-tight flex items-center gap-1.5 truncate">
              <CountryFlag
                country={userTeam.code}
                className="w-4 h-3 shrink-0"
              />
              <span className="truncate">{userTeam.name}</span>
              <span className="text-[10px] font-mono text-emerald-400 shrink-0">
                OVR {userTeam.overall} · {userFormationShape.shortLabel}
              </span>
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {onBackToTitle && (
            <button
              type="button"
              data-testid="wc-back-to-title-btn"
              onClick={() => {
                soundEngine.playUiClick();
                onBackToTitle();
              }}
              className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-lg bg-white/[0.06] hover:bg-white/12 border border-white/10 text-slate-200 hover:text-white text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5"
            >
              <span>🏠</span>
              <span>Menu Utama</span>
            </button>
          )}
        </div>
      </header>

      {/* ==================== DESKTOP 6-TAB NAVIGATION STRIP ==================== */}
      <div className="hidden md:flex shrink-0 bg-[#08101E] border-b border-white/[0.07] px-5 py-2 items-center justify-between gap-3">
        <div className="grid grid-cols-6 gap-1 bg-[#060C17] p-1 rounded-xl border border-white/[0.07] w-full max-w-4xl">
          {[
            { id: 'TOURNAMENT', label: '🌍 Turnamen' },
            { id: 'SCHEDULE', label: '📅 Jadwal & Laga' },
            { id: 'MATCH_2D', label: '⚽ Laga 2D' },
            { id: 'TACTICS', label: '📋 Taktik' },
            { id: 'SQUAD', label: '👕 Skuad & Stats' },
            { id: 'HISTORY', label: '🏆 Juara Dunia' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              data-testid={`wc-subtab-${t.id.toLowerCase()}`}
              onClick={() => {
                soundEngine.playUiClick();
                setSubTab(t.id as typeof subTab);
              }}
              className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer truncate ${
                subTab === t.id
                  ? 'bg-amber-400 text-slate-950 font-bold shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {(!activeUserMatch || activeUserMatch.played) && (
            <button
              type="button"
              data-testid="wc-header-sim-stage-btn"
              onClick={() => {
                soundEngine.playWhistle(false);
                setLastPlayedIntlMatchId(null);
                if (worldCup.currentStage === 'COMPLETED') {
                  onRedrawTournament();
                } else {
                  onSimulateNextStage();
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              {stageButtonLabel}
            </button>
          )}
        </div>
      </div>

      {/* ==================== COMPACT FM STAGE & STATUS RIBBON ==================== */}
      {!isFullscreenTab && (
        <div
          data-testid="wc-competition-context-bar"
          className="shrink-0 bg-[#07101E]/95 border-b border-white/[0.08] px-2.5 sm:px-5 py-1.5 flex items-center justify-between gap-2 z-20"
        >
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] min-w-0 leading-snug">
            <span className="px-1.5 py-0.2 rounded bg-amber-400/20 border border-amber-400/40 font-mono text-[10px] font-bold text-amber-300 shrink-0">
              {activeBrandMeta.governingBody}
            </span>
            <span className="font-display font-bold text-white">
              {activeBrandMeta.shortBrand}
            </span>
            <span className="text-slate-600">·</span>
            <span
              data-testid="wc-active-calendar-window"
              className="font-mono text-sky-300 font-semibold"
            >
              📅 {activeScheduleWindow.windowCode} ({activeScheduleWindow.dateRangeLabel})
            </span>
            <span className="text-slate-600">·</span>
            <span
              data-testid="wc-active-stage-label"
              className="font-mono font-bold text-amber-300"
            >
              {currentStageMeta.title}
            </span>
            <span className="text-slate-600">·</span>
            <span className={`font-semibold ${userStandingStatus.tone}`}>
              {userStandingStatus.badge}
            </span>
            {activeUserMatch && (
              <>
                <span className="text-slate-600">·</span>
                <span className="font-mono text-emerald-300">
                  VS{' '}
                  {teamMap.get(
                    activeUserMatch.homeTeamId === userTeam.id
                      ? activeUserMatch.awayTeamId
                      : activeUserMatch.homeTeamId
                  )?.name || '-'}
                </span>
              </>
            )}
          </div>

          {/* Compact FM Breadcrumb Stepper */}
          <div className="hidden sm:flex items-center gap-1 shrink-0">
            {stagePipeline.map((step, idx) => {
              const activeIdx = stagePipeline.findIndex(
                (s) => s.key === currentStageMeta.stepKey
              );
              const isDone =
                worldCup.currentStage === 'COMPLETED' ||
                (activeIdx >= 0 && idx < activeIdx);
              const isCur = step.key === currentStageMeta.stepKey;
              return (
                <div
                  key={step.key}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono whitespace-nowrap border ${
                    isCur
                      ? 'bg-amber-400 text-slate-950 border-amber-300 font-bold'
                      : isDone
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35 font-semibold'
                        : 'bg-[#060C17] text-slate-500 border-white/[0.06]'
                  }`}
                >
                  {isDone ? '✓ ' : ''}
                  {step.label}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== WORKSPACE ==================== */}
      <div
        className={`flex-1 min-h-0 w-full max-w-full ${
          isFullscreenTab
            ? 'overflow-y-auto md:overflow-hidden flex flex-col'
            : 'overflow-y-auto overflow-x-hidden p-2.5 sm:p-5 pb-20 md:pb-6'
        }`}
      >
        {/* SUB-TAB A: LIVE 2D MATCH FOR NATIONAL TEAM (kept mounted when fixture exists so Taktik tweaks never reset live matches) */}
        {displayedFixture && (
          <div
            className={
              subTab === 'MATCH_2D'
                ? 'w-full h-full min-h-0 flex-1 flex flex-col p-2 sm:p-3 overflow-y-auto lg:overflow-hidden gap-1.5'
                : 'hidden'
            }
          >
            <div className="shrink-0 bg-[#081224] border border-amber-400/25 rounded-xl px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span>{activeTournamentMeta.icon}</span>
                <span className="font-bold text-white truncate">
                  {worldCup.editionLabel}
                </span>
                <span className="text-slate-600">·</span>
                <span className="font-mono text-amber-300 font-semibold truncate">
                  {displayedIntlMatch?.stageLabel || currentStageMeta.title}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {lastPlayedIntlMatchId &&
                  displayedIntlMatch &&
                  displayedIntlMatch.id === lastPlayedIntlMatchId &&
                  displayedIntlMatch.played && (
                    <button
                      type="button"
                      data-testid="btn-wc-go-next-active-match"
                      onClick={() => {
                        soundEngine.playUiClick();
                        const hadNextUserMatch =
                          Boolean(activeUserMatch) &&
                          activeUserMatch?.id !== displayedIntlMatch?.id;
                        setLastPlayedIntlMatchId(null);
                        if (!hadNextUserMatch) {
                          setSubTab('TOURNAMENT');
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-bold cursor-pointer shadow"
                    >
                      {activeUserMatch &&
                      activeUserMatch.id !== displayedIntlMatch.id
                        ? `⏭️ Laga Berikutnya (${activeUserMatch.stageLabel}) →`
                        : worldCup.currentStage === 'COMPLETED'
                          ? '🏆 Lihat Podium Juara →'
                          : `🌍 Klasemen & ${stageShortName} →`}
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setSubTab('SCHEDULE');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-semibold text-sky-300 cursor-pointer"
                >
                  📅 Jadwal &amp; Laga Lain
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setSubTab('TOURNAMENT');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-semibold text-amber-300 cursor-pointer"
                >
                  🌍 Klasemen &amp; Bagan
                </button>
              </div>
            </div>
            <div className="flex-1 min-h-0">
              <MatchPitch2D
                fixture={displayedFixture}
                homeClub={displayedHomeClub}
                awayClub={displayedAwayClub}
                clubs={intlClubs}
                allFixtures={allIntlFixtures}
                userClubId={`nat-${worldCup.userTeamId}`}
                settings={settings}
                isTabActive={subTab === 'MATCH_2D'}
                completedActionLabel={
                  activeUserMatch &&
                  activeUserMatch.id !== displayedIntlMatch?.id
                    ? `⏭️ Lanjut ke ${activeUserMatch.stageLabel} →`
                    : worldCup.currentStage === 'COMPLETED'
                      ? '🏆 Lihat Podium Juara →'
                      : `🌍 Klasemen & ${stageShortName} →`
                }
                onUpdateUserTactics={onUpdateTeamTactics}
                onCompleteMatchday={(liveOverride) => {
                  if (displayedIntlMatch && !displayedIntlMatch.played) {
                    setLastPlayedIntlMatchId(displayedIntlMatch.id);
                    onSimulateNextStage(liveOverride);
                  }
                }}
                onAdvanceToNextWeek={() => {
                  const hadNextUserMatch =
                    Boolean(activeUserMatch) &&
                    activeUserMatch?.id !== displayedIntlMatch?.id;
                  setLastPlayedIntlMatchId(null);
                  if (!hadNextUserMatch) {
                    setSubTab('TOURNAMENT');
                  }
                }}
                onOpenTacticsModal={() => setSubTab('TACTICS')}
              />
            </div>
          </div>
        )}

        {subTab === 'MATCH_2D' && !displayedFixture && (
          <div className="w-full h-full min-h-0 flex-1 flex flex-col p-2 sm:p-3 overflow-y-auto lg:overflow-hidden">
            <div
              data-testid="intl-non-participating-card"
              className="max-w-2xl mx-auto my-auto w-full bg-[#0A1324] border border-amber-400/35 rounded-2xl p-5 sm:p-7 shadow-2xl space-y-4 text-center"
            >
              <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center">
                <CountryFlag
                  country={userTeam.code}
                  className="w-9 h-6 rounded-sm"
                />
              </div>
              <div className="space-y-1.5">
                <div className="text-[11px] font-mono font-bold text-amber-400 uppercase tracking-wider">
                  TIMNAS {userTeam.name.toUpperCase()} TIDAK BERTANDING DI BABAK INI
                </div>
                <h3 className="font-display text-2xl sm:text-3xl font-bold text-white">
                  {worldCup.currentStage === 'COMPLETED'
                    ? `${worldCup.editionLabel} Telah Tuntas`
                    : !isUserParticipating
                    ? `Timnas ${userTeam.name} Tidak Tergabung di ${worldCup.editionLabel}`
                    : `Timnas ${userTeam.name} Tidak Lolos ke Babak Ini`}
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-lg mx-auto">
                  {!isUserParticipating
                    ? `Turnamen ${worldCup.editionLabel} diikuti oleh negara zona terkait. Kamu tidak dipaksa menonton atau mengendalikan laga negara lain — ganti negara peserta atau pilih turnamen lain seperti Kualifikasi Piala Dunia (48 Negara) atau Piala AFF!`
                    : worldCup.currentStage === 'COMPLETED'
                    ? 'Seluruh babak turnamen telah selesai. Klik Gelar Edisi Baru atau pilih turnamen internasional lainnya.'
                    : 'Negaramu tidak melaju ke babak ini. Kamu dapat mensimulasikan babak turnamen ini hingga selesai tanpa harus memainkan laga tim lain.'}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-2">
                <button
                  type="button"
                  data-testid="btn-intl-sim-rest-stage"
                  onClick={() => {
                    soundEngine.playWhistle(false);
                    setLastPlayedIntlMatchId(null);
                    if (worldCup.currentStage === 'COMPLETED') {
                      onRedrawTournament();
                    } else {
                      onSimulateNextStage();
                    }
                  }}
                  className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-base font-bold cursor-pointer"
                >
                  {stageButtonLabel}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setSubTab('TACTICS');
                  }}
                  className="px-4 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-xs font-semibold text-emerald-300 cursor-pointer"
                >
                  📋 Atur Taktik ({userTeam.tactics.formation})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setSubTab('TOURNAMENT');
                  }}
                  className="px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/12 border border-white/10 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  Lihat Klasemen &amp; Pilih Turnamen
                </button>
              </div>

              {worldCup.matches.length > 0 && (
                <div className="pt-3 border-t border-white/[0.07] space-y-2 text-left">
                  <div className="text-[11px] font-mono text-slate-400 uppercase flex items-center justify-between">
                    <span>
                      Jadwal &amp; Hasil Pertandingan Negara Lain ({currentStageMeta.title})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setSubTab('SCHEDULE');
                      }}
                      className="text-emerald-400 hover:underline cursor-pointer"
                    >
                      Lihat Semua Jadwal →
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
                    {worldCup.matches.slice(-12).map((m) => {
                      const h = teamMap.get(m.homeTeamId);
                      const a = teamMap.get(m.awayTeamId);
                      return (
                        <div
                          key={m.id}
                          className="px-2.5 py-1.5 rounded-lg bg-[#060C17] border border-white/[0.06] flex items-center justify-between text-[11px] gap-2"
                        >
                          <span className="text-slate-200 truncate font-medium">
                            {h?.code} vs {a?.code}{' '}
                            <span className="text-[10px] text-slate-500">
                              ({m.stageLabel})
                            </span>
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`font-mono font-bold ${
                                m.played ? 'text-emerald-400' : 'text-slate-500'
                              }`}
                            >
                              {m.played
                                ? `${m.homeGoals} - ${m.awayGoals}`
                                : 'VS'}
                            </span>
                            {m.played && (
                              <button
                                type="button"
                                onClick={() => setReplayIntlMatch(m)}
                                className="px-1.5 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-[10px] font-mono font-bold text-emerald-300 cursor-pointer"
                              >
                                🎬 Replay 2D
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* SUB-TAB B: TACTICS & 20-SLOT FM FORMATION BOARD FOR NATIONAL TEAM */}
        {subTab === 'TACTICS' && (
          <div className="w-full h-full min-h-0 flex-1 overflow-y-auto">
            <TacticsBoardView
              club={userTeamClub}
              onUpdateTactics={onUpdateTeamTactics}
              onSwapPlayers={onSwapPlayers}
              onDropPlayerToSlot={onDropPlayerToSlot}
              onAutoFillLineup={onAutoFillLineup}
            />
          </div>
        )}

        {/* SUB-TAB C: TOURNAMENT STANDINGS / QUALIFICATION / BRACKET */}
        {subTab === 'TOURNAMENT' && (
          <div className="max-w-[1380px] mx-auto space-y-3 w-full min-w-0">
            {/* FM 2024 International Command Strip (Compact Tournament Tabs + Nation Dossier + Match Actions) */}
            <div className="bg-[#0A1324] border border-white/[0.08] rounded-xl p-2.5 sm:p-3.5 shadow-xl w-full min-w-0 space-y-2.5">
              {/* Row 1: 6 International Tournaments Grid/Strip (Zero Clipping on Mobile) */}
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5">
                {INTL_TOURNAMENT_LIST.map((tour) => {
                  const isActive = worldCup.tournamentType === tour.id;
                  return (
                    <button
                      key={tour.id}
                      type="button"
                      data-testid={`btn-intl-tour-${tour.id.toLowerCase()}`}
                      onClick={() => {
                        soundEngine.playUiClick();
                        setLastPlayedIntlMatchId(null);
                        onSelectTournament(tour.id);
                      }}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] sm:text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 min-w-0 ${
                        isActive
                          ? 'bg-amber-400 text-slate-950 border-amber-300 font-bold shadow-sm'
                          : 'bg-[#060C17] border-white/[0.07] text-slate-300 hover:border-amber-400/40 hover:text-white'
                      }`}
                    >
                      <span className="shrink-0">{tour.icon}</span>
                      <span className="truncate">{tour.shortName}</span>
                    </button>
                  );
                })}
              </div>

              {/* Row 2: FM Nation Dossier Card + Action Controls */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-2 border-t border-white/[0.07]">
                {(() => {
                  const isTeamLockedMidTournament =
                    worldCup.matches.some((m) => m.played) &&
                    worldCup.currentStage !== 'COMPLETED';
                  const topTeamStars = [...userTeam.players]
                    .sort((a, b) => b.overall2015 - a.overall2015)
                    .slice(0, 2);

                  return (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0 flex-1">
                      {/* Interactive FM Nation Selector Button */}
                      <button
                        type="button"
                        data-testid="btn-open-fm-nation-picker"
                        disabled={isTeamLockedMidTournament}
                        onClick={() => {
                          if (isTeamLockedMidTournament) return;
                          soundEngine.playUiClick();
                          setShowNationPickerModal(true);
                        }}
                        className={`flex items-center justify-between gap-3 bg-[#060C17] hover:bg-[#091326] border rounded-xl px-3 py-2 text-left transition-colors min-w-0 sm:min-w-[270px] ${
                          isTeamLockedMidTournament
                            ? 'border-amber-400/25 opacity-90 cursor-not-allowed'
                            : 'border-emerald-500/35 hover:border-emerald-400 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CountryFlag
                            country={userTeam.code}
                            className="w-6 h-4 rounded-xs shrink-0 shadow"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-display text-base font-bold text-white truncate">
                                {userTeam.name}
                              </span>
                              <span className="px-1.5 py-0.2 rounded bg-emerald-500/15 border border-emerald-500/30 font-mono text-[10px] font-bold text-emerald-300">
                                OVR {userTeam.overall}
                              </span>
                              <span className="px-1.5 py-0.2 rounded bg-white/[0.06] font-mono text-[10px] text-slate-300">
                                {userTeam.confederation}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {userTeam.managerName} · {userFormationShape.label} ·{' '}
                              {topTeamStars
                                .map((p) => p.name.split(' ').pop())
                                .join(', ')}
                            </div>
                          </div>
                        </div>
                        <span className="px-2 py-1 rounded-lg bg-white/[0.06] border border-white/10 text-[10px] font-mono font-bold text-amber-300 shrink-0">
                          {isTeamLockedMidTournament ? '🔒 Terkunci' : 'Ganti ▾'}
                        </span>
                      </button>

                      {/* Accessible Select synced for automated tests */}
                      <label htmlFor="wc-team-select" className="sr-only">
                        Pilih Timnas
                      </label>
                      <select
                        id="wc-team-select"
                        data-testid="world-cup-team-select"
                        disabled={isTeamLockedMidTournament}
                        value={worldCup.userTeamId}
                        onChange={(e) => {
                          soundEngine.playUiClick();
                          setLastPlayedIntlMatchId(null);
                          onSelectUserTeam(e.target.value);
                          const chosen = worldCup.teams.find(
                            (x) => x.id === e.target.value
                          );
                          if (chosen?.qualGroup) {
                            setSelectedQualZone(chosen.qualGroup);
                          }
                        }}
                        className="sr-only"
                      >
                        {groupedNations.map((grp) => (
                          <optgroup key={grp.label} label={grp.label}>
                            {grp.teams.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name} ({t.code} · OVR {t.overall})
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>

                      {/* Next Match Opponent Pill */}
                      {activeUserMatch && (
                        <div className="px-3 py-1.5 rounded-xl bg-[#060C17] border border-white/[0.06] flex items-center justify-between sm:justify-start gap-2 text-xs min-w-0">
                          <span className="text-[10px] font-mono uppercase text-slate-400 shrink-0">
                            Laga Aktif:
                          </span>
                          <div className="flex items-center gap-1.5 font-bold text-white truncate">
                            <CountryFlag
                              country={
                                teamMap.get(activeUserMatch.homeTeamId)?.code ||
                                'ARG'
                              }
                              className="w-4 h-3 shrink-0"
                            />
                            <span className="truncate">
                              {teamMap.get(activeUserMatch.homeTeamId)?.code} vs{' '}
                              {teamMap.get(activeUserMatch.awayTeamId)?.code}
                            </span>
                            <CountryFlag
                              country={
                                teamMap.get(activeUserMatch.awayTeamId)?.code ||
                                'BRA'
                              }
                              className="w-4 h-3 shrink-0"
                            />
                          </div>
                          <span className="text-[10px] font-mono text-amber-300 shrink-0">
                            {stageShortName}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Clean Non-Truncated Action Buttons */}
                <div className="flex flex-wrap items-center gap-1.5 w-full lg:w-auto shrink-0">
                  {(!activeUserMatch || activeUserMatch.played) && (
                    <button
                      type="button"
                      data-testid="btn-wc-simulate-stage"
                      onClick={() => {
                        soundEngine.playWhistle(false);
                        setLastPlayedIntlMatchId(null);
                        if (worldCup.currentStage === 'COMPLETED') {
                          onRedrawTournament();
                        } else {
                          onSimulateNextStage();
                        }
                      }}
                      className="flex-1 sm:flex-initial px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xs sm:text-sm font-bold tracking-wide shadow-md cursor-pointer text-center leading-tight"
                    >
                      {stageButtonLabel}
                    </button>
                  )}

                  <button
                    type="button"
                    data-testid="btn-wc-open-tactics"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setSubTab('TACTICS');
                    }}
                    className="px-3 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 font-display text-xs sm:text-sm font-bold tracking-wide cursor-pointer text-center whitespace-nowrap"
                  >
                    📋 Taktik ({userFormationShape.shortLabel})
                  </button>

                  {(!worldCup.matches.some((m) => m.played) ||
                    worldCup.currentStage === 'COMPLETED') && (
                    <button
                      type="button"
                      data-testid="btn-wc-auto-redraw"
                      onClick={() => {
                        soundEngine.playUiClick(1.1);
                        setLastPlayedIntlMatchId(null);
                        onRedrawTournament();
                      }}
                      className="px-2.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/12 border border-white/10 text-xs font-semibold text-slate-200 cursor-pointer text-center whitespace-nowrap"
                    >
                      {worldCup.currentStage === 'COMPLETED'
                        ? '🏆 Edisi Baru'
                        : '🎱 Undi Ulang'}
                    </button>
                  )}
                </div>
              </div>

              {/* Draw / Stage Notification Banner */}
              {worldCup.drawNotification && (
                <div
                  data-testid="wc-draw-notification-banner"
                  className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-between gap-2 text-xs text-emerald-200 w-full min-w-0"
                >
                  <span className="font-medium leading-snug break-words min-w-0 flex-1">
                    {worldCup.drawNotification}
                  </span>
                  <button
                    type="button"
                    onClick={onDismissNotification}
                    className="text-slate-300 hover:text-white font-mono text-xs px-1.5 cursor-pointer shrink-0"
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* Champion Celebration Banner + Next Career Cycle Progression */}
              {championTeam && (
                <div
                  data-testid="wc-champion-banner"
                  className="p-3 rounded-xl bg-amber-400/20 border border-amber-400/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 w-full min-w-0"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CountryFlag
                      country={championTeam.code}
                      className="w-6 h-4 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono font-bold text-amber-300 uppercase">
                        👑 JUARA RESMI {activeBrandMeta.officialBrandName.toUpperCase()}
                      </div>
                      <div className="font-display text-lg sm:text-2xl font-bold text-white truncate">
                        Tim Nasional {championTeam.name} ({championTeam.code}) · {activeBrandMeta.officialTrophyName}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      data-testid="btn-wc-next-cycle-tournament"
                      onClick={() => {
                        soundEngine.playWhistle(false);
                        setLastPlayedIntlMatchId(null);
                        onSelectTournament(nextCareerCycle.nextType);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display text-xs sm:text-sm font-bold cursor-pointer shadow-md"
                    >
                      ⏭️ {nextCareerCycle.cycleTransitionLabel} →
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* OFFICIAL TOURNAMENT BRAND, REAL-WORLD CAREER CYCLE & CALENDAR SCHEDULE BREAKDOWN */}
            <div
              data-testid="wc-official-brand-schedule-card"
              className="bg-[#0A1324] border border-amber-400/30 rounded-2xl p-3 sm:p-4 shadow-xl space-y-3"
            >
              {/* Top Row: Official Tournament Brand Identity & Confederation Rules */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-white/[0.07]">
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className="w-11 h-11 rounded-xl border flex flex-col items-center justify-center shrink-0 font-mono font-black text-[10px] shadow-md"
                    style={{
                      borderColor: activeBrandMeta.accentHex,
                      backgroundColor: 'rgba(15, 23, 42, 0.9)',
                      color: activeBrandMeta.accentHex,
                    }}
                  >
                    <span className="text-base leading-none">{activeTournamentMeta.icon}</span>
                    <span className="mt-0.5 tracking-tighter">{activeBrandMeta.governingBody}</span>
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                      <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-black uppercase">
                        LISENSI RESMI {activeBrandMeta.governingBody}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-white/[0.06] text-emerald-300 font-semibold">
                        🏆 {activeBrandMeta.officialTrophyName}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-white/[0.06] text-sky-300 font-semibold">
                        📅 {activeBrandMeta.calendarSeasonWindow}
                      </span>
                    </div>
                    <h2
                      data-testid="wc-official-brand-title"
                      className="font-display text-lg sm:text-2xl font-bold text-white mt-1 leading-tight"
                    >
                      {activeBrandMeta.officialBrandName}
                    </h2>
                    <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                      <strong className="text-amber-300">Tuan Rumah &amp; Peserta:</strong>{' '}
                      {activeBrandMeta.hostEditionLabel} ({activeBrandMeta.participantSummary}) ·{' '}
                      <strong className="text-emerald-300">Format Dunia Nyata:</strong>{' '}
                      {activeBrandMeta.qualificationAndKnockoutRules}
                    </p>
                  </div>
                </div>

                {/* Real-World 3-Step Timnas Career Cycle Roadmap for Selected Nation */}
                <div className="bg-[#060C17] border border-white/[0.08] rounded-xl p-2.5 shrink-0 lg:max-w-md w-full">
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-1.5">
                    <span className="font-bold text-amber-300 uppercase">
                      🔄 SIKLUS KARIER TIMNAS {userTeam.name.toUpperCase()} ({userTeam.confederation})
                    </span>
                    <span className="text-emerald-400">Klik untuk Beralih</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                    {careerCycleRoadmap.map((step) => (
                      <button
                        key={step.tournamentType}
                        type="button"
                        data-testid={`wc-cycle-step-${step.tournamentType.toLowerCase()}`}
                        onClick={() => {
                          soundEngine.playUiClick();
                          setLastPlayedIntlMatchId(null);
                          onSelectTournament(step.tournamentType);
                        }}
                        className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
                          step.isCurrent
                            ? 'bg-amber-400/20 border-amber-400 text-white'
                            : 'bg-[#0A1324] border-white/[0.06] text-slate-300 hover:border-emerald-400/50'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[9px] font-mono">
                          <span className="text-amber-300 font-bold">
                            TAHAP {step.stepNumber} · {step.governingBody}
                          </span>
                          {step.isCurrent && (
                            <span className="px-1 rounded bg-amber-400 text-slate-950 font-black">
                              AKTIF
                            </span>
                          )}
                        </div>
                        <div className="font-display text-xs font-bold text-white truncate mt-0.5">
                          {step.brandTitle}
                        </div>
                        <div className="text-[9px] text-slate-400 truncate">
                          {step.roleLabel}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Bottom Row: Pembagian Jadwal Kalender Resmi (Real-World Matchday Windows) */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono font-bold text-emerald-300 uppercase tracking-wider">
                    📅 PEMBAGIAN JADWAL KALENDER RESMI ({activeBrandMeta.shortBrand})
                  </span>
                  <span className="font-mono text-xs text-amber-300">
                    Jadwal Saat Ini: {activeScheduleWindow.windowCode} · {activeScheduleWindow.dateRangeLabel} ({activeScheduleWindow.phaseTitle})
                  </span>
                </div>
                <div
                  data-testid="wc-schedule-windows-timeline"
                  className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5"
                >
                  {activeBrandMeta.scheduleWindows.map((win, idx) => {
                    const activeIdx = activeBrandMeta.scheduleWindows.findIndex(
                      (w) => w.stageKey === worldCup.currentStage
                    );
                    const isCompleted =
                      worldCup.currentStage === 'COMPLETED' ||
                      (activeIdx >= 0 && idx < activeIdx);
                    const isCurrent = win.stageKey === worldCup.currentStage;
                    return (
                      <div
                        key={win.stageKey}
                        className={`px-2.5 py-1.5 rounded-lg border text-left transition-colors ${
                          isCurrent
                            ? 'bg-amber-400/20 border-amber-400 text-white shadow-sm'
                            : isCompleted
                              ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
                              : 'bg-[#060C17] border-white/[0.06] text-slate-400'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[9px] font-mono">
                          <span className="font-bold text-amber-300 truncate">
                            {win.windowCode}
                          </span>
                          <span className="shrink-0 font-bold">
                            {isCurrent ? '● AKTIF' : isCompleted ? '✓ SELESAI' : ''}
                          </span>
                        </div>
                        <div className="font-mono text-[11px] font-bold text-white truncate mt-0.5">
                          {win.dateRangeLabel}
                        </div>
                        <div className="text-[10px] text-slate-300 truncate">
                          {win.phaseTitle}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* QUALIFICATION ZONES SECTION (Visible for WORLD_CUP_FULL) */}
            {hasQualMatches && worldCup.activeQualGroups.length > 0 && (
              <div
                data-testid="wc-qualification-section"
                className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-3 sm:p-4 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/[0.07] pb-2.5">
                  <div>
                    <h3 className="font-display text-lg sm:text-xl font-bold text-white">
                      🌐 Babak Kualifikasi Piala Dunia (8 Zona × 6 Negara = 48 Negara)
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      2 peringkat teratas tiap zona lolos ke Putaran Final 16 Besar
                      Piala Dunia.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {worldCup.activeQualGroups.map((qid) => (
                      <button
                        key={qid}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setSelectedQualZone(qid);
                        }}
                        className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold cursor-pointer ${
                          effectiveQualZone === qid
                            ? 'bg-emerald-500 text-slate-950'
                            : userTeam.qualGroup === qid
                            ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                            : 'bg-[#060C17] text-slate-400 border border-white/[0.06]'
                        }`}
                      >
                        {qid}
                        {userTeam.qualGroup === qid ? ' ★' : ''}
                      </button>
                    ))}
                  </div>
                </div>

                {(() => {
                  const zoneId = effectiveQualZone;
                  const rows = calculateWorldCupQualStandings(
                    worldCup.teams,
                    worldCup.matches,
                    zoneId
                  );
                  const zMatches = worldCup.matches.filter(
                    (m) => m.stage === 'QUALIFIER' && m.qualGroup === zoneId
                  );
                  return (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                      <div className="lg:col-span-7 overflow-x-auto min-w-0">
                        <div className="text-xs font-bold text-amber-300 mb-2">
                          {getQualZoneLabel(zoneId)} ({zoneId}) — Top 2 Lolos
                        </div>
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="text-[10px] font-mono text-slate-400 border-b border-white/[0.06]">
                              <th className="py-1.5 px-1">#</th>
                              <th className="py-1.5 px-1.5">NEGARA</th>
                              <th className="py-1.5 px-1 text-center">M</th>
                              <th className="py-1.5 px-1 text-center">GOL</th>
                              <th className="py-1.5 px-1 text-center">SG</th>
                              <th className="py-1.5 px-1 text-right">PTS</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/[0.05] text-xs font-mono">
                            {rows.map((r, idx) => {
                              const isQual = idx < 2;
                              const isUser = r.teamId === worldCup.userTeamId;
                              return (
                                <tr
                                  key={r.teamId}
                                  className={
                                    isUser
                                      ? 'bg-emerald-500/15'
                                      : isQual
                                      ? 'bg-white/[0.02]'
                                      : ''
                                  }
                                >
                                  <td className="py-1.5 px-1">
                                    <span
                                      className={`w-5 h-5 rounded-full inline-flex items-center justify-center text-[10px] font-bold ${
                                        isQual
                                          ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/40'
                                          : 'bg-slate-800 text-slate-400'
                                      }`}
                                    >
                                      {idx + 1}
                                    </span>
                                  </td>
                                  <td className="py-1.5 px-1.5 font-sans font-semibold text-white">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <CountryFlag
                                        country={r.code}
                                        className="w-4 h-3 shrink-0"
                                      />
                                      <span className="truncate">{r.teamName}</span>
                                    </div>
                                  </td>
                                  <td className="py-1.5 px-1 text-center text-slate-300">
                                    {r.played}
                                  </td>
                                  <td className="py-1.5 px-1 text-center text-slate-400">
                                    {r.gf}-{r.ga}
                                  </td>
                                  <td className="py-1.5 px-1 text-center text-slate-300">
                                    {r.gd > 0 ? `+${r.gd}` : r.gd}
                                  </td>
                                  <td className="py-1.5 px-1 text-right font-bold text-amber-300">
                                    {r.points}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      <div className="lg:col-span-5 space-y-1.5">
                        <div className="text-xs font-bold text-slate-300 mb-1">
                          Jadwal &amp; Hasil {zoneId}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5 max-h-60 overflow-y-auto pr-1">
                          {zMatches.map((m) => {
                            const h = teamMap.get(m.homeTeamId);
                            const a = teamMap.get(m.awayTeamId);
                            const involvesUser =
                              m.homeTeamId === worldCup.userTeamId ||
                              m.awayTeamId === worldCup.userTeamId;
                            return (
                              <div
                                key={m.id}
                                className={`w-full px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-1.5 text-[11px] transition-colors ${
                                  involvesUser
                                    ? 'bg-emerald-500/12 border-emerald-500/40'
                                    : 'bg-[#060C17] border-white/[0.05]'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    soundEngine.playUiClick();
                                    setInspectedScheduleMatchId(m.id);
                                    setSubTab('SCHEDULE');
                                  }}
                                  className="text-slate-200 font-medium truncate text-left hover:text-amber-300 cursor-pointer flex-1"
                                >
                                  {h?.code} vs {a?.code}
                                </button>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span className="text-[9px] font-mono text-sky-300 hidden sm:inline">
                                    {getMatchRealWorldDateBadge(worldCup.tournamentType, m)}
                                  </span>
                                  <span
                                    className={`font-mono font-bold ${
                                      m.played
                                        ? 'text-emerald-400'
                                        : 'text-slate-500'
                                    }`}
                                  >
                                    {m.played
                                      ? `${m.homeGoals} - ${m.awayGoals}`
                                      : `MD ${m.matchday}`}
                                  </span>
                                  {m.played && (
                                    <button
                                      type="button"
                                      data-testid={`wc-qual-replay-${m.id}`}
                                      onClick={() => {
                                        soundEngine.playUiClick();
                                        setReplayIntlMatch(m);
                                      }}
                                      className="px-1.5 py-0.5 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono font-extrabold text-[10px] cursor-pointer"
                                    >
                                      🎬 Replay
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* GROUP STAGE TABLES */}
            {hasGroupMatches && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {worldCup.activeGroups.map((grp) => {
                  const rows = calculateWorldCupGroupStandings(
                    worldCup.teams,
                    worldCup.matches,
                    grp
                  );
                  const grpMatches = worldCup.matches.filter(
                    (m) => m.stage === 'GROUP' && m.group === grp
                  );

                  return (
                    <div
                      key={grp}
                      className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-3 sm:p-4 shadow-xl space-y-2.5 min-w-0"
                    >
                      <div className="flex items-center justify-between border-b border-white/[0.07] pb-2 gap-2">
                        <h3 className="font-display text-lg sm:text-xl font-bold text-white truncate">
                          Grup {grp} · {worldCup.editionLabel}
                        </h3>
                        <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 font-mono text-[10px] font-bold text-emerald-400 shrink-0">
                          Top 2 Lolos
                        </span>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="text-[10px] font-mono text-slate-400 border-b border-white/[0.06]">
                              <th className="py-1.5 px-1">#</th>
                              <th className="py-1.5 px-1.5">NEGARA</th>
                              <th className="py-1.5 px-1 text-center">M</th>
                              <th className="py-1.5 px-1 text-center">GOL</th>
                              <th className="py-1.5 px-1 text-center">SG</th>
                              <th className="py-1.5 px-1 text-right">PTS</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/[0.05] text-xs font-mono">
                            {rows.map((r, idx) => {
                              const isQual = idx < 2;
                              const isUser = r.teamId === worldCup.userTeamId;
                              return (
                                <tr
                                  key={r.teamId}
                                  className={
                                    isUser
                                      ? 'bg-emerald-500/15'
                                      : isQual
                                      ? 'bg-white/[0.02]'
                                      : ''
                                  }
                                >
                                  <td className="py-2 px-1">
                                    <span
                                      className={`w-5 h-5 rounded-full inline-flex items-center justify-center text-[10px] font-bold ${
                                        isQual
                                          ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/40'
                                          : 'bg-slate-800 text-slate-400'
                                      }`}
                                    >
                                      {idx + 1}
                                    </span>
                                  </td>
                                  <td className="py-2 px-1.5 font-sans font-semibold text-white">
                                    <div className="flex items-center gap-1.5">
                                      <CountryFlag
                                        country={r.code}
                                        className="w-4 h-3 shrink-0"
                                      />
                                      <span className="truncate">{r.teamName}</span>
                                    </div>
                                  </td>
                                  <td className="py-2 px-1 text-center text-slate-300">
                                    {r.played}
                                  </td>
                                  <td className="py-2 px-1 text-center text-slate-400">
                                    {r.gf}-{r.ga}
                                  </td>
                                  <td className="py-2 px-1 text-center text-slate-300">
                                    {r.gd > 0 ? `+${r.gd}` : r.gd}
                                  </td>
                                  <td className="py-2 px-1 text-right font-bold text-amber-300">
                                    {r.points}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      <div className="pt-2 border-t border-white/[0.06] grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {grpMatches.map((m) => {
                          const h = teamMap.get(m.homeTeamId);
                          const a = teamMap.get(m.awayTeamId);
                          const involvesUser =
                            m.homeTeamId === worldCup.userTeamId ||
                            m.awayTeamId === worldCup.userTeamId;
                          return (
                            <div
                              key={m.id}
                              className={`w-full px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-1.5 text-[11px] transition-colors ${
                                involvesUser
                                  ? 'bg-emerald-500/12 border-emerald-500/40'
                                  : 'bg-[#060C17] border-white/[0.05]'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  soundEngine.playUiClick();
                                  setInspectedScheduleMatchId(m.id);
                                  setSubTab('SCHEDULE');
                                }}
                                className="text-slate-200 font-medium truncate text-left hover:text-amber-300 cursor-pointer flex-1"
                              >
                                {h?.code} vs {a?.code}
                              </button>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="text-[9px] font-mono text-sky-300 hidden sm:inline">
                                  {getMatchRealWorldDateBadge(worldCup.tournamentType, m)}
                                </span>
                                <span
                                  className={`font-mono font-bold ${
                                    m.played
                                      ? 'text-emerald-400'
                                      : 'text-slate-500'
                                  }`}
                                >
                                  {m.played
                                    ? `${m.homeGoals} - ${m.awayGoals}`
                                    : `MD ${m.matchday}`}
                                </span>
                                {m.played && (
                                  <button
                                    type="button"
                                    data-testid={`wc-group-replay-${m.id}`}
                                    onClick={() => {
                                      soundEngine.playUiClick();
                                      setReplayIntlMatch(m);
                                    }}
                                    className="px-1.5 py-0.5 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono font-extrabold text-[10px] cursor-pointer"
                                  >
                                    🎬 Replay
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* KNOCKOUT BRACKET SECTION */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
              {[
                {
                  stage: 'QUARTER_FINAL',
                  title: 'Perempat Final (8 Besar)',
                },
                {
                  stage: 'SEMI_FINAL',
                  title: 'Semifinal (4 Besar)',
                },
                {
                  stage: 'FINAL',
                  title: 'Final & Perebutan Juara 3',
                },
              ].map((col) => {
                const stageMatches = worldCup.matches.filter((m) =>
                  col.stage === 'FINAL'
                    ? m.stage === 'FINAL' || m.stage === 'THIRD_PLACE'
                    : m.stage === col.stage
                );

                return (
                  <div
                    key={col.stage}
                    className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-3.5 sm:p-4 space-y-2.5"
                  >
                    <h3 className="font-display text-base sm:text-lg font-bold text-amber-300 border-b border-white/[0.07] pb-2">
                      {col.title}
                    </h3>
                    {stageMatches.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-400 bg-[#060C17] rounded-xl border border-white/[0.05]">
                        Menunggu babak sebelumnya selesai.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {stageMatches.map((m) => {
                          const h = teamMap.get(m.homeTeamId);
                          const a = teamMap.get(m.awayTeamId);
                          return (
                            <div
                              key={m.id}
                              className="w-full p-2.5 rounded-xl bg-[#060C17] border border-white/[0.07] space-y-1.5"
                            >
                              <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 gap-2">
                                <span className="truncate">
                                  {m.stageLabel} ·{' '}
                                  <span className="text-sky-300">
                                    {getMatchRealWorldDateBadge(worldCup.tournamentType, m)}
                                  </span>
                                </span>
                                {m.played && (
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        soundEngine.playUiClick();
                                        setInspectedScheduleMatchId(m.id);
                                        setSubTab('SCHEDULE');
                                      }}
                                      className="text-sky-300 hover:underline cursor-pointer"
                                    >
                                      📊 Detail
                                    </button>
                                    <button
                                      type="button"
                                      data-testid={`wc-ko-replay-${m.id}`}
                                      onClick={() => {
                                        soundEngine.playUiClick();
                                        setReplayIntlMatch(m);
                                      }}
                                      className="px-2 py-0.5 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold cursor-pointer"
                                    >
                                      🎬 Replay 2D
                                    </button>
                                  </div>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  soundEngine.playUiClick();
                                  setInspectedScheduleMatchId(m.id);
                                  setSubTab('SCHEDULE');
                                }}
                                className="w-full flex items-center justify-between text-xs font-bold text-white gap-1.5 cursor-pointer"
                              >
                                <span className="flex items-center gap-1.5 min-w-0">
                                  <CountryFlag
                                    country={h?.code || 'FIFA'}
                                    className="w-4 h-3 shrink-0"
                                  />
                                  <span className="truncate">{h?.name}</span>
                                </span>
                                <span className="px-2 py-0.5 rounded bg-white/[0.07] font-mono text-amber-300 shrink-0">
                                  {m.played
                                    ? `${m.homeGoals} - ${m.awayGoals}`
                                    : 'VS'}
                                </span>
                                <span className="flex items-center gap-1.5 min-w-0 justify-end">
                                  <span className="truncate">{a?.name}</span>
                                  <CountryFlag
                                    country={a?.code || 'FIFA'}
                                    className="w-4 h-3 shrink-0"
                                  />
                                </span>
                              </button>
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
        )}

        {/* SUB-TAB SCHEDULE: FULL TOURNAMENT SCHEDULE, OTHER TEAMS' MATCHES & BOXSCORE + 2D REPLAY */}
        {subTab === 'SCHEDULE' && (
          <div
            data-testid="wc-schedule-tab"
            className="max-w-[1380px] mx-auto space-y-3.5"
          >
            {/* Filter Controls Card */}
            <div className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-3.5 sm:p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg sm:text-xl font-bold text-white">
                    📅 Jadwal Lengkap &amp; Hasil Tim Lain ({worldCup.editionLabel})
                  </h3>
                  <p className="text-xs text-slate-400">
                    Pantau seluruh pertandingan negara lain, cek statistik lengkap termasuk akurasi umpan, atau tonton ulang Replay 2D.
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="wc-schedule-only-user-btn"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setScheduleOnlyUser((v) => !v);
                  }}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer shrink-0 transition-colors ${
                    scheduleOnlyUser
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                      : 'bg-[#060C17] text-slate-300 border-white/10 hover:border-emerald-400/40'
                  }`}
                >
                  ⭐ Hanya Laga {userTeam.code}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  aria-label="Filter Tahap Turnamen"
                  data-testid="wc-schedule-stage-filter"
                  value={scheduleStageFilter}
                  onChange={(e) => {
                    soundEngine.playUiClick();
                    setScheduleStageFilter(
                      e.target.value as typeof scheduleStageFilter
                    );
                  }}
                  className="bg-[#060C17] border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-semibold"
                >
                  <option value="ALL">Semua Tahap Turnamen</option>
                  {hasQualMatches && (
                    <option value="QUALIFIER">Babak Kualifikasi</option>
                  )}
                  <option value="GROUP">Fase Grup</option>
                  <option value="QUARTER_FINAL">Perempat Final</option>
                  <option value="SEMI_FINAL">Semifinal</option>
                  <option value="FINAL">Final &amp; Juara 3</option>
                </select>

                <select
                  aria-label="Filter Grup atau Zona"
                  data-testid="wc-schedule-group-filter"
                  value={scheduleGroupFilter}
                  onChange={(e) => {
                    soundEngine.playUiClick();
                    setScheduleGroupFilter(e.target.value);
                  }}
                  className="bg-[#060C17] border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-semibold"
                >
                  <option value="ALL">Semua Grup &amp; Zona</option>
                  {scheduleGroupOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt.startsWith('QUAL:')
                        ? `Zona Kualifikasi ${opt.slice(5)}`
                        : `Grup ${opt.slice(4)}`}
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  data-testid="wc-schedule-search-input"
                  value={scheduleSearch}
                  onChange={(e) => setScheduleSearch(e.target.value)}
                  placeholder="Cari negara (mis. IDN, ARG, FRA)..."
                  className="bg-[#060C17] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400/50"
                />
              </div>
            </div>

            {/* 2-Column Match List + Selected Match Boxscore & Replay */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left 7 Cols: Match Feed */}
              <div className="lg:col-span-7 bg-[#0A1324] border border-white/[0.08] rounded-2xl p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs border-b border-white/[0.07] pb-2">
                  <span className="font-bold text-white">
                    Daftar Pertandingan ({filteredScheduleMatches.length})
                  </span>
                  <span className="font-mono text-[11px] text-amber-300">
                    Klik laga untuk detail statistik
                  </span>
                </div>

                {filteredScheduleMatches.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">
                    Tidak ada pertandingan yang cocok dengan filter ini.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-[540px] overflow-y-auto pr-1">
                    {filteredScheduleMatches.map((m) => {
                      const ht = teamMap.get(m.homeTeamId);
                      const at = teamMap.get(m.awayTeamId);
                      if (!ht || !at) return null;
                      const isSel = inspectedScheduleMatch?.id === m.id;
                      const isUserMatch =
                        m.homeTeamId === worldCup.userTeamId ||
                        m.awayTeamId === worldCup.userTeamId;
                      return (
                        <div
                          key={m.id}
                          className={`w-full p-2.5 rounded-xl border transition-colors ${
                            isSel
                              ? 'bg-amber-400/15 border-amber-400/70'
                              : isUserMatch
                                ? 'bg-emerald-500/10 border-emerald-500/35 hover:border-emerald-400'
                                : 'bg-[#060C17] border-white/[0.06] hover:border-white/20'
                          }`}
                        >
                          <button
                            type="button"
                            data-testid={`wc-schedule-row-${m.id}`}
                            onClick={() => {
                              soundEngine.playUiClick();
                              setInspectedScheduleMatchId(m.id);
                            }}
                            className="w-full text-left cursor-pointer"
                          >
                            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-1">
                              <span className="truncate">
                                {m.stageLabel} ·{' '}
                                <span className="text-sky-300">
                                  📅 {getMatchRealWorldDateBadge(worldCup.tournamentType, m)}
                                </span>
                                {isUserMatch ? ' · ★ TIMNASMU' : ''}
                              </span>
                              <span
                                className={
                                  m.played
                                    ? 'text-emerald-400 font-bold'
                                    : 'text-amber-300'
                                }
                              >
                                {m.played ? 'SELESAI' : 'DIJADWALKAN'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-white">
                              <span className="flex items-center gap-1.5 min-w-0 flex-1">
                                <CountryFlag
                                  country={ht.code}
                                  className="w-4 h-3 shrink-0"
                                />
                                <span className="truncate">{ht.name}</span>
                              </span>
                              <span className="px-2.5 py-0.5 rounded-lg bg-slate-900 border border-white/10 font-mono text-xs font-bold text-amber-300 shrink-0">
                                {m.played
                                  ? `${m.homeGoals} - ${m.awayGoals}`
                                  : 'VS'}
                              </span>
                              <span className="flex items-center gap-1.5 min-w-0 flex-1 justify-end text-right">
                                <span className="truncate">{at.name}</span>
                                <CountryFlag
                                  country={at.code}
                                  className="w-4 h-3 shrink-0"
                                />
                              </span>
                            </div>
                          </button>
                          {m.played && (
                            <div className="mt-1.5 pt-1.5 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-400">
                              <span>
                                Poss {m.homePossession ?? 50}%-
                                {m.awayPossession ?? 50}% · Umpan{' '}
                                {m.homePassAccuracy ?? 80}% vs{' '}
                                {m.awayPassAccuracy ?? 80}%
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    soundEngine.playUiClick();
                                    setInspectedScheduleMatchId(m.id);
                                  }}
                                  className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-sky-300 font-bold cursor-pointer"
                                >
                                  📊 Detail
                                </button>
                                <button
                                  type="button"
                                  data-testid={`wc-schedule-row-replay-${m.id}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    soundEngine.playUiClick();
                                    setInspectedScheduleMatchId(m.id);
                                    setReplayIntlMatch(m);
                                  }}
                                  className="px-2.5 py-0.5 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold cursor-pointer shadow-xs"
                                >
                                  🎬 Replay 2D
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right 5 Cols: Selected Match Boxscore & Replay */}
              <div className="lg:col-span-5 bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 space-y-3 h-fit">
                {inspectedScheduleMatch && inspectedScheduleFixture ? (
                  (() => {
                    const ht = teamMap.get(inspectedScheduleMatch.homeTeamId);
                    const at = teamMap.get(inspectedScheduleMatch.awayTeamId);
                    const isUserFixture =
                      inspectedScheduleMatch.homeTeamId === worldCup.userTeamId ||
                      inspectedScheduleMatch.awayTeamId === worldCup.userTeamId;
                    const fx = inspectedScheduleFixture;
                    return (
                      <>
                        <div className="flex items-center justify-between border-b border-white/[0.07] pb-2">
                          <span className="text-[10px] font-mono font-bold text-amber-400 uppercase">
                            {worldCup.editionLabel} ·{' '}
                            {inspectedScheduleMatch.stageLabel}
                          </span>
                          <span className="text-[10px] font-mono text-emerald-400">
                            {fx.played ? 'FULL TIME' : 'BELUM DIMAINKAN'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 bg-[#060C17] border border-white/[0.07] rounded-xl p-3">
                          <div className="flex flex-col items-center text-center min-w-0 flex-1 gap-1">
                            {ht && (
                              <CountryFlag
                                country={ht.code}
                                className="w-7 h-5"
                              />
                            )}
                            <span className="font-display text-sm font-bold text-white truncate max-w-full">
                              {ht?.name}
                            </span>
                            <span className="text-[10px] font-mono text-slate-400">
                              OVR {ht?.overall ?? 75}
                            </span>
                          </div>
                          <div className="px-3 py-1.5 rounded-xl bg-slate-900 border border-amber-400/30 font-mono text-xl font-black text-amber-300 shrink-0">
                            {fx.played
                              ? `${fx.homeGoals} : ${fx.awayGoals}`
                              : 'VS'}
                          </div>
                          <div className="flex flex-col items-center text-center min-w-0 flex-1 gap-1">
                            {at && (
                              <CountryFlag
                                country={at.code}
                                className="w-7 h-5"
                              />
                            )}
                            <span className="font-display text-sm font-bold text-white truncate max-w-full">
                              {at?.name}
                            </span>
                            <span className="text-[10px] font-mono text-slate-400">
                              OVR {at?.overall ?? 75}
                            </span>
                          </div>
                        </div>

                        {fx.played ? (
                          <>
                            <button
                              type="button"
                              data-testid="wc-schedule-replay-btn"
                              onClick={() => {
                                soundEngine.playUiClick();
                                setReplayIntlMatch(inspectedScheduleMatch);
                              }}
                              className="w-full min-h-[42px] py-2 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-extrabold text-xs tracking-wide shadow-md cursor-pointer transition-all"
                            >
                              🎬 Tonton Replay 2D Pertandingan Ini
                            </button>

                            <div
                              data-testid="wc-schedule-boxscore"
                              className="space-y-2 text-[11px] font-mono tabular-nums pt-1"
                            >
                              {[
                                {
                                  label: 'Penguasaan Bola',
                                  h: `${fx.homePossession}%`,
                                  a: `${fx.awayPossession}%`,
                                  pct: fx.homePossession,
                                },
                                {
                                  label: 'Expected Goals (xG)',
                                  h: String(fx.homeXg),
                                  a: String(fx.awayXg),
                                  pct:
                                    fx.homeXg + fx.awayXg > 0
                                      ? Math.round(
                                          (fx.homeXg / (fx.homeXg + fx.awayXg)) *
                                            100
                                        )
                                      : 50,
                                },
                                {
                                  label: 'Tembakan (On Target)',
                                  h: `${fx.homeShots} (${fx.homeShotsOnTarget})`,
                                  a: `${fx.awayShots} (${fx.awayShotsOnTarget})`,
                                  pct:
                                    fx.homeShots + fx.awayShots > 0
                                      ? Math.round(
                                          (fx.homeShots /
                                            (fx.homeShots + fx.awayShots)) *
                                            100
                                        )
                                      : 50,
                                },
                                {
                                  label: 'Umpan Sukses (Akurasi)',
                                  h:
                                    typeof fx.homePassesAttempted === 'number' &&
                                    fx.homePassesAttempted > 0
                                      ? `${fx.homePassAccuracy}% (${fx.homePassesCompleted ?? 0}/${fx.homePassesAttempted})`
                                      : `${fx.homePassAccuracy}%`,
                                  a:
                                    typeof fx.awayPassesAttempted === 'number' &&
                                    fx.awayPassesAttempted > 0
                                      ? `${fx.awayPassAccuracy}% (${fx.awayPassesCompleted ?? 0}/${fx.awayPassesAttempted})`
                                      : `${fx.awayPassAccuracy}%`,
                                  pct: Math.round(
                                    (fx.homePassAccuracy /
                                      Math.max(
                                        1,
                                        fx.homePassAccuracy + fx.awayPassAccuracy
                                      )) *
                                      100
                                  ),
                                },
                                {
                                  label: 'Dribble Sukses',
                                  h: String(fx.homeDribbles),
                                  a: String(fx.awayDribbles),
                                  pct:
                                    fx.homeDribbles + fx.awayDribbles > 0
                                      ? Math.round(
                                          (fx.homeDribbles /
                                            (fx.homeDribbles +
                                              fx.awayDribbles)) *
                                            100
                                        )
                                      : 50,
                                },
                                {
                                  label: 'Tekel Menang',
                                  h: String(fx.homeTackles),
                                  a: String(fx.awayTackles),
                                  pct:
                                    fx.homeTackles + fx.awayTackles > 0
                                      ? Math.round(
                                          (fx.homeTackles /
                                            (fx.homeTackles + fx.awayTackles)) *
                                            100
                                        )
                                      : 50,
                                },
                                {
                                  label: 'Penyelamatan Kiper',
                                  h: String(fx.homeSaves ?? 0),
                                  a: String(fx.awaySaves ?? 0),
                                  pct:
                                    (fx.homeSaves ?? 0) + (fx.awaySaves ?? 0) > 0
                                      ? Math.round(
                                          ((fx.homeSaves ?? 0) /
                                            ((fx.homeSaves ?? 0) +
                                              (fx.awaySaves ?? 0))) *
                                            100
                                        )
                                      : 50,
                                },
                              ].map((row) => (
                                <div key={row.label}>
                                  <div className="flex justify-between mb-0.5">
                                    <span className="text-emerald-400 font-bold">
                                      {row.h}
                                    </span>
                                    <span className="font-sans text-slate-400">
                                      {row.label}
                                    </span>
                                    <span className="text-sky-400 font-bold">
                                      {row.a}
                                    </span>
                                  </div>
                                  <div className="w-full h-1.5 bg-slate-950 rounded-full overflow-hidden flex">
                                    <div
                                      className="h-full bg-emerald-500"
                                      style={{ width: `${row.pct}%` }}
                                    />
                                    <div
                                      className="h-full bg-sky-500"
                                      style={{ width: `${100 - row.pct}%` }}
                                    />
                                  </div>
                                </div>
                              ))}
                            </div>

                            {fx.events.length > 0 && (
                              <div className="pt-2.5 border-t border-white/[0.07] space-y-1 max-h-44 overflow-y-auto pr-1">
                                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 uppercase mb-1">
                                  <span>Kronologi Gol &amp; Momen Kunci</span>
                                  <span className="text-emerald-400">
                                    Klik = Profil Pemain
                                  </span>
                                </div>
                                {fx.events.map((ev, i) => {
                                  const hClub = intlClubMap.get(fx.homeClubId);
                                  const aClub = intlClubMap.get(fx.awayClubId);
                                  const evPlayer =
                                    hClub?.players.find(
                                      (p) => p.id === ev.playerId
                                    ) ||
                                    aClub?.players.find(
                                      (p) => p.id === ev.playerId
                                    );
                                  const evClub =
                                    ev.teamId === fx.homeClubId
                                      ? hClub
                                      : aClub;
                                  return (
                                    <button
                                      key={i}
                                      type="button"
                                      onClick={() => {
                                        if (evPlayer && evClub) {
                                          soundEngine.playUiClick();
                                          setSelectedProfilePlayer({
                                            player: evPlayer,
                                            club: evClub,
                                          });
                                        }
                                      }}
                                      className="w-full text-left text-[11px] text-slate-200 bg-[#060C17] hover:bg-slate-900 border border-white/[0.05] hover:border-emerald-500/40 rounded-lg px-2 py-1 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                                    >
                                      <span>
                                        <span className="font-mono font-bold text-amber-400 mr-1.5">
                                          {ev.minute}&apos;
                                        </span>
                                        <span>{ev.description}</span>
                                      </span>
                                      {evPlayer && (
                                        <span className="text-[9px] font-mono text-emerald-400 shrink-0">
                                          👤 Profil
                                        </span>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </>
                        ) : (
                          <div className="space-y-3 text-center py-3">
                            <p className="text-xs text-slate-300 leading-relaxed">
                              Pertandingan ini belum dimainkan. Statistik lengkap &amp; replay 2D akan tersedia otomatis setelah tahap turnamen berjalan.
                            </p>
                          </div>
                        )}
                      </>
                    );
                  })()
                ) : (
                  <div className="py-10 text-center text-xs text-slate-400">
                    Pilih pertandingan dari daftar untuk melihat statistik lengkap.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* SUB-TAB D: GOLDEN BOOT, PASSING LEADERS & FULL 18-PLAYER NATIONAL SQUAD */}
        {subTab === 'SQUAD' && (
          <div className="max-w-[1380px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2">
                <h3 className="font-display text-xl font-bold text-white flex items-center gap-2">
                  <CountryFlag country={userTeam.code} className="w-5 h-3.5" />
                  <span>Skuad Timnas {userTeam.name} (18 Pemain)</span>
                </h3>
                <div className="flex items-center gap-1">
                  {(
                    [
                      { id: 'LINEUP', label: 'XI' },
                      { id: 'RATING', label: 'Rating' },
                      { id: 'GOALS', label: 'Gol' },
                      { id: 'PASSES', label: 'Umpan' },
                    ] as const
                  ).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setSquadSortBy(s.id);
                      }}
                      className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold cursor-pointer ${
                        squadSortBy === s.id
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-[#060C17] text-slate-400 border border-white/[0.06]'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {sortedUserSquad.map((p) => {
                  const apps = p.stats.apps;
                  const avgRtg =
                    apps > 0 ? (p.stats.ratingSum / apps).toFixed(1) : '-';
                  const pPassAtt = p.stats.passesAttempted;
                  const pPassComp = p.stats.passesCompleted;
                  const pPassAcc =
                    pPassAtt > 0 ? Math.round((pPassComp / pPassAtt) * 100) : 0;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      data-testid={`wc-squad-player-${p.id}`}
                      onClick={() => {
                        soundEngine.playUiClick();
                        setSelectedProfilePlayer({
                          player: p,
                          club: userTeamClub,
                        });
                      }}
                      className={`w-full text-left p-2.5 rounded-xl border flex flex-col gap-1.5 text-xs cursor-pointer transition-all hover:-translate-y-0.5 ${
                        p.isStarter
                          ? 'bg-emerald-500/10 border-emerald-500/35 hover:border-emerald-400'
                          : 'bg-[#060C17] border-white/[0.06] hover:border-amber-400/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <PlayerPortrait
                            player={p}
                            primaryColor={userTeam.primaryColor}
                            secondaryColor={userTeam.secondaryColor}
                            size="sm"
                            rounded="xl"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-white truncate">
                              #{p.number} {p.name}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {p.assignedSlot || p.position} ·{' '}
                              {p.isStarter ? 'Starter XI' : 'Cadangan'} ·{' '}
                              <span className="text-emerald-400">
                                👤 Profil
                              </span>
                            </div>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-mono font-bold shrink-0">
                          OVR {p.overall2015}
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1 pt-1 border-t border-white/[0.06] text-[10px] font-mono tabular-nums text-center">
                        <div className="bg-slate-950/80 rounded py-0.5">
                          <div className="text-slate-500">MAIN</div>
                          <div className="text-white font-bold">{apps}</div>
                        </div>
                        <div className="bg-slate-950/80 rounded py-0.5">
                          <div className="text-slate-500">G/A</div>
                          <div className="text-emerald-300 font-bold">
                            {p.stats.goals}/{p.stats.assists}
                          </div>
                        </div>
                        <div className="bg-slate-950/80 rounded py-0.5">
                          <div className="text-slate-500">UMPAN</div>
                          <div className="text-sky-300 font-bold">
                            {pPassAtt > 0 ? `${pPassAcc}%` : '-'}
                          </div>
                        </div>
                        <div className="bg-slate-950/80 rounded py-0.5">
                          <div className="text-slate-500">RTG</div>
                          <div className="text-amber-300 font-bold">
                            {avgRtg}
                          </div>
                        </div>
                      </div>
                      {pPassAtt > 0 && (
                        <div className="text-[10px] font-mono text-slate-400 flex justify-between px-0.5">
                          <span>
                            Umpan: {pPassComp}/{pPassAtt}
                          </span>
                          <span>Tekel: {p.stats.tacklesWon}</span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-5 bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 space-y-3 h-fit">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2">
                <h3 className="font-display text-lg font-bold text-white">
                  🌟 Statistik Pemain Turnamen
                </h3>
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      { id: 'GOALS', label: '👟 Gol' },
                      { id: 'ASSISTS', label: '🎯 Assist' },
                      { id: 'PASSES', label: '🕸️ Umpan' },
                      { id: 'RATING', label: '⭐ Rating' },
                    ] as const
                  ).map((lt) => (
                    <button
                      key={lt.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setLeaderTab(lt.id);
                      }}
                      className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold cursor-pointer ${
                        leaderTab === lt.id
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-[#060C17] text-slate-400 border border-white/[0.06]'
                      }`}
                    >
                      {lt.label}
                    </button>
                  ))}
                </div>
              </div>

              {leaderTab === 'GOALS' &&
                (topScorersList.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400 bg-[#060C17] rounded-xl">
                    Belum ada gol tercipta. Mainkan laga 2D Timnas atau simulasi
                    babak untuk mencatat pencetak gol!
                  </div>
                ) : (
                  <div className="space-y-2">
                    {topScorersList.slice(0, 14).map((sc, idx) => {
                      const scTeam = worldCup.teams.find(
                        (t) =>
                          t.code === sc.teamCode || t.name === sc.teamName
                      );
                      const scPlayer = scTeam?.players.find(
                        (pl) => pl.id === sc.playerId
                      );
                      const scClub = scTeam
                        ? intlClubMap.get(`nat-${scTeam.id}`) || userTeamClub
                        : userTeamClub;
                      return (
                        <button
                          key={sc.playerId}
                          type="button"
                          data-testid={`wc-leader-goal-${sc.playerId}`}
                          onClick={() => {
                            if (scPlayer) {
                              soundEngine.playUiClick();
                              setSelectedProfilePlayer({
                                player: scPlayer,
                                club: scClub,
                              });
                            }
                          }}
                          className="w-full text-left px-3 py-2 rounded-xl bg-[#060C17] hover:bg-slate-900 border border-white/[0.06] hover:border-emerald-500/40 flex items-center justify-between text-xs cursor-pointer transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-5 h-5 rounded-full bg-amber-400/20 text-amber-300 font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <PlayerPortrait
                              player={
                                scPlayer || {
                                  id: sc.playerId,
                                  name: sc.playerName,
                                  nationality: sc.teamCode,
                                  number: 9,
                                  age: 25,
                                  overall2015: 80,
                                  position: 'ST',
                                }
                              }
                              primaryColor={scTeam?.primaryColor || '#10B981'}
                              secondaryColor={
                                scTeam?.secondaryColor || '#0F172A'
                              }
                              size="xs"
                              rounded="lg"
                            />
                            <CountryFlag
                              country={sc.teamCode}
                              className="w-4 h-3 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-white truncate">
                                {sc.playerName}
                              </div>
                              <div className="text-[10px] text-slate-400 truncate">
                                Timnas {sc.teamName} · 👤 Profil
                              </div>
                            </div>
                          </div>
                          <span className="font-mono text-sm font-bold text-emerald-400 shrink-0">
                            {sc.goals} Gol
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ))}

              {leaderTab !== 'GOALS' &&
                (() => {
                  const rows =
                    leaderTab === 'ASSISTS'
                      ? tournamentLeaderboards.assists
                      : leaderTab === 'PASSES'
                        ? tournamentLeaderboards.passes
                        : tournamentLeaderboards.ratings;
                  if (rows.length === 0) {
                    return (
                      <div className="p-6 text-center text-xs text-slate-400 bg-[#060C17] rounded-xl">
                        Belum ada data statistik turnamen. Simulasikan atau
                        mainkan pertandingan terlebih dahulu!
                      </div>
                    );
                  }
                  return (
                    <div className="space-y-2">
                      {rows.map((entry, idx) => (
                        <button
                          key={entry.player.id}
                          type="button"
                          data-testid={`wc-leader-${leaderTab.toLowerCase()}-${entry.player.id}`}
                          onClick={() => {
                            soundEngine.playUiClick();
                            const entryClub =
                              intlClubMap.get(`nat-${entry.team.id}`) ||
                              userTeamClub;
                            setSelectedProfilePlayer({
                              player: entry.player,
                              club: entryClub,
                            });
                          }}
                          className="w-full text-left px-3 py-2 rounded-xl bg-[#060C17] hover:bg-slate-900 border border-white/[0.06] hover:border-emerald-500/40 flex items-center justify-between text-xs gap-2 cursor-pointer transition-colors"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-5 h-5 rounded-full bg-amber-400/20 text-amber-300 font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <PlayerPortrait
                              player={entry.player}
                              primaryColor={entry.team.primaryColor}
                              secondaryColor={entry.team.secondaryColor}
                              size="xs"
                              rounded="lg"
                            />
                            <CountryFlag
                              country={entry.team.code}
                              className="w-4 h-3 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-white truncate">
                                {entry.player.name}
                              </div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {entry.team.name} · {entry.apps} Main · 👤
                                Profil
                              </div>
                            </div>
                          </div>
                          <span className="font-mono text-xs font-bold text-sky-300 shrink-0">
                            {leaderTab === 'ASSISTS'
                              ? `${entry.assists} Assist`
                              : leaderTab === 'PASSES'
                                ? `${entry.passComp}/${entry.passAtt} (${entry.passAcc}%)`
                                : `★ ${entry.avgRating.toFixed(1)}`}
                          </span>
                        </button>
                      ))}
                    </div>
                  );
                })()}
            </div>
          </div>
        )}

        {/* SUB-TAB E: HISTORICAL CHAMPIONS */}
        {subTab === 'HISTORY' && (
          <div className="max-w-[1380px] mx-auto bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 space-y-3">
            <h3 className="font-display text-xl font-bold text-white border-b border-white/[0.07] pb-2">
              📜 Daftar Juara Internasional Sepanjang Masa
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {worldCup.pastWorldCupWinners.map((hw, idx) => (
                <div
                  key={`${hw.year}-${idx}`}
                  className="p-3 rounded-xl bg-[#060C17] border border-white/[0.07] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono text-amber-400 font-bold truncate">
                      {(hw.tournament || 'PIALA DUNIA').toUpperCase()} · {hw.year}
                    </div>
                    <div className="text-sm font-bold text-white mt-0.5 truncate">
                      🏆 {hw.champion}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      Runner-up: {hw.runnerUp}
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-white/[0.06] font-mono text-xs font-bold text-emerald-400 shrink-0">
                    {hw.score}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {replayIntlMatch &&
        replayIntlMatch.played &&
        intlClubMap.get(`nat-${replayIntlMatch.homeTeamId}`) &&
        intlClubMap.get(`nat-${replayIntlMatch.awayTeamId}`) && (
          <MatchReplayModal
            fixture={intlMatchToFixture(
              replayIntlMatch,
              replayIntlMatch.stage !== 'QUALIFIER' &&
                replayIntlMatch.stage !== 'GROUP'
            )}
            homeClub={intlClubMap.get(`nat-${replayIntlMatch.homeTeamId}`)!}
            awayClub={intlClubMap.get(`nat-${replayIntlMatch.awayTeamId}`)!}
            enableOptional3D={Boolean(settings.enableOptional3D)}
            onClose={() => setReplayIntlMatch(null)}
          />
        )}

      {selectedProfilePlayer && (
        <div
          data-testid="wc-player-profile-modal"
          role="dialog"
          aria-modal="true"
          aria-label={`Profil Pemain Timnas ${selectedProfilePlayer.player.name}`}
          className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          onClick={() => setSelectedProfilePlayer(null)}
        >
          <div
            className="w-full max-w-2xl bg-[#0A1324] border border-emerald-500/40 rounded-2xl p-4 sm:p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between border-b border-white/[0.08] pb-2.5 gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-emerald-300">
                  👤 Profil Pemain Timnas · {selectedProfilePlayer.club.name}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700 text-[11px] font-mono text-emerald-300">
                  🦶{' '}
                  {getPlayerPreferredFoot(selectedProfilePlayer.player).label}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700 text-[11px] font-mono text-sky-300">
                  📏{' '}
                  {
                    getPlayerHeightCmAndAerialBonus(
                      selectedProfilePlayer.player
                    ).heightCm
                  }{' '}
                  cm
                </span>
                <span className="px-2 py-0.5 rounded-md bg-amber-400/15 border border-amber-400/35 text-[11px] font-mono text-amber-300 font-bold">
                  ⚽ {selectedProfilePlayer.player.stats.goals} Gol · 🎯{' '}
                  {selectedProfilePlayer.player.stats.assists} Ast
                </span>
              </div>
              <button
                type="button"
                data-testid="btn-close-wc-player-profile"
                onClick={() => setSelectedProfilePlayer(null)}
                className="px-3 py-1 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-xs font-bold text-rose-200 cursor-pointer"
              >
                ✕ Tutup Profil
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              <div className="md:col-span-7">
                <RF16PlayerCard
                  player={selectedProfilePlayer.player}
                  club={selectedProfilePlayer.club}
                />
              </div>
              <div className="md:col-span-5">
                <RF16RadarChart
                  player={selectedProfilePlayer.player}
                  size={210}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== FM 2024 VISUAL NATION & CONFEDERATION BROWSER MODAL ==================== */}
      {showNationPickerModal && (
        <div
          data-testid="fm-nation-picker-modal"
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-5"
          onClick={() => setShowNationPickerModal(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[88dvh] bg-[#091224] border border-amber-400/35 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-3 bg-[#060C18]">
              <div>
                <div className="text-[10px] font-mono font-bold text-amber-400 uppercase tracking-wider">
                  FOOTBALL MANAGER · DIREKTORI 48 FEDERASI INTERNASIONAL
                </div>
                <h3 className="font-display text-xl sm:text-2xl font-bold text-white leading-tight">
                  Pilih Tim Nasional untuk Dipimpin
                </h3>
              </div>
              <button
                type="button"
                data-testid="btn-close-fm-nation-picker"
                onClick={() => setShowNationPickerModal(false)}
                className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/12 border border-white/10 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                ✕ Tutup
              </button>
            </div>

            {/* Confederation Filter Tabs + Search Input */}
            <div className="px-4 py-2.5 border-b border-white/[0.07] bg-[#07101E] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
                {(
                  [
                    { id: 'ALL', label: '🌍 Semua (48)' },
                    { id: 'UEFA', label: '🇪🇺 UEFA (Eropa)' },
                    { id: 'CONMEBOL', label: '🌎 CONMEBOL' },
                    { id: 'AFC', label: '🌏 AFC & AFF' },
                    { id: 'CAF', label: '🦁 CAF (Afrika)' },
                    { id: 'CONCACAF', label: '🦅 CONCACAF' },
                  ] as const
                ).map((cf) => (
                  <button
                    key={cf.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setNationConfedFilter(cf.id);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold whitespace-nowrap cursor-pointer transition-colors ${
                      nationConfedFilter === cf.id
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-[#060C17] text-slate-300 hover:text-white border border-white/[0.07]'
                    }`}
                  >
                    {cf.label}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={nationSearchQuery}
                onChange={(e) => setNationSearchQuery(e.target.value)}
                placeholder="Cari negara atau kode..."
                className="bg-[#050A14] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 sm:w-56"
              />
            </div>

            {/* Nation Cards Grid */}
            <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {worldCup.teams
                .filter((t) => {
                  if (
                    nationConfedFilter !== 'ALL' &&
                    t.confederation !== nationConfedFilter
                  ) {
                    return false;
                  }
                  const q = nationSearchQuery.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    t.name.toLowerCase().includes(q) ||
                    t.code.toLowerCase().includes(q) ||
                    t.managerName.toLowerCase().includes(q)
                  );
                })
                .sort((a, b) => b.overall - a.overall)
                .map((team) => {
                  const isSelected = team.id === worldCup.userTeamId;
                  const stars = [...team.players]
                    .sort((a, b) => b.overall2015 - a.overall2015)
                    .slice(0, 2);
                  return (
                    <button
                      key={team.id}
                      type="button"
                      data-testid={`fm-nation-card-${team.id}`}
                      onClick={() => {
                        soundEngine.playUiClick(1.08);
                        setLastPlayedIntlMatchId(null);
                        onSelectUserTeam(team.id);
                        if (team.qualGroup) {
                          setSelectedQualZone(team.qualGroup);
                        }
                        setShowNationPickerModal(false);
                      }}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                        isSelected
                          ? 'bg-emerald-500/15 border-emerald-400 ring-1 ring-emerald-400/50'
                          : 'bg-[#060C17] border-white/[0.08] hover:border-amber-400/50 hover:bg-[#0B162B]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CountryFlag
                            country={team.code}
                            className="w-7 h-5 rounded-xs shrink-0 shadow"
                          />
                          <div className="min-w-0">
                            <div className="font-display text-base font-bold text-white leading-tight truncate">
                              {team.name}
                            </div>
                            <div className="text-[10px] font-mono text-slate-400 truncate">
                              {team.confederation} · {team.managerName}
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="px-1.5 py-0.5 rounded bg-amber-400/15 border border-amber-400/40 font-mono text-xs font-bold text-amber-300">
                            {team.overall}
                          </span>
                          <div className="text-[9px] font-mono text-emerald-400 mt-0.5">
                            {team.tactics.formation}
                          </div>
                        </div>
                      </div>

                      <div className="pt-1.5 border-t border-white/[0.06] flex items-center justify-between text-[10px] text-slate-400">
                        <span className="truncate">
                          ★{' '}
                          {stars
                            .map((p) => `${p.name.split(' ').pop()} (${p.overall2015})`)
                            .join(', ')}
                        </span>
                        {team.worldTitles > 0 && (
                          <span className="font-mono text-amber-300 shrink-0 ml-1">
                            🏆×{team.worldTitles}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MOBILE 6-TAB BOTTOM DOCK ==================== */}
      <nav
        aria-label="Navigasi Bawah Mode Timnas"
        className="md:hidden h-14 shrink-0 bg-[#081224]/95 backdrop-blur-md border-t border-amber-400/25 grid grid-cols-6 px-0.5 z-30"
      >
        {(
          [
            { id: 'TOURNAMENT', label: 'Turnamen', icon: '🌍' },
            { id: 'SCHEDULE', label: 'Jadwal', icon: '📅' },
            { id: 'MATCH_2D', label: 'Laga 2D', icon: '⚽' },
            { id: 'TACTICS', label: 'Taktik', icon: '📋' },
            { id: 'SQUAD', label: 'Skuad', icon: '👕' },
            { id: 'HISTORY', label: 'Juara', icon: '🏆' },
          ] as const
        ).map((item) => {
          const isActive = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`wc-mobile-nav-${item.id.toLowerCase()}`}
              onClick={() => {
                soundEngine.playUiClick();
                setSubTab(item.id);
              }}
              className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                isActive
                  ? 'text-amber-400 font-bold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {isActive && (
                <span className="absolute top-0 inset-x-1.5 h-0.5 rounded-full bg-amber-400" />
              )}
              <span className="text-sm leading-none">{item.icon}</span>
              <span className="text-[10px] leading-none whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

// ==================== 4. ALL-TIME GOALS (WORLD & PER-CLUB), BALLON D'OR & RECORDS VIEW ====================
export function AllTimeRecordsAndBallonDorView({
  clubs,
  fixtures,
  archive,
  userClubId,
  enableOptional3D = false,
}: {
  clubs: Club[];
  fixtures: Fixture[];
  archive: CareerHistoryArchive;
  userClubId: string;
  enableOptional3D?: boolean;
}) {
  const [activeSubTab, setActiveSubTab] = useState<
    'WORLD_GOALS' | 'CLUB_GOALS' | 'BALLON_DOR' | 'COMPLETE_RECORDS'
  >('WORLD_GOALS');
  const [selectedClubId, setSelectedClubId] = useState<string>(userClubId);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedProfilePlayer, setSelectedProfilePlayer] = useState<{
    player: Player;
    club: Club;
  } | null>(null);
  const [replayRecordFixture, setReplayRecordFixture] = useState<{
    fixture: Fixture;
    homeClub: Club;
    awayClub: Club;
  } | null>(null);

  const seasonLabel = formatSeasonLabel(archive.currentSeasonYear);

  const records = useMemo(
    () => buildAllTimeRecords(clubs, fixtures, archive),
    [clubs, fixtures, archive]
  );

  const awards = useMemo(
    () => calculateBallonDorAndSeasonAwards(clubs, fixtures, seasonLabel),
    [clubs, fixtures, seasonLabel]
  );

  const selectedClubSummary = useMemo(
    () =>
      records.clubAllTimeSummaries.find((s) => s.club.id === selectedClubId) ||
      records.clubAllTimeSummaries[0],
    [records.clubAllTimeSummaries, selectedClubId]
  );

  const filteredWorldScorers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return records.worldAllTimeScorers.slice(0, 60);
    return records.worldAllTimeScorers
      .filter(
        (r) =>
          r.player.name.toLowerCase().includes(q) ||
          r.club.name.toLowerCase().includes(q) ||
          r.player.nationality.toLowerCase().includes(q)
      )
      .slice(0, 60);
  }, [records.worldAllTimeScorers, searchQuery]);

  return (
    <div
      data-testid="hall-of-fame-view"
      className="w-full h-full overflow-y-auto overflow-x-hidden p-2.5 sm:p-5 pb-20 md:pb-6 bg-[#060C18]"
    >
      <div className="max-w-[1380px] mx-auto space-y-4">
        {/* Top Header + 4 Feature Tabs */}
        <div className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 sm:p-5 shadow-xl">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3.5 border-b border-white/[0.07]">
            <div>
              <div className="text-[11px] font-mono font-bold text-amber-400 uppercase tracking-wider">
                HALL OF FAME · ALL-TIME RECORDS · BALLON D&apos;OR ({seasonLabel})
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide">
                Pusat Rekor Sepanjang Masa, All-Time Goal &amp; Ballon d&apos;Or
              </h2>
              <p className="text-xs text-slate-400">
                Data akumulasi gol sepanjang sejarah sepak bola dunia, top skor
                sepanjang masa tiap klub (50 klub), dan panggung Ballon d&apos;Or
              </p>
            </div>
            <div className="flex items-center gap-2 font-mono text-xs bg-[#060C17] border border-white/[0.08] rounded-xl px-3 py-2 shrink-0">
              <span className="text-slate-400">Musim Aktif:</span>
              <span className="font-bold text-emerald-400">{seasonLabel}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-1.5 mt-3.5 bg-[#060C17] p-1 rounded-xl border border-white/[0.07]">
            {[
              {
                id: 'WORLD_GOALS',
                label: '🌍 All-Time Goal Seluruh Dunia',
                short: '🌍 Gol Dunia',
              },
              {
                id: 'CLUB_GOALS',
                label: '🏟️ All-Time Goal Setiap Klub',
                short: '🏟️ Gol Klub',
              },
              {
                id: 'BALLON_DOR',
                label: '🏆 Ballon d’Or & Penghargaan',
                short: '🏆 Ballon d’Or',
              },
              {
                id: 'COMPLETE_RECORDS',
                label: '📜 Rekor Lengkap Lainnya',
                short: '📜 Rekor Lain',
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                data-testid={`hof-tab-${tab.id.toLowerCase()}`}
                onClick={() => {
                  soundEngine.playUiClick();
                  setActiveSubTab(tab.id as typeof activeSubTab);
                }}
                className={`py-2 px-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-all cursor-pointer text-center ${
                  activeSubTab === tab.id
                    ? 'bg-emerald-500 text-slate-950 font-bold shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <span className="sm:hidden">{tab.short}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* ==================== TAB 1: ALL-TIME GOAL SELURUH DUNIA ==================== */}
        {activeSubTab === 'WORLD_GOALS' && (
          <div
            data-testid="section-world-all-time-goals"
            className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 sm:p-5 shadow-xl space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-xl sm:text-2xl font-bold text-white">
                  🌍 Daftar Top Skor Sepanjang Masa Seluruh Dunia (All-Time
                  World Goals)
                </h3>
                <p className="text-xs text-slate-400">
                  Akumulasi gol karier historis + gol Liga/UCL di kariermu + gol
                  Piala Dunia
                </p>
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama pemain / klub / negara..."
                className="w-full sm:w-64 bg-[#060C17] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="text-[10px] font-mono text-slate-400 border-b border-white/[0.08]">
                    <th className="py-2 px-1.5 sm:px-2">#</th>
                    <th className="py-2 px-1.5 sm:px-2">PEMAIN</th>
                    <th className="py-2 px-1.5 sm:px-2">KLUB</th>
                    <th className="hidden md:table-cell py-2 px-2 text-center">GOL HISTORIS</th>
                    <th className="hidden md:table-cell py-2 px-2 text-center">GOL LIGA/UCL</th>
                    <th className="hidden md:table-cell py-2 px-2 text-center">GOL PIALA DUNIA</th>
                    <th className="py-2 px-1.5 sm:px-2 text-right">
                      TOTAL GOL
                    </th>
                    <th className="hidden sm:table-cell py-2 px-2 text-right">ASSIST</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] text-xs font-mono">
                  {filteredWorldScorers.map((row) => (
                    <tr
                      key={row.player.id}
                      data-testid={`hof-world-scorer-${row.player.id}`}
                      onClick={() => {
                        soundEngine.playUiClick();
                        setSelectedProfilePlayer({
                          player: row.player,
                          club: row.club,
                        });
                      }}
                      className={`cursor-pointer transition-colors ${
                        row.rank <= 3
                          ? 'bg-amber-400/[0.06] hover:bg-amber-400/[0.12]'
                          : 'hover:bg-white/[0.05]'
                      }`}
                    >
                      <td className="py-2.5 px-1.5 sm:px-2 font-bold text-amber-300">
                        #{row.rank}
                      </td>
                      <td className="py-2.5 px-1.5 sm:px-2 font-sans">
                        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                          <PlayerPortrait
                            player={row.player}
                            club={row.club}
                            size="xs"
                            rounded="lg"
                          />
                          <CountryFlag
                            country={row.player.nationality}
                            className="w-4 h-3 shrink-0 hidden sm:inline-block"
                          />
                          <span className="font-bold text-white truncate max-w-[115px] sm:max-w-none">
                            {row.player.name}
                          </span>
                          <span className="hidden sm:inline text-[10px] font-mono text-slate-400">
                            ({row.player.position})
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-1.5 sm:px-2 font-sans">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <ClubBadge club={row.club} size="xs" />
                          <span className="sm:hidden text-slate-200 font-mono text-[11px]">
                            {row.club.shortName}
                          </span>
                          <span className="hidden sm:inline text-slate-200 truncate">
                            {row.club.name}
                          </span>
                        </div>
                      </td>
                      <td className="hidden md:table-cell py-2.5 px-2 text-center text-slate-400">
                        {row.historicalGoals}
                      </td>
                      <td className="hidden md:table-cell py-2.5 px-2 text-center text-emerald-400 font-bold">
                        +{row.careerClubGameGoals}
                      </td>
                      <td className="hidden md:table-cell py-2.5 px-2 text-center text-sky-400 font-bold">
                        +{row.worldCupGoals}
                      </td>
                      <td className="py-2.5 px-1.5 sm:px-2 text-right text-xs sm:text-sm font-black text-amber-300 whitespace-nowrap">
                        {row.totalAllTimeGoals} Gol
                      </td>
                      <td className="hidden sm:table-cell py-2.5 px-2 text-right text-slate-300 whitespace-nowrap">
                        {row.totalAllTimeAssists} Ast
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ==================== TAB 2: ALL-TIME GOAL SETIAP KLUB ==================== */}
        {activeSubTab === 'CLUB_GOALS' && selectedClubSummary && (
          <div
            data-testid="section-club-all-time-goals"
            className="grid grid-cols-1 lg:grid-cols-12 gap-4"
          >
            {/* Left 7 Cols: Detailed All-Time Scorers for Selected Club */}
            <div className="lg:col-span-7 bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/[0.07]">
                <div className="flex items-center gap-3">
                  <ClubBadge club={selectedClubSummary.club} size="md" />
                  <div>
                    <div className="text-[10px] font-mono text-emerald-400 uppercase font-bold">
                      REKOR TOP SKOR SEPANJANG MASA KLUB
                    </div>
                    <h3 className="font-display text-2xl font-bold text-white">
                      {selectedClubSummary.club.name}
                    </h3>
                  </div>
                </div>

                <select
                  aria-label="Pilih Klub untuk Rekor All-Time"
                  data-testid="select-club-all-time"
                  value={selectedClubId}
                  onChange={(e) => {
                    soundEngine.playUiClick();
                    setSelectedClubId(e.target.value);
                  }}
                  className="bg-[#060C17] border border-white/15 rounded-xl px-3 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  {clubs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({LEAGUE_META[c.leagueId].name})
                    </option>
                  ))}
                </select>
              </div>

              {/* Club All-Time Summary Strip */}
              <div className="grid grid-cols-3 gap-2.5 text-center font-mono">
                <div className="bg-[#060C17] border border-white/[0.06] rounded-xl p-2.5">
                  <div className="text-[10px] text-slate-400">
                    TOTAL GOL KLUB (ALL-TIME)
                  </div>
                  <div className="text-lg font-bold text-amber-300 mt-0.5">
                    {selectedClubSummary.allTimeClubGoals} Gol
                  </div>
                </div>
                <div className="bg-[#060C17] border border-white/[0.06] rounded-xl p-2.5">
                  <div className="text-[10px] text-slate-400">
                    TOP SKOR SEPANJANG MASA
                  </div>
                  <div className="text-xs sm:text-sm font-bold text-emerald-400 mt-1 truncate">
                    {selectedClubSummary.topScorer.player.name} (
                    {selectedClubSummary.topScorer.totalClubGoals}G)
                  </div>
                </div>
                <div className="bg-[#060C17] border border-white/[0.06] rounded-xl p-2.5">
                  <div className="text-[10px] text-slate-400">KOLEKSI TROFI</div>
                  <div className="text-sm font-bold text-sky-300 mt-0.5">
                    {selectedClubSummary.leagueTitles} Liga ·{' '}
                    {selectedClubSummary.uclTitles} UCL
                  </div>
                </div>
              </div>

              {/* Selected Club All-Time Player Goal Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="text-[10px] font-mono text-slate-400 border-b border-white/[0.08]">
                      <th className="py-2 px-1.5 sm:px-2">#</th>
                      <th className="py-2 px-1.5 sm:px-2">PEMAIN</th>
                      <th className="hidden sm:table-cell py-2 px-2 text-center">POS</th>
                      <th className="hidden md:table-cell py-2 px-2 text-center">GOL HISTORIS KLUB</th>
                      <th className="hidden sm:table-cell py-2 px-2 text-center">GOL DI KARIERMU</th>
                      <th className="py-2 px-1.5 sm:px-2 text-right">
                        TOTAL GOL
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05] text-xs font-mono">
                    {selectedClubSummary.topScorersList.map((item) => (
                      <tr
                        key={item.player.id}
                        data-testid={`hof-club-scorer-${item.player.id}`}
                        onClick={() => {
                          soundEngine.playUiClick();
                          setSelectedProfilePlayer({
                            player: item.player,
                            club: selectedClubSummary.club,
                          });
                        }}
                        className="hover:bg-white/[0.05] cursor-pointer transition-colors"
                      >
                        <td className="py-2 px-1.5 sm:px-2 font-bold text-amber-300">
                          #{item.rank}
                        </td>
                        <td className="py-2 px-1.5 sm:px-2 font-sans font-semibold text-white">
                          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                            <PlayerPortrait
                              player={item.player}
                              club={selectedClubSummary.club}
                              size="xs"
                              rounded="lg"
                            />
                            <CountryFlag
                              country={item.player.nationality}
                              className="w-4 h-3 shrink-0 hidden sm:inline-block"
                            />
                            <span className="truncate">{item.player.name}</span>
                          </div>
                        </td>
                        <td className="hidden sm:table-cell py-2 px-2 text-center text-slate-400">
                          {item.player.position}
                        </td>
                        <td className="hidden md:table-cell py-2 px-2 text-center text-slate-300">
                          {item.historicalClubGoals}
                        </td>
                        <td className="hidden sm:table-cell py-2 px-2 text-center text-emerald-400 font-bold">
                          +{item.gameClubGoals}
                        </td>
                        <td className="py-2 px-1.5 sm:px-2 text-right font-black text-amber-300 whitespace-nowrap">
                          {item.totalClubGoals} Gol
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Right 5 Cols: All 50 Clubs All-Time Goal Leaderboard */}
            <div className="lg:col-span-5 bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 sm:p-5 shadow-xl space-y-3">
              <h3 className="font-display text-xl font-bold text-white border-b border-white/[0.07] pb-2">
                🏟️ Rekor All-Time Goal Seluruh 50 Klub Eropa
              </h3>
              <div className="max-h-[540px] overflow-y-auto space-y-1.5 pr-1">
                {records.clubAllTimeSummaries.map((cs, idx) => (
                  <button
                    key={cs.club.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setSelectedClubId(cs.club.id);
                    }}
                    className={`w-full p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      cs.club.id === selectedClubId
                        ? 'bg-emerald-500/15 border-emerald-400/50'
                        : 'bg-[#060C17] border-white/[0.05] hover:border-white/15'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono text-[10px] text-slate-400 w-5">
                        #{idx + 1}
                      </span>
                      <ClubBadge club={cs.club} size="xs" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {cs.club.name}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          Top Skor: {cs.topScorer.player.name} (
                          {cs.topScorer.totalClubGoals}G)
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono shrink-0">
                      <div className="text-xs font-bold text-amber-300">
                        {cs.allTimeClubGoals} Gol
                      </div>
                      <div className="text-[10px] text-emerald-400">
                        Musim ini: +{cs.currentSeasonGoals}G
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 3: BALLON D'OR & GALA AWARDS ==================== */}
        {activeSubTab === 'BALLON_DOR' && (
          <div
            data-testid="section-ballon-dor"
            className="grid grid-cols-1 lg:grid-cols-12 gap-4"
          >
            {/* Left 7 Cols: Live Ballon d'Or Top 10 Standings */}
            <div className="lg:col-span-7 bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-white/[0.07] pb-2.5">
                <div>
                  <div className="text-[10px] font-mono text-amber-400 font-bold uppercase">
                    PERINGKAT RESMI FIFA BALLON D&apos;OR ({seasonLabel})
                  </div>
                  <h3 className="font-display text-2xl font-bold text-white">
                    🏆 Klasemen Podium &amp; 10 Besar Ballon d&apos;Or
                  </h3>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-amber-400/15 border border-amber-400/35 font-mono text-xs font-bold text-amber-300">
                  Top 10 Nomine
                </span>
              </div>

              <div className="space-y-2">
                {awards.ballonDorTop10.map((nom) => (
                  <button
                    key={nom.player.id}
                    type="button"
                    data-testid={`hof-ballon-dor-${nom.player.id}`}
                    onClick={() => {
                      soundEngine.playUiClick();
                      setSelectedProfilePlayer({
                        player: nom.player,
                        club: nom.club,
                      });
                    }}
                    className={`w-full text-left p-3 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                      nom.rank === 1
                        ? 'bg-amber-400/12 border-amber-400/50 hover:border-amber-300'
                        : nom.rank <= 3
                          ? 'bg-white/[0.04] border-white/15 hover:border-white/30'
                          : 'bg-[#060C17] border-white/[0.06] hover:border-emerald-500/40'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-full font-mono text-xs font-black flex items-center justify-center shrink-0 ${
                          nom.rank === 1
                            ? 'bg-amber-400 text-slate-950'
                            : nom.rank === 2
                              ? 'bg-slate-300 text-slate-950'
                              : nom.rank === 3
                                ? 'bg-amber-600 text-white'
                                : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {nom.rank}
                      </span>
                      <PlayerPortrait
                        player={nom.player}
                        club={nom.club}
                        size="sm"
                        rounded="xl"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <ClubBadge club={nom.club} size="xs" />
                          <span className="font-bold text-sm text-white truncate">
                            {nom.player.name}
                          </span>
                          <CountryFlag
                            country={nom.player.nationality}
                            className="w-3.5 h-2.5"
                          />
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {nom.club.name} · {nom.goals} Gol · {nom.assists}{' '}
                          Assist · {nom.motm} MOTM · 👤 Profil
                        </div>
                      </div>
                    </div>

                    <div className="text-right font-mono shrink-0">
                      <div className="text-sm font-black text-amber-300">
                        {nom.points} Pts
                      </div>
                      <div className="text-[10px] text-emerald-400">
                        {nom.voteSharePct}% Suara
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Right 5 Cols: FIFPro World XI & Historical Ballon d'Or Winners */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 shadow-xl space-y-3">
                <h3 className="font-display text-xl font-bold text-white border-b border-white/[0.07] pb-2">
                  ⚽ FIFPro World XI Terbaik ({seasonLabel})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {awards.worldXI.map((item, idx) => (
                    <button
                      key={`${item.player.id}-${idx}`}
                      type="button"
                      data-testid={`hof-world-xi-${item.player.id}`}
                      onClick={() => {
                        soundEngine.playUiClick();
                        setSelectedProfilePlayer({
                          player: item.player,
                          club: item.club,
                        });
                      }}
                      className="w-full text-left p-2 rounded-xl bg-[#060C17] hover:bg-slate-900 border border-white/[0.06] hover:border-emerald-500/40 flex items-center justify-between gap-2 text-xs cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <PlayerPortrait
                          player={item.player}
                          club={item.club}
                          size="xs"
                          rounded="lg"
                        />
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-mono text-[10px] font-bold shrink-0">
                          {item.role}
                        </span>
                        <span className="font-bold text-white truncate">
                          {item.player.name}
                        </span>
                      </div>
                      <ClubBadge club={item.club} size="xs" />
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 shadow-xl space-y-3">
                <h3 className="font-display text-xl font-bold text-white border-b border-white/[0.07] pb-2">
                  📜 Riwayat Pemenang Ballon d&apos;Or Sepanjang Masa
                </h3>
                <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
                  {archive.pastBallonDorWinners.map((rec, idx) => (
                    <div
                      key={`${rec.year}-${idx}`}
                      className={`p-2.5 rounded-xl border flex items-center justify-between text-xs ${
                        rec.isLiveSeason
                          ? 'bg-amber-400/15 border-amber-400/50'
                          : 'bg-[#060C17] border-white/[0.06]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono font-bold text-amber-400">
                          {rec.year}
                        </span>
                        <CountryFlag
                          country={rec.nationality}
                          className="w-4 h-3"
                        />
                        <div>
                          <div className="font-bold text-white">
                            {rec.winnerName}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {rec.clubName}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono text-[11px] text-emerald-400">
                        {rec.goals}G · {rec.assists}A
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 4: REKOR LENGKAP LAINNYA ==================== */}
        {activeSubTab === 'COMPLETE_RECORDS' && (
          <div
            data-testid="section-complete-records"
            className="grid grid-cols-1 md:grid-cols-2 gap-4"
          >
            {/* Record 1: All-Time Clean Sheets (Goalkeepers) */}
            <div className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 space-y-3">
              <h3 className="font-display text-xl font-bold text-white border-b border-white/[0.07] pb-2">
                🧤 Rekor Kiper Clean Sheet Terbanyak Sepanjang Masa
              </h3>
              <div className="space-y-1.5">
                {records.allTimeCleanSheetKeepers.map((gk, idx) => (
                  <button
                    key={gk.player.id}
                    type="button"
                    data-testid={`hof-cleansheet-${gk.player.id}`}
                    onClick={() => {
                      soundEngine.playUiClick();
                      setSelectedProfilePlayer({
                        player: gk.player,
                        club: gk.club,
                      });
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl bg-[#060C17] hover:bg-slate-900 border border-white/[0.06] hover:border-emerald-500/40 flex items-center justify-between text-xs cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono text-slate-400 w-5 shrink-0">
                        #{idx + 1}
                      </span>
                      <PlayerPortrait
                        player={gk.player}
                        club={gk.club}
                        size="xs"
                        rounded="lg"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">
                          {gk.player.name}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {gk.club.name} · 👤 Profil
                        </div>
                      </div>
                    </div>
                    <span className="font-mono font-bold text-emerald-400 shrink-0">
                      {gk.totalCleanSheets} Clean Sheet
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Record 2: All-Time Man of the Match Leaders */}
            <div className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 space-y-3">
              <h3 className="font-display text-xl font-bold text-white border-b border-white/[0.07] pb-2">
                ★ Rekor Man of the Match (MOTM) Terbanyak Sepanjang Masa
              </h3>
              <div className="space-y-1.5">
                {records.allTimeMotmLeaders.map((m, idx) => (
                  <button
                    key={m.player.id}
                    type="button"
                    data-testid={`hof-motm-${m.player.id}`}
                    onClick={() => {
                      soundEngine.playUiClick();
                      setSelectedProfilePlayer({
                        player: m.player,
                        club: m.club,
                      });
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl bg-[#060C17] hover:bg-slate-900 border border-white/[0.06] hover:border-emerald-500/40 flex items-center justify-between text-xs cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono text-slate-400 w-5 shrink-0">
                        #{idx + 1}
                      </span>
                      <PlayerPortrait
                        player={m.player}
                        club={m.club}
                        size="xs"
                        rounded="lg"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">
                          {m.player.name}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {m.club.name} · 👤 Profil
                        </div>
                      </div>
                    </div>
                    <span className="font-mono font-bold text-amber-300 shrink-0">
                      {m.totalMotm} MOTM
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Record 3: Biggest Wins in Season */}
            <div className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 space-y-3">
              <h3 className="font-display text-xl font-bold text-white border-b border-white/[0.07] pb-2">
                🔥 Rekor Kemenangan Terbesar Musim Ini
              </h3>
              {records.biggestWinFixtures.length === 0 ? (
                <div className="p-5 text-center text-xs text-slate-400 bg-[#060C17] rounded-xl">
                  Mainkan pertandingan untuk mencatat rekor kemenangan terbesar!
                </div>
              ) : (
                <div className="space-y-2">
                  {records.biggestWinFixtures.map((bw) => (
                    <div
                      key={bw.fixture.id}
                      className="px-3 py-2 rounded-xl bg-[#060C17] border border-white/[0.06] flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <ClubBadge club={bw.homeClub} size="xs" />
                        <span className="font-bold text-white truncate">
                          {bw.homeClub.shortName} {bw.fixture.homeGoals} -{' '}
                          {bw.fixture.awayGoals} {bw.awayClub.shortName}
                        </span>
                        <ClubBadge club={bw.awayClub} size="xs" />
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-mono text-[11px] text-emerald-400">
                          +{bw.goalDiff} Gol
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setReplayRecordFixture({
                              fixture: bw.fixture,
                              homeClub: bw.homeClub,
                              awayClub: bw.awayClub,
                            });
                          }}
                          className="px-2 py-0.5 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono font-extrabold text-[10px] cursor-pointer"
                        >
                          🎬 Replay 2D
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Record 4: Highest Scoring Matches */}
            <div className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 space-y-3">
              <h3 className="font-display text-xl font-bold text-white border-b border-white/[0.07] pb-2">
                ⚡ Rekor Pertandingan Hujan Gol Terbanyak
              </h3>
              {records.highestScoringFixtures.length === 0 ? (
                <div className="p-5 text-center text-xs text-slate-400 bg-[#060C17] rounded-xl">
                  Mainkan pertandingan untuk mencatat rekor hujan gol terbanyak!
                </div>
              ) : (
                <div className="space-y-2">
                  {records.highestScoringFixtures.map((hs) => (
                    <div
                      key={hs.fixture.id}
                      className="px-3 py-2 rounded-xl bg-[#060C17] border border-white/[0.06] flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <ClubBadge club={hs.homeClub} size="xs" />
                        <span className="font-bold text-white truncate">
                          {hs.homeClub.shortName} {hs.fixture.homeGoals} -{' '}
                          {hs.fixture.awayGoals} {hs.awayClub.shortName}
                        </span>
                        <ClubBadge club={hs.awayClub} size="xs" />
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-mono text-[11px] text-amber-300">
                          {hs.totalGoals} Gol
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setReplayRecordFixture({
                              fixture: hs.fixture,
                              homeClub: hs.homeClub,
                              awayClub: hs.awayClub,
                            });
                          }}
                          className="px-2 py-0.5 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono font-extrabold text-[10px] cursor-pointer"
                        >
                          🎬 Replay 2D
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {replayRecordFixture && (
        <MatchReplayModal
          fixture={replayRecordFixture.fixture}
          homeClub={replayRecordFixture.homeClub}
          awayClub={replayRecordFixture.awayClub}
          enableOptional3D={Boolean(enableOptional3D)}
          onClose={() => setReplayRecordFixture(null)}
        />
      )}

      {selectedProfilePlayer && (
        <div
          data-testid="hof-player-profile-modal"
          role="dialog"
          aria-modal="true"
          aria-label={`Profil Pemain ${selectedProfilePlayer.player.name}`}
          className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          onClick={() => setSelectedProfilePlayer(null)}
        >
          <div
            className="w-full max-w-2xl bg-[#0A1324] border border-emerald-500/40 rounded-2xl p-4 sm:p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between border-b border-white/[0.08] pb-2.5 gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-emerald-300">
                  👤 Profil Pemain · {selectedProfilePlayer.club.name}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700 text-[11px] font-mono text-emerald-300">
                  🦶{' '}
                  {getPlayerPreferredFoot(selectedProfilePlayer.player).label}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700 text-[11px] font-mono text-sky-300">
                  📏{' '}
                  {
                    getPlayerHeightCmAndAerialBonus(
                      selectedProfilePlayer.player
                    ).heightCm
                  }{' '}
                  cm
                </span>
              </div>
              <button
                type="button"
                data-testid="btn-close-hof-player-profile"
                onClick={() => setSelectedProfilePlayer(null)}
                className="px-3 py-1 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-xs font-bold text-rose-200 cursor-pointer"
              >
                ✕ Tutup Profil
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              <div className="md:col-span-7">
                <RF16PlayerCard
                  player={selectedProfilePlayer.player}
                  club={selectedProfilePlayer.club}
                />
              </div>
              <div className="md:col-span-5">
                <RF16RadarChart
                  player={selectedProfilePlayer.player}
                  size={210}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
