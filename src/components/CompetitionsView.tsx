import { useEffect, useMemo, useState } from 'react';
import { soundEngine } from '../game/audio';
import { LEAGUE_META } from '../game/data2015';
import {
  calculateStandings,
  calculateTeamStrength,
  getManagerIndividualProfile,
  getPlayerHeightCmAndAerialBonus,
  getPlayerPreferredFoot,
  getUclSeedingPots,
  performUclGroupDraw,
  UCL_GROUPS,
} from '../game/rules';
import {
  Club,
  Fixture,
  LeagueId,
  ManagerTab,
  Player,
  UclGroupId,
} from '../game/types';
import {
  ClubBadge,
  ClubFormBadges,
  CountryFlag,
  LeagueLogo,
  RF16PlayerCard,
  RF16RadarChart,
} from './EmblemsAndCards';
import { MatchReplayModal } from './MatchReplayModal';
import { PlayerPortrait } from './PlayerPortrait';

interface CompetitionsViewProps {
  mode: Extract<ManagerTab, 'LEAGUES' | 'CHAMPIONS_LEAGUE' | 'STATS'>;
  clubs: Club[];
  fixtures: Fixture[];
  userClubId: string;
  seasonLabel?: string;
  initialLeagueId?: LeagueId;
  onSimulateNextWeek: () => void;
  canSimulateMore: boolean;
  onApplyUclGroupDraw?: (drawnClubs: Club[]) => void;
  onApplyUclKnockoutDraw?: (
    stage: 'UCL_R16' | 'UCL_QF' | 'UCL_SF',
    seed?: number
  ) => void;
  enableOptional3D?: boolean;
}

