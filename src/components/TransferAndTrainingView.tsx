import { useMemo, useState } from 'react';
import { soundEngine } from '../game/audio';
import { LEAGUE_META } from '../game/data2015';
import {
  applyWeeklyTrainingSession,
  calculatePlayerMarketValuation,
  evaluateClubTransferBid,
  executeUserPlayerSale,
  generateAiSellOffersForUserPlayer,
  getTransferWindowStatus,
  IncomingSellOffer,
  TRAINING_PROGRAMS,
  TrainingSessionResult,
} from '../game/transferMarket';
import {
  Club,
  Player,
  TrainingFocusId,
  TransferLogEntry,
} from '../game/types';
import { ClubBadge, CountryFlag, LeagueLogo } from './EmblemsAndCards';
import { PlayerPortrait } from './PlayerPortrait';

type HubSection = 'MARKET' | 'SELL' | 'TRAINING' | 'LEDGER';
type PosFilter = 'ALL' | 'GK' | 'DEF' | 'MID' | 'ATT';
type AgeFilter = 'ALL' | 'U23' | 'PRIME' | 'VETERAN';
type MarketSortKey = 'OVR' | 'VALUE' | 'PACE' | 'SHOOTING' | 'PASSING' | 'GOALS';

interface TransferAndTrainingViewProps {
  clubs: Club[];
  userClubId: string;
  currentWeek: number;
  seasonLabel: string;
  transferLog: TransferLogEntry[];
  shortlistPlayerIds: string[];
  lastTrainedWeek: number | null;
  onApplyTransferSuccess: (
    updatedClubs: Club[],
    entry: TransferLogEntry
  ) => void;
  onToggleShortlist: (playerId: string) => void;
  onApplyTrainingResult: (updatedClub: Club, trainedWeek: number) => void;
  onOpenTacticsTab: () => void;
}

