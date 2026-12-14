import { useMemo, useState } from 'react';
import { soundEngine } from '../game/audio';
import { LEAGUE_META } from '../game/data2015';
import { getClubLineupMap } from '../game/formations';
import { getManagerIndividualProfile } from '../game/rules';
import { Club, Fixture, FmSlotId, Player } from '../game/types';
import {
  ClubBadge,
  CountryFlag,
  LeagueLogo,
  RF16PlayerCard,
  RF16RadarChart,
} from './EmblemsAndCards';
import { PlayerPortrait } from './PlayerPortrait';
import { MatchReplayModal } from './MatchReplayModal';
import { getFmRoleAndDuty } from './TacticsBoardView';

interface SquadAbilitiesViewProps {
  clubs: Club[];
  userClubId: string;
  fixtures?: Fixture[];
  enableOptional3D?: boolean;
}

type SortKey =
  | 'overall2015'
  | 'dribbling'
  | 'passing'
  | 'shooting'
  | 'penalty_taking'
  | 'pace'
  | 'defending'
  | 'vision'
  | 'goals';

export function SquadAbilitiesView({
  clubs,
  userClubId,
  fixtures = [],
  enableOptional3D = false,
}: SquadAbilitiesViewProps) {
  const [selectedClubId, setSelectedClubId] = useState<string>(userClubId);
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'ATT' | 'MID' | 'DEF'>(
    'ALL'
  );
  const [sortBy, setSortBy] = useState<SortKey>('overall2015');
  const [displayMode, setDisplayMode] = useState<
    'RF16_CARDS' | 'TABLE' | 'CLUB_REPLAYS'
  >('TABLE');
  const [replayFixture, setReplayFixture] = useState<Fixture | null>(null);

  const clubMap = useMemo(
    () => new Map(clubs.map((c) => [c.id, c])),
    [clubs]
  );

  const activeClub =
    clubs.find((c) => c.id === selectedClubId) || clubs[0];

  const clubPlayedFixtures = useMemo(
    () =>
      fixtures
        .filter(
          (f) =>
            f.played &&
            (f.homeClubId === activeClub.id || f.awayClubId === activeClub.id)
        )
        .sort((a, b) => b.calendarWeek - a.calendarWeek),
    [fixtures, activeClub.id]
  );

  const clubUpcomingFixtures = useMemo(
    () =>
      fixtures
        .filter(
          (f) =>
            !f.played &&
            (f.homeClubId === activeClub.id || f.awayClubId === activeClub.id)
        )
        .sort((a, b) => a.calendarWeek - b.calendarWeek)
        .slice(0, 6),
    [fixtures, activeClub.id]
  );
  const [inspectedPlayerId, setInspectedPlayerId] = useState<string>(() => {
    const top = [...activeClub.players].sort(
      (a, b) => b.overall2015 - a.overall2015
    )[0];
    return top?.id || activeClub.players[0]?.id || '';
  });

  const [compareMode, setCompareMode] = useState<boolean>(true);
  const [compareClubId, setCompareClubId] = useState<string>(() => {
    const rival = clubs.find((c) => c.id !== userClubId) || clubs[0];
    return rival.id;
  });

  const compareClub =
    clubs.find((c) => c.id === compareClubId) || clubs[1] || clubs[0];

  const [comparePlayerId, setComparePlayerId] = useState<string>(() => {
    const topRival = [...compareClub.players].sort(
      (a, b) => b.overall2015 - a.overall2015
    )[0];
    return topRival?.id || compareClub.players[0]?.id || '';
  });

  const filteredPlayers = activeClub.players
    .filter((p) => {
      if (roleFilter === 'ATT') return ['ST', 'LW', 'RW'].includes(p.position);
      if (roleFilter === 'MID')
        return ['CAM', 'CM', 'CDM'].includes(p.position);
      if (roleFilter === 'DEF')
        return ['CB', 'LB', 'RB', 'GK'].includes(p.position);
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'overall2015') return b.overall2015 - a.overall2015;
      if (sortBy === 'goals') return b.stats.goals - a.stats.goals;
      return b.abilities[sortBy] - a.abilities[sortBy];
    });

  const inspectedPlayer: Player =
    activeClub.players.find((p) => p.id === inspectedPlayerId) ||
    filteredPlayers[0] ||
    activeClub.players[0];

  const comparePlayer: Player =
    compareClub.players.find((p) => p.id === comparePlayerId) ||
    [...compareClub.players].sort((a, b) => b.overall2015 - a.overall2015)[0] ||
    compareClub.players[0];

  const avgRating =
    inspectedPlayer.stats.apps > 0
      ? (inspectedPlayer.stats.ratingSum / inspectedPlayer.stats.apps).toFixed(
          2
        )
      : '7.00';

  const passPct =
    inspectedPlayer.stats.passesAttempted > 0
      ? Math.round(
          (inspectedPlayer.stats.passesCompleted /
            inspectedPlayer.stats.passesAttempted) *
            100
        )
      : inspectedPlayer.abilities.passing;

  const leagueInfo = LEAGUE_META[activeClub.leagueId];

  const h2hMetrics = [
    {
      key: 'OVR',
      label: 'Overall',
      v1: inspectedPlayer.overall2015,
      v2: comparePlayer.overall2015,
    },
    {
      key: 'PAC',
      label: 'Pace',
      v1: inspectedPlayer.abilities.pace,
      v2: comparePlayer.abilities.pace,
    },
    {
      key: 'SHO',
      label: 'Shooting',
      v1: inspectedPlayer.abilities.shooting,
      v2: comparePlayer.abilities.shooting,
    },
    {
      key: 'PEN',
      label: 'Penalti (PEN)',
      v1: inspectedPlayer.abilities.penalty_taking,
      v2: comparePlayer.abilities.penalty_taking,
    },
    {
      key: 'PAS',
      label: 'Passing',
      v1: inspectedPlayer.abilities.passing,
      v2: comparePlayer.abilities.passing,
    },
    {
      key: 'DRI',
      label: 'Dribbling',
      v1: inspectedPlayer.abilities.dribbling,
      v2: comparePlayer.abilities.dribbling,
    },
    {
      key: 'VIS',
      label: 'Vision',
      v1: inspectedPlayer.abilities.vision,
      v2: comparePlayer.abilities.vision,
    },
    {
      key: 'DEF',
      label: 'Defending',
      v1: inspectedPlayer.abilities.defending,
      v2: comparePlayer.abilities.defending,
    },
    {
      key: 'PHY',
      label: 'Physical',
      v1: inspectedPlayer.abilities.physical,
      v2: comparePlayer.abilities.physical,
    },
    {
      key: 'STA',
      label: 'Stamina',
      v1: inspectedPlayer.abilities.stamina,
      v2: comparePlayer.abilities.stamina,
    },
  ];

  return (
    <div className="w-full h-full overflow-y-auto overflow-x-hidden p-2.5 sm:p-5 pb-20 md:pb-6 bg-[#060C18]">
      <div className="max-w-[1380px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left 8 Cols: Player Card Deck & Complete Ability Table */}
        <div className="lg:col-span-8 bg-[#0A1324] border border-white/[0.08] rounded-2xl p-3.5 sm:p-5 shadow-xl">
          {/* Header with Club Crest, League Logo & Country Flag */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-white/[0.07]">
            <div className="flex items-center gap-3 min-w-0">
              <ClubBadge club={activeClub} size="lg" />
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-0.5">
                  <LeagueLogo competitionId={activeClub.leagueId} size="xs" />
                  <CountryFlag country={activeClub.country} />
                  <span className="text-[11px] font-medium text-emerald-400">
                    {leagueInfo.name} · {activeClub.stadium}
                  </span>
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-white leading-tight truncate">
                  {activeClub.name}
                </h2>
                {(() => {
                  const mgrProfile = getManagerIndividualProfile(activeClub);
                  return (
                    <div
                      data-testid="club-manager-style-banner"
                      className="flex flex-wrap items-center gap-1.5 mt-1"
                    >
                      <span className="text-[11px] font-semibold text-amber-300">
                        👔 {activeClub.manager2015}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/35 text-[10px] font-mono font-semibold text-sky-300">
                        ♟ {mgrProfile.styleTitle}
                      </span>
                      <span className="text-[10px] text-slate-400 hidden sm:inline truncate max-w-[380px]">
                        · {mgrProfile.keyTrait}
                      </span>
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Club Selector + Display Mode Switch */}
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div className="grid grid-cols-3 sm:flex items-center bg-[#060C17] p-1 rounded-xl border border-white/[0.07] w-full sm:w-auto gap-1">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setDisplayMode('TABLE');
                  }}
                  className={`px-2 sm:px-3 py-1 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer text-center whitespace-nowrap ${
                    displayMode === 'TABLE'
                      ? 'bg-emerald-500 text-slate-950 font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <span className="sm:hidden">📋 Tabel</span>
                  <span className="hidden sm:inline">📋 Tabel Skuad FM</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setDisplayMode('RF16_CARDS');
                  }}
                  className={`px-2 sm:px-3 py-1 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer text-center whitespace-nowrap ${
                    displayMode === 'RF16_CARDS'
                      ? 'bg-emerald-500 text-slate-950 font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <span className="sm:hidden">🃏 Kartu</span>
                  <span className="hidden sm:inline">🃏 Kartu Skuad</span>
                </button>
                <button
                  type="button"
                  data-testid="btn-squad-mode-replays"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setDisplayMode('CLUB_REPLAYS');
                  }}
                  className={`px-2 sm:px-3 py-1 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer text-center whitespace-nowrap ${
                    displayMode === 'CLUB_REPLAYS'
                      ? 'bg-emerald-500 text-slate-950 font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <span className="sm:hidden">🎬 Replay ({clubPlayedFixtures.length})</span>
                  <span className="hidden sm:inline">🎬 Laga &amp; Replay ({clubPlayedFixtures.length})</span>
                </button>
              </div>

              {activeClub.id !== userClubId && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setSelectedClubId(userClubId);
                    const myClub = clubs.find((c) => c.id === userClubId);
                    if (myClub && myClub.players[0]) {
                      const top = [...myClub.players].sort(
                        (a, b) => b.overall2015 - a.overall2015
                      )[0];
                      setInspectedPlayerId(top?.id || myClub.players[0].id);
                    }
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-xs font-bold text-emerald-300 cursor-pointer transition-colors"
                >
                  🏠 Klub Saya
                </button>
              )}

              <select
                id="squad-club-select"
                aria-label="Pilih Klub"
                value={activeClub.id}
                onChange={(e) => {
                  soundEngine.playUiClick();
                  const nextId = e.target.value;
                  setSelectedClubId(nextId);
                  const nextClub = clubs.find((c) => c.id === nextId);
                  if (nextClub && nextClub.players[0]) {
                    const top = [...nextClub.players].sort(
                      (a, b) => b.overall2015 - a.overall2015
                    )[0];
                    setInspectedPlayerId(top?.id || nextClub.players[0].id);
                  }
                }}
                className="bg-[#060C17] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white font-semibold"
              >
                {Object.entries(LEAGUE_META).map(([lid, lmeta]) => {
                  const leagueClubs = clubs.filter((c) => c.leagueId === lid);
                  if (leagueClubs.length === 0) return null;
                  return (
                    <optgroup
                      key={lid}
                      label={`${lmeta.name} (${lmeta.country})`}
                    >
                      {leagueClubs.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.shortName})
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
              </select>
            </div>
          </div>

          {/* Filter & Sort Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 mb-4">
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1 bg-[#060C17] p-1 rounded-xl border border-white/[0.07] w-full sm:w-auto">
              {(
                [
                  { id: 'ALL', label: 'Semua Posisi' },
                  { id: 'ATT', label: 'Penyerang' },
                  { id: 'MID', label: 'Gelandang' },
                  { id: 'DEF', label: 'Bek & Kiper' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setRoleFilter(tab.id);
                  }}
                  className={`px-2.5 sm:px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer text-center ${
                    roleFilter === tab.id
                      ? 'bg-emerald-500 text-slate-950 font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400">Urutkan:</span>
              <select
                aria-label="Urutkan berdasarkan atribut"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="bg-[#060C17] border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-white font-mono"
              >
                <option value="overall2015">Rating Overall (OVR)</option>
                <option value="dribbling">Dribbling (DRI)</option>
                <option value="passing">Passing (PAS)</option>
                <option value="shooting">Shooting (SHO)</option>
                <option value="penalty_taking">Eksekusi Penalti (PEN)</option>
                <option value="pace">Kecepatan (PAC)</option>
                <option value="vision">Visi Bermain (VIS)</option>
                <option value="defending">Defending (DEF)</option>
                <option value="goals">Gol Musim Ini</option>
              </select>
            </div>
          </div>

          {/* DISPLAY MODE 1: PRO PLAYER CARDS GRID */}
          {displayMode === 'RF16_CARDS' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
              {filteredPlayers.map((p) => (
                <RF16PlayerCard
                  key={p.id}
                  player={p}
                  club={activeClub}
                  compact
                  selected={p.id === inspectedPlayer.id}
                  onClick={() => {
                    soundEngine.playUiClick();
                    setInspectedPlayerId(p.id);
                  }}
                />
              ))}
            </div>
          ) : displayMode === 'CLUB_REPLAYS' ? (
            <div
              data-testid="squad-club-replays-section"
              className="space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-2.5">
                <div>
                  <h4 className="text-sm font-bold text-white">
                    🎬 Riwayat Pertandingan &amp; Replay 2D — {activeClub.name}
                  </h4>
                  <p className="text-xs text-slate-400">
                    Tonton kembali rekaman taktis 2D, statistik xG, penguasaan bola, dan gol dari setiap laga {activeClub.shortName}.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-xs font-mono font-bold text-emerald-300">
                  {clubPlayedFixtures.length} Laga Selesai
                </span>
              </div>

              {clubPlayedFixtures.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {clubPlayedFixtures.map((fx) => {
                    const hc = clubMap.get(fx.homeClubId);
                    const ac = clubMap.get(fx.awayClubId);
                    if (!hc || !ac) return null;
                    const isHome = fx.homeClubId === activeClub.id;
                    const myGoals = isHome ? fx.homeGoals : fx.awayGoals;
                    const oppGoals = isHome ? fx.awayGoals : fx.homeGoals;
                    const outcome =
                      myGoals > oppGoals
                        ? {
                            text: 'MENANG',
                            cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
                          }
                        : myGoals < oppGoals
                        ? {
                            text: 'KALAH',
                            cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
                          }
                        : {
                            text: 'SERI',
                            cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
                          };
                    const goalEvents = fx.events.filter(
                      (ev) => ev.type === 'GOAL'
                    );

                    return (
                      <div
                        key={fx.id}
                        className="p-3.5 rounded-2xl bg-[#060C17] border border-white/[0.08] hover:border-emerald-500/40 space-y-2.5 transition-colors"
                      >
                        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                          <span className="flex items-center gap-1.5">
                            <LeagueLogo
                              competitionId={fx.competition}
                              size="xs"
                            />
                            <span>
                              Pekan {fx.calendarWeek} · {fx.stageLabel}
                            </span>
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded border text-[10px] font-bold ${outcome.cls}`}
                          >
                            {outcome.text}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <ClubBadge club={hc} size="xs" />
                            <span
                              className={`text-xs font-bold truncate ${
                                hc.id === activeClub.id
                                  ? 'text-emerald-300'
                                  : 'text-white'
                              }`}
                            >
                              {hc.name}
                            </span>
                          </div>
                          <div className="px-2.5 py-1 rounded-lg bg-slate-900 border border-white/10 font-mono text-sm font-extrabold text-emerald-400 shrink-0">
                            {fx.homeGoals} - {fx.awayGoals}
                          </div>
                          <div className="flex items-center justify-end gap-2 min-w-0 flex-1 text-right">
                            <span
                              className={`text-xs font-bold truncate ${
                                ac.id === activeClub.id
                                  ? 'text-emerald-300'
                                  : 'text-white'
                              }`}
                            >
                              {ac.name}
                            </span>
                            <ClubBadge club={ac} size="xs" />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px] font-mono text-slate-300 bg-slate-900/70 rounded-xl p-2 text-center">
                          <div>
                            <div className="text-slate-500">PENGUASAAN</div>
                            <div className="font-bold text-white">
                              {fx.homePossession}% - {fx.awayPossession}%
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500">SHOTS (OT)</div>
                            <div className="font-bold text-white">
                              {fx.homeShots}({fx.homeShotsOnTarget}) -{' '}
                              {fx.awayShots}({fx.awayShotsOnTarget})
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500">UMPAN (%)</div>
                            <div className="font-bold text-sky-300">
                              {fx.homePassAccuracy}% - {fx.awayPassAccuracy}%
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500">xG</div>
                            <div className="font-bold text-amber-300">
                              {fx.homeXg} - {fx.awayXg}
                            </div>
                          </div>
                        </div>

                        {goalEvents.length > 0 && (
                          <div className="text-[11px] text-slate-300 space-y-0.5 max-h-16 overflow-y-auto">
                            {goalEvents.map((ev, idx) => (
                              <div key={idx} className="truncate">
                                <span className="font-mono text-amber-400 mr-1">
                                  ⚽ {ev.minute}&apos;
                                </span>
                                {ev.description}
                              </div>
                            ))}
                          </div>
                        )}

                        <button
                          type="button"
                          data-testid={`btn-squad-club-replay-${fx.id}`}
                          onClick={() => {
                            soundEngine.playUiClick();
                            setReplayFixture(fx);
                          }}
                          className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-md shadow-emerald-500/20"
                        >
                          <span>
                            🎬 Tonton Replay 2D ({hc.shortName} {fx.homeGoals} -{' '}
                            {fx.awayGoals} {ac.shortName})
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-5 rounded-2xl bg-[#060C17] border border-white/[0.08] text-center text-xs text-slate-400">
                  Belum ada pertandingan yang selesai dimainkan oleh{' '}
                  <strong className="text-white">{activeClub.name}</strong> musim
                  ini. Simulasikan atau mainkan pekan pertandingan untuk membuka
                  Replay 2D klub ini!
                </div>
              )}

              {clubUpcomingFixtures.length > 0 && (
                <div className="pt-2 border-t border-white/[0.07] space-y-2">
                  <div className="text-xs font-bold text-slate-300">
                    📅 Jadwal Mendatang {activeClub.name}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                    {clubUpcomingFixtures.map((uf) => {
                      const hc = clubMap.get(uf.homeClubId);
                      const ac = clubMap.get(uf.awayClubId);
                      if (!hc || !ac) return null;
                      return (
                        <div
                          key={uf.id}
                          className="p-2.5 rounded-xl bg-[#060C17] border border-white/[0.06] text-xs flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-[10px] font-mono text-slate-400 truncate">
                              Pekan {uf.calendarWeek} · {uf.stageLabel}
                            </div>
                            <div className="font-semibold text-white truncate mt-0.5">
                              {hc.shortName} vs {ac.shortName}
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-slate-900 text-[10px] font-mono text-slate-400 shrink-0">
                            VS
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* DISPLAY MODE 2: FM 2024 SQUAD ROSTER & TELEMETRY TABLE */
            <div className="overflow-x-auto">
              {(() => {
                const activeLineupMap = getClubLineupMap(activeClub);
                return (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-white/[0.07] text-[11px] font-mono text-slate-400">
                        <th className="py-2.5 px-2">POS</th>
                        <th className="py-2.5 px-2">PEMAIN &amp; PERAN FM</th>
                        <th className="py-2.5 px-2 text-center">OVR</th>
                        <th className="py-2.5 px-2 text-center">KON</th>
                        <th className="py-2.5 px-2 text-center">PAC</th>
                        <th className="py-2.5 px-2 text-center">SHO</th>
                        <th className="py-2.5 px-2 text-center">PEN</th>
                        <th className="py-2.5 px-2 text-center">PAS</th>
                        <th className="py-2.5 px-2 text-center">DRI</th>
                        <th className="py-2.5 px-2 text-center">DEF</th>
                        <th className="py-2.5 px-2 text-center">PHY</th>
                        <th className="py-2.5 px-2 text-center">MAIN</th>
                        <th className="py-2.5 px-2 text-center">GOL</th>
                        <th className="py-2.5 px-2 text-center">AST</th>
                        <th className="py-2.5 px-2 text-center">UMPAN</th>
                        <th className="py-2.5 px-2 text-center">RTG</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05] text-xs font-mono tabular-nums">
                      {filteredPlayers.map((p) => {
                        const isSelected = p.id === inspectedPlayer.id;
                        const slotEntry = (
                          Object.entries(activeLineupMap) as [
                            FmSlotId,
                            string | undefined,
                          ][]
                        ).find(([, pid]) => pid === p.id);
                        const slotId = slotEntry ? slotEntry[0] : null;
                        const fmRole = getFmRoleAndDuty(
                          p,
                          slotId,
                          activeClub.tactics
                        );
                        const condPct = Math.max(
                          72,
                          Math.min(99, p.abilities.stamina)
                        );
                        return (
                          <tr
                            key={p.id}
                            onClick={() => {
                              soundEngine.playUiClick();
                              setInspectedPlayerId(p.id);
                            }}
                            className={`cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-emerald-500/15 text-white'
                                : 'hover:bg-white/[0.03] text-slate-200'
                            }`}
                          >
                            <td className="py-2.5 px-2">
                              <div className="font-bold text-emerald-400">
                                {slotId || p.position}
                              </div>
                              <div className="text-[9px] text-slate-500">
                                {slotId ? 'XI' : 'SUB'}
                              </div>
                            </td>
                            <td className="py-2.5 px-2 font-sans">
                              <div className="flex items-center gap-2">
                                <PlayerPortrait
                                  player={p}
                                  club={activeClub}
                                  size="xs"
                                  rounded="lg"
                                />
                                <div className="min-w-0">
                                  <div className="font-semibold text-white flex items-center gap-1.5">
                                    <CountryFlag
                                      country={p.nationality}
                                      className="w-4 h-3"
                                    />
                                    <span className="truncate">
                                      #{p.number} {p.name}
                                    </span>
                                    {activeClub.tactics.captainId === p.id && (
                                      <span className="px-1 py-0 rounded bg-amber-400 text-slate-950 font-mono text-[9px] font-black">
                                        C
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10px] text-slate-400 truncate">
                                    <span className="text-sky-300 font-medium">
                                      {fmRole.roleName}
                                    </span>{' '}
                                    · {p.age} thn
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 px-2 text-center font-bold text-amber-400 text-sm">
                              {p.overall2015}
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                  condPct >= 85
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : 'bg-amber-500/15 text-amber-300'
                                }`}
                              >
                                {condPct}%
                              </span>
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              {p.abilities.pace}
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              {p.abilities.shooting}
                            </td>
                            <td className="py-2.5 px-2 text-center text-amber-300 font-semibold">
                              {p.abilities.penalty_taking}
                            </td>
                            <td className="py-2.5 px-2 text-center text-sky-300 font-semibold">
                              {p.abilities.passing}
                            </td>
                            <td className="py-2.5 px-2 text-center text-emerald-300 font-semibold">
                              {p.abilities.dribbling}
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              {p.abilities.defending}
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              {p.abilities.physical}
                            </td>
                            <td className="py-2.5 px-2 text-center text-slate-300">
                              {p.stats.apps}
                            </td>
                            <td className="py-2.5 px-2 text-center font-bold text-white">
                              {p.stats.goals}
                            </td>
                            <td className="py-2.5 px-2 text-center text-slate-300">
                              {p.stats.assists}
                            </td>
                            <td className="py-2.5 px-2 text-center text-sky-300">
                              {p.stats.passesAttempted > 0
                                ? `${p.stats.passesCompleted}/${p.stats.passesAttempted} (${Math.round(
                                    (p.stats.passesCompleted /
                                      p.stats.passesAttempted) *
                                      100
                                  )}%)`
                                : '-'}
                            </td>
                            <td className="py-2.5 px-2 text-center font-bold text-amber-300">
                              {p.stats.apps > 0
                                ? (p.stats.ratingSum / p.stats.apps).toFixed(2)
                                : '-'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                );
              })()}
            </div>
          )}
        </div>

        {/* Right 4 Cols: Showcase Card + Head-to-Head Radar Comparison + Season Stats */}
        <div className="lg:col-span-4 flex flex-col gap-3.5">
          {/* Full Pro Showcase Card */}
          <RF16PlayerCard player={inspectedPlayer} club={activeClub} />

          {/* Head-to-Head Radar Comparison Control Card */}
          <div
            data-testid="h2h-comparison-panel"
            className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 space-y-3 shadow-xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-white tracking-wide">
                  Perbandingan Atribut (H2H)
                </h3>
                <p className="text-[11px] text-slate-400">
                  Analisis poligon radar 8 atribut
                </p>
              </div>
              <button
                type="button"
                data-testid="btn-toggle-h2h"
                onClick={() => {
                  soundEngine.playUiClick();
                  setCompareMode((v) => !v);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  compareMode
                    ? 'bg-sky-400 text-slate-950'
                    : 'bg-[#060C17] text-slate-300 hover:text-white border border-white/10'
                }`}
              >
                {compareMode ? '✓ H2H Aktif' : 'Bandingkan'}
              </button>
            </div>

            {compareMode && (
              <div className="space-y-2 pt-2 border-t border-white/[0.07]">
                <div className="text-[11px] text-slate-400 flex items-center justify-between">
                  <span>Pemain Pembanding:</span>
                  <ClubBadge club={compareClub} size="xs" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    aria-label="Pilih Klub Pembanding"
                    value={compareClub.id}
                    onChange={(e) => {
                      soundEngine.playUiClick();
                      const nextCid = e.target.value;
                      setCompareClubId(nextCid);
                      const nextClub = clubs.find((c) => c.id === nextCid);
                      if (nextClub && nextClub.players[0]) {
                        const top = [...nextClub.players].sort(
                          (a, b) => b.overall2015 - a.overall2015
                        )[0];
                        setComparePlayerId(top?.id || nextClub.players[0].id);
                      }
                    }}
                    className="bg-[#060C17] border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-white font-semibold"
                  >
                    {clubs.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.shortName})
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Pilih Pemain Pembanding"
                    value={comparePlayer.id}
                    onChange={(e) => {
                      soundEngine.playUiClick();
                      setComparePlayerId(e.target.value);
                    }}
                    className="bg-[#060C17] border border-sky-500/40 rounded-xl px-2.5 py-1.5 text-xs text-sky-300 font-semibold"
                  >
                    {[...compareClub.players]
                      .sort((a, b) => b.overall2015 - a.overall2015)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.position} · {p.overall2015})
                        </option>
                      ))}
                  </select>
                </div>
              </div>
            )}

            {/* 8-Axis Radar Polygon Chart */}
            <RF16RadarChart
              player={inspectedPlayer}
              comparePlayer={compareMode ? comparePlayer : null}
              size={220}
            />

            {/* Side-by-Side 8-Attribute Delta Table when H2H is active */}
            {compareMode && (
              <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-3 space-y-1.5 font-mono text-[11px] tabular-nums">
                <div className="flex items-center justify-between text-[10px] pb-1.5 border-b border-white/[0.07]">
                  <span className="text-amber-300 font-bold flex items-center gap-1 truncate">
                    <ClubBadge club={activeClub} size="xs" />
                    {inspectedPlayer.name}
                  </span>
                  <span className="text-slate-500">VS</span>
                  <span className="text-sky-300 font-bold flex items-center gap-1 truncate">
                    {comparePlayer.name}
                    <ClubBadge club={compareClub} size="xs" />
                  </span>
                </div>

                {h2hMetrics.map((m) => {
                  const diff = m.v1 - m.v2;
                  const p1Wins = m.v1 > m.v2;
                  const p2Wins = m.v2 > m.v1;
                  return (
                    <div key={m.key} className="space-y-0.5">
                      <div className="flex items-center justify-between">
                        <span
                          className={
                            p1Wins
                              ? 'text-amber-300 font-bold'
                              : 'text-slate-400'
                          }
                        >
                          {m.v1}{' '}
                          {diff > 0 && (
                            <span className="text-[9px] text-emerald-400">
                              (+{diff})
                            </span>
                          )}
                        </span>
                        <span className="text-[10px] font-sans text-slate-400">
                          {m.label}
                        </span>
                        <span
                          className={
                            p2Wins
                              ? 'text-sky-300 font-bold'
                              : 'text-slate-400'
                          }
                        >
                          {diff < 0 && (
                            <span className="text-[9px] text-emerald-400">
                              (+{Math.abs(diff)})
                            </span>
                          )}{' '}
                          {m.v2}
                        </span>
                      </div>
                      <div className="w-full h-1 bg-slate-900 rounded-full overflow-hidden flex">
                        <div
                          className="h-full bg-amber-400"
                          style={{
                            width: `${Math.round((m.v1 / (m.v1 + m.v2)) * 100)}%`,
                          }}
                        />
                        <div
                          className="h-full bg-sky-400"
                          style={{
                            width: `${100 - Math.round((m.v1 / (m.v1 + m.v2)) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Connected Season Telemetry */}
          <div className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 shadow-xl">
            <div className="text-xs font-semibold text-white mb-2.5">
              Statistik Kompetisi Musim Ini
            </div>
            <div className="grid grid-cols-3 gap-2 font-mono text-center tabular-nums">
              <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-2">
                <div className="text-[10px] text-slate-400">MAIN</div>
                <div className="text-sm font-bold text-white">
                  {inspectedPlayer.stats.apps}
                </div>
              </div>
              <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-2">
                <div className="text-[10px] text-slate-400">GOL</div>
                <div className="text-sm font-bold text-emerald-400">
                  {inspectedPlayer.stats.goals}
                </div>
              </div>
              <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-2">
                <div className="text-[10px] text-slate-400">ASSIST</div>
                <div className="text-sm font-bold text-sky-400">
                  {inspectedPlayer.stats.assists}
                </div>
              </div>
              <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-2">
                <div className="text-[10px] text-slate-400">UMPAN SUKSES</div>
                <div className="text-sm font-bold text-white">
                  {passPct}%
                  {inspectedPlayer.stats.passesAttempted > 0 && (
                    <span className="block text-[10px] text-sky-300 font-normal">
                      {inspectedPlayer.stats.passesCompleted}/
                      {inspectedPlayer.stats.passesAttempted}
                    </span>
                  )}
                </div>
              </div>
              <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-2">
                <div className="text-[10px] text-slate-400">DRIBBLE / TEKEL</div>
                <div className="text-sm font-bold text-amber-400">
                  {inspectedPlayer.stats.dribblesCompleted} /{' '}
                  {inspectedPlayer.stats.tacklesWon}
                </div>
              </div>
              <div className="bg-[#060C17] border border-white/[0.07] rounded-xl p-2">
                <div className="text-[10px] text-slate-400">RATING</div>
                <div className="text-sm font-bold text-white">
                  {avgRating}
                </div>
              </div>
            </div>
          </div>

          {/* Quick Club Recent Matches & 2D Replay Access inside Club Menu */}
          <div
            data-testid="squad-club-quick-replays"
            className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 shadow-xl space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-emerald-400">
                🎬 Laga &amp; Replay 2D {activeClub.shortName}
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setDisplayMode('CLUB_REPLAYS');
                }}
                className="text-[11px] font-mono text-sky-400 hover:text-sky-300 underline cursor-pointer"
              >
                Lihat Semua ({clubPlayedFixtures.length})
              </button>
            </div>
            {clubPlayedFixtures.length > 0 ? (
              <div className="space-y-1.5">
                {clubPlayedFixtures.slice(0, 3).map((fx) => {
                  const hc = clubMap.get(fx.homeClubId);
                  const ac = clubMap.get(fx.awayClubId);
                  if (!hc || !ac) return null;
                  return (
                    <div
                      key={fx.id}
                      className="p-2 rounded-xl bg-[#060C17] border border-white/[0.07] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 text-xs">
                        <div className="font-semibold text-white truncate">
                          {hc.shortName}{' '}
                          <span className="font-mono text-emerald-400 font-bold">
                            {fx.homeGoals}-{fx.awayGoals}
                          </span>{' '}
                          {ac.shortName}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 truncate">
                          {fx.stageLabel} · xG {fx.homeXg}-{fx.awayXg}
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid={`btn-quick-club-replay-${fx.id}`}
                        onClick={() => {
                          soundEngine.playUiClick();
                          setReplayFixture(fx);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-[11px] shrink-0 cursor-pointer"
                      >
                        🎬 Replay 2D
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-[11px] text-slate-400">
                Belum ada laga selesai untuk {activeClub.shortName}.
              </div>
            )}
          </div>
        </div>
      </div>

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
    </div>
  );
}