export function CompetitionsView({
  mode,
  clubs,
  fixtures,
  userClubId,
  seasonLabel = '2014/15',
  initialLeagueId,
  onSimulateNextWeek,
  canSimulateMore,
  onApplyUclGroupDraw,
  onApplyUclKnockoutDraw,
  enableOptional3D = false,
}: CompetitionsViewProps) {
  const userClub = clubs.find((c) => c.id === userClubId) || clubs[0];
  const [selectedLeague, setSelectedLeague] = useState<LeagueId>(
    initialLeagueId || userClub.leagueId
  );

  useEffect(() => {
    if (initialLeagueId) {
      setSelectedLeague(initialLeagueId);
    }
  }, [initialLeagueId]);

  const clubMap = useMemo(
    () => new Map(clubs.map((c) => [c.id, c])),
    [clubs]
  );

  // Find latest played matchday in selectedLeague so user immediately sees results & stats
  const latestPlayedLeagueMd = useMemo(() => {
    const played = fixtures.filter(
      (f) => f.competition === selectedLeague && f.played
    );
    if (played.length === 0) return 1;
    return Math.max(...played.map((f) => f.matchday));
  }, [fixtures, selectedLeague]);

  const [selectedMatchday, setSelectedMatchday] = useState<number>(
    latestPlayedLeagueMd
  );

  useEffect(() => {
    setSelectedMatchday(latestPlayedLeagueMd);
  }, [latestPlayedLeagueMd, selectedLeague]);

  const [selectedInspectFixtureId, setSelectedInspectFixtureId] = useState<
    string | null
  >(null);
  const [selectedInspectClubId, setSelectedInspectClubId] = useState<
    string | null
  >(null);
  const [uclMatchdayFilter, setUclMatchdayFilter] = useState<
    number | 'R16' | 'QF' | 'SF' | 'FINAL'
  >(1);
  const [uclGroupFilter, setUclGroupFilter] = useState<
    'ALL' | 'OVERALL' | UclGroupId
  >('ALL');
  const [statsLeagueFilter, setStatsLeagueFilter] = useState<
    'ALL' | LeagueId
  >('ALL');
  const [uclViewMode, setUclViewMode] = useState<
    'GROUPS' | 'DRAW' | 'BRACKET' | 'FIXTURES' | 'TOP_SCORERS'
  >('GROUPS');
  const [uclDrawSeed, setUclDrawSeed] = useState<number>(() =>
    Math.floor(Date.now() % 100000)
  );
  const [uclDrawRevealCount, setUclDrawRevealCount] = useState<number>(0);
  const [uclDrawBanner, setUclDrawBanner] = useState<string | null>(null);
  const [leagueViewTab, setLeagueViewTab] = useState<
    'STANDINGS' | 'MATCHES' | 'TOP_SCORERS'
  >('STANDINGS');
  const [replayFixture, setReplayFixture] = useState<Fixture | null>(null);
  const [selectedProfilePlayer, setSelectedProfilePlayer] = useState<{
    player: Player;
    club: Club;
  } | null>(null);

  const renderSharedModals = () => (
    <>
      {replayFixture &&
        replayFixture.played &&
        clubMap.get(replayFixture.homeClubId) &&
        clubMap.get(replayFixture.awayClubId) && (
          <MatchReplayModal
            fixture={replayFixture}
            homeClub={clubMap.get(replayFixture.homeClubId)!}
            awayClub={clubMap.get(replayFixture.awayClubId)!}
            enableOptional3D={Boolean(enableOptional3D)}
            onClose={() => setReplayFixture(null)}
          />
        )}

      {selectedProfilePlayer && (
        <div
          data-testid="competitions-player-profile-modal"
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
                <span className="px-2 py-0.5 rounded-md bg-amber-400/15 border border-amber-400/35 text-[11px] font-mono text-amber-300 font-bold">
                  ⚽ {selectedProfilePlayer.player.stats.goals} Gol · 🎯{' '}
                  {selectedProfilePlayer.player.stats.assists} Ast
                </span>
              </div>
              <button
                type="button"
                data-testid="btn-close-competitions-player-profile"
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
    </>
  );

  const renderClubMatchHistorySection = (club: Club) => {
    const clubPlayedFixtures = fixtures
      .filter(
        (f) =>
          f.played && (f.homeClubId === club.id || f.awayClubId === club.id)
      )
      .sort((a, b) => b.calendarWeek - a.calendarWeek);

    return (
      <div
        data-testid={`club-history-replays-${club.id}`}
        className="mt-4 pt-3 border-t border-slate-800/80 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
            <span>🎬 Riwayat Laga &amp; Replay 2D ({club.shortName})</span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-mono text-emerald-300">
              {clubPlayedFixtures.length} Laga Selesai
            </span>
          </div>
          <span className="text-[10px] font-mono text-slate-400">
            Klik Replay 2D untuk tonton ulang laga
          </span>
        </div>

        {clubPlayedFixtures.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
            {clubPlayedFixtures.map((fx) => {
              const hc = clubMap.get(fx.homeClubId);
              const ac = clubMap.get(fx.awayClubId);
              if (!hc || !ac) return null;
              const isHome = fx.homeClubId === club.id;
              const myGoals = isHome ? fx.homeGoals : fx.awayGoals;
              const oppGoals = isHome ? fx.awayGoals : fx.homeGoals;
              const resultBadge =
                myGoals > oppGoals
                  ? { label: 'W', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' }
                  : myGoals < oppGoals
                  ? { label: 'L', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' }
                  : { label: 'D', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' };

              return (
                <div
                  key={fx.id}
                  className="p-2.5 rounded-xl bg-slate-950/90 border border-slate-800 hover:border-emerald-500/40 flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-400 mb-1">
                      <span
                        className={`px-1.5 py-0.2 rounded border font-bold ${resultBadge.cls}`}
                      >
                        {resultBadge.label}
                      </span>
                      <span className="truncate">{fx.stageLabel}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-white truncate">
                      <ClubBadge club={hc} size="xs" />
                      <span className="truncate">{hc.shortName}</span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-900 font-mono font-bold text-emerald-400">
                        {fx.homeGoals} - {fx.awayGoals}
                      </span>
                      <span className="truncate">{ac.shortName}</span>
                      <ClubBadge club={ac} size="xs" />
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                      Poss {fx.homePossession}%-{fx.awayPossession}% · Shots{' '}
                      {fx.homeShots}-{fx.awayShots} · xG {fx.homeXg}-{fx.awayXg}
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid={`btn-club-replay-${fx.id}`}
                    onClick={() => {
                      soundEngine.playUiClick();
                      setReplayFixture(fx);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-[11px] shrink-0 cursor-pointer transition-colors shadow-sm shadow-emerald-500/20"
                  >
                    🎬 Replay 2D
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-3 rounded-lg bg-slate-950/70 border border-slate-800 text-xs text-slate-400">
            Belum ada laga selesai untuk {club.name}. Simulasikan pekan terlebih dahulu untuk menonton Replay 2D pertandingan klub ini.
          </div>
        )}
      </div>
    );
  };

  // Helper to render Full Match Statistics Boxscore for any Fixture
  const renderMatchReportCard = (fix: Fixture | undefined) => {
    if (!fix) return null;
    const hc = clubMap.get(fix.homeClubId);
    const ac = clubMap.get(fix.awayClubId);
    if (!hc || !ac) return null;

    const hStr = calculateTeamStrength(hc);
    const aStr = calculateTeamStrength(ac);

    return (
      <div
        data-testid="match-report-boxscore"
        className="bg-slate-900/95 border border-emerald-500/40 rounded-xl p-4 shadow-xl space-y-3"
      >
        <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <LeagueLogo competitionId={fix.competition} size="xs" />
            <span className="text-xs font-semibold text-emerald-400 truncate">
              Statistik Laga · {fix.stageLabel}
            </span>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-950 text-slate-300 border border-slate-800 shrink-0">
            {fix.played ? "Selesai (90')" : 'Mendatang'}
          </span>
        </div>

        {/* Score Header with Club Logos */}
        <div className="flex items-center justify-between bg-slate-950 border border-slate-800 rounded-lg p-2.5 sm:p-3 gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <ClubBadge club={hc} size="sm" />
            <div className="min-w-0">
              <div className="font-display text-base sm:text-lg font-bold text-white leading-tight truncate">
                {hc.name}
              </div>
              <div className="text-[10px] font-mono text-slate-400 truncate flex items-center gap-1.5 mt-0.5">
                <span>
                  {hc.tactics.formation} · OVR {hStr.overall}
                </span>
                <ClubFormBadges
                  clubId={hc.id}
                  fixtures={fixtures}
                  reputation2015={hc.reputation2015}
                  size="xs"
                />
              </div>
            </div>
          </div>

          <div className="px-3 py-1 rounded-lg bg-slate-900 border border-slate-700 font-mono text-lg sm:text-xl font-bold text-white tabular-nums whitespace-nowrap shrink-0">
            {fix.played ? `${fix.homeGoals} - ${fix.awayGoals}` : 'VS'}
          </div>

          <div className="flex items-center justify-end gap-2 min-w-0 flex-1 text-right">
            <div className="min-w-0">
              <div className="font-display text-base sm:text-lg font-bold text-white leading-tight truncate">
                {ac.name}
              </div>
              <div className="text-[10px] font-mono text-slate-400 truncate flex items-center justify-end gap-1.5 mt-0.5">
                <ClubFormBadges
                  clubId={ac.id}
                  fixtures={fixtures}
                  reputation2015={ac.reputation2015}
                  size="xs"
                />
                <span>
                  {ac.tactics.formation} · OVR {aStr.overall}
                </span>
              </div>
            </div>
            <ClubBadge club={ac} size="sm" />
          </div>
        </div>

        {fix.played ? (
          <>
            <button
              type="button"
              data-testid={`btn-watch-replay-${fix.id}`}
              onClick={() => {
                soundEngine.playUiClick();
                setReplayFixture(fix);
              }}
              className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-extrabold text-xs tracking-wide shadow-md shadow-emerald-500/20 flex items-center justify-center gap-1.5 cursor-pointer transition-all"
            >
              <span>🎬 Tonton Replay 2D ({hc.shortName} {fix.homeGoals} - {fix.awayGoals} {ac.shortName})</span>
            </button>

            {/* Dual Comparison Bars for Both Teams */}
            <div className="space-y-2 text-xs font-mono tabular-nums">
              {[
                {
                  label: 'Penguasaan Bola (%)',
                  hVal: `${fix.homePossession}%`,
                  aVal: `${fix.awayPossession}%`,
                  hPct: fix.homePossession,
                },
                {
                  label: 'Expected Goals (xG)',
                  hVal: String(fix.homeXg),
                  aVal: String(fix.awayXg),
                  hPct:
                    fix.homeXg + fix.awayXg > 0
                      ? Math.round(
                          (fix.homeXg / (fix.homeXg + fix.awayXg)) * 100
                        )
                      : 50,
                },
                {
                  label: 'Total Tembakan (On Target)',
                  hVal: `${fix.homeShots} (${fix.homeShotsOnTarget})`,
                  aVal: `${fix.awayShots} (${fix.awayShotsOnTarget})`,
                  hPct:
                    fix.homeShots + fix.awayShots > 0
                      ? Math.round(
                          (fix.homeShots / (fix.homeShots + fix.awayShots)) *
                            100
                        )
                      : 50,
                },
                {
                  label: 'Umpan Sukses (Akurasi)',
                  hVal:
                    typeof fix.homePassesAttempted === 'number' &&
                    fix.homePassesAttempted > 0
                      ? `${fix.homePassAccuracy}% (${fix.homePassesCompleted ?? 0}/${fix.homePassesAttempted})`
                      : `${fix.homePassAccuracy}%`,
                  aVal:
                    typeof fix.awayPassesAttempted === 'number' &&
                    fix.awayPassesAttempted > 0
                      ? `${fix.awayPassAccuracy}% (${fix.awayPassesCompleted ?? 0}/${fix.awayPassesAttempted})`
                      : `${fix.awayPassAccuracy}%`,
                  hPct: Math.round(
                    (fix.homePassAccuracy /
                      Math.max(1, fix.homePassAccuracy + fix.awayPassAccuracy)) *
                      100
                  ),
                },
                {
                  label: 'Dribble Sukses',
                  hVal: String(fix.homeDribbles),
                  aVal: String(fix.awayDribbles),
                  hPct:
                    fix.homeDribbles + fix.awayDribbles > 0
                      ? Math.round(
                          (fix.homeDribbles /
                            (fix.homeDribbles + fix.awayDribbles)) *
                            100
                        )
                      : 50,
                },
                {
                  label: 'Tekel Menang',
                  hVal: String(fix.homeTackles),
                  aVal: String(fix.awayTackles),
                  hPct:
                    fix.homeTackles + fix.awayTackles > 0
                      ? Math.round(
                          (fix.homeTackles /
                            (fix.homeTackles + fix.awayTackles)) *
                            100
                        )
                      : 50,
                },
                {
                  label: 'Penyelamatan Kiper',
                  hVal: String(fix.homeSaves ?? 0),
                  aVal: String(fix.awaySaves ?? 0),
                  hPct:
                    (fix.homeSaves ?? 0) + (fix.awaySaves ?? 0) > 0
                      ? Math.round(
                          ((fix.homeSaves ?? 0) /
                            ((fix.homeSaves ?? 0) + (fix.awaySaves ?? 0))) *
                            100
                        )
                      : 50,
                },
              ].map((row) => (
                <div key={row.label}>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span className="font-bold text-emerald-400">
                      {row.hVal}
                    </span>
                    <span className="font-sans text-slate-300">
                      {row.label}
                    </span>
                    <span className="font-bold text-sky-400">{row.aVal}</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-950 rounded-full overflow-hidden flex">
                    <div
                      className="h-full bg-emerald-500"
                      style={{ width: `${row.hPct}%` }}
                    />
                    <div
                      className="h-full bg-sky-500"
                      style={{ width: `${100 - row.hPct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Match Scorers & Events */}
            {fix.events.length > 0 && (
              <div className="pt-2 border-t border-slate-800 space-y-1 text-[11px] text-slate-200 max-h-36 overflow-y-auto">
                <div className="flex items-center justify-between text-[10px] font-mono text-amber-400 mb-1">
                  <span>PENCETAK GOL, ASSIST &amp; KEJADIAN LAGA:</span>
                  <span className="text-emerald-400">Klik = Profil Pemain</span>
                </div>
                {fix.events.map((ev, i) => {
                  const evClub = ev.teamId === hc.id ? hc : ac;
                  const evPlayer =
                    hc.players.find((p) => p.id === ev.playerId) ||
                    ac.players.find((p) => p.id === ev.playerId);
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        if (evPlayer) {
                          soundEngine.playUiClick();
                          setSelectedProfilePlayer({
                            player: evPlayer,
                            club: evClub,
                          });
                        }
                      }}
                      className="w-full text-left px-2 py-1 rounded bg-slate-950 hover:bg-slate-900 border border-slate-800/80 hover:border-emerald-500/40 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                    >
                      <span>
                        <span className="font-mono text-amber-400 font-bold mr-1.5">
                          {ev.minute}&apos;
                        </span>
                        {ev.description}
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
          <div className="p-3 rounded-lg bg-slate-950/70 border border-slate-800 text-xs text-slate-400 text-center">
            Pertandingan belum dimainkan.
          </div>
        )}
      </div>
    );
  };

  // ==================== 1. 3 TOP EUROPEAN LEAGUES VIEW ====================
  if (mode === 'LEAGUES') {
    const leagueClubs = clubs.filter((c) => c.leagueId === selectedLeague);
    const leagueFixtures = fixtures.filter(
      (f) => f.competition === selectedLeague
    );
    const standings = calculateStandings(leagueClubs, leagueFixtures);
    const mdFixtures = leagueFixtures.filter(
      (f) => f.matchday === selectedMatchday
    );

    const activeInspectedFix =
      mdFixtures.find((f) => f.id === selectedInspectFixtureId) ||
      mdFixtures[0];

    const inspectedClub =
      leagueClubs.find((c) => c.id === selectedInspectClubId) || leagueClubs[0];

    // Top Scorers & Assisters specific to this League
    const leaguePlayers = leagueClubs.flatMap((c) =>
      c.players.map((p) => ({ player: p, club: c }))
    );
    const leagueTopScorers = [...leaguePlayers]
      .sort(
        (a, b) =>
          b.player.stats.goals - a.player.stats.goals ||
          b.player.abilities.shooting - a.player.abilities.shooting
      )
      .slice(0, 6);
    const leagueTopAssists = [...leaguePlayers]
      .sort(
        (a, b) =>
          b.player.stats.assists - a.player.stats.assists ||
          b.player.abilities.vision - a.player.abilities.vision
      )
      .slice(0, 6);

    return (
      <div className="w-full h-full overflow-y-auto overflow-x-hidden p-2.5 sm:p-5 pb-20 md:pb-6 bg-[#070E1A]">
        <div className="max-w-[1380px] mx-auto flex flex-col gap-4">
          {/* Minimalist Aesthetic League Header & Switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-[#0B1526]/80 backdrop-blur border border-slate-800/80 rounded-xl px-3 sm:px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
              {(
                [
                  'LA_LIGA',
                  'PREMIER_LEAGUE',
                  'SERIE_A',
                  'BUNDESLIGA',
                  'EURO_ELITE',
                  'PRIMEIRA_LIGA',
                  'EREDIVISIE',
                  'SUPER_LIG',
                ] as LeagueId[]
              ).map((lid) => {
                const meta = LEAGUE_META[lid];
                const isSelected = selectedLeague === lid;
                const mobileShort =
                  lid === 'PREMIER_LEAGUE'
                    ? 'Premier League'
                    : lid === 'EURO_ELITE'
                      ? 'Ligue 1'
                      : lid === 'PRIMEIRA_LIGA'
                        ? 'Primeira Liga'
                        : lid === 'EREDIVISIE'
                          ? 'Eredivisie'
                          : lid === 'SUPER_LIG'
                            ? 'Süper Lig'
                            : meta.name;
                return (
                  <button
                    key={lid}
                    type="button"
                    data-testid={`league-btn-${lid.toLowerCase()}`}
                    onClick={() => {
                      soundEngine.playUiClick();
                      setSelectedLeague(lid);
                      setSelectedInspectFixtureId(null);
                      setSelectedInspectClubId(null);
                    }}
                    className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-500 text-slate-950 font-bold shadow'
                        : 'bg-slate-950/80 text-slate-400 border border-slate-800/80 hover:text-white hover:bg-slate-900'
                    }`}
                  >
                    <LeagueLogo competitionId={lid} size="xs" />
                    <span className="sm:hidden">{mobileShort}</span>
                    <span className="hidden sm:inline">{meta.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-3 sm:flex items-center bg-slate-950/90 p-1 rounded-lg border border-slate-800/90 gap-1 w-full sm:w-auto shrink-0">
              {(
                [
                  { id: 'STANDINGS', label: 'Klasemen' },
                  { id: 'MATCHES', label: 'Hasil Laga' },
                  { id: 'TOP_SCORERS', label: 'Top Skor' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setLeagueViewTab(tab.id);
                  }}
                  className={`px-2.5 sm:px-3 py-1 rounded text-xs font-semibold transition-colors cursor-pointer text-center whitespace-nowrap ${
                    leagueViewTab === tab.id
                      ? 'bg-emerald-500 text-slate-950 font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Sub-View 1: Standings Table & Inspected Club */}
          {leagueViewTab === 'STANDINGS' && (
            <div className="flex flex-col gap-4">
              <div className="bg-[#0B1526]/90 border border-slate-800/80 rounded-xl p-4">
                <div className="flex items-center justify-between gap-2 mb-3 pb-2 border-b border-slate-800/80">
                  <div className="flex items-center gap-2">
                    <LeagueLogo competitionId={selectedLeague} size="xs" />
                    <span className="font-display text-base font-bold text-white">
                      {LEAGUE_META[selectedLeague].name}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-emerald-400/90 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                    Zona Champions (Top 4)
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-800/60 text-[10px] font-mono text-slate-400">
                        <th className="py-2 px-1.5 sm:px-2">#</th>
                        <th className="py-2 px-1.5 sm:px-2">KLUB</th>
                        <th className="py-2 px-1.5 sm:px-2 text-center">MAIN</th>
                        <th className="hidden sm:table-cell py-2 px-2 text-center">M</th>
                        <th className="hidden sm:table-cell py-2 px-2 text-center">S</th>
                        <th className="hidden sm:table-cell py-2 px-2 text-center">K</th>
                        <th className="hidden sm:table-cell py-2 px-2 text-center">GM-GK</th>
                        <th className="py-2 px-1.5 sm:px-2 text-center">SG</th>
                        <th className="py-2 px-1.5 sm:px-2 text-center font-bold">POIN</th>
                        <th className="hidden md:table-cell py-2 px-2 text-right">FORM</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/50 text-xs font-mono tabular-nums">
                      {standings.map((row, idx) => {
                        const isUser = row.clubId === userClubId;
                        const isInspected = row.clubId === inspectedClub?.id;
                        const rowClub = clubMap.get(row.clubId);
                        const isUclZone = idx < 4;
                        return (
                          <tr
                            key={row.clubId}
                            onClick={() => {
                              soundEngine.playUiClick();
                              setSelectedInspectClubId(row.clubId);
                            }}
                            className={`cursor-pointer transition-colors ${
                              isInspected
                                ? 'bg-sky-500/15 text-white'
                                : isUser
                                ? 'bg-emerald-500/15 text-white font-semibold'
                                : 'hover:bg-slate-800/40 text-slate-200'
                            }`}
                          >
                            <td className="py-2.5 px-1.5 sm:px-2">
                              <span
                                className={`w-4 h-4 rounded-full text-[10px] flex items-center justify-center font-bold ${
                                  isUclZone
                                    ? 'bg-emerald-500/20 text-emerald-400'
                                    : 'text-slate-500'
                                }`}
                              >
                                {idx + 1}
                              </span>
                            </td>
                            <td className="py-2.5 px-1.5 sm:px-2 font-sans">
                              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                                {rowClub && (
                                  <ClubBadge club={rowClub} size="xs" />
                                )}
                                <span className="font-semibold text-white truncate">
                                  {row.clubName}
                                </span>
                                {isUser && (
                                  <span className="text-[9px] sm:text-[10px] font-mono text-emerald-400 bg-emerald-500/15 px-1.5 py-0.5 rounded shrink-0">
                                    Anda
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-1.5 sm:px-2 text-center text-slate-300">
                              {row.played}
                            </td>
                            <td className="hidden sm:table-cell py-2.5 px-2 text-center text-emerald-400">
                              {row.won}
                            </td>
                            <td className="hidden sm:table-cell py-2.5 px-2 text-center text-amber-300">
                              {row.drawn}
                            </td>
                            <td className="hidden sm:table-cell py-2.5 px-2 text-center text-rose-400">
                              {row.lost}
                            </td>
                            <td className="hidden sm:table-cell py-2.5 px-2 text-center text-slate-300">
                              {row.gf}-{row.ga}
                            </td>
                            <td className="py-2.5 px-1.5 sm:px-2 text-center text-slate-300">
                              {row.gd > 0 ? `+${row.gd}` : row.gd}
                            </td>
                            <td className="py-2.5 px-1.5 sm:px-2 text-center font-bold text-sm text-amber-400">
                              {row.points}
                            </td>
                            <td className="hidden md:table-cell py-2.5 px-2 text-right">
                              <ClubFormBadges
                                clubId={row.clubId}
                                fixtures={leagueFixtures}
                                reputation2015={rowClub?.reputation2015 || 84}
                                size="sm"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Inspected Club Profile */}
              {inspectedClub && (
                <div className="bg-[#0B1526]/90 border border-slate-800/80 rounded-xl p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2.5 mb-3">
                    <div className="flex items-center gap-2.5">
                      <ClubBadge club={inspectedClub} size="md" />
                      <div>
                        <div className="text-[10px] font-mono text-slate-400">
                          {inspectedClub.stadium} · Pelatih: {inspectedClub.manager2015}
                        </div>
                        <h4 className="font-display text-base font-bold text-white">
                          {inspectedClub.name}
                        </h4>
                        <div className="text-[10px] font-mono text-sky-300 mt-0.5">
                          ♟ {getManagerIndividualProfile(inspectedClub).styleTitle}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs font-mono">
                      <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-emerald-400">
                        {inspectedClub.tactics.formation}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-amber-400">
                        {inspectedClub.tactics.passingStyle}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-mono text-slate-400">
                      Bintang Utama Skuad ({inspectedClub.shortName})
                    </span>
                    <span className="text-[10px] font-mono text-emerald-400">
                      💡 Klik kartu pemain untuk lihat profil &amp; radar
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {inspectedClub.players.slice(0, 8).map((p) => (
                      <RF16PlayerCard
                        key={p.id}
                        player={p}
                        club={inspectedClub}
                        compact
                        onClick={() => {
                          soundEngine.playUiClick();
                          setSelectedProfilePlayer({
                            player: p,
                            club: inspectedClub,
                          });
                        }}
                      />
                    ))}
                  </div>

                  {renderClubMatchHistorySection(inspectedClub)}
                </div>
              )}
            </div>
          )}

          {/* Sub-View 2: Matchday Results & Match Report Inspector */}
          {leagueViewTab === 'MATCHES' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-7 bg-[#0B1526]/90 border border-slate-800/80 rounded-xl p-4">
                <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-800/80">
                  <span className="font-display text-base font-bold text-white">
                    Hasil Pertandingan Liga
                  </span>
                  <select
                    aria-label="Pilih Matchday Liga"
                    value={selectedMatchday}
                    onChange={(e) => {
                      setSelectedMatchday(Number(e.target.value));
                      setSelectedInspectFixtureId(null);
                    }}
                    className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-xs font-mono text-white cursor-pointer"
                  >
                    {Array.from({ length: 10 }, (_, i) => i + 1).map((md) => (
                      <option key={md} value={md}>
                        Matchday {md}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  {mdFixtures.map((fix) => {
                    const hc = clubMap.get(fix.homeClubId);
                    const ac = clubMap.get(fix.awayClubId);
                    if (!hc || !ac) return null;
                    const isSelected = activeInspectedFix?.id === fix.id;
                    return (
                      <div
                        key={fix.id}
                        className={`w-full p-2.5 rounded-lg border transition-colors ${
                          isSelected
                            ? 'bg-emerald-500/15 border-emerald-500/60'
                            : 'bg-slate-950 border-slate-800/80 hover:border-slate-700'
                        }`}
                      >
                        <button
                          type="button"
                          data-testid={`inspect-match-${fix.id}`}
                          onClick={() => {
                            soundEngine.playUiClick();
                            setSelectedInspectFixtureId(fix.id);
                          }}
                          className="w-full text-left cursor-pointer"
                        >
                          <div className="flex items-center justify-between font-mono text-xs tabular-nums gap-2">
                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                              <ClubBadge club={hc} size="xs" />
                              <span className="font-sans font-semibold text-white truncate">
                                {hc.name}
                              </span>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded font-bold shrink-0 ${
                                fix.played
                                  ? 'bg-slate-800 text-emerald-400'
                                  : 'bg-slate-900 text-slate-400'
                              }`}
                            >
                              {fix.played
                                ? `${fix.homeGoals} - ${fix.awayGoals}`
                                : 'VS'}
                            </span>
                            <div className="flex items-center justify-end gap-1.5 min-w-0 flex-1 text-right">
                              <span className="font-sans font-semibold text-white truncate">
                                {ac.name}
                              </span>
                              <ClubBadge club={ac} size="xs" />
                            </div>
                          </div>
                        </button>
                        {fix.played && (
                          <div className="mt-1.5 pt-1.5 border-t border-slate-800/70 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-400 tabular-nums">
                            <span>
                              xG: {fix.homeXg}-{fix.awayXg} · Poss:{' '}
                              {fix.homePossession}%-{fix.awayPossession}% ·
                              Shots: {fix.homeShots}-{fix.awayShots}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  soundEngine.playUiClick();
                                  setSelectedInspectFixtureId(fix.id);
                                }}
                                className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-sky-300 font-bold cursor-pointer"
                              >
                                📊 Detail
                              </button>
                              <button
                                type="button"
                                data-testid={`btn-league-row-replay-${fix.id}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  soundEngine.playUiClick();
                                  setSelectedInspectFixtureId(fix.id);
                                  setReplayFixture(fix);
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
              </div>

              <div className="lg:col-span-5">
                {renderMatchReportCard(activeInspectedFix)}
              </div>
            </div>
          )}

          {/* Sub-View 3: Top Scorers & Top Assists */}
          {leagueViewTab === 'TOP_SCORERS' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-[#0B1526]/90 border border-slate-800/80 rounded-xl p-4">
                <div className="flex items-center justify-between text-xs font-semibold text-amber-400 mb-2 pb-1.5 border-b border-slate-800/80">
                  <span>Top Skor — {LEAGUE_META[selectedLeague].name}</span>
                  <span className="text-[10px] font-mono text-emerald-400">
                    Klik = Profil
                  </span>
                </div>
                <div className="divide-y divide-slate-800/60 text-xs font-mono tabular-nums">
                  {leagueTopScorers.map(({ player, club }, i) => (
                    <button
                      key={player.id}
                      type="button"
                      data-testid={`league-top-scorer-${player.id}`}
                      onClick={() => {
                        soundEngine.playUiClick();
                        setSelectedProfilePlayer({ player, club });
                      }}
                      className="w-full py-2 px-1.5 rounded hover:bg-white/[0.04] flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-slate-500 w-4">{i + 1}.</span>
                        <PlayerPortrait
                          player={player}
                          club={club}
                          size="xs"
                          rounded="full"
                        />
                        <ClubBadge club={club} size="xs" />
                        <span className="font-sans font-semibold text-white truncate">
                          {player.name}
                        </span>
                      </div>
                      <span className="font-bold text-emerald-400 shrink-0">
                        {player.stats.goals} Gol
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-[#0B1526]/90 border border-slate-800/80 rounded-xl p-4">
                <div className="flex items-center justify-between text-xs font-semibold text-sky-400 mb-2 pb-1.5 border-b border-slate-800/80">
                  <span>Top Assist — {LEAGUE_META[selectedLeague].name}</span>
                  <span className="text-[10px] font-mono text-emerald-400">
                    Klik = Profil
                  </span>
                </div>
                <div className="divide-y divide-slate-800/60 text-xs font-mono tabular-nums">
                  {leagueTopAssists.map(({ player, club }, i) => (
                    <button
                      key={player.id}
                      type="button"
                      data-testid={`league-top-assist-${player.id}`}
                      onClick={() => {
                        soundEngine.playUiClick();
                        setSelectedProfilePlayer({ player, club });
                      }}
                      className="w-full py-2 px-1.5 rounded hover:bg-white/[0.04] flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-slate-500 w-4">{i + 1}.</span>
                        <PlayerPortrait
                          player={player}
                          club={club}
                          size="xs"
                          rounded="full"
                        />
                        <ClubBadge club={club} size="xs" />
                        <span className="font-sans font-semibold text-white truncate">
                          {player.name}
                        </span>
                      </div>
                      <span className="font-bold text-sky-400 shrink-0">
                        {player.stats.assists} Ast
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
        {renderSharedModals()}
      </div>
    );
  }

  // ==================== 2. UEFA CHAMPIONS LEAGUE 2014/15 VIEW ====================
  if (mode === 'CHAMPIONS_LEAGUE') {
    const uclClubs = clubs.filter((c) => c.inChampionsLeague);
    const allUclGroupFixtures = fixtures.filter(
      (f) => f.competition === 'UCL_GROUP'
    );
    const r16Fixtures = fixtures.filter((f) => f.competition === 'UCL_R16');
    const qfFixtures = fixtures.filter((f) => f.competition === 'UCL_QF');
    const sfFixtures = fixtures.filter((f) => f.competition === 'UCL_SF');
    const finalFixture = fixtures.find((f) => f.competition === 'UCL_FINAL');

    // Filtered fixtures for the Hasil Laga tab
    const filteredUclFixtures = fixtures.filter((f) => {
      if (uclMatchdayFilter === 'R16') return f.competition === 'UCL_R16';
      if (uclMatchdayFilter === 'QF') return f.competition === 'UCL_QF';
      if (uclMatchdayFilter === 'SF') return f.competition === 'UCL_SF';
      if (uclMatchdayFilter === 'FINAL') return f.competition === 'UCL_FINAL';
      const isMd =
        f.competition === 'UCL_GROUP' && f.matchday === uclMatchdayFilter;
      if (!isMd) return false;
      if (
        uclGroupFilter !== 'ALL' &&
        uclGroupFilter !== 'OVERALL' &&
        f.uclGroup !== uclGroupFilter
      ) {
        return false;
      }
      return true;
    });

    const allUclFixtures = fixtures.filter((f) =>
      f.competition.startsWith('UCL_')
    );
    const activeUclFix =
      allUclFixtures.find((f) => f.id === selectedInspectFixtureId) ||
      filteredUclFixtures[0] ||
      allUclFixtures[0];

    const inspectedUclClub =
      uclClubs.find((c) => c.id === selectedInspectClubId) ||
      (userClub.inChampionsLeague ? userClub : uclClubs[0]);

    // Calculate standings per group & best 3rd-place clubs (top 4 of 6 qualify for R16)
    const groupStandingsMap = {} as Record<UclGroupId, ReturnType<typeof calculateStandings>>;
    UCL_GROUPS.forEach((grp) => {
      const grpClubs = uclClubs.filter((c) => c.uclGroup === grp);
      const grpFixes = allUclGroupFixtures.filter((f) => f.uclGroup === grp);
      groupStandingsMap[grp] = calculateStandings(grpClubs, grpFixes);
    });

    const rankedThirdPlacedIds = new Set(
      UCL_GROUPS.map((grp) => groupStandingsMap[grp]?.[2])
        .filter(Boolean)
        .sort((a, b) => {
          if (b.points !== a.points) return b.points - a.points;
          if (b.gd !== a.gd) return b.gd - a.gd;
          return b.gf - a.gf;
        })
        .slice(0, 4)
        .map((r) => r.clubId)
    );

    const overallUclStandings = calculateStandings(
      uclClubs,
      allUclGroupFixtures
    );

    // Top Scorers & Top Assists among UCL clubs
    const uclPlayers = uclClubs.flatMap((c) =>
      c.players.map((p) => ({ player: p, club: c }))
    );
    const uclTopScorers = [...uclPlayers]
      .sort(
        (a, b) =>
          b.player.stats.goals - a.player.stats.goals ||
          b.player.abilities.shooting - a.player.abilities.shooting
      )
      .slice(0, 10);
    const uclTopAssists = [...uclPlayers]
      .sort(
        (a, b) =>
          b.player.stats.assists - a.player.stats.assists ||
          b.player.abilities.vision - a.player.abilities.vision
      )
      .slice(0, 10);

    const visibleGroups: UclGroupId[] =
      uclGroupFilter === 'ALL' || uclGroupFilter === 'OVERALL'
        ? UCL_GROUPS
        : [uclGroupFilter];

    const uclGroupAlreadyStarted = allUclGroupFixtures.some((f) => f.played);
    const seedingPots = getUclSeedingPots(clubs);
    const activeDrawSession = performUclGroupDraw(clubs, uclDrawSeed);
    const revealedDrawSteps = activeDrawSession.drawSteps.slice(
      0,
      uclDrawRevealCount
    );
    const lastRevealedStep =
      revealedDrawSteps.length > 0
        ? revealedDrawSteps[revealedDrawSteps.length - 1]
        : null;

    return (
      <div className="relative w-full h-full overflow-y-auto overflow-x-hidden p-2.5 sm:p-5 pb-20 md:pb-6 bg-[#050A17]">
        {/* Atmospheric UEFA Champions League Starry Midnight Floodlights */}
        <div
          data-testid="ucl-atmosphere-backdrop"
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 md:left-52 z-0 overflow-hidden opacity-90"
          style={{
            background:
              'radial-gradient(ellipse 85% 48% at 50% 0%, rgba(56, 189, 248, 0.16), transparent 65%), radial-gradient(ellipse 55% 45% at 15% 15%, rgba(99, 102, 241, 0.14), transparent 60%)',
          }}
        >
          <svg
            viewBox="0 0 1200 420"
            className="w-full h-72 object-cover opacity-25"
            preserveAspectRatio="xMidYMin slice"
          >
            <circle cx="600" cy="140" r="145" fill="none" stroke="#38BDF8" strokeWidth="1" strokeDasharray="5 8" />
            <circle cx="600" cy="140" r="95" fill="none" stroke="#818CF8" strokeWidth="1" />
            <path d="M180 0 L380 340 M1020 0 L820 340" stroke="#7DD3FC" strokeWidth="1.2" strokeDasharray="4 10" />
            <polygon points="600,45 612,72 640,74 618,93 625,120 600,104 575,120 582,93 560,74 588,72" fill="#38BDF8" opacity="0.45" />
          </svg>
        </div>

        <div className="relative z-10 max-w-[1380px] mx-auto flex flex-col gap-4">
          {/* UCL Header & Sub-Navigation */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#0B1526]/90 backdrop-blur border border-slate-800/80 rounded-xl px-3.5 sm:px-4 py-2.5">
            <div className="flex items-center justify-between sm:justify-start gap-2.5">
              <div className="flex items-center gap-2.5">
                <LeagueLogo competitionId="UCL" size="md" />
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-white tracking-wide leading-tight">
                    UEFA Champions League
                  </h2>
                  <div className="text-[10px] font-mono text-emerald-400">
                    Musim {seasonLabel} · 24 Klub Elite · 6 Grup (A–F) ·{' '}
                    {seasonLabel === '2014/15' ? 'Road to Berlin' : 'Road to Final'}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center bg-slate-950/90 p-1 rounded-lg border border-slate-800/90 gap-1 w-full sm:w-auto shrink-0">
              {(
                [
                  { id: 'GROUPS', label: 'Klasemen Grup', short: 'Grup' },
                  { id: 'DRAW', label: '🎱 Undian UCL', short: '🎱 Undian' },
                  { id: 'BRACKET', label: 'Bagan Gugur', short: 'Bagan' },
                  { id: 'FIXTURES', label: 'Hasil Laga', short: 'Jadwal' },
                  { id: 'TOP_SCORERS', label: 'Top Skor UCL', short: 'Top Skor' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`ucl-subtab-${tab.id}`}
                  onClick={() => {
                    soundEngine.playUiClick();
                    setUclViewMode(tab.id);
                  }}
                  className={`flex-1 sm:flex-initial px-2 sm:px-3 py-1.5 rounded-md text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer text-center ${
                    uclViewMode === tab.id
                      ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <span className="sm:hidden">{tab.short}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              ))}
            </div>
          </div>

          {uclDrawBanner && (
            <div
              data-testid="ucl-draw-banner"
              className="flex items-center justify-between gap-2 bg-emerald-500/15 border border-emerald-500/40 rounded-xl px-3.5 py-2 text-xs text-emerald-200"
            >
              <span className="font-semibold">🎱 {uclDrawBanner}</span>
              <button
                type="button"
                onClick={() => setUclDrawBanner(null)}
                className="text-[10px] font-mono text-emerald-300 hover:text-white px-2 py-0.5 rounded bg-slate-950/60 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          )}

          {/* Tab DRAW: Interactive UEFA Champions League Drawing Ceremony (Nyon, Swiss) */}
          {uclViewMode === 'DRAW' && (
            <div
              data-testid="ucl-draw-ceremony-view"
              className="flex flex-col gap-4"
            >
              {/* Ceremony Header & Action Controls */}
              <div className="bg-gradient-to-r from-[#0B1526] via-[#0E1E38] to-[#0B1526] border border-sky-500/30 rounded-xl p-4 shadow-lg">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
                  <div className="flex items-center gap-3">
                    <LeagueLogo competitionId="UCL" size="md" />
                    <div>
                      <div className="text-[10px] font-mono uppercase tracking-widest text-amber-400">
                        Nyon, Swiss · Seremoni Resmi UEFA
                      </div>
                      <h3 className="font-display text-lg sm:text-xl font-bold text-white tracking-wide">
                        Sistem Undian UEFA Champions League {seasonLabel}
                      </h3>
                      <p className="text-xs text-slate-300">
                        4 Pot Koefisien UEFA (24 Klub) diundi ke dalam 6 Grup (Grup A–F) dengan proteksi asosiasi negara.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {uclGroupAlreadyStarted ? (
                      <div
                        data-testid="ucl-draw-locked-badge"
                        className="px-3 py-2 rounded-lg bg-slate-950/90 border border-amber-400/35 text-amber-300 text-xs font-mono font-semibold flex items-center gap-2"
                      >
                        <span>🔒</span>
                        <span>Undian Grup Terkunci (Fase Grup Sudah Berjalan)</span>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          data-testid="btn-draw-next-ball"
                          onClick={() => {
                            soundEngine.playUiClick();
                            if (uclDrawRevealCount < 24) {
                              const nextCount = uclDrawRevealCount + 1;
                              setUclDrawRevealCount(nextCount);
                              if (nextCount === 24 && onApplyUclGroupDraw) {
                                onApplyUclGroupDraw(activeDrawSession.updatedClubs);
                                setUclDrawBanner(
                                  'Undian 24 Klub selesai! Pembagian Grup A–F dan 72 jadwal fase grup telah diperbarui.'
                                );
                              }
                            }
                          }}
                          disabled={uclDrawRevealCount >= 24}
                          className={`px-3 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            uclDrawRevealCount >= 24
                              ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                              : 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-sm'
                          }`}
                        >
                          🎱 Ambil Bola ({uclDrawRevealCount}/24)
                        </button>

                        <button
                          type="button"
                          data-testid="btn-draw-all-instant"
                          onClick={() => {
                            soundEngine.playUiClick();
                            const newSeed = Math.floor(Math.random() * 900000) + 100;
                            const instantSession = performUclGroupDraw(
                              clubs,
                              newSeed
                            );
                            setUclDrawSeed(newSeed);
                            setUclDrawRevealCount(24);
                            if (onApplyUclGroupDraw) {
                              onApplyUclGroupDraw(instantSession.updatedClubs);
                            }
                            setUclDrawBanner(
                              'Undian Cepat 6 Grup (A–F) berhasil diterapkan ke turnamen!'
                            );
                          }}
                          className="px-3 py-2 rounded-lg text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-all cursor-pointer shadow-sm"
                        >
                          ⚡ Undi Otomatis Semua Grup
                        </button>

                        <button
                          type="button"
                          data-testid="btn-reset-draw-pots"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setUclDrawSeed(Math.floor(Math.random() * 900000) + 100);
                            setUclDrawRevealCount(0);
                          }}
                          className="px-3 py-2 rounded-lg text-xs font-semibold bg-slate-950 hover:bg-slate-900 text-slate-200 border border-slate-700 cursor-pointer"
                        >
                          🔄 Kocok Ulang Pot Baru
                        </button>

                        {uclDrawRevealCount > 0 && uclDrawRevealCount < 24 && (
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playUiClick();
                              setUclDrawRevealCount(24);
                              if (onApplyUclGroupDraw) {
                                onApplyUclGroupDraw(activeDrawSession.updatedClubs);
                              }
                              setUclDrawBanner(
                                'Hasil undian Grup A–F telah diterapkan ke turnamen!'
                              );
                            }}
                            className="px-3 py-2 rounded-lg text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 cursor-pointer"
                          >
                            ✓ Selesaikan &amp; Terapkan
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Live Ball Reveal Spotlight */}
                <div className="mt-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-slate-950/90 border border-slate-800 rounded-xl p-3">
                  {lastRevealedStep ? (
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-amber-400/20 border-2 border-amber-400 flex items-center justify-center font-mono font-bold text-amber-300 text-xs shrink-0">
                        #{uclDrawRevealCount}
                      </div>
                      <ClubBadge club={lastRevealedStep.club} size="md" />
                      <div>
                        <div className="text-[10px] font-mono text-amber-400">
                          BOLA TERUNDI DARI POT {lastRevealedStep.pot}
                        </div>
                        <div className="font-display text-base sm:text-lg font-bold text-white flex items-center gap-2">
                          <span>{lastRevealedStep.club.name}</span>
                          <span className="text-xs font-mono px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300">
                            ➔ GRUP {lastRevealedStep.group}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-slate-300">
                      Tekan <strong className="text-amber-300">🎱 Ambil Bola</strong> untuk mengundi klub satu per satu dari Pot 1–4, atau <strong className="text-emerald-400">⚡ Undi Otomatis Semua Grup</strong> untuk langsung mengacak seluruh Grup A–F.
                    </div>
                  )}

                  <div className="flex items-center gap-2 self-end sm:self-center">
                    <span className="text-[11px] font-mono text-slate-400">
                      Status Undian:
                    </span>
                    <span className="px-2.5 py-1 rounded-md bg-slate-900 border border-slate-700 text-xs font-mono font-bold text-sky-400">
                      {uclDrawRevealCount} / 24 Klub
                    </span>
                  </div>
                </div>
              </div>

              {/* 4 UEFA Seeding Pots (Pot 1 - Pot 4) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {seedingPots.map((pot) => {
                  const drawnClubIds = new Set(
                    revealedDrawSteps.map((s) => s.club.id)
                  );
                  return (
                    <div
                      key={pot.pot}
                      data-testid={`ucl-pot-${pot.pot}`}
                      className="bg-[#0B1526]/90 border border-slate-800/80 rounded-xl p-3"
                    >
                      <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-slate-800">
                        <span className="font-display text-sm font-bold text-amber-400">
                          {pot.label}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          6 Klub
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {pot.clubs.map((c) => {
                          const isDrawn = drawnClubIds.has(c.id);
                          const stepInfo = revealedDrawSteps.find(
                            (s) => s.club.id === c.id
                          );
                          const isUser = c.id === userClubId;
                          return (
                            <div
                              key={c.id}
                              className={`flex items-center justify-between px-2 py-1.5 rounded-lg border text-xs transition-all ${
                                isDrawn
                                  ? 'bg-slate-950/40 border-slate-800/50 opacity-60'
                                  : isUser
                                  ? 'bg-emerald-500/15 border-emerald-500/40 text-white'
                                  : 'bg-slate-950 border-slate-800/80 text-slate-200'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <ClubBadge club={c} size="xs" />
                                <span className="font-semibold truncate">
                                  {c.shortName}
                                </span>
                                <CountryFlag country={c.country} />
                              </div>
                              {isDrawn && stepInfo ? (
                                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 shrink-0">
                                  Grup {stepInfo.group}
                                </span>
                              ) : (
                                <span className="text-[10px] font-mono text-slate-400 shrink-0">
                                  OVR {calculateTeamStrength(c).overall}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 6 Drawn Group Slots (Grup A - Grup F) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {UCL_GROUPS.map((grp) => {
                  // If draw ceremony is in progress (1..24), show revealed balls; if 0, show current active clubs in group
                  const groupClubsToDisplay =
                    uclDrawRevealCount > 0
                      ? revealedDrawSteps
                          .filter((s) => s.group === grp)
                          .map((s) => ({
                            club: s.club,
                            potNumber: s.pot,
                          }))
                      : uclClubs
                          .filter((c) => c.uclGroup === grp)
                          .map((c, idx) => ({
                            club: c,
                            potNumber: (idx + 1) as 1 | 2 | 3 | 4,
                          }));

                  return (
                    <div
                      key={grp}
                      data-testid={`ucl-draw-group-slot-${grp}`}
                      className="bg-[#0B1526]/90 border border-slate-800/80 rounded-xl p-3"
                    >
                      <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-slate-800">
                        <div className="flex items-center gap-1.5">
                          <LeagueLogo competitionId="UCL" size="xs" />
                          <span className="font-display text-base font-bold text-white">
                            Grup {grp}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-sky-400">
                          {groupClubsToDisplay.length} / 4 Tim
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        {[1, 2, 3, 4].map((slotPot) => {
                          const entry = groupClubsToDisplay.find(
                            (e) => e.potNumber === slotPot
                          );
                          return (
                            <div
                              key={slotPot}
                              className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-xs ${
                                entry
                                  ? entry.club.id === userClubId
                                    ? 'bg-emerald-500/15 border-emerald-500/40 text-white font-bold'
                                    : 'bg-slate-950 border-slate-800 text-white'
                                  : 'bg-slate-950/40 border-dashed border-slate-800/70 text-slate-500'
                              }`}
                            >
                              {entry ? (
                                <>
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="text-[10px] font-mono text-amber-400 w-9 shrink-0">
                                      Pot {slotPot}
                                    </span>
                                    <ClubBadge club={entry.club} size="xs" />
                                    <span className="truncate font-semibold">
                                      {entry.club.name}
                                    </span>
                                  </div>
                                  <CountryFlag country={entry.club.country} />
                                </>
                              ) : (
                                <span className="text-[11px] font-mono text-slate-500">
                                  Pot {slotPot} — Menunggu Bola Undian...
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Official Knockout Stage Draw Status Section (Automatic at Week 13, 14, 16) */}
              <div className="bg-[#0B1526]/90 border border-slate-800/80 rounded-xl p-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-[10px] font-mono text-indigo-400 uppercase">
                      Jadwal Undian Resmi Fase Gugur UEFA
                    </div>
                    <h4 className="font-display text-base font-bold text-white">
                      Undian Otomatis Nyon (16 Besar · Perempat Final · Semifinal)
                    </h4>
                    <p className="text-xs text-slate-400">
                      Bagan pertemuan fase gugur diundi secara resmi dan final oleh UEFA tepat setelah babak sebelumnya tuntas (Pekan 13, 14, dan 16).
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {(
                      [
                        {
                          stage: 'UCL_R16',
                          label: '16 Besar (Pkn 13)',
                          drawn: r16Fixtures.length > 0,
                          done: r16Fixtures.length > 0 && r16Fixtures.every((f) => f.played),
                        },
                        {
                          stage: 'UCL_QF',
                          label: 'Perempat Final (Pkn 14)',
                          drawn: qfFixtures.length > 0,
                          done: qfFixtures.length > 0 && qfFixtures.every((f) => f.played),
                        },
                        {
                          stage: 'UCL_SF',
                          label: 'Semifinal (Pkn 16)',
                          drawn: sfFixtures.length > 0,
                          done: sfFixtures.length > 0 && sfFixtures.every((f) => f.played),
                        },
                      ] as const
                    ).map((item) => (
                      <div
                        key={item.stage}
                        data-testid={`ucl-ko-status-${item.stage.toLowerCase()}`}
                        className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border ${
                          item.done
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                            : item.drawn
                              ? 'bg-indigo-500/20 border-indigo-400/50 text-indigo-200'
                              : 'bg-slate-900 border-slate-800 text-slate-500'
                        }`}
                      >
                        {item.done
                          ? `✓ ${item.label} Selesai`
                          : item.drawn
                            ? `🔒 ${item.label} Resmi Diundi`
                            : `⏳ ${item.label}`}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Tab 1: Complete 6 Group Tables (A-F) + 24-Team Combined Table */}
          {uclViewMode === 'GROUPS' && (
            <div className="flex flex-col gap-4">
              {/* Group Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0B1526]/80 border border-slate-800/80 rounded-xl px-3 py-2">
                <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setUclGroupFilter('ALL');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      uclGroupFilter === 'ALL'
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'bg-slate-950 text-slate-300 border border-slate-800 hover:text-white'
                    }`}
                  >
                    Semua 6 Grup (24 Tim)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setUclGroupFilter('OVERALL');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      uclGroupFilter === 'OVERALL'
                        ? 'bg-amber-400 text-slate-950 font-bold'
                        : 'bg-slate-950 text-slate-300 border border-slate-800 hover:text-white'
                    }`}
                  >
                    Tabel Gabungan (24 Tim)
                  </button>
                  {UCL_GROUPS.map((grp) => (
                    <button
                      key={grp}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setUclGroupFilter(grp);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-mono font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                        uclGroupFilter === grp
                          ? 'bg-sky-400 text-slate-950 font-bold'
                          : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-white'
                      }`}
                    >
                      Grup {grp}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono">
                  <button
                    type="button"
                    data-testid="btn-open-ucl-draw-from-groups"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setUclViewMode('DRAW');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-300 font-semibold cursor-pointer transition-colors"
                  >
                    🎱 Sistem Undian Grup
                  </button>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    Top 2: Lolos 16 Besar
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-500/10 border border-sky-500/30 text-sky-300">
                    <span className="w-2 h-2 rounded-full bg-sky-400" />
                    4 #3 Terbaik: 16 Besar
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300">
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                    #3 Lainnya: UEL
                  </span>
                </div>
              </div>

              {uclGroupFilter === 'OVERALL' ? (
                /* 24-Team Combined UCL Standings Table */
                <div className="bg-[#0B1526]/90 border border-slate-800/80 rounded-xl p-3.5 sm:p-4">
                  <div className="flex items-center justify-between gap-2 mb-3 pb-2 border-b border-slate-800/80">
                    <div className="flex items-center gap-2">
                      <LeagueLogo competitionId="UCL" size="xs" />
                      <span className="font-display text-base font-bold text-white">
                        Klasemen Gabungan UEFA Champions League (24 Klub)
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                      16 Tim Lolos Fase Gugur
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-800/60 text-[10px] font-mono text-slate-400">
                          <th className="py-2 px-1.5 sm:px-2">#</th>
                          <th className="py-2 px-1.5 sm:px-2">KLUB</th>
                          <th className="py-2 px-1.5 text-center">GRUP</th>
                          <th className="py-2 px-1.5 text-center">MAIN</th>
                          <th className="hidden sm:table-cell py-2 px-1.5 text-center">M</th>
                          <th className="hidden sm:table-cell py-2 px-1.5 text-center">S</th>
                          <th className="hidden sm:table-cell py-2 px-1.5 text-center">K</th>
                          <th className="hidden sm:table-cell py-2 px-1.5 text-center">GM-GK</th>
                          <th className="py-2 px-1.5 text-center">SG</th>
                          <th className="py-2 px-1.5 sm:px-2 text-center font-bold">POIN</th>
                          <th className="hidden md:table-cell py-2 px-2 text-right">FORM</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/50 text-xs font-mono tabular-nums">
                        {overallUclStandings.map((row, idx) => {
                          const rc = clubMap.get(row.clubId);
                          const isUser = row.clubId === userClubId;
                          const isInspected = row.clubId === inspectedUclClub?.id;
                          const isTop16 = idx < 16;
                          return (
                            <tr
                              key={row.clubId}
                              onClick={() => {
                                soundEngine.playUiClick();
                                setSelectedInspectClubId(row.clubId);
                              }}
                              className={`cursor-pointer transition-colors ${
                                isInspected
                                  ? 'bg-sky-500/15 text-white'
                                  : isUser
                                  ? 'bg-emerald-500/15 text-white font-semibold'
                                  : 'hover:bg-slate-800/40 text-slate-200'
                              }`}
                            >
                              <td className="py-2 px-1.5 sm:px-2">
                                <span
                                  className={`w-5 h-5 rounded-full text-[10px] flex items-center justify-center font-bold ${
                                    isTop16
                                      ? 'bg-emerald-500/20 text-emerald-400'
                                      : 'text-slate-500'
                                  }`}
                                >
                                  {idx + 1}
                                </span>
                              </td>
                              <td className="py-2 px-1.5 sm:px-2 font-sans">
                                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                                  {rc && <ClubBadge club={rc} size="xs" />}
                                  <span className="font-semibold text-white truncate">
                                    {row.clubName}
                                  </span>
                                  {isUser && (
                                    <span className="text-[9px] sm:text-[10px] font-mono text-emerald-400 bg-emerald-500/15 px-1.5 py-0.5 rounded shrink-0">
                                      Anda
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2 px-1.5 text-center text-sky-400 font-bold">
                                {rc?.uclGroup || '-'}
                              </td>
                              <td className="py-2 px-1.5 text-center text-slate-300">
                                {row.played}
                              </td>
                              <td className="hidden sm:table-cell py-2 px-1.5 text-center text-emerald-400">
                                {row.won}
                              </td>
                              <td className="hidden sm:table-cell py-2 px-1.5 text-center text-amber-300">
                                {row.drawn}
                              </td>
                              <td className="hidden sm:table-cell py-2 px-1.5 text-center text-rose-400">
                                {row.lost}
                              </td>
                              <td className="hidden sm:table-cell py-2 px-1.5 text-center text-slate-300">
                                {row.gf}-{row.ga}
                              </td>
                              <td className="py-2 px-1.5 text-center text-slate-300">
                                {row.gd > 0 ? `+${row.gd}` : row.gd}
                              </td>
                              <td className="py-2 px-1.5 sm:px-2 text-center font-bold text-sm text-amber-400">
                                {row.points}
                              </td>
                              <td className="hidden md:table-cell py-2 px-2 text-right">
                                <ClubFormBadges
                                  clubId={row.clubId}
                                  fixtures={allUclGroupFixtures}
                                  reputation2015={rc?.reputation2015 || 85}
                                  size="sm"
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                /* 6 Full Group Standings Cards (Groups A-F) with Complete Columns */
                <div
                  className={`grid grid-cols-1 ${
                    visibleGroups.length > 1 ? 'xl:grid-cols-2' : ''
                  } gap-4`}
                >
                  {visibleGroups.map((grp) => {
                    const rows = groupStandingsMap[grp] || [];
                    const grpFixtures = allUclGroupFixtures.filter(
                      (f) => f.uclGroup === grp
                    );

                    return (
                      <div
                        key={grp}
                        data-testid={`ucl-group-card-${grp}`}
                        className="bg-[#0B1526]/90 border border-slate-800/80 rounded-xl p-3.5 sm:p-4"
                      >
                        <div className="flex items-center justify-between mb-2.5 pb-2 border-b border-slate-800/80 gap-2">
                          <div className="flex items-center gap-2">
                            <LeagueLogo competitionId="UCL" size="xs" />
                            <span className="font-display text-base font-bold text-white tracking-wide">
                              Grup {grp}
                            </span>
                          </div>
                          <span className="text-[10px] font-mono text-slate-400">
                            4 Klub · Top 2 Lolos 16 Besar
                          </span>
                        </div>

                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                            <thead>
                              <tr className="border-b border-slate-800/60 text-[10px] text-slate-400">
                                <th className="py-1.5 px-1 sm:px-1.5">#</th>
                                <th className="py-1.5 px-1 sm:px-1.5">KLUB</th>
                                <th className="py-1.5 px-1 text-center">MAIN</th>
                                <th className="hidden sm:table-cell py-1.5 px-1 text-center">M</th>
                                <th className="hidden sm:table-cell py-1.5 px-1 text-center">S</th>
                                <th className="hidden sm:table-cell py-1.5 px-1 text-center">K</th>
                                <th className="hidden sm:table-cell py-1.5 px-1 text-center">GM-GK</th>
                                <th className="py-1.5 px-1 text-center">SG</th>
                                <th className="py-1.5 px-1 sm:px-1.5 text-center font-bold">
                                  POIN
                                </th>
                                <th className="hidden md:table-cell py-1.5 px-1.5 text-right">
                                  FORM
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/50">
                              {rows.map((r, i) => {
                                const rc = clubMap.get(r.clubId);
                                const isUser = r.clubId === userClubId;
                                const isInspected =
                                  r.clubId === inspectedUclClub?.id;
                                const isTop2 = i < 2;
                                const isBestThird =
                                  i === 2 && rankedThirdPlacedIds.has(r.clubId);
                                const isUelThird =
                                  i === 2 && !rankedThirdPlacedIds.has(r.clubId);

                                return (
                                  <tr
                                    key={r.clubId}
                                    onClick={() => {
                                      soundEngine.playUiClick();
                                      setSelectedInspectClubId(r.clubId);
                                    }}
                                    className={`cursor-pointer transition-colors ${
                                      isInspected
                                        ? 'bg-sky-500/15 text-white'
                                        : isUser
                                        ? 'bg-emerald-500/15 text-white font-bold'
                                        : 'hover:bg-slate-800/40 text-slate-200'
                                    }`}
                                  >
                                    <td className="py-2 px-1 sm:px-1.5">
                                      <span
                                        className={`w-4 h-4 rounded-full text-[10px] flex items-center justify-center font-bold ${
                                          isTop2
                                            ? 'bg-emerald-500/20 text-emerald-400'
                                            : isBestThird
                                            ? 'bg-sky-500/20 text-sky-400'
                                            : isUelThird
                                            ? 'bg-amber-500/20 text-amber-300'
                                            : 'text-slate-500'
                                        }`}
                                      >
                                        {i + 1}
                                      </span>
                                    </td>
                                    <td className="py-2 px-1 sm:px-1.5 font-sans font-semibold text-white">
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        {rc && <ClubBadge club={rc} size="xs" />}
                                        <span className="truncate">
                                          {r.clubName}
                                        </span>
                                        {isUser && (
                                          <span className="text-[9px] font-mono text-emerald-400 bg-emerald-500/15 px-1 py-0.2 rounded shrink-0">
                                            Anda
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                    <td className="py-2 px-1 text-center text-slate-300">
                                      {r.played}
                                    </td>
                                    <td className="hidden sm:table-cell py-2 px-1 text-center text-emerald-400">
                                      {r.won}
                                    </td>
                                    <td className="hidden sm:table-cell py-2 px-1 text-center text-amber-300">
                                      {r.drawn}
                                    </td>
                                    <td className="hidden sm:table-cell py-2 px-1 text-center text-rose-400">
                                      {r.lost}
                                    </td>
                                    <td className="hidden sm:table-cell py-2 px-1 text-center text-slate-300">
                                      {r.gf}-{r.ga}
                                    </td>
                                    <td className="py-2 px-1 text-center text-slate-300">
                                      {r.gd > 0 ? `+${r.gd}` : r.gd}
                                    </td>
                                    <td className="py-2 px-1 sm:px-1.5 text-center font-bold text-amber-400">
                                      {r.points}
                                    </td>
                                    <td className="hidden md:table-cell py-2 px-1.5 text-right">
                                      <ClubFormBadges
                                        clubId={r.clubId}
                                        fixtures={grpFixtures}
                                        reputation2015={
                                          rc?.reputation2015 || 85
                                        }
                                        size="xs"
                                      />
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Inspected UCL Club Profile & Key Squad */}
              {inspectedUclClub && (
                <div className="bg-[#0B1526]/90 border border-slate-800/80 rounded-xl p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2.5 mb-3">
                    <div className="flex items-center gap-2.5">
                      <ClubBadge club={inspectedUclClub} size="md" />
                      <div>
                        <div className="text-[10px] font-mono text-slate-400">
                          Grup {inspectedUclClub.uclGroup} ·{' '}
                          {inspectedUclClub.stadium} · Pelatih:{' '}
                          {inspectedUclClub.manager2015}
                        </div>
                        <h4 className="font-display text-base font-bold text-white">
                          {inspectedUclClub.name}
                        </h4>
                        <div className="text-[10px] font-mono text-sky-300 mt-0.5">
                          ♟ {getManagerIndividualProfile(inspectedUclClub).styleTitle}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs font-mono">
                      <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-emerald-400">
                        {inspectedUclClub.tactics.formation}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-amber-400">
                        {inspectedUclClub.tactics.passingStyle}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-mono text-slate-400">
                      Bintang Utama Skuad ({inspectedUclClub.shortName})
                    </span>
                    <span className="text-[10px] font-mono text-emerald-400">
                      💡 Klik kartu pemain untuk lihat profil &amp; radar
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {inspectedUclClub.players.slice(0, 8).map((p) => (
                      <RF16PlayerCard
                        key={p.id}
                        player={p}
                        club={inspectedUclClub}
                        compact
                        onClick={() => {
                          soundEngine.playUiClick();
                          setSelectedProfilePlayer({
                            player: p,
                            club: inspectedUclClub,
                          });
                        }}
                      />
                    ))}
                  </div>

                  {renderClubMatchHistorySection(inspectedUclClub)}
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Knockout Bracket (R16 -> QF -> SF -> Final Berlin) */}
          {uclViewMode === 'BRACKET' && (
            <div className="bg-[#0B1526]/90 border border-slate-800/80 rounded-xl p-4 sm:p-5">
              <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-800/80">
                <h3 className="font-display text-base font-bold text-white">
                  Bagan Fase Gugur (Road to Berlin 2015 · 16 Besar s/d Final)
                </h3>
                <span className="text-[10px] font-mono text-emerald-400">
                  Klik laga untuk detail statistik
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                {/* Round of 16 */}
                <div>
                  <div className="text-xs font-mono text-indigo-400 mb-2">
                    BABAK 16 BESAR (PEKAN 14)
                  </div>
                  {r16Fixtures.length === 0 ? (
                    <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-400 space-y-1.5">
                      <div>
                        Menunggu 6 Matchday Fase Grup A–F selesai (Pekan 13).
                      </div>
                      <div className="text-[10px] font-mono text-slate-500">
                        12 Juara/Runner-up Grup + 4 Peringkat 3 Terbaik lolos ke 16 Besar.
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {r16Fixtures.map((f) => {
                        const hc = clubMap.get(f.homeClubId);
                        const ac = clubMap.get(f.awayClubId);
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => {
                              soundEngine.playUiClick();
                              setSelectedInspectFixtureId(f.id);
                            }}
                            className="w-full p-2 rounded-lg bg-slate-950 hover:border-slate-600 border border-slate-800 flex items-center justify-between text-xs font-mono tabular-nums cursor-pointer"
                          >
                            <span className="flex items-center gap-1 font-sans font-semibold text-white truncate">
                              {hc && <ClubBadge club={hc} size="xs" />}
                              {hc?.shortName}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-800 text-indigo-300 font-bold shrink-0">
                              {f.played
                                ? `${f.homeGoals}-${f.awayGoals}`
                                : 'VS'}
                            </span>
                            <span className="flex items-center gap-1 font-sans font-semibold text-white truncate">
                              {ac?.shortName}
                              {ac && <ClubBadge club={ac} size="xs" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Quarter-Finals */}
                <div>
                  <div className="text-xs font-mono text-sky-400 mb-2">
                    PEREMPAT FINAL (PEKAN 16)
                  </div>
                  {qfFixtures.length === 0 ? (
                    <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-400">
                      Menunggu 8 pemenang Babak 16 Besar (Pekan 14).
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {qfFixtures.map((f) => {
                        const hc = clubMap.get(f.homeClubId);
                        const ac = clubMap.get(f.awayClubId);
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => {
                              soundEngine.playUiClick();
                              setSelectedInspectFixtureId(f.id);
                            }}
                            className="w-full p-2.5 rounded-lg bg-slate-950 hover:border-slate-600 border border-slate-800 flex items-center justify-between text-xs font-mono tabular-nums cursor-pointer"
                          >
                            <span className="flex items-center gap-1 font-sans font-semibold text-white">
                              {hc && <ClubBadge club={hc} size="xs" />}
                              {hc?.shortName}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-800 text-amber-400 font-bold">
                              {f.played
                                ? `${f.homeGoals}-${f.awayGoals}`
                                : 'VS'}
                            </span>
                            <span className="flex items-center gap-1 font-sans font-semibold text-white">
                              {ac?.shortName}
                              {ac && <ClubBadge club={ac} size="xs" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Semi-Finals */}
                <div>
                  <div className="text-xs font-mono text-emerald-400 mb-2">
                    SEMIFINAL (PEKAN 18)
                  </div>
                  {sfFixtures.length === 0 ? (
                    <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-400">
                      Menunggu pemenang Perempat Final (Pekan 16).
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {sfFixtures.map((f) => {
                        const hc = clubMap.get(f.homeClubId);
                        const ac = clubMap.get(f.awayClubId);
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => {
                              soundEngine.playUiClick();
                              setSelectedInspectFixtureId(f.id);
                            }}
                            className="w-full p-2.5 rounded-lg bg-slate-950 hover:border-slate-600 border border-slate-800 flex items-center justify-between text-xs font-mono tabular-nums cursor-pointer"
                          >
                            <span className="flex items-center gap-1 font-sans font-semibold text-white">
                              {hc && <ClubBadge club={hc} size="xs" />}
                              {hc?.shortName}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-800 text-emerald-400 font-bold">
                              {f.played
                                ? `${f.homeGoals}-${f.awayGoals}`
                                : 'VS'}
                            </span>
                            <span className="flex items-center gap-1 font-sans font-semibold text-white">
                              {ac?.shortName}
                              {ac && <ClubBadge club={ac} size="xs" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Grand Final Berlin */}
                <div>
                  <div className="text-xs font-mono text-amber-400 mb-2">
                    FINAL BERLIN (PEKAN 20)
                  </div>
                  {!finalFixture ? (
                    <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-400">
                      Menunggu 2 finalis Semifinal (Pekan 18).
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setSelectedInspectFixtureId(finalFixture.id);
                      }}
                      className="w-full p-3 rounded-xl bg-slate-950 border-2 border-amber-400/60 text-left cursor-pointer"
                    >
                      <div className="text-[10px] font-mono text-amber-400 mb-1">
                        🏆 OLYMPIASTADION BERLIN
                      </div>
                      <div className="flex items-center justify-between text-xs font-bold text-white">
                        <span className="flex items-center gap-1">
                          {clubMap.get(finalFixture.homeClubId) && (
                            <ClubBadge
                              club={clubMap.get(finalFixture.homeClubId)!}
                              size="xs"
                            />
                          )}
                          {clubMap.get(finalFixture.homeClubId)?.shortName}
                        </span>
                        <span className="font-mono text-base text-amber-400 tabular-nums px-2">
                          {finalFixture.played
                            ? `${finalFixture.homeGoals}:${finalFixture.awayGoals}`
                            : 'VS'}
                        </span>
                        <span className="flex items-center gap-1">
                          {clubMap.get(finalFixture.awayClubId)?.shortName}
                          {clubMap.get(finalFixture.awayClubId) && (
                            <ClubBadge
                              club={clubMap.get(finalFixture.awayClubId)!}
                              size="xs"
                            />
                          )}
                        </span>
                      </div>
                    </button>
                  )}
                </div>
              </div>

              {selectedInspectFixtureId && (
                <div className="mt-4 pt-4 border-t border-slate-800">
                  {renderMatchReportCard(activeUclFix)}
                </div>
              )}
            </div>
          )}

          {/* Tab 3: Fixtures & Match Inspector */}
          {uclViewMode === 'FIXTURES' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-7 bg-[#0B1526]/90 border border-slate-800/80 rounded-xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pb-2 border-b border-slate-800/80">
                  <span className="font-display text-base font-bold text-white">
                    Jadwal &amp; Hasil Pertandingan UCL
                  </span>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Pilih Babak / Matchday UCL"
                      value={String(uclMatchdayFilter)}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (
                          val === 'R16' ||
                          val === 'QF' ||
                          val === 'SF' ||
                          val === 'FINAL'
                        ) {
                          setUclMatchdayFilter(val);
                        } else {
                          setUclMatchdayFilter(Number(val));
                        }
                      }}
                      className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-xs font-mono text-white cursor-pointer"
                    >
                      {[1, 2, 3, 4, 5, 6].map((md) => (
                        <option key={md} value={String(md)}>
                          Fase Grup — Matchday {md} (12 Laga)
                        </option>
                      ))}
                      <option value="R16">Babak 16 Besar</option>
                      <option value="QF">Perempat Final</option>
                      <option value="SF">Semifinal</option>
                      <option value="FINAL">Final Berlin</option>
                    </select>
                  </div>
                </div>

                {filteredUclFixtures.length === 0 ? (
                  <div className="p-4 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-400 text-center">
                    Jadwal babak ini belum ditentukan (menunggu babak sebelumnya selesai).
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {filteredUclFixtures.map((fix) => {
                      const hc = clubMap.get(fix.homeClubId);
                      const ac = clubMap.get(fix.awayClubId);
                      if (!hc || !ac) return null;
                      const isSelected = activeUclFix?.id === fix.id;
                      return (
                        <div
                          key={fix.id}
                          className={`p-2.5 rounded-lg border transition-colors ${
                            isSelected
                              ? 'bg-emerald-500/15 border-emerald-500/60'
                              : 'bg-slate-950 border-slate-800/80 hover:border-slate-700'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playUiClick();
                              setSelectedInspectFixtureId(fix.id);
                            }}
                            className="w-full text-left cursor-pointer"
                          >
                            <div className="text-[10px] font-mono text-sky-400 mb-1 flex items-center justify-between">
                              <span>
                                {fix.uclGroup
                                  ? `Grup ${fix.uclGroup} · Matchday ${fix.matchday}`
                                  : fix.stageLabel}
                              </span>
                              {fix.played && (
                                <span className="text-emerald-400 font-bold">
                                  FT
                                </span>
                              )}
                            </div>
                            <div className="flex items-center justify-between text-xs font-mono tabular-nums gap-1.5">
                              <div className="flex items-center gap-1 min-w-0 flex-1">
                                <ClubBadge club={hc} size="xs" />
                                <span className="font-sans font-semibold text-white truncate">
                                  {hc.name}
                                </span>
                              </div>
                              <span className="px-2 py-0.5 rounded bg-slate-800 text-amber-400 font-bold shrink-0">
                                {fix.played
                                  ? `${fix.homeGoals} - ${fix.awayGoals}`
                                  : 'VS'}
                              </span>
                              <div className="flex items-center justify-end gap-1 min-w-0 flex-1 text-right">
                                <span className="font-sans font-semibold text-white truncate">
                                  {ac.name}
                                </span>
                                <ClubBadge club={ac} size="xs" />
                              </div>
                            </div>
                          </button>
                          {fix.played && (
                            <div className="mt-1.5 pt-1.5 border-t border-slate-800/70 flex items-center justify-between text-[10px] font-mono text-slate-400">
                              <span>
                                Poss {fix.homePossession}%-{fix.awayPossession}%
                              </span>
                              <button
                                type="button"
                                data-testid={`btn-ucl-row-replay-${fix.id}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  soundEngine.playUiClick();
                                  setSelectedInspectFixtureId(fix.id);
                                  setReplayFixture(fix);
                                }}
                                className="px-2 py-0.5 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold cursor-pointer"
                              >
                                🎬 Replay 2D
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5">
                {renderMatchReportCard(activeUclFix)}
              </div>
            </div>
          )}

          {/* Tab 4: UCL Top Scorers & Assists */}
          {uclViewMode === 'TOP_SCORERS' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-[#0B1526]/90 border border-slate-800/80 rounded-xl p-4">
                <div className="text-xs font-semibold text-amber-400 mb-2 pb-1.5 border-b border-slate-800/80 flex items-center justify-between">
                  <span>Top Skor Klub Peserta UCL</span>
                  <span className="font-mono text-[10px] text-emerald-400">
                    Klik = Profil Pemain
                  </span>
                </div>
                <div className="divide-y divide-slate-800/60 text-xs font-mono tabular-nums">
                  {uclTopScorers.map(({ player, club }, i) => (
                    <button
                      key={player.id}
                      type="button"
                      data-testid={`ucl-top-scorer-${player.id}`}
                      onClick={() => {
                        soundEngine.playUiClick();
                        setSelectedProfilePlayer({ player, club });
                      }}
                      className="w-full py-2 px-1.5 rounded hover:bg-white/[0.04] flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-slate-500 w-5">{i + 1}.</span>
                        <PlayerPortrait
                          player={player}
                          club={club}
                          size="xs"
                          rounded="full"
                        />
                        <ClubBadge club={club} size="xs" />
                        <div className="min-w-0">
                          <div className="font-sans font-semibold text-white truncate">
                            {player.name}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {club.name} · Grup {club.uclGroup}
                          </div>
                        </div>
                      </div>
                      <span className="font-bold text-emerald-400 shrink-0">
                        {player.stats.goals} Gol
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-[#0B1526]/90 border border-slate-800/80 rounded-xl p-4">
                <div className="text-xs font-semibold text-sky-400 mb-2 pb-1.5 border-b border-slate-800/80 flex items-center justify-between">
                  <span>Top Assist Klub Peserta UCL</span>
                  <span className="font-mono text-[10px] text-emerald-400">
                    Klik = Profil Pemain
                  </span>
                </div>
                <div className="divide-y divide-slate-800/60 text-xs font-mono tabular-nums">
                  {uclTopAssists.map(({ player, club }, i) => (
                    <button
                      key={player.id}
                      type="button"
                      data-testid={`ucl-top-assist-${player.id}`}
                      onClick={() => {
                        soundEngine.playUiClick();
                        setSelectedProfilePlayer({ player, club });
                      }}
                      className="w-full py-2 px-1.5 rounded hover:bg-white/[0.04] flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-slate-500 w-5">{i + 1}.</span>
                        <PlayerPortrait
                          player={player}
                          club={club}
                          size="xs"
                          rounded="full"
                        />
                        <ClubBadge club={club} size="xs" />
                        <div className="min-w-0">
                          <div className="font-sans font-semibold text-white truncate">
                            {player.name}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {club.name} · Grup {club.uclGroup}
                          </div>
                        </div>
                      </div>
                      <span className="font-bold text-sky-400 shrink-0">
                        {player.stats.assists} Ast
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
        {renderSharedModals()}
      </div>
    );
  }

  // ==================== 3. CROSS-EUROPEAN STATISTICS, TOP SCORERS & TEAM STATS ====================
  const filteredClubs =
    statsLeagueFilter === 'ALL'
      ? clubs
      : clubs.filter((c) => c.leagueId === statsLeagueFilter);

  const allPlayers = filteredClubs.flatMap((c) =>
    c.players.map((p) => ({ player: p, club: c }))
  );

  const topScorers = [...allPlayers]
    .sort(
      (a, b) =>
        b.player.stats.goals - a.player.stats.goals ||
        b.player.abilities.shooting - a.player.abilities.shooting
    )
    .slice(0, 12);

  const topAssisters = [...allPlayers]
    .sort(
      (a, b) =>
        b.player.stats.assists - a.player.stats.assists ||
        b.player.abilities.vision - a.player.abilities.vision
    )
    .slice(0, 12);

  const topDribblers = [...allPlayers]
    .sort(
      (a, b) =>
        b.player.stats.dribblesCompleted - a.player.stats.dribblesCompleted ||
        b.player.abilities.dribbling - a.player.abilities.dribbling
    )
    .slice(0, 12);

  // Aggregate Team Statistics across all played matches for each club
  const teamStatRows = filteredClubs
    .map((club) => {
      const playedMatches = fixtures.filter(
        (f) =>
          f.played && (f.homeClubId === club.id || f.awayClubId === club.id)
      );
      const count = playedMatches.length;
      let goalsFor = 0;
      let goalsAgainst = 0;
      let possSum = 0;
      let shotsSum = 0;
      let shotsOtSum = 0;
      let passAccSum = 0;
      let dribblesSum = 0;

      playedMatches.forEach((m) => {
        if (m.homeClubId === club.id) {
          goalsFor += m.homeGoals;
          goalsAgainst += m.awayGoals;
          possSum += m.homePossession;
          shotsSum += m.homeShots;
          shotsOtSum += m.homeShotsOnTarget;
          passAccSum += m.homePassAccuracy;
          dribblesSum += m.homeDribbles;
        } else {
          goalsFor += m.awayGoals;
          goalsAgainst += m.homeGoals;
          possSum += m.awayPossession;
          shotsSum += m.awayShots;
          shotsOtSum += m.awayShotsOnTarget;
          passAccSum += m.awayPassAccuracy;
          dribblesSum += m.awayDribbles;
        }
      });

      return {
        club,
        played: count,
        goalsFor,
        goalsAgainst,
        avgPoss: count > 0 ? Math.round(possSum / count) : 50,
        shots: shotsSum,
        shotsOt: shotsOtSum,
        avgPassAcc: count > 0 ? Math.round(passAccSum / count) : 82,
        dribbles: dribblesSum,
        overall: calculateTeamStrength(club).overall,
      };
    })
    .sort((a, b) => b.goalsFor - a.goalsFor || b.overall - a.overall);

  return (
    <div className="w-full h-full overflow-y-auto overflow-x-hidden p-2.5 sm:p-5 pb-20 md:pb-6 bg-[#070E1A]">
      <div className="max-w-[1380px] mx-auto flex flex-col gap-4">
        {/* Clean Header + League Filter */}
        <div className="bg-[#0B1526]/80 backdrop-blur border border-slate-800/80 rounded-xl px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-white tracking-wide">
              Pusat Statistik
            </h2>
            <div className="text-[10px] font-mono text-slate-400">
              Musim {seasonLabel}
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
            {(
              [
                { id: 'ALL', label: 'Semua Liga' },
                { id: 'LA_LIGA', label: 'La Liga' },
                { id: 'PREMIER_LEAGUE', label: 'Premier League' },
                { id: 'SERIE_A', label: 'Serie A' },
                { id: 'BUNDESLIGA', label: 'Bundesliga' },
                { id: 'EURO_ELITE', label: 'Ligue 1' },
                { id: 'PRIMEIRA_LIGA', label: 'Primeira Liga' },
                { id: 'EREDIVISIE', label: 'Eredivisie' },
                { id: 'SUPER_LIG', label: 'Süper Lig' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setStatsLeagueFilter(f.id);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  statsLeagueFilter === f.id
                    ? 'bg-emerald-500 text-slate-950 font-bold'
                    : 'bg-slate-950/80 text-slate-300 border border-slate-800/80 hover:text-white'
                }`}
              >
                {f.id !== 'ALL' && (
                  <LeagueLogo competitionId={f.id} size="xs" />
                )}
                <span>{f.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Player Leaderboards (Top Scorers, Top Assisters, Top Dribblers) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Top Scorers */}
          <div className="bg-[#0B1526]/90 border border-slate-800/80 rounded-xl p-4">
            <h3 className="font-display text-sm font-bold text-amber-400 mb-2.5 pb-2 border-b border-slate-800/80 flex items-center justify-between">
              <span>Top Skor</span>
              <span className="text-[10px] font-mono text-emerald-400">
                Klik = Profil · Gol
              </span>
            </h3>
            <div className="divide-y divide-slate-800/60 text-xs font-mono tabular-nums">
              {topScorers.map(({ player, club }, idx) => (
                <button
                  key={player.id}
                  type="button"
                  data-testid={`stats-top-scorer-${player.id}`}
                  onClick={() => {
                    soundEngine.playUiClick();
                    setSelectedProfilePlayer({ player, club });
                  }}
                  className="w-full py-2 px-1.5 rounded hover:bg-white/[0.04] flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-slate-500 w-4 shrink-0">
                      {idx + 1}.
                    </span>
                    <PlayerPortrait
                      player={player}
                      club={club}
                      size="xs"
                      rounded="full"
                    />
                    <ClubBadge club={club} size="xs" />
                    <div className="min-w-0">
                      <div className="font-sans font-semibold text-white flex items-center gap-1.5 truncate">
                        <CountryFlag
                          country={player.nationality}
                          className="w-3.5 h-2.5"
                        />
                        <span className="truncate">{player.name}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {club.name}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-sm font-bold text-emerald-400">
                      {player.stats.goals}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Top Assisters */}
          <div className="bg-[#0B1526]/90 border border-slate-800/80 rounded-xl p-4">
            <h3 className="font-display text-sm font-bold text-sky-400 mb-2.5 pb-2 border-b border-slate-800/80 flex items-center justify-between">
              <span>Top Assist</span>
              <span className="text-[10px] font-mono text-emerald-400">
                Klik = Profil · Assist
              </span>
            </h3>
            <div className="divide-y divide-slate-800/60 text-xs font-mono tabular-nums">
              {topAssisters.map(({ player, club }, idx) => (
                <button
                  key={player.id}
                  type="button"
                  data-testid={`stats-top-assist-${player.id}`}
                  onClick={() => {
                    soundEngine.playUiClick();
                    setSelectedProfilePlayer({ player, club });
                  }}
                  className="w-full py-2 px-1.5 rounded hover:bg-white/[0.04] flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-slate-500 w-4 shrink-0">
                      {idx + 1}.
                    </span>
                    <PlayerPortrait
                      player={player}
                      club={club}
                      size="xs"
                      rounded="full"
                    />
                    <ClubBadge club={club} size="xs" />
                    <div className="min-w-0">
                      <div className="font-sans font-semibold text-white flex items-center gap-1.5 truncate">
                        <CountryFlag
                          country={player.nationality}
                          className="w-3.5 h-2.5"
                        />
                        <span className="truncate">{player.name}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {club.name}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-sm font-bold text-sky-400">
                      {player.stats.assists}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Top Dribblers */}
          <div className="bg-[#0B1526]/90 border border-slate-800/80 rounded-xl p-4">
            <h3 className="font-display text-sm font-bold text-emerald-400 mb-2.5 pb-2 border-b border-slate-800/80 flex items-center justify-between">
              <span>Raja Dribble</span>
              <span className="text-[10px] font-mono text-emerald-400">
                Klik = Profil · Sukses
              </span>
            </h3>
            <div className="divide-y divide-slate-800/60 text-xs font-mono tabular-nums">
              {topDribblers.map(({ player, club }, idx) => (
                <button
                  key={player.id}
                  type="button"
                  data-testid={`stats-top-dribble-${player.id}`}
                  onClick={() => {
                    soundEngine.playUiClick();
                    setSelectedProfilePlayer({ player, club });
                  }}
                  className="w-full py-2 px-1.5 rounded hover:bg-white/[0.04] flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-slate-500 w-4 shrink-0">
                      {idx + 1}.
                    </span>
                    <PlayerPortrait
                      player={player}
                      club={club}
                      size="xs"
                      rounded="full"
                    />
                    <ClubBadge club={club} size="xs" />
                    <div className="min-w-0">
                      <div className="font-sans font-semibold text-white flex items-center gap-1.5 truncate">
                        <CountryFlag
                          country={player.nationality}
                          className="w-3.5 h-2.5"
                        />
                        <span className="truncate">{player.name}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {club.name}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-sm font-bold text-amber-400">
                      {player.stats.dribblesCompleted}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Complete Club Statistics Comparison Table */}
        <div className="bg-[#0B1526]/90 border border-slate-800/80 rounded-xl p-4">
          <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-800/80">
            <h3 className="font-display text-base font-bold text-white">
              Statistik Kolektif Tim
            </h3>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                  <th className="py-2 px-2">#</th>
                  <th className="py-2 px-2">KLUB</th>
                  <th className="py-2 px-2">KOMPETISI</th>
                  <th className="py-2 px-2 text-center">OVR</th>
                  <th className="py-2 px-2 text-center">LAGA</th>
                  <th className="py-2 px-2 text-center">GOL MEMASUKKAN</th>
                  <th className="py-2 px-2 text-center">KEBOBOLAN</th>
                  <th className="py-2 px-2 text-center">RATA2 POSS %</th>
                  <th className="py-2 px-2 text-center">TEMBAKAN (OT)</th>
                  <th className="py-2 px-2 text-center">UMPAN %</th>
                  <th className="py-2 px-2 text-right">DRIBBLE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {teamStatRows.map((r, i) => (
                  <tr
                    key={r.club.id}
                    className={
                      r.club.id === userClubId
                        ? 'bg-emerald-500/15 text-white font-semibold'
                        : 'hover:bg-slate-800/50 text-slate-200'
                    }
                  >
                    <td className="py-2.5 px-2 text-slate-400">{i + 1}</td>
                    <td className="py-2.5 px-2 font-sans font-semibold text-white">
                      <div className="flex items-center gap-2">
                        <ClubBadge club={r.club} size="xs" />
                        <span>{r.club.name}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-slate-300">
                      <div className="flex items-center gap-1.5">
                        <LeagueLogo
                          competitionId={r.club.leagueId}
                          size="xs"
                        />
                        <CountryFlag
                          country={r.club.country}
                          className="w-3.5 h-2.5"
                        />
                        <span>{LEAGUE_META[r.club.leagueId].name}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-center text-amber-400 font-bold">
                      {r.overall}
                    </td>
                    <td className="py-2.5 px-2 text-center">{r.played}</td>
                    <td className="py-2.5 px-2 text-center text-emerald-400 font-bold">
                      {r.goalsFor}
                    </td>
                    <td className="py-2.5 px-2 text-center text-rose-400">
                      {r.goalsAgainst}
                    </td>
                    <td className="py-2.5 px-2 text-center text-sky-400">
                      {r.avgPoss}%
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      {r.shots} ({r.shotsOt})
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      {r.avgPassAcc}%
                    </td>
                    <td className="py-2.5 px-2 text-right text-amber-300">
                      {r.dribbles}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {renderSharedModals()}
    </div>
  );
}