export function TransferAndTrainingView({
  clubs,
  userClubId,
  currentWeek,
  seasonLabel,
  transferLog,
  shortlistPlayerIds,
  lastTrainedWeek,
  onApplyTransferSuccess,
  onToggleShortlist,
  onApplyTrainingResult,
  onOpenTacticsTab,
}: TransferAndTrainingViewProps) {
  const userClub = useMemo(
    () => clubs.find((c) => c.id === userClubId) || clubs[0],
    [clubs, userClubId]
  );

  const [section, setSection] = useState<HubSection>('MARKET');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [posFilter, setPosFilter] = useState<PosFilter>('ALL');
  const [ageFilter, setAgeFilter] = useState<AgeFilter>('ALL');
  const [onlyAffordable, setOnlyAffordable] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<MarketSortKey>('OVR');

  const [selectedTarget, setSelectedTarget] = useState<{
    clubId: string;
    playerId: string;
  } | null>(null);
  const [offerMillion, setOfferMillion] = useState<number>(25);
  const [negotiationFeedback, setNegotiationFeedback] = useState<{
    status: 'ACCEPTED' | 'COUNTER_OFFER' | 'REJECTED';
    message: string;
    counterMillion?: number;
    targetClubId?: string;
    targetPlayerId?: string;
  } | null>(null);

  const [sellPlayerId, setSellPlayerId] = useState<string>('');
  const [incomingOffers, setIncomingOffers] = useState<IncomingSellOffer[]>([]);
  const [sellFeedback, setSellFeedback] = useState<string | null>(null);

  const [selectedTraining, setSelectedTraining] =
    useState<TrainingFocusId>('RECOVERY_PHYSIO');
  const [trainingReport, setTrainingReport] =
    useState<TrainingSessionResult | null>(null);

  const windowStatus = useMemo(
    () => getTransferWindowStatus(currentWeek),
    [currentWeek]
  );

  const avgCondition = useMemo(() => {
    if (userClub.players.length === 0) return 100;
    const sum = userClub.players.reduce((acc, p) => acc + p.condition, 0);
    return Math.round(sum / userClub.players.length);
  }, [userClub.players]);

  const fatiguedCount = useMemo(
    () => userClub.players.filter((p) => p.condition < 80).length,
    [userClub.players]
  );

  const u23Count = useMemo(
    () => userClub.players.filter((p) => p.age <= 23).length,
    [userClub.players]
  );

  const shortlistSet = useMemo(
    () => new Set(shortlistPlayerIds),
    [shortlistPlayerIds]
  );

  // Market catalog across all 49 other clubs
  const marketCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const rows: Array<{
      player: Player;
      club: Club;
      valuation: ReturnType<typeof calculatePlayerMarketValuation>;
    }> = [];

    for (const c of clubs) {
      if (c.id === userClub.id) continue;
      for (const p of c.players) {
        if (posFilter === 'GK' && p.position !== 'GK') continue;
        if (posFilter === 'DEF' && !['CB', 'LB', 'RB'].includes(p.position))
          continue;
        if (
          posFilter === 'MID' &&
          !['CDM', 'CM', 'CAM'].includes(p.position)
        )
          continue;
        if (posFilter === 'ATT' && !['LW', 'RW', 'ST'].includes(p.position))
          continue;

        if (ageFilter === 'U23' && p.age > 23) continue;
        if (ageFilter === 'PRIME' && (p.age < 24 || p.age > 29)) continue;
        if (ageFilter === 'VETERAN' && p.age < 30) continue;

        if (q) {
          const hay =
            `${p.name} ${c.name} ${c.shortName} ${p.nationality} ${p.position}`.toLowerCase();
          if (!hay.includes(q)) continue;
        }

        const valuation = calculatePlayerMarketValuation(p, c.reputation2015);
        if (onlyAffordable && valuation.askingPriceMillion > userClub.budgetMillion) {
          continue;
        }
        rows.push({ player: p, club: c, valuation });
      }
    }

    rows.sort((a, b) => {
      if (sortBy === 'VALUE')
        return b.valuation.marketValueMillion - a.valuation.marketValueMillion;
      if (sortBy === 'PACE')
        return b.player.abilities.pace - a.player.abilities.pace;
      if (sortBy === 'SHOOTING')
        return b.player.abilities.shooting - a.player.abilities.shooting;
      if (sortBy === 'PASSING')
        return b.player.abilities.passing - a.player.abilities.passing;
      if (sortBy === 'GOALS')
        return (
          b.player.stats.goals - a.player.stats.goals ||
          b.player.overall2015 - a.player.overall2015
        );
      return b.player.overall2015 - a.player.overall2015;
    });

    return rows;
  }, [
    clubs,
    userClub.id,
    userClub.budgetMillion,
    searchQuery,
    posFilter,
    ageFilter,
    onlyAffordable,
    sortBy,
  ]);

  const activeTargetEntry = useMemo(() => {
    if (selectedTarget) {
      const found = marketCatalog.find(
        (r) =>
          r.club.id === selectedTarget.clubId &&
          r.player.id === selectedTarget.playerId
      );
      if (found) return found;
      const directClub = clubs.find((c) => c.id === selectedTarget.clubId);
      const directPlayer = directClub?.players.find(
        (p) => p.id === selectedTarget.playerId
      );
      if (directClub && directPlayer && directClub.id !== userClub.id) {
        return {
          club: directClub,
          player: directPlayer,
          valuation: calculatePlayerMarketValuation(
            directPlayer,
            directClub.reputation2015
          ),
        };
      }
    }
    return marketCatalog[0] || null;
  }, [selectedTarget, marketCatalog, clubs, userClub.id]);

  const handleSelectMarketPlayer = (clubId: string, playerId: string, defaultAsk: number) => {
    soundEngine.playUiClick();
    setSelectedTarget({ clubId, playerId });
    setOfferMillion(defaultAsk);
    setNegotiationFeedback(null);
  };

  const handleSubmitBid = (overrideAmount?: number) => {
    if (!activeTargetEntry) return;
    const bidAmount =
      typeof overrideAmount === 'number' ? overrideAmount : offerMillion;

    const result = evaluateClubTransferBid({
      clubs,
      buyerClubId: userClub.id,
      sellerClubId: activeTargetEntry.club.id,
      playerId: activeTargetEntry.player.id,
      offerMillion: bidAmount,
      calendarWeek: currentWeek,
      seasonLabel,
      seed: 2015 + currentWeek,
    });

    if (result.outcome === 'ACCEPTED' && result.updatedClubs && result.transferLogEntry) {
      soundEngine.playGoalFanfare();
      onApplyTransferSuccess(result.updatedClubs, result.transferLogEntry);
      setNegotiationFeedback({
        status: 'ACCEPTED',
        message: result.reason,
      });
      setSelectedTarget(null);
    } else if (result.outcome === 'COUNTER_OFFER') {
      soundEngine.playUiClick(1.05);
      if (result.counterMillion) {
        setOfferMillion(result.counterMillion);
      }
      setNegotiationFeedback({
        status: 'COUNTER_OFFER',
        message: result.reason,
        counterMillion: result.counterMillion,
        targetClubId: activeTargetEntry.club.id,
        targetPlayerId: activeTargetEntry.player.id,
      });
    } else {
      soundEngine.playUiClick(0.8);
      setNegotiationFeedback({
        status: 'REJECTED',
        message: result.reason,
      });
    }
  };

  const shortlistedTargets = useMemo(() => {
    const items: Array<{
      player: Player;
      club: Club;
      valuation: ReturnType<typeof calculatePlayerMarketValuation>;
    }> = [];
    for (const c of clubs) {
      if (c.id === userClub.id) continue;
      for (const p of c.players) {
        if (shortlistSet.has(p.id)) {
          items.push({
            player: p,
            club: c,
            valuation: calculatePlayerMarketValuation(p, c.reputation2015),
          });
        }
      }
    }
    return items;
  }, [clubs, userClub.id, shortlistSet]);

  const userSellablePlayers = useMemo(
    () =>
      [...userClub.players].sort(
        (a, b) => Number(a.isStarter) - Number(b.isStarter) || b.overall2015 - a.overall2015
      ),
    [userClub.players]
  );

  const selectedSellPlayer =
    userClub.players.find((p) => p.id === sellPlayerId) ||
    userSellablePlayers[0];

  const handleFindBuyers = (playerId: string) => {
    soundEngine.playUiClick();
    setSellPlayerId(playerId);
    const res = generateAiSellOffersForUserPlayer({
      clubs,
      userClubId: userClub.id,
      playerId,
      calendarWeek: currentWeek,
      seed: 2015 + currentWeek,
    });
    if (!res.ok) {
      setIncomingOffers([]);
      setSellFeedback(res.reason || 'Belum ada tawaran masuk.');
      return;
    }
    setIncomingOffers(res.offers);
    setSellFeedback(
      `${res.offers.length} klub Eropa berminat merekrut pemain ini.`
    );
  };

  const handleAcceptSellOffer = (offer: IncomingSellOffer) => {
    if (!selectedSellPlayer) return;
    const res = executeUserPlayerSale({
      clubs,
      userClubId: userClub.id,
      buyerClubId: offer.buyerClubId,
      playerId: selectedSellPlayer.id,
      feeMillion: offer.offerMillion,
      calendarWeek: currentWeek,
      seasonLabel,
    });
    if (res.ok && res.updatedClubs && res.transferLogEntry) {
      soundEngine.playGoalFanfare();
      onApplyTransferSuccess(res.updatedClubs, res.transferLogEntry);
      setIncomingOffers([]);
      setSellFeedback(res.reason);
    } else {
      soundEngine.playUiClick(0.8);
      setSellFeedback(res.reason);
    }
  };

  const alreadyTrainedThisWeek = lastTrainedWeek === currentWeek;

  const handleRunTraining = () => {
    if (alreadyTrainedThisWeek) return;
    soundEngine.playWhistle(false);
    const result = applyWeeklyTrainingSession(
      userClub,
      selectedTraining,
      currentWeek
    );
    setTrainingReport(result);
    onApplyTrainingResult(result.updatedClub, currentWeek);
  };

  return (
    <div
      data-testid="transfer-training-hub"
      className="w-full h-full overflow-y-auto overflow-x-hidden bg-[#060C18] p-3 sm:p-5 pb-20 md:pb-6"
    >
      <div className="max-w-[1380px] mx-auto space-y-4">
        {/* Top Club Financial & Window Header */}
        <section className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <ClubBadge club={userClub} size="lg" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                  <span>{LEAGUE_META[userClub.leagueId].name}</span>
                  <span aria-hidden="true">·</span>
                  <span>Manajer {userClub.manager2015}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Pekan {currentWeek}/20 ({seasonLabel})
                  </span>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide truncate">
                  Bursa Transfer &amp; Pusat Latihan
                </h2>
                <div className="text-xs text-slate-300 mt-0.5 flex flex-wrap items-center gap-2">
                  <span
                    data-testid="transfer-window-status-label"
                    className={`font-mono font-bold ${
                      windowStatus.isOpen ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  >
                    {windowStatus.badgeText} — {windowStatus.windowName}
                  </span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="text-slate-400">{windowStatus.detailLabel}</span>
                </div>
              </div>
            </div>

            {/* Segmented Sub-Tab Controls */}
            <div
              role="tablist"
              aria-label="Navigasi Bursa Transfer dan Latihan"
              className="grid grid-cols-2 sm:flex items-center gap-1.5 bg-[#060C17] p-1.5 rounded-xl border border-white/[0.08] shrink-0"
            >
              {(
                [
                  { id: 'MARKET', label: 'Pencari Bakat & Beli' },
                  { id: 'SELL', label: `Jual & Pantau (${shortlistPlayerIds.length})` },
                  {
                    id: 'TRAINING',
                    label: alreadyTrainedThisWeek
                      ? 'Latihan (Selesai)'
                      : 'Latihan Tim',
                  },
                  { id: 'LEDGER', label: `Log Bursa (${transferLog.length})` },
                ] as const
              ).map((tab) => {
                const active = section === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    data-testid={`transfer-subtab-${tab.id.toLowerCase()}`}
                    aria-selected={active}
                    onClick={() => {
                      soundEngine.playUiClick();
                      setSection(tab.id);
                    }}
                    className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'text-slate-300 hover:text-white hover:bg-white/[0.05]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4-Column KPI Strip with Hairline Dividers */}
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08] pt-3 border-t border-white/[0.08] font-mono tabular-nums">
            <div className="py-1.5 sm:px-3 first:sm:pl-0">
              <div className="text-[11px] text-slate-400">Anggaran Transfer</div>
              <div
                data-testid="club-transfer-budget"
                className="text-xl sm:text-2xl font-bold text-emerald-400 mt-0.5"
              >
                €{userClub.budgetMillion.toFixed(1)}M
              </div>
            </div>
            <div className="py-1.5 sm:px-3">
              <div className="text-[11px] text-slate-400">Kedalaman Skuad</div>
              <div className="text-xl sm:text-2xl font-bold text-white mt-0.5">
                {userClub.players.length}{' '}
                <span className="text-xs font-normal text-slate-400">
                  pemain ({u23Count} U-23)
                </span>
              </div>
            </div>
            <div className="py-1.5 sm:px-3">
              <div className="text-[11px] text-slate-400">Rata-rata Stamina</div>
              <div
                className={`text-xl sm:text-2xl font-bold mt-0.5 ${
                  avgCondition >= 85
                    ? 'text-emerald-400'
                    : avgCondition >= 75
                    ? 'text-amber-300'
                    : 'text-rose-400'
                }`}
              >
                {avgCondition}%{' '}
                <span className="text-xs font-normal text-slate-400">
                  ({fatiguedCount} lelah)
                </span>
              </div>
            </div>
            <div className="py-1.5 sm:px-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] text-slate-400">Status Latihan Pekan Ini</div>
                <div
                  className={`text-sm font-bold mt-1 ${
                    alreadyTrainedThisWeek ? 'text-sky-300' : 'text-amber-300'
                  }`}
                >
                  {alreadyTrainedThisWeek
                    ? `Sudah Dilaksanakan (Pkn ${currentWeek})`
                    : 'Tersedia 1 Sesi'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onOpenTacticsTab();
                }}
                className="min-h-[40px] px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/12 border border-white/10 text-xs font-sans font-semibold text-slate-200 cursor-pointer shrink-0 whitespace-nowrap"
              >
                Atur Taktik
              </button>
            </div>
          </div>
        </section>

        {/* ==================== 1. SCOUT & BUY MARKET ==================== */}
        {section === 'MARKET' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left 7 Cols: Search, Filters & Market List */}
            <section className="lg:col-span-7 bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 space-y-3.5">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="search"
                  data-testid="market-search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama pemain, klub, atau negara..."
                  className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#060C17] border border-white/[0.1] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                />
                <select
                  aria-label="Urutkan Pemain"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as MarketSortKey)}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-[#060C17] border border-white/[0.1] text-xs font-medium text-slate-200 focus:outline-none focus:border-emerald-500 cursor-pointer"
                >
                  <option value="OVR">Urut: Rating OVR</option>
                  <option value="VALUE">Urut: Nilai Pasar (€M)</option>
                  <option value="PACE">Urut: Kecepatan (PAC)</option>
                  <option value="SHOOTING">Urut: Tembakan (SHO)</option>
                  <option value="PASSING">Urut: Umpan (PAS)</option>
                  <option value="GOALS">Urut: Gol Musim Ini</option>
                </select>
              </div>

              {/* Filter Bars */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 bg-[#060C17] p-1 rounded-xl border border-white/[0.07]">
                  {(['ALL', 'ATT', 'MID', 'DEF', 'GK'] as const).map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setPosFilter(pos);
                      }}
                      className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                        posFilter === pos
                          ? 'bg-emerald-500 text-slate-950 font-bold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {pos === 'ALL' ? 'Semua' : pos}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    aria-label="Filter Usia"
                    value={ageFilter}
                    onChange={(e) => setAgeFilter(e.target.value as AgeFilter)}
                    className="min-h-[38px] px-2.5 py-1 rounded-lg bg-[#060C17] border border-white/[0.08] text-xs text-slate-200 cursor-pointer"
                  >
                    <option value="ALL">Semua Usia</option>
                    <option value="U23">Wonderkid (≤23 th)</option>
                    <option value="PRIME">Usia Emas (24–29 th)</option>
                    <option value="VETERAN">Senior (30+ th)</option>
                  </select>

                  <button
                    type="button"
                    data-testid="market-affordable-toggle"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setOnlyAffordable((v) => !v);
                    }}
                    className={`min-h-[38px] px-3 py-1 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      onlyAffordable
                        ? 'bg-sky-500/20 border-sky-400/50 text-sky-300'
                        : 'bg-[#060C17] border-white/[0.08] text-slate-300 hover:text-white'
                    }`}
                  >
                    Sesuai Anggaran (≤€{userClub.budgetMillion.toFixed(0)}M)
                  </button>
                </div>
              </div>

              <div className="text-xs text-slate-400 font-mono tabular-nums flex items-center justify-between border-b border-white/[0.07] pb-2">
                <span>Menampilkan {Math.min(40, marketCatalog.length)} dari {marketCatalog.length} pemain tersedia</span>
                <span>Klik pemain untuk negosiasi</span>
              </div>

              {/* Player List */}
              {marketCatalog.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <div className="text-sm font-semibold text-slate-200">
                    Tidak ada pemain yang cocok dengan filter pencarian
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setPosFilter('ALL');
                      setAgeFilter('ALL');
                      setOnlyAffordable(false);
                    }}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-white/[0.08] text-xs font-semibold text-white cursor-pointer"
                  >
                    Reset Semua Filter
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-white/[0.06] max-h-[520px] overflow-y-auto pr-1">
                  {marketCatalog.slice(0, 40).map(({ player, club, valuation }) => {
                    const isSelected =
                      activeTargetEntry?.player.id === player.id &&
                      activeTargetEntry?.club.id === club.id;
                    const isShortlisted = shortlistSet.has(player.id);
                    const canAffordAsk =
                      userClub.budgetMillion >= valuation.askingPriceMillion;

                    return (
                      <div
                        key={player.id}
                        data-testid={`market-row-${player.id}`}
                        onClick={() =>
                          handleSelectMarketPlayer(
                            club.id,
                            player.id,
                            valuation.askingPriceMillion
                          )
                        }
                        className={`py-2.5 px-2.5 rounded-xl flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-emerald-500/12'
                            : 'hover:bg-white/[0.04]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <PlayerPortrait
                            player={player}
                            club={club}
                            size="sm"
                            rounded="lg"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-semibold text-white truncate">
                                {player.name}
                              </span>
                              {isShortlisted && (
                                <span
                                  aria-label="Dalam daftar pantauan"
                                  className="text-amber-400 text-xs shrink-0"
                                >
                                  ★
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400 flex items-center gap-1.5 truncate font-mono tabular-nums">
                              <span className="text-emerald-400 font-bold">
                                {player.position}
                              </span>
                              <span aria-hidden="true">·</span>
                              <ClubBadge club={club} size="xs" />
                              <span className="truncate">{club.shortName}</span>
                              <span aria-hidden="true">·</span>
                              <span>{player.age} th</span>
                              <span aria-hidden="true">·</span>
                              <CountryFlag
                                country={player.nationality}
                                className="w-3.5 h-2.5 shrink-0"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums text-right">
                          <div>
                            <div className="text-xs font-bold text-amber-300">
                              OVR {player.overall2015}
                            </div>
                            <div
                              className={`text-[11px] font-semibold ${
                                canAffordAsk ? 'text-emerald-400' : 'text-slate-400'
                              }`}
                            >
                              €{valuation.askingPriceMillion.toFixed(1)}M
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Right 5 Cols: Scouting Dossier & Negotiation Desk */}
            <section className="lg:col-span-5 bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-4">
              {activeTargetEntry ? (
                <>
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/[0.08]">
                    <div className="flex items-center gap-3 min-w-0">
                      <PlayerPortrait
                        player={activeTargetEntry.player}
                        club={activeTargetEntry.club}
                        size="lg"
                        rounded="xl"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-mono text-emerald-400 font-semibold">
                          {activeTargetEntry.player.position} ·{' '}
                          {activeTargetEntry.valuation.tierLabel}
                        </div>
                        <h3 className="font-display text-2xl font-bold text-white leading-tight truncate">
                          {activeTargetEntry.player.name}
                        </h3>
                        <div className="flex items-center gap-1.5 text-xs text-slate-300 mt-0.5">
                          <ClubBadge club={activeTargetEntry.club} size="xs" />
                          <span className="truncate">
                            {activeTargetEntry.club.name}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {activeTargetEntry.player.age} th
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      data-testid="btn-toggle-shortlist"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onToggleShortlist(activeTargetEntry.player.id);
                      }}
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer shrink-0 ${
                        shortlistSet.has(activeTargetEntry.player.id)
                          ? 'bg-amber-400/15 border-amber-400/50 text-amber-300'
                          : 'bg-[#060C17] border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      {shortlistSet.has(activeTargetEntry.player.id)
                        ? '★ Dipantau'
                        : '☆ Pantau'}
                    </button>
                  </div>

                  {/* Valuation & Contract Metrics */}
                  <div className="grid grid-cols-3 divide-x divide-white/[0.08] py-2 border-b border-white/[0.08] font-mono tabular-nums text-center">
                    <div>
                      <div className="text-[10px] text-slate-400">OVR / KONDISI</div>
                      <div className="text-base font-bold text-amber-300 mt-0.5">
                        {activeTargetEntry.player.overall2015}{' '}
                        <span className="text-xs text-slate-400">
                          ({activeTargetEntry.player.condition}%)
                        </span>
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">NILAI PASAR</div>
                      <div className="text-base font-bold text-white mt-0.5">
                        €{activeTargetEntry.valuation.marketValueMillion.toFixed(1)}M
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">EST. PERMINTAAN</div>
                      <div className="text-base font-bold text-emerald-400 mt-0.5">
                        €{activeTargetEntry.valuation.askingPriceMillion.toFixed(1)}M
                      </div>
                    </div>
                  </div>

                  {/* 8-Attribute Grid */}
                  <div className="grid grid-cols-4 gap-2 font-mono tabular-nums text-center">
                    {(
                      [
                        ['PAC', activeTargetEntry.player.abilities.pace],
                        ['SHO', activeTargetEntry.player.abilities.shooting],
                        ['PAS', activeTargetEntry.player.abilities.passing],
                        ['DRI', activeTargetEntry.player.abilities.dribbling],
                        ['DEF', activeTargetEntry.player.abilities.defending],
                        ['PHY', activeTargetEntry.player.abilities.physical],
                        ['VIS', activeTargetEntry.player.abilities.vision],
                        ['STA', activeTargetEntry.player.abilities.stamina],
                      ] as const
                    ).map(([label, val]) => (
                      <div
                        key={label}
                        className="py-1.5 px-2 rounded-lg bg-[#060C17] border border-white/[0.06]"
                      >
                        <div className="text-[10px] text-slate-400">{label}</div>
                        <div
                          className={`text-sm font-bold ${
                            val >= 88
                              ? 'text-amber-300'
                              : val >= 80
                              ? 'text-emerald-400'
                              : 'text-slate-200'
                          }`}
                        >
                          {val}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Negotiation Offer Controls */}
                  <div className="space-y-3 pt-2 border-t border-white/[0.08]">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-white">
                        Ajukan Tawaran Transfer (€M)
                      </span>
                      <span className="font-mono tabular-nums text-emerald-400 font-bold">
                        €{offerMillion.toFixed(1)}M
                      </span>
                    </div>

                    <input
                      type="range"
                      aria-label="Nominal Tawaran Transfer"
                      min={1}
                      max={Math.max(
                        120,
                        Math.ceil(activeTargetEntry.valuation.askingPriceMillion * 1.6)
                      )}
                      step={0.5}
                      value={offerMillion}
                      onChange={(e) => setOfferMillion(Number(e.target.value))}
                      className="w-full accent-emerald-500 cursor-pointer"
                    />

                    <div className="grid grid-cols-3 gap-2 font-mono tabular-nums">
                      {[
                        {
                          label: '-10% Nilai',
                          val: Number(
                            Math.max(
                              1,
                              activeTargetEntry.valuation.marketValueMillion * 0.9
                            ).toFixed(1)
                          ),
                        },
                        {
                          label: 'Harga Minta',
                          val: activeTargetEntry.valuation.askingPriceMillion,
                        },
                        {
                          label: '+15% Tebus',
                          val: Number(
                            (
                              activeTargetEntry.valuation.askingPriceMillion * 1.15
                            ).toFixed(1)
                          ),
                        },
                      ].map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setOfferMillion(preset.val);
                          }}
                          className="min-h-[40px] px-2 py-1.5 rounded-lg bg-[#060C17] hover:bg-white/[0.08] border border-white/[0.08] text-[11px] text-slate-200 cursor-pointer"
                        >
                          {preset.label} (€{preset.val}M)
                        </button>
                      ))}
                    </div>

                    {negotiationFeedback && (
                      <div
                        data-testid="negotiation-feedback"
                        className={`p-3 rounded-xl border text-xs leading-relaxed ${
                          negotiationFeedback.status === 'ACCEPTED'
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                            : negotiationFeedback.status === 'COUNTER_OFFER'
                            ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                            : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                        }`}
                      >
                        <p>{negotiationFeedback.message}</p>
                        {negotiationFeedback.status === 'COUNTER_OFFER' &&
                          negotiationFeedback.counterMillion && (
                            <button
                              type="button"
                              data-testid="btn-accept-counter-offer"
                              onClick={() =>
                                handleSubmitBid(negotiationFeedback.counterMillion)
                              }
                              className="mt-2 w-full min-h-[40px] px-3 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer"
                            >
                              Setujui Harga Balik €
                              {negotiationFeedback.counterMillion.toFixed(1)}M &amp;
                              Rekrut
                            </button>
                          )}
                      </div>
                    )}

                    <button
                      type="button"
                      data-testid="btn-submit-transfer-bid"
                      disabled={!windowStatus.isOpen}
                      onClick={() => handleSubmitBid()}
                      className={`w-full min-h-[46px] py-2.5 px-4 rounded-xl font-display text-base font-bold tracking-wide transition-colors ${
                        windowStatus.isOpen
                          ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {windowStatus.isOpen
                        ? `AJUKAN TAWARAN €${offerMillion.toFixed(1)}M`
                        : 'BURSA TRANSFER SEDANG TUTUP'}
                    </button>
                  </div>
                </>
              ) : (
                <div className="py-12 text-center text-sm text-slate-400">
                  Pilih pemain dari daftar di sebelah kiri untuk membuka dossier pencari bakat.
                </div>
              )}
            </section>
          </div>
        )}

        {/* ==================== 2. SELL SQUAD PLAYERS & SHORTLIST ==================== */}
        {section === 'SELL' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <section className="lg:col-span-7 bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-2.5">
                <div>
                  <h3 className="font-display text-xl font-bold text-white">
                    Jual Pemain Skuad {userClub.shortName}
                  </h3>
                  <p className="text-xs text-slate-400">
                    Tawarkan pemain ke pasar Eropa untuk menambah anggaran transfer (€
                    {userClub.budgetMillion.toFixed(1)}M)
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-300">
                  Min. skuad 13 pemain
                </span>
              </div>

              <div className="divide-y divide-white/[0.06] max-h-[500px] overflow-y-auto pr-1">
                {userSellablePlayers.map((p) => {
                  const val = calculatePlayerMarketValuation(
                    p,
                    userClub.reputation2015
                  );
                  const isActive = selectedSellPlayer?.id === p.id;
                  return (
                    <div
                      key={p.id}
                      className={`py-2.5 px-2.5 rounded-xl flex items-center justify-between gap-3 ${
                        isActive ? 'bg-sky-500/12' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <PlayerPortrait
                          player={p}
                          club={userClub}
                          size="sm"
                          rounded="lg"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate">
                            {p.name}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-400 flex items-center gap-1.5">
                            <span className="text-emerald-400 font-bold">
                              {p.position}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>OVR {p.overall2015}</span>
                            <span aria-hidden="true">·</span>
                            <span>{p.age} th</span>
                            <span aria-hidden="true">·</span>
                            <span>{p.isStarter ? 'Inti' : 'Cadangan'}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="text-xs font-mono tabular-nums font-bold text-amber-300">
                          €{val.marketValueMillion.toFixed(1)}M
                        </span>
                        <button
                          type="button"
                          data-testid={`btn-find-buyers-${p.id}`}
                          onClick={() => handleFindBuyers(p.id)}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-300 text-xs font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Cari Pembeli
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="lg:col-span-5 space-y-4">
              {/* Incoming AI Club Offers */}
              <div className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 space-y-3">
                <h3 className="font-display text-xl font-bold text-white">
                  Penawaran Klub Peminat
                </h3>
                {selectedSellPlayer && (
                  <div className="text-xs text-slate-300">
                    Target jual:{' '}
                    <strong className="text-white">
                      {selectedSellPlayer.name}
                    </strong>{' '}
                    ({selectedSellPlayer.position} · OVR{' '}
                    {selectedSellPlayer.overall2015})
                  </div>
                )}

                {sellFeedback && (
                  <div
                    data-testid="sell-feedback-banner"
                    className="p-3 rounded-xl bg-[#060C17] border border-white/[0.08] text-xs text-slate-200"
                  >
                    {sellFeedback}
                  </div>
                )}

                {incomingOffers.length > 0 ? (
                  <div className="space-y-2">
                    {incomingOffers.map((offer) => (
                      <div
                        key={offer.id}
                        className="p-3 rounded-xl bg-[#060C17] border border-white/[0.08] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-white truncate">
                            {offer.buyerClubName}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {LEAGUE_META[offer.buyerLeagueId].name} · {offer.note}
                          </div>
                        </div>
                        <button
                          type="button"
                          data-testid={`btn-accept-sell-${offer.buyerClubId}`}
                          onClick={() => handleAcceptSellOffer(offer)}
                          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono font-bold text-xs cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          Jual €{offer.offerMillion.toFixed(1)}M
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-5 text-xs text-slate-400">
                    Tekan <strong>Cari Pembeli</strong> pada salah satu pemain skuad untuk mengundang penawaran resmi dari klub-klub Eropa.
                  </div>
                )}
              </div>

              {/* Shortlist Panel */}
              <div className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-bold text-white">
                    Daftar Pantauan ({shortlistedTargets.length})
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    Target prioritas
                  </span>
                </div>
                {shortlistedTargets.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Belum ada pemain di daftar pantauan. Tekan tombol ☆ Pantau di tab Pencari Bakat.
                  </p>
                ) : (
                  <div className="divide-y divide-white/[0.06]">
                    {shortlistedTargets.map(({ player, club, valuation }) => (
                      <div
                        key={player.id}
                        className="py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">
                            {player.name}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400">
                            {club.shortName} · {player.position} · OVR{' '}
                            {player.overall2015} · €
                            {valuation.askingPriceMillion.toFixed(1)}M
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedTarget({
                                clubId: club.id,
                                playerId: player.id,
                              });
                              setOfferMillion(valuation.askingPriceMillion);
                              setSection('MARKET');
                            }}
                            className="min-h-[36px] px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 text-xs font-semibold cursor-pointer"
                          >
                            Tawar
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleShortlist(player.id)}
                            className="min-h-[36px] px-2 py-1 rounded-lg bg-white/[0.06] text-slate-300 text-xs cursor-pointer"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {/* ==================== 3. WEEKLY SQUAD TRAINING & RECOVERY ==================== */}
        {section === 'TRAINING' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <section className="lg:col-span-7 bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
                <div>
                  <h3 className="font-display text-xl font-bold text-white">
                    Program Latihan Mingguan
                  </h3>
                  <p className="text-xs text-slate-400">
                    Pilih 1 fokus latihan untuk Pekan {currentWeek} guna memulihkan stamina atau mengasah atribut pemain
                  </p>
                </div>
                <span
                  className={`text-xs font-mono font-bold ${
                    alreadyTrainedThisWeek ? 'text-sky-300' : 'text-emerald-400'
                  }`}
                >
                  {alreadyTrainedThisWeek ? 'PEKAN INI SELESAI' : 'SIAP LATIHAN'}
                </span>
              </div>

              <div className="space-y-2.5">
                {TRAINING_PROGRAMS.map((prog) => {
                  const active = selectedTraining === prog.id;
                  return (
                    <button
                      key={prog.id}
                      type="button"
                      data-testid={`training-option-${prog.id.toLowerCase()}`}
                      onClick={() => {
                        soundEngine.playUiClick();
                        setSelectedTraining(prog.id);
                      }}
                      className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer space-y-1 ${
                        active
                          ? 'bg-emerald-500/12 border-emerald-500/50'
                          : 'bg-[#060C17] border-white/[0.07] hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-white">
                          {prog.title}
                        </span>
                        <span className="text-[11px] font-mono text-emerald-300 shrink-0">
                          {prog.intensityLabel} · {prog.conditionDeltaLabel}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300">{prog.subtitle}</p>
                      <div className="text-[11px] font-mono text-slate-400">
                        Target: {prog.targetDescription}
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                data-testid="btn-run-weekly-training"
                disabled={alreadyTrainedThisWeek}
                onClick={handleRunTraining}
                className={`w-full min-h-[48px] py-3 px-4 rounded-xl font-display text-lg font-bold tracking-wide transition-colors ${
                  alreadyTrainedThisWeek
                    ? 'bg-slate-800 text-slate-400 cursor-not-allowed'
                    : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                }`}
              >
                {alreadyTrainedThisWeek
                  ? `LATIHAN PEKAN ${currentWeek} SUDAH DILAKSANAKAN`
                  : `JALANKAN SESI LATIHAN PEKAN ${currentWeek}`}
              </button>
            </section>

            <section className="lg:col-span-5 bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-3">
              <h3 className="font-display text-xl font-bold text-white border-b border-white/[0.08] pb-2.5">
                Laporan Lapangan Latihan
              </h3>

              {trainingReport ? (
                <div data-testid="training-report-card" className="space-y-3">
                  <div className="p-3 rounded-xl bg-emerald-500/12 border border-emerald-500/35 text-xs text-emerald-200">
                    <div className="font-bold text-white mb-0.5">
                      {trainingReport.reportTitle}
                    </div>
                    {trainingReport.summary}
                  </div>
                  <div className="divide-y divide-white/[0.06] max-h-[380px] overflow-y-auto pr-1">
                    {trainingReport.improvedPlayers.map((item) => (
                      <div
                        key={item.playerId}
                        className="py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate">
                            {item.playerName}
                          </div>
                          <div className="text-[11px] font-mono text-emerald-400">
                            {item.changeSummary}
                          </div>
                        </div>
                        <div className="font-mono tabular-nums text-right shrink-0 text-[11px] text-slate-300">
                          OVR {item.newOverall} · {item.newCondition}%
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Pilih program latihan di sebelah kiri lalu tekan{' '}
                    <strong>Jalankan Sesi Latihan</strong> untuk melihat daftar pemain yang meningkat stamina, moral, atau atribut tekniknya.
                  </p>
                  <div className="border-t border-white/[0.08] pt-3 space-y-2">
                    <div className="text-xs font-semibold text-amber-300">
                      Pemain yang Paling Membutuhkan Pemulihan
                    </div>
                    {userClub.players
                      .slice()
                      .sort((a, b) => a.condition - b.condition)
                      .slice(0, 5)
                      .map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between text-xs font-mono tabular-nums py-1 border-b border-white/[0.05] last:border-b-0"
                        >
                          <span className="font-sans text-slate-200 truncate">
                            {p.name} ({p.position})
                          </span>
                          <span
                            className={
                              p.condition < 80
                                ? 'text-rose-400 font-bold'
                                : 'text-emerald-400'
                            }
                          >
                            {p.condition}%
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {/* ==================== 4. EUROPEAN TRANSFER LEDGER ==================== */}
        {section === 'LEDGER' && (
          <section className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
              <div>
                <h3 className="font-display text-xl font-bold text-white">
                  Riwayat Bursa Transfer Eropa ({seasonLabel})
                </h3>
                <p className="text-xs text-slate-400">
                  Mencatat seluruh transfer klub Anda maupun pergerakan otomatis klub AI Eropa pada Pekan 5 &amp; Pekan 12
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-emerald-400 font-bold">
                Total Transaksi: {transferLog.length}
              </span>
            </div>

            {transferLog.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <p className="text-sm text-slate-300">
                  Belum ada transaksi transfer yang rampung musim ini.
                </p>
                <p className="text-xs text-slate-400">
                  Ajukan tawaran pemain di tab Pencari Bakat &amp; Beli, atau tunggu aktivitas bursa AI Eropa pada Pekan 5 dan Pekan 12.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {transferLog.map((tr) => {
                  const fromClub = clubs.find((c) => c.id === tr.fromClubId);
                  const toClub = clubs.find((c) => c.id === tr.toClubId);
                  return (
                    <div
                      key={tr.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm font-bold text-white">
                          <span className="truncate">{tr.playerName}</span>
                          <span className="text-xs font-mono text-emerald-400">
                            {tr.position} · OVR {tr.overall}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-slate-300 mt-0.5 flex-wrap">
                          {fromClub && <ClubBadge club={fromClub} size="xs" />}
                          <span>{tr.fromClubName}</span>
                          <span className="text-slate-500">→</span>
                          {toClub && <ClubBadge club={toClub} size="xs" />}
                          <span className="font-semibold text-white">
                            {tr.toClubName}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 font-mono tabular-nums shrink-0">
                        <span className="text-xs text-slate-400">
                          Pkn {tr.week} ·{' '}
                          {tr.initiatedBy === 'NPC_AI'
                            ? 'Bursa AI'
                            : tr.initiatedBy === 'USER_BUY'
                            ? 'Rekrutmen'
                            : 'Penjualan'}
                        </span>
                        <span className="text-sm font-bold text-amber-300">
                          €{tr.feeMillion.toFixed(1)}M
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
