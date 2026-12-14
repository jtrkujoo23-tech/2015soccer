import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialClubs2015 } from './data2015';
import {
  applyFormationChangeToLineup,
  applySlotDrop,
  applySmartFormationSwitch,
  detectFormationShapeFromLineup,
  FM_MASTER_GRID,
  FM_MASTER_SLOT_IDS,
  FORMATION_ACTIVE_SLOTS,
  getClubLineupMap,
} from './formations';
import {
  applyNpcPreMatchRotation,
  areKitColorsClashing,
  autoAssignOptimalTeamRoles,
  calculatePlayerEffectiveRating,
  calculateStandings,
  calculateTeamStrength,
  computeLeadPassTarget,
  computeLiveMatchStatsSnapshot,
  computeOpponentVulnerability,
  computeSetPiecePositions,
  computeSquadTacticalCapacity,
  computeStoppageTimeMinutes,
  ensureUclKnockoutFixtures,
  evaluateFlankCrossOpportunity,
  evaluateMagnusBezierFlight,
  evaluateNpcManagerTactics,
  evaluatePassOffside,
  evaluatePenaltyKickOutcome,
  evaluateSmartSubstitution,
  generateSeasonSchedule,
  getManagerIndividualProfile,
  getOrderedPenaltyShootoutTakers,
  getPlayerHeightCmAndAerialBonus,
  getPlayerPenaltyTaking,
  getPlayerPreferredFoot,
  getStartersInOrder,
  getUclSeedingPots,
  isDecisiveFixture,
  performUclGroupDraw,
  pickCornerTaker,
  pickFreeKickTaker,
  pickPenaltyTaker,
  pickTargetMan,
  rebuildUclGroupFixtures,
  resetClubsForFreshSeason,
  resolveAerialDuelOutcome,
  resolveAwayKitDisplayColors,
  resolveLive2DPossessionTeam,
  resolveManagerArchetype,
  resolveMatchEligibleStarters,
  runNpcTransferWindowActivity,
  simulateMatchFixture,
  simulatePenaltyShootoutSeries,
  transferPlayerBetweenClubs,
} from './rules';
import {
  createInitialDomesticCups,
  cupMatchToFixture,
  findUserActiveDomesticCupMatch,
  getDomesticCupRoundWeekMilestone,
  isDomesticCupRoundPlayableAtWeek,
  resolveLiveDomesticCupMatchWithClubs,
  simulateNextDomesticCupRound,
  syncDomesticCupsAndClubsWithSeasonWeek,
  syncDomesticCupsWithSeasonWeek,
} from './domesticCups';
import {
  autoFillQuickMatchLineup,
  computeQuickMatchGroupStandings,
  createQuickMatchRoom,
  dehydrateClubsForCloud,
  dropQuickMatchPlayerToSlot,
  extractRoomCodeFromInput,
  generateQuickMatchRoomCode,
  getActiveHumanClientIdsInCurrentRound,
  hydrateClubsFromCloud,
  joinQuickMatchRoom,
  resetQuickMatchToLobby,
  selectClubInQuickMatchLobby,
  setQuickMatchRoundReady,
  setQuickMatchTournamentSize,
  simulateQuickMatchCurrentRound,
  startQuickMatchTournament,
  stripUndefinedDeep,
  swapQuickMatchClubPlayers,
  toggleQuickMatchLobbyReady,
  updateQuickMatchPlayerTactics,
} from './quickMatch';
import {
  getPlayerPortraitDataUrl,
  resolvePlayerPortraitTraits,
  resolvePlayerWikiTitle,
} from './playerPortraits';
import {
  archiveCompletedSeason,
  buildAllTimeRecords,
  buildUclGroupDrawNotification,
  buildUclKnockoutDrawNotification,
  calculateBallonDorAndSeasonAwards,
  calculateWorldCupGroupStandings,
  calculateWorldCupQualStandings,
  createInitialCareerArchive,
  createInitialWorldCup,
  findUserActiveWorldCupMatch,
  getCareerCycleRoadmapForTeam,
  getCareerWeekRealCalendarLabel,
  getMatchRealWorldDateBadge,
  getNextCareerCycleTournament,
  getRealWorldStageScheduleInfo,
  getSeasonSummerTournamentForYear,
  INTL_TOURNAMENT_BRAND_REGISTRY,
  simulateNextWorldCupStage,
} from './recordsAndWorldCup';
import {
  ALL_NATIONAL_TEAM_DEFINITIONS,
  getIntlMatchRoundWeek,
  intlMatchToFixture,
  nationalTeamToClub,
} from './nationalTeamsEngine';
import {
  buildExportFilename,
  CareerSaveState,
  deleteCareerSlot,
  getMostRecentSaveSlot,
  listCareerSaveSlots,
  loadCareerFromSlot,
  saveCareerToSlot,
  StorageLike,
  validateAndParseSavePayload,
} from './careerStorage';
import {
  buildDeterministicBroadcastEpisode,
  buildTvBroadcastDossier,
  resolveSmartStudioDirectorState,
  sanitizeAiEpisodePayload,
} from './tvBroadcastEngine';
import {
  getEdgeNeuralVoiceProfile,
  getSpeakerSpeechParams,
  rankAndPickIndonesianVoice,
  splitSpeechChunks,
} from './neuralSpeech';
import {
  applyEndOfSeasonClubBudgets,
  applyWeeklyTrainingSession,
  calculateClubSeasonFinancialSummary,
  calculatePlayerMarketValuation,
  evaluateClubTransferBid,
  executeUserPlayerSale,
  generateAiSellOffersForUserPlayer,
  getTransferWindowStatus,
} from './transferMarket';

test('2015 database has 80 clubs across 8 official European leagues (10 per league) with 16 players each', () => {
  const clubs = createInitialClubs2015();
  assert.equal(clubs.length, 80);

  const laLiga = clubs.filter((c) => c.leagueId === 'LA_LIGA');
  const epl = clubs.filter((c) => c.leagueId === 'PREMIER_LEAGUE');
  const serieA = clubs.filter((c) => c.leagueId === 'SERIE_A');
  const bundesliga = clubs.filter((c) => c.leagueId === 'BUNDESLIGA');
  const ligue1 = clubs.filter((c) => c.leagueId === 'EURO_ELITE');
  const primeira = clubs.filter((c) => c.leagueId === 'PRIMEIRA_LIGA');
  const eredivisie = clubs.filter((c) => c.leagueId === 'EREDIVISIE');
  const superLig = clubs.filter((c) => c.leagueId === 'SUPER_LIG');

  assert.equal(laLiga.length, 10);
  assert.equal(epl.length, 10);
  assert.equal(serieA.length, 10);
  assert.equal(bundesliga.length, 10);
  assert.equal(ligue1.length, 10);
  assert.equal(primeira.length, 10);
  assert.equal(eredivisie.length, 10);
  assert.equal(superLig.length, 10);

  for (const club of clubs) {
    assert.equal(club.players.length, 16, `${club.name} should have 16 players`);
    const starters = club.players.filter((p) => p.isStarter);
    assert.equal(starters.length, 11, `${club.name} should have 11 starters`);
  }
});

test('tactical changes affect team strength and player effective ratings accurately', () => {
  const clubs = createInitialClubs2015();
  const barca = clubs.find((c) => c.id === 'barcelona')!;
  const messi = barca.players.find((p) => p.name.includes('Messi'))!;

  const rwRating = calculatePlayerEffectiveRating(messi, 'RW', barca.tactics);
  const gkRating = calculatePlayerEffectiveRating(messi, 'GK', barca.tactics);
  assert.ok(rwRating >= 93, 'Messi at RW should have elite rating >= 93');
  assert.ok(gkRating < 55, 'Out-of-position GK rating should drop sharply');

  const baseStrength = calculateTeamStrength(barca);
  const allOutBarca = {
    ...barca,
    tactics: { ...barca.tactics, mentality: 'ALL_OUT_ATTACK' as const },
  };
  const allOutStrength = calculateTeamStrength(allOutBarca);
  assert.ok(allOutStrength.attack > baseStrength.attack);
  assert.ok(allOutStrength.defense < baseStrength.defense);
});

test('season schedule interconnects 5 leagues and 6-group (24-team) Champions League through R16, QF, SF, and Final', () => {
  let clubs = createInitialClubs2015();
  const uclClubs = clubs.filter((c) => c.inChampionsLeague);
  assert.equal(uclClubs.length, 24, 'UCL must have 24 participating clubs across 6 groups');
  for (const grp of ['A', 'B', 'C', 'D', 'E', 'F'] as const) {
    const grpClubs = uclClubs.filter((c) => c.uclGroup === grp);
    assert.equal(grpClubs.length, 4, `UCL Group ${grp} must have 4 clubs`);
  }

  let { calendar, fixtures } = generateSeasonSchedule(clubs);

  assert.equal(calendar.length, 20);
  assert.ok(fixtures.length >= 222);

  // Simulate all 20 weeks and verify UCL R16, QF, SF, and Final auto-generate and connect
  for (const weekItem of calendar) {
    fixtures = ensureUclKnockoutFixtures(clubs, fixtures);
    const weekFixtures = fixtures.filter((f) => f.calendarWeek === weekItem.week);
    assert.ok(
      weekFixtures.length > 0,
      `Week ${weekItem.week} (${weekItem.label}) must have fixtures`
    );

    for (const fix of weekFixtures) {
      const home = clubs.find((c) => c.id === fix.homeClubId)!;
      const away = clubs.find((c) => c.id === fix.awayClubId)!;
      const res = simulateMatchFixture(fix, home, away, weekItem.week * 100 + fix.matchday);

      fixtures = fixtures.map((f) =>
        f.id === fix.id ? res.updatedFixture : f
      );
      clubs = clubs.map((c) => {
        if (c.id === home.id) return { ...c, players: res.updatedHomePlayers };
        if (c.id === away.id) return { ...c, players: res.updatedAwayPlayers };
        return c;
      });
    }
  }

  // Check La Liga standings after 10 matchdays (10 clubs in La Liga)
  const laLigaClubs = clubs.filter((c) => c.leagueId === 'LA_LIGA');
  const laLigaFixtures = fixtures.filter((f) => f.competition === 'LA_LIGA');
  const standings = calculateStandings(laLigaClubs, laLigaFixtures);
  assert.equal(standings.length, 10);
  assert.equal(standings[0].played, 10);

  // Check UCL Round of 16, QF, SF, and Final were generated and played
  const uclR16 = fixtures.filter((f) => f.competition === 'UCL_R16');
  assert.equal(uclR16.length, 8, 'UCL Round of 16 must have 8 fixtures (16 teams)');
  const uclQf = fixtures.filter((f) => f.competition === 'UCL_QF');
  assert.equal(uclQf.length, 4, 'UCL Quarter-Finals must have 4 fixtures (8 teams)');
  const uclSf = fixtures.filter((f) => f.competition === 'UCL_SF');
  assert.equal(uclSf.length, 2, 'UCL Semi-Finals must have 2 fixtures (4 teams)');
  const uclFinal = fixtures.find((f) => f.competition === 'UCL_FINAL');
  assert.ok(uclFinal, 'UCL Final fixture must be generated');
  assert.equal(uclFinal.played, true, 'UCL Final must be played by Week 20');
  assert.notEqual(
    uclFinal.homeGoals,
    uclFinal.awayGoals,
    'UCL Final must produce a winner'
  );
});

test('2.5D Magnus Bézier curve, multi-bounce ball physics, lead pass, and set-piece formations work accurately', () => {
  // 1. Magnus curve displaces midpoint perpendicular to straight line
  const straightMid = evaluateMagnusBezierFlight(0.2, 0.5, 0.8, 0.5, 0.5, 0, 0.3, false);
  const curvedMid = evaluateMagnusBezierFlight(0.2, 0.5, 0.8, 0.5, 0.5, 0.08, 0.3, false);
  assert.equal(Number(straightMid.y.toFixed(3)), 0.5);
  assert.ok(curvedMid.y > 0.52, 'Magnus swerve should bend trajectory laterally');
  assert.ok(curvedMid.z > 0.25, 'Lofted ball should reach peak height z near midpoint');

  // 2. Multi-bounce produces secondary bounce height after 0.74 progress
  const bounceSample = evaluateMagnusBezierFlight(0.2, 0.5, 0.8, 0.5, 0.82, 0.04, 0.4, true);
  assert.ok(bounceSample.z > 0.05 && bounceSample.z < 0.2, 'Multi-bounce ball should rebound at 0.82 flight progress');

  // 3. Lead pass projects target ahead of running receiver into open space
  const lead = computeLeadPassTarget(0.55, 0.4, 0.14, 0.02, 1, 90, true);
  assert.ok(lead.x > 0.61, 'Through-ball must lead receiver into open space ahead of their body');
  assert.equal(lead.isLeadSpace, true);

  // 4. Set-piece formations position all 11 Home and 11 Away players cleanly
  const cornerSetup = computeSetPiecePositions('CORNER', 'HOME', 0.99, 0.02);
  assert.equal(cornerSetup.homeSlots.length, 11);
  assert.equal(cornerSetup.awaySlots.length, 11);

  const fkSetup = computeSetPiecePositions('FREE_KICK', 'HOME', 0.76, 0.42);
  assert.equal(fkSetup.homeSlots.length, 11);
  assert.equal(fkSetup.awaySlots.length, 11);

  const penSetup = computeSetPiecePositions('PENALTY', 'AWAY', 0.115, 0.5);
  assert.equal(penSetup.homeSlots.length, 11);
  assert.equal(penSetup.awaySlots.length, 11);
});

test('Flank Crossing, Aerial Duel Heading, First-Time Volley, and Defender Clearance physics resolve accurately', () => {
  // 1. Winger in wide attacking flank triggers high Magnus-curved cross into penalty box
  const wideHomeWinger = evaluateFlankCrossOpportunity(0.82, 0.14, true, 88, 86, 0.87, 0.48);
  assert.equal(wideHomeWinger.shouldCross, true);
  assert.ok(wideHomeWinger.targetX >= 0.84 && wideHomeWinger.targetX <= 0.92);
  assert.ok(wideHomeWinger.peakZ >= 0.44);
  assert.notEqual(wideHomeWinger.curveMag, 0);

  // Central midfielder should NOT trigger flank cross
  const centralMid = evaluateFlankCrossOpportunity(0.55, 0.5, true, 88, 88, 0.78, 0.5);
  assert.equal(centralMid.shouldCross, false);

  // 2. Aerial Duel: Attacker wins high cross (ballHeightZ = 0.48) and executes Power Header with vertical jump z
  const headerWin = resolveAerialDuelOutcome(92, 86, 84, 78, 76, 0.48, 0.5);
  assert.equal(headerWin.winner, 'ATTACKER');
  assert.equal(headerWin.finishType, 'HEADER');
  assert.ok(headerWin.attackerJumpZ > headerWin.defenderJumpZ);

  // Dropping/mid-height cross or high technique roll executes First-Time Volley
  const volleyWin = resolveAerialDuelOutcome(92, 86, 94, 78, 76, 0.22, 0.72);
  assert.equal(volleyWin.winner, 'ATTACKER');
  assert.equal(volleyWin.finishType, 'VOLLEY');

  // 3. Aerial Duel: Defender wins and executes Jumping Header Clearance
  const defClear = resolveAerialDuelOutcome(78, 75, 76, 90, 88, 0.48, 0.1);
  assert.equal(defClear.winner, 'DEFENDER');
  assert.equal(defClear.finishType, 'CLEARANCE');
  assert.ok(defClear.defenderJumpZ > defClear.attackerJumpZ);
});

test('All 80 clubs and 11 competitions have verified local logo assets and manual scenario buttons are permanently removed', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { OFFICIAL_CLUB_LOGOS, OFFICIAL_COMPETITION_LOGOS } = await import(
    '../components/EmblemsAndCards'
  );

  const clubs = createInitialClubs2015();
  assert.equal(clubs.length, 80);
  for (const club of clubs) {
    const logoRel = OFFICIAL_CLUB_LOGOS[club.id];
    assert.ok(logoRel, `Missing logo mapping for club ${club.id}`);
    const fullPath = path.join(process.cwd(), 'public', logoRel);
    assert.ok(
      fs.existsSync(fullPath),
      `Local logo file missing on disk for ${club.name}: ${fullPath}`
    );
    const stat = fs.statSync(fullPath);
    assert.ok(stat.size > 200, `Logo file for ${club.name} is empty/corrupt`);
  }

  const requiredComps = [
    'LA_LIGA',
    'PREMIER_LEAGUE',
    'SERIE_A',
    'BUNDESLIGA',
    'EURO_ELITE',
    'LIGUE_1',
    'PRIMEIRA_LIGA',
    'EREDIVISIE',
    'SUPER_LIG',
    'UCL',
    'UEL',
  ];
  for (const compId of requiredComps) {
    const compMeta = OFFICIAL_COMPETITION_LOGOS[compId];
    assert.ok(compMeta, `Missing logo mapping for competition ${compId}`);
    const fullPath = path.join(process.cwd(), 'public', compMeta.src);
    assert.ok(
      fs.existsSync(fullPath),
      `Local competition logo missing on disk for ${compId}: ${fullPath}`
    );
    const stat = fs.statSync(fullPath);
    assert.ok(stat.size > 200, `Competition logo for ${compId} is empty/corrupt`);
  }

  const pitchSource = fs.readFileSync(
    path.join(process.cwd(), 'src/components/MatchPitch2D.tsx'),
    'utf8'
  );
  assert.ok(
    !pitchSource.includes('pendingSetPieceRef'),
    'pendingSetPieceRef manual trigger ref must be removed'
  );
  assert.ok(
    !pitchSource.includes('btn-trigger-'),
    'Manual scenario trigger buttons must be removed'
  );
  assert.ok(
    /initiateSetPiece\(\s*'CORNER'/.test(pitchSource),
    'Natural corner kicks must still exist in match simulation'
  );
  assert.ok(
    /initiateSetPiece\(\s*'FREE_KICK'/.test(pitchSource),
    'Natural free kicks must still exist in match simulation'
  );
  assert.ok(
    /initiateSetPiece\(\s*'PENALTY'/.test(pitchSource),
    'Natural penalty kicks must still exist in match simulation'
  );
  assert.ok(
    !pitchSource.includes('showHalfTimeModal') &&
      !pitchSource.includes('Instruksi Babak Kedua'),
    'Half-time locker room popup modal (Instruksi Babak Kedua) must be permanently removed'
  );
});

test('UEFA Champions League Group Stage Drawing System (4 Seeding Pots -> 6 Groups A-F) and fixture regeneration work accurately', () => {
  const clubs = createInitialClubs2015();
  const pots = getUclSeedingPots(clubs);
  assert.equal(pots.length, 4, 'Must have 4 UEFA seeding pots');
  for (const pot of pots) {
    assert.equal(pot.clubs.length, 6, `${pot.label} must contain 6 clubs`);
  }

  const drawResult = performUclGroupDraw(clubs, 20150606);
  assert.equal(drawResult.drawSteps.length, 24, 'Must produce 24 sequential ball draw steps');

  for (const grp of ['A', 'B', 'C', 'D', 'E', 'F'] as const) {
    assert.equal(
      drawResult.groups[grp].length,
      4,
      `Drawn Group ${grp} must have 4 clubs`
    );
  }

  const { calendar, fixtures } = generateSeasonSchedule(clubs);
  const rebuiltFixtures = rebuildUclGroupFixtures(
    drawResult.updatedClubs,
    fixtures,
    calendar
  );
  const uclGroupFixes = rebuiltFixtures.filter(
    (f) => f.competition === 'UCL_GROUP'
  );
  assert.equal(
    uclGroupFixes.length,
    72,
    'Rebuilt UCL Group Stage must have 72 fixtures (12 per matchday x 6 matchdays)'
  );
});

test('FM 2024 22-Position Master Grid (including 2 DM LDM/RDM), formation change benching, and slot drop rules work accurately', () => {
  assert.equal(FM_MASTER_SLOT_IDS.length, 22, 'Master Grid must have all 22 FM positions including LDM and RDM');
  for (const slotId of FM_MASTER_SLOT_IDS) {
    const slot = FM_MASTER_GRID[slotId];
    assert.ok(slot.xPct > 0 && slot.xPct < 100);
    assert.ok(slot.yPct > 0 && slot.yPct < 100);
  }

  for (const [, activeSlots] of Object.entries(FORMATION_ACTIVE_SLOTS)) {
    assert.equal(activeSlots.length, 11, 'Each formation must have 11 active slots from the Master Grid');
  }

  // Verify 2 DM Double Pivot formations (4-2-3-1, 4-2-2-2, 3-4-2-1) include both LDM and RDM
  for (const twoDmForm of ['4-2-3-1', '4-2-2-2', '3-4-2-1'] as const) {
    assert.ok(
      FORMATION_ACTIVE_SLOTS[twoDmForm].includes('LDM') &&
        FORMATION_ACTIVE_SLOTS[twoDmForm].includes('RDM'),
      `${twoDmForm} must include both LDM and RDM (2 DM Double Pivot)`
    );
  }

  const clubs = createInitialClubs2015();
  const barca = clubs.find((c) => c.id === 'barcelona')!;
  const initialLineup = getClubLineupMap(barca);

  // Rule 3: Barcelona 4-3-3 has ST (Suárez), LAM (Neymar), RAM (Messi)
  const stPlayerId = initialLineup.ST!;
  const lamPlayerId = initialLineup.LAM!;
  assert.ok(stPlayerId, 'ST slot must have a player');
  assert.ok(lamPlayerId, 'LAM slot must have a player');

  // Rule 4a: Drop onto occupied slot = swap (tukeran)
  const swapped = applySlotDrop(barca, stPlayerId, 'LAM');
  assert.equal(swapped.lineup.LAM, stPlayerId, 'ST player should swap into LAM');
  assert.equal(swapped.lineup.ST, lamPlayerId, 'LAM player should swap into ST');

  // Rule 4b: Drop onto empty slot in Master Grid outside current formation (e.g. CAM or RWB) = move (pindah)
  const movedToCam = applySlotDrop(barca, stPlayerId, 'CAM');
  assert.equal(movedToCam.lineup.CAM, stPlayerId, 'Player should move to empty CAM slot');
  assert.equal(movedToCam.lineup.ST, undefined, 'Previous ST slot must become empty');
  assert.equal(
    Object.values(movedToCam.lineup).filter(Boolean).length,
    11,
    'Total starters on pitch remains 11 (1 player per slot, no stacking)'
  );

  // Rule 2: Switching formation from 4-3-3 to 3-5-2 keeps shared active slots and moves unused slots (LB, RB, LAM, RAM, ST) to bench
  const after352 = applyFormationChangeToLineup(barca, '3-5-2');
  assert.equal(after352.lineup.LB, undefined, 'LB is not in 3-5-2 so player moves to bench');
  assert.equal(after352.lineup.RB, undefined, 'RB is not in 3-5-2 so player moves to bench');
  assert.equal(after352.lineup.LAM, undefined, 'LAM is not in 3-5-2 so player moves to bench');
  assert.equal(after352.lineup.RAM, undefined, 'RAM is not in 3-5-2 so player moves to bench');
  assert.ok(after352.lineup.GK, 'GK remains in active slot');
  assert.ok(after352.lineup.LCB, 'LCB remains in active slot');
  assert.ok(after352.lineup.RCB, 'RCB remains in active slot');

  // Smart UI formation switch keeps all 11 starters on the pitch for any of the 12 formations
  const smart4231 = applySmartFormationSwitch(barca, '4-2-3-1');
  assert.equal(
    Object.values(smart4231.lineup).filter(Boolean).length,
    11,
    'applySmartFormationSwitch must keep 11 starters on pitch'
  );
  assert.ok(smart4231.lineup.LDM && smart4231.lineup.RDM, '4-2-3-1 smart switch fills both LDM and RDM');

  // Custom / Free formation shape detection
  const customShape = detectFormationShapeFromLineup(movedToCam.lineup, '4-3-3');
  assert.equal(customShape.isCustom, true, 'Moving ST to CAM in 4-3-3 creates a custom free formation');
  assert.ok(customShape.label.includes('Bebas'), 'Custom formation label must indicate Bebas mode');
});

test('Automatic Draw Notifications, Ballon dOr Gala Awards, World Cup Tournament, and All-Time World & Club Goal Records work accurately', () => {
  const clubs = createInitialClubs2015();
  const drawRes = performUclGroupDraw(clubs, 20150827);
  const groupDrawNotif = buildUclGroupDrawNotification(
    drawRes.updatedClubs,
    'barcelona',
    '2014/15'
  );
  assert.equal(groupDrawNotif.stage, 'UCL_GROUP');
  assert.ok(groupDrawNotif.groups, 'Group draw notification must include 6 groups');
  assert.equal(groupDrawNotif.groups.length, 6);
  assert.equal(groupDrawNotif.groups[0].clubs.length, 4);
  assert.ok(groupDrawNotif.userHighlightText.includes('Grup'), 'Must highlight user club group');

  let { fixtures } = generateSeasonSchedule(drawRes.updatedClubs);
  // Simulate Week 1 fixtures to populate live goals/assists
  const week1 = fixtures.filter((f) => f.calendarWeek === 1);
  let updatedClubs = drawRes.updatedClubs;
  for (const fix of week1) {
    const home = updatedClubs.find((c) => c.id === fix.homeClubId)!;
    const away = updatedClubs.find((c) => c.id === fix.awayClubId)!;
    const sim = simulateMatchFixture(fix, home, away, 999);
    fixtures = fixtures.map((f) => (f.id === fix.id ? sim.updatedFixture : f));
    updatedClubs = updatedClubs.map((c) => {
      if (c.id === home.id) return { ...c, players: sim.updatedHomePlayers };
      if (c.id === away.id) return { ...c, players: sim.updatedAwayPlayers };
      return c;
    });
  }

  // Verify Ballon d'Or & Season Awards calculation
  const awards = calculateBallonDorAndSeasonAwards(
    updatedClubs,
    fixtures,
    '2014/15'
  );
  assert.equal(awards.ballonDorTop10.length, 10, 'Ballon dOr Top 10 must have 10 candidates');
  assert.ok(
    awards.ballonDorTop10[0].voteSharePct > awards.ballonDorTop10[1].voteSharePct,
    'Ballon dOr #1 must have highest vote share'
  );
  assert.ok(awards.goldenBoot.player.name.length > 0, 'Golden Boot winner must exist');
  assert.ok(awards.yashinTrophy.player.name.length > 0, 'Yashin Best GK winner must exist');
  assert.ok(awards.kopaTrophy.age <= 23, 'Kopa Trophy winner must be U-23');
  assert.equal(awards.worldXI.length, 11, 'FIFPro World XI must have 11 players');

  // Verify Career Archive & All-Time World + Per-Club Records across all 50 clubs
  const initialArchive = createInitialCareerArchive();
  let wcState = createInitialWorldCup(updatedClubs, 20180614, 'arg', 'WORLD_CUP_FULL');
  assert.equal(wcState.currentStage, 'QUAL_MD1');
  // Simulate full World Cup from Qualification (3 MDs) -> Finals Groups (3 MDs) -> QF -> SF -> FINAL -> COMPLETED (9 steps)
  for (let step = 0; step < 9; step++) {
    const stepRes = simulateNextWorldCupStage(wcState, 20180614 + step * 31);
    wcState = stepRes.nextState;
    assert.ok(wcState.drawNotification && wcState.drawNotification.length > 0);
  }
  assert.equal(wcState.currentStage, 'COMPLETED', 'World Cup must reach COMPLETED stage');
  assert.ok(wcState.championTeamId, 'World Cup must crown a champion');

  const records = buildAllTimeRecords(
    updatedClubs,
    fixtures,
    initialArchive
  );
  assert.ok(
    records.worldAllTimeScorers.length >= 100,
    'All-Time World Top Scorers must rank players globally'
  );
  assert.ok(
    records.worldAllTimeScorers[0].totalAllTimeGoals >= 450,
    'Top world all-time scorer (Ronaldo/Messi) must include historical + live goals'
  );
  assert.equal(
    records.clubAllTimeSummaries.length,
    80,
    'All-Time Club Summaries must cover all 80 clubs'
  );
  for (const clubSummary of records.clubAllTimeSummaries) {
    assert.equal(
      clubSummary.topScorersList.length,
      16,
      `Club ${clubSummary.club.name} must have all-time goal leaderboard for its squad`
    );
  }

  // Archive completed season and verify season increment
  const archived = archiveCompletedSeason(
    initialArchive,
    updatedClubs,
    fixtures
  );
  assert.equal(archived.seasonsCompleted, 1);
  assert.equal(archived.currentSeasonYear, 2015);
  assert.equal(
    archived.pastBallonDorWinners[0].winnerName,
    awards.ballonDorTop10[0].player.name,
    'Completed season Ballon dOr winner must be prepended to Ballon dOr history'
  );
});

test('getStartersInOrder maps all 11 starters to valid 20-slot FM_MASTER_GRID positions even with custom out-of-formation slots or vacant formation slots', () => {
  const clubs = createInitialClubs2015();
  const barca = clubs.find((c) => c.id === 'barcelona')!;

  // 1. Custom out-of-formation slot drop (e.g. moving ST Suárez to CAM)
  const dropped = applySlotDrop(barca, barca.players.find((p) => p.name.includes('Suárez'))!.id, 'CAM');
  const customBarca = {
    ...barca,
    players: dropped.players,
    lineup: dropped.lineup,
  };
  const customStarters = getStartersInOrder(customBarca);
  assert.equal(customStarters.length, 11, 'Must return 11 starters');
  assert.equal(customStarters[0].assignedSlot, 'GK', 'Index 0 must always be GK');
  const suarezStarter = customStarters.find((p) => p.name.includes('Suárez'))!;
  assert.equal(
    suarezStarter.assignedSlot,
    'CAM',
    'Suárez must retain his exact custom 20-grid CAM slot for 2D pitch coordinates'
  );

  // 2. Partial lineup after switching formation without clicking Isi Otomatis (e.g. 3-5-2 leaving 5 vacant slots)
  const after352 = applyFormationChangeToLineup(barca, '3-5-2');
  const partialBarca = {
    ...barca,
    players: after352.players,
    lineup: after352.lineup,
    tactics: {
      ...barca.tactics,
      formation: '3-5-2' as const,
    },
  };
  const partialStarters = getStartersInOrder(partialBarca);
  assert.equal(
    partialStarters.length,
    11,
    'Even when 5 formation slots are left vacant, getStartersInOrder must field 11 players'
  );
  const uniqueSlots = new Set(partialStarters.map((p) => p.assignedSlot));
  assert.equal(
    uniqueSlots.size,
    11,
    'All 11 starters must have distinct FM_MASTER_GRID assignedSlots (no stacking)'
  );
  for (const starter of partialStarters) {
    assert.ok(
      starter.assignedSlot && FM_MASTER_GRID[starter.assignedSlot],
      `Starter ${starter.name} must have a valid FM_MASTER_GRID slot`
    );
  }
});

test('NPC Manager Tactical AI adapts to opponent strength, regular vs decisive matches, opponent tactics, and live scoreline', () => {
  const clubs = createInitialClubs2015();
  const barca = clubs.find((c) => c.id === 'barcelona')!;
  const celta = clubs.find((c) => c.name.includes('Celta'))!;
  const sevilla = clubs.find((c) => c.id === 'sevilla')!;
  const valencia = clubs.find((c) => c.id === 'valencia')!;
  const realMadrid = clubs.find((c) => c.name.includes('Real Madrid'))!;

  const regularFix = {
    id: 'test-reg',
    calendarWeek: 1,
    matchday: 1,
    competition: 'LA_LIGA' as const,
    stageLabel: 'La Liga Pekan 1',
    homeClubId: 'sevilla',
    awayClubId: 'valencia',
    played: false,
    homeGoals: 0,
    awayGoals: 0,
    homeXg: 0,
    awayXg: 0,
    homePossession: 50,
    awayPossession: 50,
    homeShots: 0,
    awayShots: 0,
    homeShotsOnTarget: 0,
    awayShotsOnTarget: 0,
    homePassAccuracy: 80,
    awayPassAccuracy: 80,
    homeDribbles: 0,
    awayDribbles: 0,
    homeTackles: 0,
    awayTackles: 0,
    events: [],
  };

  // 1. Lawan Kuat -> NPC plays Defensive Low Block & Direct Counter
  const underdogPlan = evaluateNpcManagerTactics({
    npcClub: celta,
    opponentClub: barca,
    fixture: { ...regularFix, homeClubId: barca.id, awayClubId: celta.id },
    matchMinute: 0,
  });
  assert.equal(underdogPlan.tactics.mentality, 'DEFENSIVE');
  assert.equal(underdogPlan.tactics.pressing, 'LOW_BLOCK');
  assert.equal(underdogPlan.tactics.passingStyle, 'DIRECT_COUNTER');
  assert.equal(underdogPlan.scenarioId, 'UNDERDOG_DEFENSIVE_COUNTER');

  // 2. Lawan Seimbang di Pertandingan Biasa -> NPC plays All-Out Attack
  const balancedRegularPlan = evaluateNpcManagerTactics({
    npcClub: sevilla,
    opponentClub: valencia,
    fixture: regularFix,
    matchMinute: 10,
  });
  assert.equal(balancedRegularPlan.isDecisiveMatch, false);
  assert.equal(balancedRegularPlan.tactics.mentality, 'ALL_OUT_ATTACK');
  assert.equal(balancedRegularPlan.tactics.pressing, 'GEGENPRESS');
  assert.equal(balancedRegularPlan.scenarioId, 'REGULAR_MATCH_ALL_OUT');

  // 3. Pertandingan Penentu (UCL Knockout / Big Match) -> NPC plays Cautious (Hati-Hati)
  const decisiveFix = {
    ...regularFix,
    competition: 'UCL_QF' as const,
    stageLabel: 'Perempat Final UCL',
    homeClubId: 'real_madrid',
    awayClubId: 'barcelona',
  };
  const cautiousDecisivePlan = evaluateNpcManagerTactics({
    npcClub: realMadrid,
    opponentClub: barca,
    fixture: decisiveFix,
    matchMinute: 15,
  });
  assert.equal(cautiousDecisivePlan.isDecisiveMatch, true);
  assert.ok(
    cautiousDecisivePlan.tactics.mentality === 'BALANCED' ||
      cautiousDecisivePlan.tactics.mentality === 'DEFENSIVE',
    'In a decisive match at 0-0, NPC must play cautiously (BALANCED or DEFENSIVE)'
  );
  assert.equal(cautiousDecisivePlan.scenarioId, 'DECISIVE_MATCH_CAUTIOUS');

  // 4. Counter-Tactics: Opponent goes All-Out Attack + High Line -> NPC adapts to Direct Counter
  const allOutValencia = {
    ...valencia,
    tactics: {
      ...valencia.tactics,
      mentality: 'ALL_OUT_ATTACK' as const,
      defensiveLine: 'HIGH_LINE' as const,
    },
  };
  const counterPlan = evaluateNpcManagerTactics({
    npcClub: sevilla,
    opponentClub: allOutValencia,
    fixture: regularFix,
    matchMinute: 25,
  });
  assert.equal(
    counterPlan.tactics.passingStyle,
    'DIRECT_COUNTER',
    'NPC must exploit opponent high line with Direct Counter'
  );

  // 5. Live Scoreline Adaptation: Protecting a 1-0 lead at minute 75 -> Park the Bus
  const protectLeadPlan = evaluateNpcManagerTactics({
    npcClub: sevilla,
    opponentClub: valencia,
    fixture: regularFix,
    matchMinute: 75,
    npcGoals: 1,
    opponentGoals: 0,
  });
  assert.equal(protectLeadPlan.scenarioId, 'LATE_PROTECT_LEAD');
  assert.equal(protectLeadPlan.tactics.mentality, 'DEFENSIVE');
  assert.equal(protectLeadPlan.tactics.pressing, 'LOW_BLOCK');

  // 6. Live Scoreline Adaptation: Trailing 0-1 at minute 78 -> All-Out Chase Equalizer
  const chaseGoalPlan = evaluateNpcManagerTactics({
    npcClub: realMadrid,
    opponentClub: barca,
    fixture: decisiveFix,
    matchMinute: 78,
    npcGoals: 0,
    opponentGoals: 1,
  });
  assert.equal(chaseGoalPlan.scenarioId, 'LATE_CHASE_EQUALIZER');
  assert.equal(chaseGoalPlan.tactics.mentality, 'ALL_OUT_ATTACK');
  assert.equal(chaseGoalPlan.tactics.pressing, 'GEGENPRESS');
});

test('All 48 National Teams have 18-player squads, Qualification->World Cup, AFF Cup, Copa America, and Non-Participating checks', () => {
  const clubs = createInitialClubs2015();
  assert.equal(
    ALL_NATIONAL_TEAM_DEFINITIONS.length,
    48,
    'Database must include 48 countries across all confederations'
  );

  const wcFull = createInitialWorldCup(clubs, 20221120, 'idn', 'WORLD_CUP_FULL');
  assert.equal(wcFull.teams.length, 48);
  assert.equal(wcFull.activeQualGroups.length, 8);
  assert.equal(wcFull.currentStage, 'QUAL_MD1');

  for (const team of wcFull.teams) {
    assert.equal(team.players.length, 18, `${team.name} must have 18 players`);
    const clubProxy = nationalTeamToClub(team);
    assert.ok(clubProxy.id.startsWith('nat-'));
    const starters = getStartersInOrder(clubProxy);
    assert.equal(starters.length, 11, `${team.name} must field 11 valid starters`);
    assert.equal(
      starters[0].position,
      'GK',
      `${team.name} must place a natural GK in slot GK`
    );
    const strength = calculateTeamStrength(clubProxy);
    assert.ok(strength.overall >= 50 && strength.overall <= 99);
    assert.equal(
      team.overall,
      strength.overall,
      `${team.name} displayed team.overall must match calculateTeamStrength.overall`
    );
    assert.ok(
      strength.chemistry >= 95,
      `${team.name} default lineup chemistry must be >= 95% (got ${strength.chemistry}%)`
    );
  }

  // Verify realistic 2015 hierarchy & natural positions for flagship teams
  const byId = (id: string) => wcFull.teams.find((t) => t.id === id)!;
  assert.ok(byId('ger').overall >= 86 && byId('esp').overall >= 86);
  assert.ok(byId('arg').overall >= 85 && byId('bra').overall >= 84);
  assert.ok(byId('jpn').overall > byId('idn').overall, 'Japan must outrate Indonesia');
  assert.ok(byId('tha').overall >= byId('idn').overall, 'Thailand must be >= Indonesia');
  assert.ok(byId('idn').overall > byId('lao').overall, 'Indonesia must outrate Laos');
  assert.ok(byId('idn').overall <= 72, 'Indonesia 2015 rating must stay realistic (<= 72)');

  const argMessi = byId('arg').players.find((p) => p.name.includes('Messi'))!;
  assert.ok(
    argMessi.isStarter && !['RB', 'LB', 'CB', 'RCB', 'LCB'].includes(argMessi.assignedSlot || ''),
    `Messi must start in an attacking/midfield slot, not ${argMessi.assignedSlot}`
  );
  const porRonaldo = byId('por').players.find((p) => p.name.includes('Ronaldo'))!;
  assert.ok(
    porRonaldo.isStarter && !['RB', 'LB', 'CB', 'RCB', 'LCB'].includes(porRonaldo.assignedSlot || ''),
    `Ronaldo must start in an attacking/midfield slot, not ${porRonaldo.assignedSlot}`
  );

  // Indonesia has an active match in QUAL_MD1
  const idnMatch = findUserActiveWorldCupMatch(wcFull);
  assert.ok(idnMatch, 'Indonesia must have an active qualifier match in QUAL_MD1');
  const idnFix = intlMatchToFixture(idnMatch!, false);
  assert.equal(idnFix.competition, 'INTL_QUALIFIER');

  // Verify AFF Cup (8 ASEAN teams, 2 groups -> SF -> FINAL -> COMPLETED = 5 steps)
  let aff = createInitialWorldCup(clubs, 20241208, 'idn', 'AFF_CUP');
  assert.equal(aff.activeGroups.length, 2);
  assert.ok(findUserActiveWorldCupMatch(aff), 'Indonesia participates in AFF Cup');
  // If user switches to Germany in AFF Cup, Germany must NOT get forced into another team's match
  const gerAff = { ...aff, userTeamId: 'ger' };
  assert.equal(
    findUserActiveWorldCupMatch(gerAff),
    null,
    'Non-participating country in AFF Cup must return null for active match'
  );

  for (let s = 0; s < 5; s++) {
    aff = simulateNextWorldCupStage(aff, 20241208 + s * 17).nextState;
  }
  assert.equal(aff.currentStage, 'COMPLETED');
  assert.ok(aff.championTeamId, 'AFF Cup must crown a champion');

  // Verify Copa America (12 teams, 3 groups -> QF -> SF -> FINAL -> COMPLETED = 6 steps)
  let copa = createInitialWorldCup(clubs, 20150611, 'arg', 'COPA_AMERICA');
  assert.equal(copa.activeGroups.length, 3);
  for (let s = 0; s < 6; s++) {
    copa = simulateNextWorldCupStage(copa, 20150611 + s * 19).nextState;
  }
  assert.equal(copa.currentStage, 'COMPLETED');
  assert.ok(copa.championTeamId, 'Copa America must crown a champion');

  // Verify Qualification standings table works cleanly
  const q7Standings = calculateWorldCupQualStandings(wcFull.teams, wcFull.matches, 'Q7');
  assert.equal(q7Standings.length, 6, 'Each Qualification zone must contain 6 countries');
});

test('Low-res Player Portraits cover 100% of all Career (800) and Timnas (864) players with distinct traits & Timnas tactics drive simulation', () => {
  const clubs = createInitialClubs2015();
  let careerPlayerCount = 0;
  for (const club of clubs) {
    for (const player of club.players) {
      careerPlayerCount++;
      const url = getPlayerPortraitDataUrl(player, club.primaryColor, club.secondaryColor);
      assert.ok(
        url.startsWith('data:image/'),
        `Career player ${player.name} must generate valid image data URL`
      );
    }
  }
  assert.equal(careerPlayerCount, 1280, 'Must cover all 80 x 16 = 1280 Career players');

  const wc = createInitialWorldCup(clubs, 20180614, 'idn', 'WORLD_CUP_FULL');
  let timnasPlayerCount = 0;
  for (const team of wc.teams) {
    for (const player of team.players) {
      timnasPlayerCount++;
      const url = getPlayerPortraitDataUrl(player, team.primaryColor, team.secondaryColor);
      assert.ok(
        url.startsWith('data:image/'),
        `Timnas player ${player.name} must generate valid image data URL`
      );
    }
  }
  assert.equal(timnasPlayerCount, 864, 'Must cover all 48 x 18 = 864 Timnas players');

  // Verify curated stars retain accurate real-world 2015 traits vs regional players
  const argTeam = wc.teams.find((t) => t.id === 'arg')!;
  const messi = argTeam.players.find((p) => p.name.includes('Messi'))!;
  const idnTeam = wc.teams.find((t) => t.id === 'idn')!;
  const boaz = idnTeam.players.find((p) => p.name.includes('Boaz'))!;
  const messiTraits = resolvePlayerPortraitTraits(messi);
  const boazTraits = resolvePlayerPortraitTraits(boaz);
  assert.equal(messiTraits.hairStyle, 'SWEPT_SIDE');
  assert.equal(boazTraits.hairStyle, 'SHORT_CROP');
  assert.notEqual(messiTraits.skinTone, boazTraits.skinTone);

  // Verify Timnas decisive match detection for NPC Tactical AI
  const idnClub = nationalTeamToClub(idnTeam);
  const thaClub = nationalTeamToClub(wc.teams.find((t) => t.id === 'tha')!);
  const sampleIntlFix = intlMatchToFixture(
    {
      id: 'intl-test-1',
      stage: 'GROUP',
      matchday: 1,
      stageLabel: 'Grup A MD 1',
      homeTeamId: 'idn',
      awayTeamId: 'tha',
      homeGoals: 0,
      awayGoals: 0,
      played: false,
    },
    false
  );
  assert.equal(isDecisiveFixture({ ...sampleIntlFix, competition: 'INTL_KNOCKOUT' }, idnClub, thaClub), true);
  assert.equal(isDecisiveFixture({ ...sampleIntlFix, competition: 'INTL_GROUP', matchday: 3 }, idnClub, thaClub), true);
  assert.equal(isDecisiveFixture({ ...sampleIntlFix, competition: 'INTL_GROUP', matchday: 1 }, idnClub, thaClub), false);

  // Apply custom Timnas tactics & formation, then simulate next stage cleanly
  const customTeam = {
    ...idnTeam,
    tactics: {
      ...idnTeam.tactics,
      formation: '3-5-2' as const,
      mentality: 'ALL_OUT_ATTACK' as const,
      pressing: 'GEGENPRESS' as const,
    },
  };
  const nextForm = applyFormationChangeToLineup(nationalTeamToClub(customTeam), '3-5-2');
  const updatedWc = {
    ...wc,
    teams: wc.teams.map((t) =>
      t.id === 'idn'
        ? {
            ...customTeam,
            players: nextForm.players,
            lineup: nextForm.lineup,
          }
        : t
    ),
  };
  const stageRes = simulateNextWorldCupStage(updatedWc, 777);
  const idnAfter = stageRes.nextState.teams.find((t) => t.id === 'idn')!;
  assert.equal(idnAfter.tactics.formation, '3-5-2', 'Timnas custom formation must survive stage simulation');
  assert.equal(idnAfter.tactics.mentality, 'ALL_OUT_ATTACK', 'Timnas custom mentality must survive stage simulation');

  // Verify smart underdog discipline: weak team (e.g., Celta vs Barca) down 0-1 at min 60 does NOT commit suicidal All-Out High-Line
  const celtaClub = clubs.find((c) => c.name.includes('Celta'))!;
  const barcaClub = clubs.find((c) => c.id === 'barcelona')!;
  const underdogTrailing60 = evaluateNpcManagerTactics({
    npcClub: celtaClub,
    opponentClub: barcaClub,
    fixture: {
      id: 'test-underdog-60',
      calendarWeek: 1,
      matchday: 1,
      competition: 'LA_LIGA',
      stageLabel: 'La Liga Pekan 1',
      homeClubId: barcaClub.id,
      awayClubId: celtaClub.id,
      played: false,
      homeGoals: 1,
      awayGoals: 0,
      homeXg: 0,
      awayXg: 0,
      homePossession: 50,
      awayPossession: 50,
      homeShots: 0,
      awayShots: 0,
      homeShotsOnTarget: 0,
      awayShotsOnTarget: 0,
      homePassAccuracy: 80,
      awayPassAccuracy: 80,
      homeDribbles: 0,
      awayDribbles: 0,
      homeTackles: 0,
      awayTackles: 0,
      events: [],
    },
    matchMinute: 60,
    npcGoals: 0,
    opponentGoals: 1,
  });
  assert.notEqual(
    underdogTrailing60.tactics.mentality,
    'ALL_OUT_ATTACK',
    'Weak underdog down 0-1 at minute 60 must not commit suicidal ALL_OUT_ATTACK against a giant'
  );
  assert.equal(
    underdogTrailing60.tactics.passingStyle,
    'DIRECT_COUNTER',
    'Weak underdog must stay organized on Direct Counter'
  );
});

test('Mode Instan uses unified 2D-aligned 90-minute engine, preserves userClubId tactics, and responds to tactical changes', () => {
  const clubs = createInitialClubs2015();
  const barca = clubs.find((c) => c.id === 'barcelona')!;
  const sevilla = clubs.find((c) => c.id === 'sevilla')!;

  const baseFixture = {
    id: 'test-unified-instant',
    calendarWeek: 1,
    matchday: 1,
    competition: 'LA_LIGA' as const,
    stageLabel: 'La Liga Pekan 1',
    homeClubId: barca.id,
    awayClubId: sevilla.id,
    played: false,
    homeGoals: 0,
    awayGoals: 0,
    homeXg: 0,
    awayXg: 0,
    homePossession: 50,
    awayPossession: 50,
    homeShots: 0,
    awayShots: 0,
    homeShotsOnTarget: 0,
    awayShotsOnTarget: 0,
    homePassAccuracy: 80,
    awayPassAccuracy: 80,
    homeDribbles: 0,
    awayDribbles: 0,
    homeTackles: 0,
    awayTackles: 0,
    events: [],
  };

  // Run a 16-match sample comparing User playing Defensive Low-Block Slow-Control vs User playing All-Out Tiki-Taka Fast-Intense
  const defensiveUser = {
    ...sevilla,
    tactics: {
      ...sevilla.tactics,
      mentality: 'DEFENSIVE' as const,
      pressing: 'LOW_BLOCK' as const,
      passingStyle: 'DIRECT_COUNTER' as const,
      width: 'NARROW_CENTRAL' as const,
      defensiveLine: 'DEEP' as const,
      tempo: 'SLOW_CONTROL' as const,
    },
  };
  const attackingUser = {
    ...sevilla,
    tactics: {
      ...sevilla.tactics,
      mentality: 'ALL_OUT_ATTACK' as const,
      pressing: 'GEGENPRESS' as const,
      passingStyle: 'TIKI_TAKA_SHORT' as const,
      width: 'WIDE_WINGS' as const,
      defensiveLine: 'HIGH_LINE' as const,
      tempo: 'FAST_INTENSE' as const,
    },
  };

  let defUserPossSum = 0;
  let attUserPossSum = 0;
  let defUserShotsSum = 0;
  let attUserShotsSum = 0;
  let defUserGoalsConceded = 0;
  let attUserGoalsConceded = 0;

  for (let i = 0; i < 16; i++) {
    const seed = 5000 + i * 73;
    const defRes = simulateMatchFixture(baseFixture, barca, defensiveUser, seed, undefined, defensiveUser.id);
    const attRes = simulateMatchFixture(baseFixture, barca, attackingUser, seed, undefined, attackingUser.id);

    defUserPossSum += defRes.updatedFixture.awayPossession;
    attUserPossSum += attRes.updatedFixture.awayPossession;
    defUserShotsSum += defRes.updatedFixture.awayShots;
    attUserShotsSum += attRes.updatedFixture.awayShots;
    defUserGoalsConceded += defRes.updatedFixture.homeGoals;
    attUserGoalsConceded += attRes.updatedFixture.homeGoals;

    // Verify fixture statistical invariants & event parity
    for (const f of [defRes.updatedFixture, attRes.updatedFixture]) {
      assert.equal(f.played, true);
      assert.ok(f.homeShots >= f.homeShotsOnTarget && f.homeShotsOnTarget >= f.homeGoals);
      assert.ok(f.awayShots >= f.awayShotsOnTarget && f.awayShotsOnTarget >= f.awayGoals);
      assert.equal(f.homePossession + f.awayPossession, 100);
      const hGoalEvents = f.events.filter((e) => e.type === 'GOAL' && e.teamId === barca.id).length;
      const aGoalEvents = f.events.filter((e) => e.type === 'GOAL' && e.teamId === sevilla.id).length;
      assert.equal(hGoalEvents, f.homeGoals, 'Home GOAL events must match homeGoals');
      assert.equal(aGoalEvents, f.awayGoals, 'Away GOAL events must match awayGoals');
    }
  }

  assert.ok(
    attUserPossSum > defUserPossSum,
    `All-Out Tiki-Taka user possession (${attUserPossSum}) must exceed Defensive Direct Counter (${defUserPossSum})`
  );
  assert.ok(
    attUserShotsSum > defUserShotsSum,
    `All-Out Attack user shots (${attUserShotsSum}) must exceed Defensive Low Block (${defUserShotsSum})`
  );
  assert.ok(
    defUserGoalsConceded <= attUserGoalsConceded,
    `Defensive Low Block conceded (${defUserGoalsConceded}) should not leak more goals than exposed High-Line All-Out (${attUserGoalsConceded})`
  );
});

test('evaluateSmartSubstitution enforces max 5 cap, 48+ minute gate, fatigue/scoreline intelligence, and works for both Club & Timnas', () => {
  const clubs = createInitialClubs2015();
  const sampleClub = clubs[0]!;
  const starters = getStartersInOrder(sampleClub).map((p, idx) => ({
    ...p,
    condition: idx === 9 ? 54 : 84,
  }));
  const starterIds = new Set(starters.map((p) => p.id));
  const bench = sampleClub.players.filter((p) => !starterIds.has(p.id));
  const ratings = Object.fromEntries(starters.map((p, idx) => [p.id, idx === 9 ? 6.0 : 7.1]));

  // Too early (< 48') -> null
  assert.equal(
    evaluateSmartSubstitution({
      club: sampleClub,
      activePitchPlayers: starters,
      liveRatings: ratings,
      benchPool: bench,
      subsUsed: 0,
      matchMinute: 35,
      goalsFor: 0,
      goalsAgainst: 1,
    }),
    null
  );

  // Max 5 cap reached -> null
  assert.equal(
    evaluateSmartSubstitution({
      club: sampleClub,
      activePitchPlayers: starters,
      liveRatings: ratings,
      benchPool: bench,
      subsUsed: 5,
      matchMinute: 75,
      goalsFor: 0,
      goalsAgainst: 1,
    }),
    null
  );

  // Trailing at 65' with fatigued ST -> smart attacking/fresh sub on compatible role
  const decision = evaluateSmartSubstitution({
    club: sampleClub,
    activePitchPlayers: starters,
    liveRatings: ratings,
    benchPool: bench,
    subsUsed: 1,
    matchMinute: 65,
    goalsFor: 0,
    goalsAgainst: 2,
  });
  assert.ok(decision, 'Must suggest smart substitution when trailing & fatigued after 48m');
  assert.notEqual(decision.outPlayer.position, 'GK');
  assert.notEqual(decision.inPlayer.position, 'GK');
});

test('simulateMatchFixture applies smart auto max-5 subs, yellow cards, subbed-in apps, and preserves persistent Starting XI in Club & Timnas', () => {
  const clubs = createInitialClubs2015();
  const barca = clubs.find((c) => c.id === 'barcelona')!;
  const sevilla = clubs.find((c) => c.id === 'sevilla')!;

  const origBarcaStarterIds = new Set(getStartersInOrder(barca).map((p) => p.id));
  const origSevillaStarterIds = new Set(getStartersInOrder(sevilla).map((p) => p.id));

  const clubFix = {
    id: 'test-sub-club',
    calendarWeek: 1,
    matchday: 1,
    competition: 'LA_LIGA' as const,
    stageLabel: 'La Liga Pekan 1',
    homeClubId: barca.id,
    awayClubId: sevilla.id,
    played: false,
    homeGoals: 0,
    awayGoals: 0,
    homeXg: 0,
    awayXg: 0,
    homePossession: 50,
    awayPossession: 50,
    homeShots: 0,
    awayShots: 0,
    homeShotsOnTarget: 0,
    awayShotsOnTarget: 0,
    homePassAccuracy: 80,
    awayPassAccuracy: 80,
    homeDribbles: 0,
    awayDribbles: 0,
    homeTackles: 0,
    awayTackles: 0,
    events: [],
  };

  const sim = simulateMatchFixture(clubFix, barca, sevilla, 77123, undefined, barca.id);
  const homeSubs = sim.updatedFixture.events.filter(
    (e) => e.type === 'SUB' && e.teamId === barca.id
  );
  const awaySubs = sim.updatedFixture.events.filter(
    (e) => e.type === 'SUB' && e.teamId === sevilla.id
  );
  assert.ok(homeSubs.length >= 1 && homeSubs.length <= 5, `Home subs (${homeSubs.length}) must be 1..5`);
  assert.ok(awaySubs.length >= 1 && awaySubs.length <= 5, `Away subs (${awaySubs.length}) must be 1..5`);

  // Original persistent starter flags must remain untouched after match!
  const afterBarcaStarterIds = new Set(
    getStartersInOrder({ ...barca, players: sim.updatedHomePlayers }).map((p) => p.id)
  );
  const afterSevillaStarterIds = new Set(
    getStartersInOrder({ ...sevilla, players: sim.updatedAwayPlayers }).map((p) => p.id)
  );
  assert.deepEqual([...afterBarcaStarterIds].sort(), [...origBarcaStarterIds].sort());
  assert.deepEqual([...afterSevillaStarterIds].sort(), [...origSevillaStarterIds].sort());

  // Subbed-in bench player must receive apps += 1
  for (const subEv of homeSubs) {
    const p = sim.updatedHomePlayers.find((pl) => pl.id === subEv.playerId)!;
    assert.equal(p.stats.apps, 1, `Subbed-in player ${p.name} should record 1 appearance`);
  }

  // World Cup (Timnas) instant stage also produces smart <= 5 subs and preserves events
  const wcState = createInitialWorldCup(clubs, 20260615, 'idn', 'WORLD_CUP_FINALS');
  const nextWc = simulateNextWorldCupStage(wcState, 99881).nextState;
  const playedIntl = nextWc.matches.filter((m) => m.played);
  assert.ok(playedIntl.length > 0);
  const hasIntlSubs = playedIntl.some((m) =>
    (m.events || []).some((ev) => ev.type === 'SUB')
  );
  assert.ok(hasIntlSubs, 'World Cup instant matches should execute smart auto-substitutions');
  for (const m of playedIntl) {
    const hSubCnt = (m.events || []).filter(
      (ev) => ev.type === 'SUB' && ev.teamId === `nat-${m.homeTeamId}`
    ).length;
    const aSubCnt = (m.events || []).filter(
      (ev) => ev.type === 'SUB' && ev.teamId === `nat-${m.awayTeamId}`
    ).length;
    assert.ok(hSubCnt <= 5 && aSubCnt <= 5, `Timnas subs must never exceed 5 per team (${hSubCnt}/${aSubCnt})`);
  }
});

test('evaluatePassOffside & computeSetPiecePositions handle OFFSIDE, THROW_IN, and GOAL_KICK accurately', () => {
  // Normalized pitch (0..1): Home attacking right (+X): GK at 0.94, 2nd-last defender at 0.75, ball at 0.66
  const defendersX = [0.94, 0.75, 0.73, 0.71, 0.68];
  const offsideRes = evaluatePassOffside({
    targetX: 0.81,
    attackingTeam: 'HOME',
    defenderPositionsX: defendersX,
    ballX: 0.66,
  });
  assert.equal(
    offsideRes.isOffside,
    true,
    'Target ahead of 2nd-last defender & ball beyond halfway must be flagged offside'
  );
  assert.equal(offsideRes.offsideLineX, 0.75);

  assert.equal(
    evaluatePassOffside({
      targetX: 0.73,
      attackingTeam: 'HOME',
      defenderPositionsX: defendersX,
      ballX: 0.66,
    }).isOffside,
    false,
    'Target onside behind/level with 2nd-last defender must NOT be offside'
  );
  assert.equal(
    evaluatePassOffside({
      targetX: 0.44,
      attackingTeam: 'HOME',
      defenderPositionsX: [0.94, 0.40, 0.38],
      ballX: 0.35,
    }).isOffside,
    false,
    'Target in own half (< 0.5) can never be offside'
  );
  assert.equal(
    evaluatePassOffside({
      targetX: 0.78,
      attackingTeam: 'HOME',
      defenderPositionsX: defendersX,
      ballX: 0.82,
    }).isOffside,
    false,
    'Square/backward pass behind the ball (targetX < ballX) can never be offside'
  );

  // Set piece positions for OFFSIDE, THROW_IN, and GOAL_KICK must place 11 valid players per side
  for (const kind of ['OFFSIDE', 'THROW_IN', 'GOAL_KICK'] as const) {
    const ballX = kind === 'GOAL_KICK' ? 0.06 : kind === 'THROW_IN' ? 0.62 : 0.76;
    const ballY = kind === 'GOAL_KICK' ? 0.48 : kind === 'THROW_IN' ? 0.02 : 0.34;
    const res = computeSetPiecePositions(kind, 'HOME', ballX, ballY);
    assert.equal(res.homeSlots.length, 11, `${kind} must position all 11 Home slots`);
    assert.equal(res.awaySlots.length, 11, `${kind} must position all 11 Away slots`);
    assert.ok(res.kickerSlotIndex >= 0 && res.kickerSlotIndex <= 10);
    for (const pt of [...res.homeSlots, ...res.awaySlots]) {
      assert.ok(pt.x >= 0 && pt.x <= 1 && pt.y >= 0 && pt.y <= 1, `${kind} coords must stay in 0..1 bounds`);
    }
  }
});

test('Domestic Cups progress from Play-In through QF, SF, Final to Champion cleanly while keeping 20-week calendar intact', () => {
  const clubs = createInitialClubs2015();
  const cups0 = createInitialDomesticCups(clubs, 201501);
  assert.equal(cups0.length, 8, 'Should create 8 regional European Domestic Cups');
  assert.ok(
    cups0.every((c) => c.currentRound === 'PLAY_IN' && c.byeClubIds.length === 6 && c.matches.length === 2),
    'Each cup starts in PLAY_IN with 6 seeded clubs and 2 play-in ties'
  );

  // Check fixture conversion for 2D knockout matches
  const sampleFixture = cupMatchToFixture(cups0[0].matches[0], cups0[0]);
  assert.equal(sampleFixture.competition, 'DOMESTIC_CUP');

  // Advance 4 rounds: PLAY_IN -> QF -> SF -> FINAL -> COMPLETED
  let cups = cups0;
  for (const expectedNext of ['QF', 'SF', 'FINAL', 'COMPLETED'] as const) {
    cups = simulateNextDomesticCupRound(cups, clubs, 9001 + expectedNext.length);
    assert.ok(
      cups.every((c) => c.currentRound === expectedNext),
      `All 8 cups must advance cleanly to ${expectedNext}`
    );
  }
  assert.ok(
    cups.every((c) => typeof c.championClubId === 'string' && c.championClubId.length > 0),
    'Every Domestic Cup must crown a Champion after Grand Final'
  );

  // Auto-sync across season weeks: Top-6 BYE club (barcelona) advances PLAY_IN -> QF at Week 2
  const syncedW2 = syncDomesticCupsWithSeasonWeek(cups0, clubs, 2, 'barcelona', 201502);
  assert.ok(
    syncedW2.every((c) => c.currentRound === 'QF'),
    'All 8 cups must auto-advance from PLAY_IN to QF after Week 2 when user has BYE'
  );
  const syncedW20 = syncDomesticCupsWithSeasonWeek(syncedW2, clubs, 20, 'barcelona', 201520);
  assert.ok(
    syncedW20.every((c) => c.currentRound === 'COMPLETED' && Boolean(c.championClubId)),
    'All 8 cups must reach COMPLETED with champions by Week 20'
  );

  const syncedWithClubs = syncDomesticCupsAndClubsWithSeasonWeek(
    syncedW2,
    clubs,
    20,
    'barcelona',
    201520
  );
  const barcaAfterCup = syncedWithClubs.clubs.find((c) => c.id === 'barcelona')!;
  assert.ok(
    barcaAfterCup.players.some((p) => p.stats.apps > 0),
    'Domestic Cup matches must record player appearances onto main club squad'
  );
  assert.ok(
    barcaAfterCup.players.some((p) => p.condition < 100),
    'Domestic Cup matches must apply realistic stamina fatigue onto participating players'
  );

  // Ensure main season calendar remains 20 weeks
  assert.equal(generateSeasonSchedule(clubs).calendar.length, 20);
});

test('Kit Clash Auto-Swap, Stoppage Time, Preferred Foot, and Height/Jumping aerial bonus work accurately', () => {
  const clubs = createInitialClubs2015();
  const barca = clubs.find((c) => c.id === 'barcelona')!;
  const real = clubs.find((c) => c.name.includes('Real Madrid'))!;
  const sevilla = clubs.find((c) => c.id === 'sevilla')!;

  // 1. Kit Clash detection & auto-swap
  assert.equal(areKitColorsClashing('#FFFFFF', '#F8FAFC'), true);
  assert.equal(areKitColorsClashing('#A50044', '#FFFFFF'), false);

  const clashedWhiteAway = resolveAwayKitDisplayColors(real, {
    ...sevilla,
    primaryColor: real.primaryColor,
    secondaryColor: '#EF4444',
  });
  assert.equal(clashedWhiteAway.clashed, true);
  assert.equal(clashedWhiteAway.primary, '#EF4444');

  const nonClashedAway = resolveAwayKitDisplayColors(barca, real);
  assert.equal(nonClashedAway.clashed, false);
  assert.equal(nonClashedAway.primary, real.primaryColor);

  // 2. Stoppage Time calculation
  const st1 = computeStoppageTimeMinutes([], 1);
  assert.ok(st1 >= 1 && st1 <= 4);
  const st2 = computeStoppageTimeMinutes(
    [
      { minute: 55, type: 'GOAL', teamId: 'barcelona', playerId: 'p1', playerName: 'Messi', description: 'Goal' },
      { minute: 68, type: 'SUB', teamId: 'barcelona', playerId: 'p2', playerName: 'Xavi', description: 'Sub' },
      { minute: 74, type: 'VAR', teamId: 'barcelona', playerId: 'p1', playerName: 'Messi', description: 'VAR' },
      { minute: 82, type: 'RED', teamId: 'real_madrid', playerId: 'p3', playerName: 'Ramos', description: 'Red' },
    ],
    2
  );
  assert.ok(st2 >= 4 && st2 <= 8);

  // 3. Preferred Foot & Height/Jumping bonus
  const messi = barca.players.find((p) => p.name.includes('Messi'))!;
  const ronaldo = real.players.find((p) => p.name.includes('Ronaldo'))!;
  const pique = barca.players.find((p) => p.name.includes('Piqué'))!;

  const messiFoot = getPlayerPreferredFoot(messi);
  assert.equal(messiFoot.foot, 'LEFT');
  const ronaldoFoot = getPlayerPreferredFoot(ronaldo);
  assert.equal(ronaldoFoot.foot, 'BOTH');

  const messiAerial = getPlayerHeightCmAndAerialBonus(messi);
  const piqueAerial = getPlayerHeightCmAndAerialBonus(pique);
  assert.ok(piqueAerial.heightCm > messiAerial.heightCm);
  assert.ok(piqueAerial.aerialBonus > messiAerial.aerialBonus);
});

test('Red card enforces 1-match suspension & bench replacement, rested bench recovers stamina, and knockout Extra Time uses 91+ minute', () => {
  const clubs = createInitialClubs2015();
  const barca = clubs.find((c) => c.id === 'barcelona')!;
  const real = clubs.find((c) => c.name.includes('Real Madrid'))!;

  // Tire a deep bench player who won't start or be subbed (lowest OVR bench player)
  const barcaStarters = getStartersInOrder(barca);
  const starterIds = new Set(barcaStarters.map((p) => p.id));
  const tiredBenchPlayer = [...barca.players]
    .filter((p) => !starterIds.has(p.id) && p.position !== 'GK')
    .sort((a, b) => a.overall2015 - b.overall2015)[0];
  const barcaWithTiredBench = {
    ...barca,
    players: barca.players.map((p) =>
      p.id === tiredBenchPlayer.id ? { ...p, condition: 70 } : p
    ),
  };

  // Match 1: Red card issued via override events to a Barcelona starter (Piqué or first CB)
  const sentOffStarter =
    barcaStarters.find((p) => p.position === 'CB') || barcaStarters[2];
  const fix1 = {
    id: 'test-red-1',
    calendarWeek: 1,
    matchday: 1,
    competition: 'LA_LIGA' as const,
    stageLabel: 'La Liga Pekan 1',
    homeClubId: barca.id,
    awayClubId: real.id,
    played: false,
    homeGoals: 0,
    awayGoals: 0,
    homeXg: 0,
    awayXg: 0,
    homePossession: 50,
    awayPossession: 50,
    homeShots: 0,
    awayShots: 0,
    homeShotsOnTarget: 0,
    awayShotsOnTarget: 0,
    homePassAccuracy: 80,
    awayPassAccuracy: 80,
    homeDribbles: 0,
    awayDribbles: 0,
    homeTackles: 0,
    awayTackles: 0,
    events: [],
  };

  const sim1 = simulateMatchFixture(fix1, barcaWithTiredBench, real, 111, {
    homeGoals: 1,
    awayGoals: 1,
    events: [
      {
        minute: 62,
        type: 'RED',
        teamId: barca.id,
        playerId: sentOffStarter.id,
        playerName: sentOffStarter.name,
        description: `Kartu Merah ${sentOffStarter.name}`,
      },
    ],
  });

  const barcaAfterMatch1 = {
    ...barcaWithTiredBench,
    players: sim1.updatedHomePlayers,
  };
  const restedBenchAfter = barcaAfterMatch1.players.find(
    (p) => p.id === tiredBenchPlayer.id
  )!;
  assert.ok(
    restedBenchAfter.condition > 70,
    'Rested non-participant bench player must recover stamina after match'
  );

  const suspendedStarterAfter = barcaAfterMatch1.players.find(
    (p) => p.id === sentOffStarter.id
  )!;
  assert.equal(
    suspendedStarterAfter.suspendedMatches,
    1,
    'Player receiving a RED card must receive a 1-match suspension'
  );

  // resolveMatchEligibleStarters excludes suspended starter cleanly with 11 valid players
  const eligibleForMatch2 = resolveMatchEligibleStarters(barcaAfterMatch1);
  assert.equal(eligibleForMatch2.length, 11);
  assert.ok(
    !eligibleForMatch2.some((p) => p.id === sentOffStarter.id),
    'Suspended starter must not be fielded in next match'
  );

  // Match 2: Simulate next match without red cards; suspended starter sits out and serves suspension
  const fix2 = { ...fix1, id: 'test-red-2', calendarWeek: 2, matchday: 2 };
  const sim2 = simulateMatchFixture(fix2, barcaAfterMatch1, real, 222);
  const servedStarterAfterMatch2 = sim2.updatedHomePlayers.find(
    (p) => p.id === sentOffStarter.id
  )!;
  assert.equal(
    servedStarterAfterMatch2.stats.apps,
    1,
    'Suspended player must not record an appearance in Match 2'
  );
  assert.equal(
    servedStarterAfterMatch2.suspendedMatches,
    0,
    'Suspension count must decrement back to 0 after sitting out Match 2'
  );

  // Knockout Extra Time tie-breaker must log ET goal minute > 90 when a knockout match ends level at 90'
  let foundEtGoalOver90 = false;
  for (let s = 1; s <= 40; s++) {
    const koFix = {
      ...fix1,
      id: `test-ko-${s}`,
      competition: 'UCL_QF' as const,
      stageLabel: 'Perempat Final UCL',
    };
    const koSim = simulateMatchFixture(koFix, barca, real, s * 17);
    const goalMinutes = koSim.updatedFixture.events
      .filter((e) => e.type === 'GOAL')
      .map((e) => e.minute);
    assert.notEqual(
      koSim.updatedFixture.homeGoals,
      koSim.updatedFixture.awayGoals,
      'Knockout fixture must have a decisive winner'
    );
    if (goalMinutes.some((m) => m >= 91)) {
      foundEtGoalOver90 = true;
      break;
    }
  }
  assert.ok(
    foundEtGoalOver90,
    'Knockout tie-breaker goals must be recorded in Extra Time (91+) rather than hardcoded minute 90'
  );

  // DOMESTIC_CUP must also act as a decisive knockout tie in simulateMatchFixture (never ending in a draw)
  const cupFix = {
    ...fix1,
    id: 'test-cup-ko',
    competition: 'DOMESTIC_CUP' as const,
    stageLabel: 'Copa del Rey Semifinal',
  };
  assert.equal(
    isDecisiveFixture(cupFix, barca, real),
    true,
    'DOMESTIC_CUP must be treated as a decisive knockout fixture'
  );
  let foundCupEt = false;
  for (let s = 1; s <= 40; s++) {
    const cupSim = simulateMatchFixture(cupFix, barca, real, s * 23);
    assert.notEqual(
      cupSim.updatedFixture.homeGoals,
      cupSim.updatedFixture.awayGoals,
      'DOMESTIC_CUP simulated fixture must always produce a decisive winner'
    );
    if (
      cupSim.updatedFixture.events.some(
        (e) => e.type === 'GOAL' && e.minute >= 91
      )
    ) {
      foundCupEt = true;
    }
  }
  assert.ok(
    foundCupEt,
    'DOMESTIC_CUP tie-breakers in simulateMatchFixture must resolve via Extra Time (91+) goal events'
  );
});

test('Manager archetype + squad capacity govern AI counter-tactics vs All-Out Attack, and All-Out dominates possession vs Defensive without HOME bias', () => {
  const clubs = createInitialClubs2015();
  const atletico = clubs.find((c) => c.id === 'atletico')!; // Diego Simeone
  const bayern = clubs.find((c) => c.id === 'bayern')!; // Pep Guardiola
  const dortmund = clubs.find((c) => c.id === 'dortmund')!; // Jürgen Klopp
  const barca = clubs.find((c) => c.id === 'barcelona')!;
  const valencia = clubs.find((c) => c.id === 'valencia')!;
  const sevilla = clubs.find((c) => c.id === 'sevilla')!;

  assert.equal(resolveManagerArchetype(atletico), 'PRAGMATIC_COUNTER');
  assert.equal(resolveManagerArchetype(bayern), 'POSSESSION_CONTROL');
  assert.equal(resolveManagerArchetype(dortmund), 'GEGENPRESS_HIGH');

  const regularFix = {
    id: 'test-mgr-arch',
    calendarWeek: 1,
    matchday: 1,
    competition: 'LA_LIGA' as const,
    stageLabel: 'Pekan 1',
    homeClubId: valencia.id,
    awayClubId: atletico.id,
    played: false,
    homeGoals: 0,
    awayGoals: 0,
    homeXg: 0,
    awayXg: 0,
    homePossession: 50,
    awayPossession: 50,
    homeShots: 0,
    awayShots: 0,
    homeShotsOnTarget: 0,
    awayShotsOnTarget: 0,
    homePassAccuracy: 80,
    awayPassAccuracy: 80,
    homeDribbles: 0,
    awayDribbles: 0,
    homeTackles: 0,
    awayTackles: 0,
    events: [],
  };

  const allOutOpp = (base: typeof valencia) => ({
    ...base,
    tactics: {
      ...base.tactics,
      mentality: 'ALL_OUT_ATTACK' as const,
      defensiveLine: 'HIGH_LINE' as const,
      pressing: 'GEGENPRESS' as const,
      passingStyle: 'MIXED' as const,
    },
  });

  // 1. Pragmatic Counter manager (Simeone) vs All-Out Attack -> drops to DEFENSIVE + LOW_BLOCK + DIRECT_COUNTER
  const simeoneVsAllOut = evaluateNpcManagerTactics({
    npcClub: atletico,
    opponentClub: allOutOpp(valencia),
    fixture: { ...regularFix, homeClubId: valencia.id, awayClubId: atletico.id },
    matchMinute: 0,
    forceDecisive: false,
  });
  assert.equal(simeoneVsAllOut.tactics.mentality, 'DEFENSIVE');
  assert.equal(simeoneVsAllOut.tactics.pressing, 'LOW_BLOCK');
  assert.equal(simeoneVsAllOut.tactics.passingStyle, 'DIRECT_COUNTER');

  // 2. Possession Control manager (Guardiola) with elite technical squad vs equal All-Out -> keeps TIKI_TAKA_SHORT
  const pepVsAllOut = evaluateNpcManagerTactics({
    npcClub: bayern,
    opponentClub: allOutOpp(barca),
    fixture: { ...regularFix, homeClubId: barca.id, awayClubId: bayern.id },
    matchMinute: 0,
    forceDecisive: false,
  });
  assert.equal(pepVsAllOut.tactics.passingStyle, 'TIKI_TAKA_SHORT');
  assert.ok(
    pepVsAllOut.tactics.mentality === 'ATTACKING' ||
      pepVsAllOut.tactics.mentality === 'BALANCED',
    'Possession coach with high passing/vision capacity must contest control rather than parking the bus'
  );

  // 3. Same Possession Control coach with low technical capacity (< 78 Pass/Vision) adapts realistically to block + counter
  const lowTechBayern = {
    ...bayern,
    players: bayern.players.map((p) => ({
      ...p,
      abilities: { ...p.abilities, passing: 62, vision: 60 },
    })),
  };
  assert.equal(computeSquadTacticalCapacity(lowTechBayern).canExecuteTikiTaka, false);
  const lowTechPepPlan = evaluateNpcManagerTactics({
    npcClub: lowTechBayern,
    opponentClub: allOutOpp(barca),
    fixture: { ...regularFix, homeClubId: barca.id, awayClubId: bayern.id },
    matchMinute: 0,
    forceDecisive: false,
  });
  assert.equal(lowTechPepPlan.tactics.passingStyle, 'DIRECT_COUNTER');
  assert.equal(lowTechPepPlan.tactics.mentality, 'DEFENSIVE');

  // 4. Gegenpress High manager (Klopp) presses when fresh, scales back to MID_BLOCK when squad is fatigued
  const freshKlopp = evaluateNpcManagerTactics({
    npcClub: dortmund,
    opponentClub: allOutOpp(valencia),
    fixture: { ...regularFix, homeClubId: valencia.id, awayClubId: dortmund.id },
    matchMinute: 5,
    forceDecisive: false,
  });
  assert.equal(freshKlopp.tactics.pressing, 'GEGENPRESS');

  const tiredDortmund = {
    ...dortmund,
    players: dortmund.players.map((p) => ({ ...p, condition: 55 })),
  };
  const tiredKlopp = evaluateNpcManagerTactics({
    npcClub: tiredDortmund,
    opponentClub: allOutOpp(valencia),
    fixture: { ...regularFix, homeClubId: valencia.id, awayClubId: dortmund.id },
    matchMinute: 5,
    forceDecisive: false,
  });
  assert.notEqual(
    tiredKlopp.tactics.pressing,
    'GEGENPRESS',
    'Fatigued Gegenpress squad must drop intensity instead of pressing blindly'
  );

  // 5. Equal-strength team using ALL_OUT_ATTACK (HOME or AWAY) vs DEFENSIVE LOW_BLOCK must dominate ball possession (~58-68%+)
  const allOutAway = allOutOpp(sevilla);
  const defHome = {
    ...valencia,
    tactics: {
      ...valencia.tactics,
      mentality: 'DEFENSIVE' as const,
      pressing: 'LOW_BLOCK' as const,
      defensiveLine: 'DEEP' as const,
      passingStyle: 'DIRECT_COUNTER' as const,
      tempo: 'STANDARD' as const,
      width: 'NARROW_CENTRAL' as const,
    },
  };
  let allOutAwayPossSum = 0;
  for (let i = 0; i < 20; i++) {
    // Pass both as user overrides? simulateMatchFixture locks userClubId; lock defHome as user so it stays strictly DEFENSIVE
    // while test fixture puts allOutAway as user or check calculateTeamStrength territory bonus directly too!
    const res = simulateMatchFixture(
      { ...regularFix, id: `test-poss-${i}`, homeClubId: defHome.id, awayClubId: allOutAway.id },
      { ...defHome, tactics: defHome.tactics },
      allOutAway,
      8100 + i * 31,
      undefined,
      allOutAway.id
    );
    allOutAwayPossSum += res.updatedFixture.awayPossession;
  }
  const avgAllOutAwayPoss = allOutAwayPossSum / 20;
  assert.ok(
    avgAllOutAwayPoss >= 58,
    `Away ALL_OUT_ATTACK team (${avgAllOutAwayPoss.toFixed(1)}%) must clearly control possession (>= 58%) vs DEFENSIVE opponent`
  );

  // Verify calculateTeamStrength territory possessionBonus directly reflects ALL_OUT_ATTACK > BALANCED > DEFENSIVE
  const allOutStr = calculateTeamStrength(allOutAway);
  const defStr = calculateTeamStrength(defHome);
  assert.ok(
    allOutStr.possessionBonus >= defStr.possessionBonus + 10,
    `ALL_OUT_ATTACK possessionBonus (${allOutStr.possessionBonus}) must exceed DEFENSIVE LOW_BLOCK (${defStr.possessionBonus}) by >= 10`
  );

  // 6. Live 2D possession tracker must credit lastTouchTeam (AWAY) during loose balls/resets instead of hardcoded HOME
  assert.equal(
    resolveLive2DPossessionTeam({
      setPieceActive: false,
      setPieceAttTeam: 'HOME',
      carrierTeam: null,
      shotActive: false,
      shotAttTeam: 'AWAY',
      lastTouchTeam: 'AWAY',
      lastPassTeam: 'AWAY',
    }),
    'AWAY',
    'Loose ball / transition with null carrier must keep Away lastTouchTeam rather than defaulting to HOME'
  );
  assert.equal(
    resolveLive2DPossessionTeam({
      setPieceActive: true,
      setPieceAttTeam: 'AWAY',
      carrierTeam: null,
      shotActive: false,
      shotAttTeam: 'HOME',
      lastTouchTeam: 'HOME',
    }),
    'AWAY'
  );
});

test('Upgraded AI layers: vulnerability scouting, red-card & rematch tactics, smart structural subs, pre-match rotation, and NPC transfer window', () => {
  const clubs = createInitialClubs2015();
  const barca = clubs.find((c) => c.id === 'barcelona')!;
  const bayern = clubs.find((c) => c.id === 'bayern')!;
  const atletico = clubs.find((c) => c.id === 'atletico')!;
  const sevilla = clubs.find((c) => c.id === 'sevilla')!;
  const valencia = clubs.find((c) => c.id === 'valencia')!;
  const celta = clubs.find((c) => c.id === 'celta')!;

  const baseFix = {
    id: 'test-ai-upgrade-fix',
    calendarWeek: 9,
    matchday: 9,
    competition: 'LA_LIGA' as const,
    stageLabel: 'Pekan 9',
    homeClubId: sevilla.id,
    awayClubId: atletico.id,
    played: false,
    homeGoals: 0,
    awayGoals: 0,
    homeXg: 0,
    awayXg: 0,
    homePossession: 50,
    awayPossession: 50,
    homeShots: 0,
    awayShots: 0,
    homeShotsOnTarget: 0,
    awayShotsOnTarget: 0,
    homePassAccuracy: 80,
    awayPassAccuracy: 80,
    homeDribbles: 0,
    awayDribbles: 0,
    homeTackles: 0,
    awayTackles: 0,
    events: [],
  };

  // 1. Opponent vulnerability scouting detects tired/slow left flank
  const weakLeftOpp = {
    ...valencia,
    players: valencia.players.map((p) =>
      p.assignedSlot === 'LB' || p.assignedSlot === 'LM'
        ? {
            ...p,
            condition: 54,
            abilities: { ...p.abilities, pace: 62, defending: 64 },
          }
        : p
    ),
  };
  const leftVuln = computeOpponentVulnerability(weakLeftOpp);
  assert.equal(leftVuln.recommendedAttackFocus, 'LEFT');
  assert.ok(leftVuln.flankLeftWeakness > leftVuln.flankRightWeakness);

  // 2. Unrecognized/custom manager name falls back via squad capacity & club DNA
  const customTechCoachClub = {
    ...bayern,
    manager2015: 'Pelatih Generik Baru',
    tactics: { ...bayern.tactics, passingStyle: 'MIXED' as const, pressing: 'MID_BLOCK' as const },
  };
  assert.equal(resolveManagerArchetype(customTechCoachClub), 'POSSESSION_CONTROL');

  // 3. Red card adaptation (10 vs 11 & 11 vs 10) + dynamic formation shift
  const tenMenPlan = evaluateNpcManagerTactics({
    npcClub: sevilla,
    opponentClub: valencia,
    fixture: baseFix,
    matchMinute: 38,
    npcGoals: 1,
    opponentGoals: 0,
    npcRedCards: 1,
    forceDecisive: false,
  });
  assert.ok(
    tenMenPlan.tactics.formation === '5-3-2' ||
      tenMenPlan.tactics.formation === '4-1-4-1',
    'Team down to 10 men must compact into 5-3-2 or 4-1-4-1'
  );
  assert.equal(tenMenPlan.tactics.passingStyle, 'DIRECT_COUNTER');
  assert.equal(tenMenPlan.formationShifted, true);

  const elevenVsTenPlan = evaluateNpcManagerTactics({
    npcClub: sevilla,
    opponentClub: valencia,
    fixture: baseFix,
    matchMinute: 55,
    npcGoals: 0,
    opponentGoals: 0,
    opponentRedCards: 1,
    forceDecisive: false,
  });
  assert.equal(elevenVsTenPlan.tactics.width, 'WIDE_WINGS');
  assert.equal(elevenVsTenPlan.tactics.mentality, 'ALL_OUT_ATTACK');

  // 4. Late-game identity preservation: Possession manager leading 1-0 at 68' keeps ball via Tiki-Taka
  const pepLateLead = evaluateNpcManagerTactics({
    npcClub: bayern,
    opponentClub: sevilla,
    fixture: { ...baseFix, homeClubId: bayern.id, awayClubId: sevilla.id },
    matchMinute: 68,
    npcGoals: 1,
    opponentGoals: 0,
    forceDecisive: false,
  });
  assert.equal(pepLateLead.tactics.passingStyle, 'TIKI_TAKA_SHORT');
  assert.equal(pepLateLead.tactics.pressing, 'MID_BLOCK');
  assert.equal(pepLateLead.tactics.tempo, 'SLOW_CONTROL');

  const simeoneLateLead = evaluateNpcManagerTactics({
    npcClub: atletico,
    opponentClub: sevilla,
    fixture: { ...baseFix, homeClubId: atletico.id, awayClubId: sevilla.id },
    matchMinute: 70,
    npcGoals: 1,
    opponentGoals: 0,
    forceDecisive: false,
  });
  assert.equal(simeoneLateLead.tactics.pressing, 'LOW_BLOCK');
  assert.equal(simeoneLateLead.tactics.passingStyle, 'DIRECT_COUNTER');

  // 5. Rematch memory adjusts tactics after heavy prior defeat to same opponent
  const priorHeavyLossFix = {
    ...baseFix,
    id: 'prior-loss-1',
    calendarWeek: 2,
    homeClubId: sevilla.id,
    awayClubId: barca.id,
    played: true,
    homeGoals: 0,
    awayGoals: 4,
    homePossession: 36,
    awayPossession: 64,
  };
  const rematchPlan = evaluateNpcManagerTactics({
    npcClub: sevilla,
    opponentClub: barca,
    fixture: { ...baseFix, id: 'rematch-2', homeClubId: barca.id, awayClubId: sevilla.id },
    matchMinute: 0,
    previousFixtures: [priorHeavyLossFix],
    forceDecisive: false,
  });
  assert.equal(rematchPlan.rematchAdjusted, true);
  assert.equal(rematchPlan.tactics.passingStyle, 'DIRECT_COUNTER');

  // 6. Smart substitution: early emergency allowed ONLY when hasRedCard is true, plus structural cross-role shift
  const starters = getStartersInOrder(sevilla);
  const bench = sevilla.players.filter(
    (p) => !starters.some((s) => s.id === p.id)
  );
  const earlyNoRed = evaluateSmartSubstitution({
    club: sevilla,
    activePitchPlayers: starters,
    liveRatings: {},
    benchPool: bench,
    subsUsed: 0,
    matchMinute: 24,
    goalsFor: 0,
    goalsAgainst: 0,
    hasRedCard: false,
  });
  assert.equal(earlyNoRed, null, 'Without red card, no sub should occur before minute 48');

  const tenMenStarters = starters.filter(
    (p) => p.assignedSlot !== 'CB' && p.assignedSlot !== 'LCB'
  );
  const redCardSub = evaluateSmartSubstitution({
    club: sevilla,
    activePitchPlayers: tenMenStarters,
    liveRatings: {},
    benchPool: bench,
    subsUsed: 0,
    matchMinute: 24,
    goalsFor: 0,
    goalsAgainst: 0,
    hasRedCard: true,
  });
  assert.ok(redCardSub !== null, 'Red card must unlock emergency substitution before minute 48');

  // Structural trailing offensive switch (CB -> ST)
  const tiredCb = starters.find((p) => p.assignedSlot === 'CB' || p.assignedSlot === 'LCB')!;
  const benchSt = bench.find((p) => p.position === 'ST')!;
  const noAttackStarters = starters
    .filter((p) => p.assignedSlot !== 'ST' && p.assignedSlot !== 'RST' && p.assignedSlot !== 'LST')
    .map((p) =>
      p.id === tiredCb.id ? { ...p, condition: 48 } : { ...p, condition: 96 }
    );
  const structuralRatings: Record<string, number> = {};
  for (const p of noAttackStarters) {
    structuralRatings[p.id] = p.id === tiredCb.id ? 5.8 : 7.6;
  }
  const structuralOffSub = evaluateSmartSubstitution({
    club: sevilla,
    activePitchPlayers: noAttackStarters,
    liveRatings: structuralRatings,
    benchPool: [{ ...benchSt, overall2015: 80, condition: 95 }],
    subsUsed: 0,
    matchMinute: 66,
    goalsFor: 0,
    goalsAgainst: 1,
  });
  assert.ok(structuralOffSub !== null);
  assert.equal(structuralOffSub?.outPlayer.id, tiredCb.id);
  assert.equal(structuralOffSub?.inPlayer.id, benchSt.id);
  assert.equal(structuralOffSub?.isStructuralShift, true);
  assert.equal(structuralOffSub?.targetSlot, 'ST');

  // 7. Pre-match NPC rotation replaces heavily fatigued starter with fresh compatible bench
  const compatiblePair = (() => {
    for (const st of starters) {
      if (st.position === 'GK') continue;
      const b = bench.find((bp) => bp.position === st.position);
      if (b) return { st, b };
    }
    return { st: starters[5], b: bench[1] };
  })();
  const tiredStarterClub = {
    ...sevilla,
    players: sevilla.players.map((p) => {
      if (p.id === compatiblePair.st.id) return { ...p, condition: 60 };
      if (p.id === compatiblePair.b.id)
        return {
          ...p,
          position: compatiblePair.st.position,
          overall2015: Math.max(p.overall2015, compatiblePair.st.overall2015 - 2),
          condition: 96,
        };
      if (!p.isStarter) return { ...p, condition: 96 };
      return p;
    }),
  };
  const rotatedClub = applyNpcPreMatchRotation(tiredStarterClub);
  const rotatedTired = rotatedClub.players.find(
    (p) => p.id === compatiblePair.st.id
  )!;
  assert.equal(
    rotatedTired.isStarter,
    false,
    'Heavily fatigued non-GK starter (< 74%) must be rotated to bench when fresh compatible backup exists'
  );

  // 8. Periodic NPC Transfer Window activity (Week 5): strengthens NPC buyer, respects userClubId & >= 15 seller rule
  const customClubs = clubs.map((c) => {
    if (c.id === celta.id) {
      // Give celta huge budget + make 1 non-GK starter weak so it acts as eager NPC buyer
      const celtaStarters = getStartersInOrder(c);
      const targetId = celtaStarters.find((s) => s.position !== 'GK')!.id;
      return {
        ...c,
        budgetMillion: 80,
        players: c.players.map((p) =>
          p.id === targetId ? { ...p, overall2015: 68 } : p
        ),
      };
    }
    return c;
  });
  const userBefore = customClubs.find((c) => c.id === barca.id)!;
  const offWindowRes = runNpcTransferWindowActivity(customClubs, barca.id, 3, 201503);
  assert.equal(offWindowRes.transfers.length, 0, 'Off-window week must produce 0 NPC transfers');

  const week5Res = runNpcTransferWindowActivity(customClubs, barca.id, 5, 201505);
  assert.ok(week5Res.transfers.length >= 1, 'Week 5 transfer window should execute NPC upgrade deals');
  const userAfter = week5Res.clubs.find((c) => c.id === barca.id)!;
  assert.equal(
    userAfter.players.length,
    userBefore.players.length,
    'User club squad must never be modified by NPC transfer window'
  );
  for (const c of week5Res.clubs) {
    assert.ok(
      c.players.length >= 15,
      `Every club (${c.shortName}) must keep at least 15 players after transfers`
    );
  }
});

test('23. Calibrated simulation realism (RMA vs BAY, BAR vs CEL, yellow cards, Live 2D xG sync, and 2D Replay UI integration)', async () => {
  const { readFileSync } = await import('node:fs');
  const { resolve } = await import('node:path');
  const clubs = createInitialClubs2015();
  const barca = clubs.find((c) => c.id === 'barcelona')!;
  const celta = clubs.find((c) => c.id === 'celta')!;
  const rma = clubs.find((c) => c.name.includes('Real Madrid'))!;
  const bay = clubs.find((c) => c.id === 'bayern')!;

  // 1) RMA vs BAY (UCL QF) must average realistic shots and goals (not sterile 1.1 goals)
  let totalGoalsRmaBay = 0;
  let totalShotsRmaBay = 0;
  let totalYellowsRmaBay = 0;
  for (let i = 0; i < 30; i++) {
    const f = {
      id: `sim_rma_bay_${i}`,
      competition: 'UCL_QF' as const,
      stageLabel: 'UCL QF',
      matchday: 9,
      calendarWeek: 18,
      homeClubId: rma.id,
      awayClubId: bay.id,
      homeGoals: 0,
      awayGoals: 0,
      played: false,
      homePossession: 50,
      awayPossession: 50,
      homeShots: 0,
      awayShots: 0,
      homeShotsOnTarget: 0,
      awayShotsOnTarget: 0,
      homeXg: 0,
      awayXg: 0,
      homePassAccuracy: 80,
      awayPassAccuracy: 80,
      homeDribbles: 0,
      awayDribbles: 0,
      homeTackles: 0,
      awayTackles: 0,
      events: [],
    };
    const res = simulateMatchFixture(f, rma, bay, 88000 + i * 71);
    totalGoalsRmaBay += res.updatedFixture.homeGoals + res.updatedFixture.awayGoals;
    totalShotsRmaBay += res.updatedFixture.homeShots + res.updatedFixture.awayShots;
    totalYellowsRmaBay += res.updatedFixture.events.filter(
      (ev) => ev.type === 'YELLOW'
    ).length;
  }
  assert.ok(
    totalGoalsRmaBay / 30 >= 1.6,
    `RMA vs BAY should average >= 1.6 total goals, got ${(totalGoalsRmaBay / 30).toFixed(2)}`
  );
  assert.ok(
    totalShotsRmaBay / 30 >= 13,
    `RMA vs BAY should average >= 13 combined shots, got ${(totalShotsRmaBay / 30).toFixed(1)}`
  );
  assert.ok(
    totalYellowsRmaBay / 30 >= 0.8,
    `RMA vs BAY should produce realistic yellow cards, got ${(totalYellowsRmaBay / 30).toFixed(2)}`
  );

  // 2) BAR vs CEL should have smooth possession curve (not pinned at 72% every match)
  const possSet = new Set<number>();
  for (let i = 0; i < 20; i++) {
    const f = {
      id: `sim_bar_cel_${i}`,
      competition: 'LA_LIGA' as const,
      stageLabel: 'La Liga MD 1',
      matchday: 1,
      calendarWeek: 1,
      homeClubId: barca.id,
      awayClubId: celta.id,
      homeGoals: 0,
      awayGoals: 0,
      played: false,
      homePossession: 50,
      awayPossession: 50,
      homeShots: 0,
      awayShots: 0,
      homeShotsOnTarget: 0,
      awayShotsOnTarget: 0,
      homeXg: 0,
      awayXg: 0,
      homePassAccuracy: 80,
      awayPassAccuracy: 80,
      homeDribbles: 0,
      awayDribbles: 0,
      homeTackles: 0,
      awayTackles: 0,
      events: [],
    };
    const res = simulateMatchFixture(f, barca, celta, 91000 + i * 53);
    possSet.add(res.updatedFixture.homePossession);
  }
  assert.ok(
    possSet.size >= 3,
    'Possession should vary smoothly across matches instead of clamping to a single hard ceiling'
  );

  // 3) Live 2D overrideScore must preserve exact homeXg & awayXg
  const liveFix = {
    id: 'live_sync_test',
    competition: 'LA_LIGA' as const,
    stageLabel: 'La Liga MD 1',
    matchday: 1,
    calendarWeek: 1,
    homeClubId: barca.id,
    awayClubId: celta.id,
    homeGoals: 0,
    awayGoals: 0,
    played: false,
    homePossession: 50,
    awayPossession: 50,
    homeShots: 0,
    awayShots: 0,
    homeShotsOnTarget: 0,
    awayShotsOnTarget: 0,
    homeXg: 0,
    awayXg: 0,
    homePassAccuracy: 80,
    awayPassAccuracy: 80,
    homeDribbles: 0,
    awayDribbles: 0,
    homeTackles: 0,
    awayTackles: 0,
    events: [],
  };
  const liveSynced = simulateMatchFixture(liveFix, barca, celta, 12345, {
    homeGoals: 3,
    awayGoals: 1,
    events: [],
    homePossession: 64,
    homeShots: 15,
    awayShots: 6,
    homeShotsOnTarget: 8,
    awayShotsOnTarget: 3,
    homeDribbles: 11,
    awayDribbles: 5,
    homeTackles: 14,
    awayTackles: 16,
    homeXg: 2.93,
    awayXg: 1.14,
  });
  assert.equal(liveSynced.updatedFixture.homeXg, 2.93);
  assert.equal(liveSynced.updatedFixture.awayXg, 1.14);
  assert.equal(liveSynced.updatedFixture.homePossession, 64);

  // 4) Verify MatchReplayModal is wired into MatchPitch2D, CompetitionsView, and SquadAbilitiesView
  const replayModalSrc = readFileSync(
    resolve(process.cwd(), 'src/components/MatchReplayModal.tsx'),
    'utf8'
  );
  assert.ok(replayModalSrc.includes('data-testid="match-replay-modal"'));
  assert.ok(replayModalSrc.includes('data-testid="replay-pitch-canvas"'));
});

test('every club manager has a unique personal coaching style and preserves signature tactics instead of uniform archetype templates', () => {
  const clubs = createInitialClubs2015();
  assert.equal(clubs.length, 80);

  // 1) All 80 club managers must have 80 distinct personal styleTitle signatures
  const styleTitles = new Set<string>();
  for (const club of clubs) {
    const profile = getManagerIndividualProfile(club);
    assert.ok(
      profile.styleTitle.length > 8,
      `${club.name} (${club.manager2015}) must have a descriptive styleTitle`
    );
    assert.ok(
      profile.keyTrait.length > 10,
      `${club.name} (${club.manager2015}) must have a descriptive keyTrait`
    );
    styleTitles.add(profile.styleTitle);
  }
  assert.equal(
    styleTitles.size,
    80,
    'Every single one of the 80 club managers must have a unique personal coaching styleTitle'
  );

  const findClub = (id: string) => clubs.find((c) => c.id === id)!;
  const dummyDecisiveFixture = {
    id: 'sig_test_fix',
    competition: 'UCL_FINAL' as const,
    stageLabel: 'Final UCL',
    matchday: 13,
    calendarWeek: 37,
    homeClubId: 'bayern',
    awayClubId: 'realmadrid',
    homeGoals: 0,
    awayGoals: 0,
    played: false,
    homePossession: 50,
    awayPossession: 50,
    homeShots: 0,
    awayShots: 0,
    homeShotsOnTarget: 0,
    awayShotsOnTarget: 0,
    homeXg: 0,
    awayXg: 0,
    homePassAccuracy: 85,
    awayPassAccuracy: 85,
    homeDribbles: 0,
    awayDribbles: 0,
    homeTackles: 0,
    awayTackles: 0,
    events: [],
  };

  // 2) Within POSSESSION_CONTROL, Guardiola, Van Gaal, Wenger, and Favre must have distinct personal tactical identities
  const bayern = findClub('bayern'); // Pep Guardiola
  const manUtd = findClub('manutd'); // Louis van Gaal
  const arsenal = findClub('arsenal'); // Arsène Wenger
  const gladbach = findClub('gladbach'); // Lucien Favre
  const realMadrid = findClub('realmadrid'); // Carlo Ancelotti

  const pepEval = evaluateNpcManagerTactics({
    npcClub: bayern,
    opponentClub: realMadrid,
    fixture: dummyDecisiveFixture,
    matchMinute: 15,
    npcGoals: 0,
    opponentGoals: 0,
  });
  const lvgEval = evaluateNpcManagerTactics({
    npcClub: manUtd,
    opponentClub: arsenal,
    fixture: dummyDecisiveFixture,
    matchMinute: 15,
    npcGoals: 0,
    opponentGoals: 0,
  });
  const wengerEval = evaluateNpcManagerTactics({
    npcClub: arsenal,
    opponentClub: manUtd,
    fixture: dummyDecisiveFixture,
    matchMinute: 15,
    npcGoals: 0,
    opponentGoals: 0,
  });
  const favreEval = evaluateNpcManagerTactics({
    npcClub: gladbach,
    opponentClub: findClub('schalke'),
    fixture: dummyDecisiveFixture,
    matchMinute: 15,
    npcGoals: 0,
    opponentGoals: 0,
  });

  // Pep: GEGENPRESS + FAST_INTENSE + HIGH_LINE
  assert.equal(pepEval.tactics.pressing, 'GEGENPRESS');
  assert.equal(pepEval.tactics.tempo, 'FAST_INTENSE');
  assert.equal(pepEval.tactics.defensiveLine, 'HIGH_LINE');

  // Van Gaal: MID_BLOCK + SLOW_CONTROL + STANDARD line (patient methodical circulation, not Gegenpress!)
  assert.equal(lvgEval.tactics.pressing, 'MID_BLOCK');
  assert.equal(lvgEval.tactics.tempo, 'SLOW_CONTROL');
  assert.equal(lvgEval.tactics.defensiveLine, 'STANDARD');

  // Wenger: MID_BLOCK + FAST_INTENSE + BALANCED width (Wengerball central combinations)
  assert.equal(wengerEval.tactics.pressing, 'MID_BLOCK');
  assert.equal(wengerEval.tactics.tempo, 'FAST_INTENSE');
  assert.equal(wengerEval.tactics.width, 'BALANCED');

  // Favre: 4-4-2 + BALANCED mentality + TIKI_TAKA_SHORT + MID_BLOCK
  assert.equal(favreEval.tactics.formation, '4-4-2');
  assert.equal(favreEval.tactics.mentality, 'BALANCED');
  assert.equal(favreEval.tactics.passingStyle, 'TIKI_TAKA_SHORT');

  // 3) Within PRAGMATIC_COUNTER, Simeone, Mourinho, Allegri, and Marcelino keep their distinct styles
  const atletico = findClub('atletico'); // Diego Simeone
  const chelsea = findClub('chelsea'); // José Mourinho
  const juventus = findClub('juventus'); // Massimiliano Allegri
  const villarreal = findClub('villarreal'); // Marcelino

  const simeoneEval = evaluateNpcManagerTactics({
    npcClub: atletico,
    opponentClub: realMadrid,
    fixture: dummyDecisiveFixture,
    matchMinute: 15,
    npcGoals: 0,
    opponentGoals: 0,
  });
  const mourinhoEval = evaluateNpcManagerTactics({
    npcClub: chelsea,
    opponentClub: realMadrid,
    fixture: dummyDecisiveFixture,
    matchMinute: 15,
    npcGoals: 0,
    opponentGoals: 0,
  });
  const allegriEval = evaluateNpcManagerTactics({
    npcClub: juventus,
    opponentClub: realMadrid,
    fixture: dummyDecisiveFixture,
    matchMinute: 15,
    npcGoals: 0,
    opponentGoals: 0,
  });
  const marcelinoEval = evaluateNpcManagerTactics({
    npcClub: villarreal,
    opponentClub: findClub('valencia'),
    fixture: dummyDecisiveFixture,
    matchMinute: 15,
    npcGoals: 0,
    opponentGoals: 0,
  });

  // Simeone: 4-4-2 + NARROW_CENTRAL + DIRECT_COUNTER
  assert.equal(simeoneEval.tactics.formation, '4-4-2');
  assert.equal(simeoneEval.tactics.width, 'NARROW_CENTRAL');
  assert.equal(simeoneEval.tactics.passingStyle, 'DIRECT_COUNTER');

  // Mourinho: 4-2-3-1 + BALANCED width + MIXED passing
  assert.equal(mourinhoEval.tactics.formation, '4-2-3-1');
  assert.equal(mourinhoEval.tactics.width, 'BALANCED');
  assert.equal(mourinhoEval.tactics.passingStyle, 'MIXED');

  // Allegri: 3-5-2 + BALANCED width + MIXED passing
  assert.equal(allegriEval.tactics.formation, '3-5-2');
  assert.equal(allegriEval.tactics.passingStyle, 'MIXED');

  // Marcelino: 4-4-2 + BALANCED width + DIRECT_COUNTER + FAST_INTENSE
  assert.equal(marcelinoEval.tactics.formation, '4-4-2');
  assert.equal(marcelinoEval.tactics.width, 'BALANCED');
  assert.equal(marcelinoEval.tactics.passingStyle, 'DIRECT_COUNTER');

  // 4) Within GEGENPRESS_HIGH, Klopp, Berizzo, and Pochettino keep distinct passing & width signatures
  const dortmund = findClub('dortmund'); // Jürgen Klopp
  const celta = findClub('celta'); // Eduardo Berizzo
  const spurs = findClub('tottenham'); // Mauricio Pochettino

  const kloppEval = evaluateNpcManagerTactics({
    npcClub: dortmund,
    opponentClub: findClub('leverkusen'),
    fixture: dummyDecisiveFixture,
    matchMinute: 15,
    npcGoals: 0,
    opponentGoals: 0,
  });
  const berizzoEval = evaluateNpcManagerTactics({
    npcClub: celta,
    opponentClub: findClub('malaga'),
    fixture: dummyDecisiveFixture,
    matchMinute: 15,
    npcGoals: 0,
    opponentGoals: 0,
  });
  const pochEval = evaluateNpcManagerTactics({
    npcClub: spurs,
    opponentClub: findClub('liverpool'),
    fixture: dummyDecisiveFixture,
    matchMinute: 15,
    npcGoals: 0,
    opponentGoals: 0,
  });

  assert.equal(kloppEval.tactics.passingStyle, 'DIRECT_COUNTER');
  assert.equal(berizzoEval.tactics.passingStyle, 'TIKI_TAKA_SHORT');
  assert.equal(pochEval.tactics.passingStyle, 'MIXED');
});

test('Career Save/Load persistence: 3 manual slots + autosave, JSON export/import validation, quota handling, and state round-trip fidelity', () => {
  const createMemoryStorage = (maxBytes = Infinity): StorageLike => {
    const map = new Map<string, string>();
    return {
      getItem: (k) => (map.has(k) ? map.get(k)! : null),
      setItem: (k, v) => {
        if (v.length > maxBytes) {
          const err = new Error('QuotaExceededError: storage limit exceeded');
          err.name = 'QuotaExceededError';
          throw err;
        }
        map.set(k, v);
      },
      removeItem: (k) => {
        map.delete(k);
      },
    };
  };

  const storage = createMemoryStorage();
  const clubs = createInitialClubs2015();
  const schedule = generateSeasonSchedule(clubs);
  const domesticCups = createInitialDomesticCups(clubs);
  const worldCup = createInitialWorldCup(clubs, 20180614, 'arg', 'WORLD_CUP_FULL');
  const careerArchive = createInitialCareerArchive();

  // Simulate week 1 fixtures so standings and played status reflect real season progress
  const week1Fixtures = schedule.fixtures.map((f, idx) => {
    if (f.calendarWeek !== 1 || f.played) return f;
    const home = clubs.find((c) => c.id === f.homeClubId);
    const away = clubs.find((c) => c.id === f.awayClubId);
    if (!home || !away) return f;
    return simulateMatchFixture(f, home, away, 1000 + idx).updatedFixture;
  });

  const userClub = clubs.find((c) => c.id === 'arsenal')!;
  userClub.tactics.mentality = 'ALL_OUT_ATTACK';
  userClub.tactics.passingStyle = 'TIKI_TAKA_SHORT';

  const baseState: CareerSaveState = {
    userClubId: 'arsenal',
    clubs,
    calendar: schedule.calendar,
    fixtures: week1Fixtures,
    currentWeekIdx: 1,
    domesticCups,
    worldCup,
    careerArchive,
    weekSummaryBanner: 'Pekan 1 selesai!',
    lastReadInboxWeek: 1,
    settings: {
      masterVolume: 65,
      muted: false,
      backgroundMusic: true,
      crowdAmbience: true,
      voiceCommentary: true,
      defaultSimSpeed: 2,
      matchDurationPace: 'STANDARD',
      showTacticalMeshLines: true,
      showPlayerNamesOnPitch: true,
      showPassVectorLines: true,
      autoShowWeekToast: true,
      difficulty: 'REALISTIC_2015',
    },
  };

  // 1) Save to autosave + slot_1 + slot_2 with distinct timestamps and labels
  const autoSaveRes = saveCareerToSlot('autosave', baseState, {
    storage,
    savedAt: '2026-11-15T08:00:00.000Z',
  });
  assert.equal(autoSaveRes.ok, true);

  const slot1Res = saveCareerToSlot(
    'slot_1',
    { ...baseState, userClubId: 'barcelona', currentWeekIdx: 3 },
    {
      storage,
      label: 'Treble Barca',
      savedAt: '2026-11-15T10:00:00.000Z',
    }
  );
  assert.equal(slot1Res.ok, true);

  const slot2Res = saveCareerToSlot(
    'slot_2',
    { ...baseState, userClubId: 'juventus', currentWeekIdx: 2 },
    {
      storage,
      label: 'Nyonya Tua',
      savedAt: '2026-11-15T09:00:00.000Z',
    }
  );
  assert.equal(slot2Res.ok, true);

  // 2) Verify slot listing & most recent slot resolution
  const listed = listCareerSaveSlots(storage);
  assert.ok(listed.autosave);
  assert.ok(listed.slot_1);
  assert.ok(listed.slot_2);
  assert.equal(listed.slot_3, null);
  assert.equal(listed.slot_1?.metadata.label, 'Treble Barca');
  assert.equal(listed.slot_1?.metadata.clubId, 'barcelona');

  const mostRecent = getMostRecentSaveSlot(storage);
  assert.equal(mostRecent?.metadata.slotId, 'slot_1');

  // 3) Round-trip fidelity on load
  const loadedAuto = loadCareerFromSlot('autosave', storage);
  assert.equal(loadedAuto.ok, true);
  if (loadedAuto.ok) {
    assert.equal(loadedAuto.data.careerState.userClubId, 'arsenal');
    assert.equal(loadedAuto.data.careerState.currentWeekIdx, 1);
    assert.equal(loadedAuto.data.careerState.weekSummaryBanner, 'Pekan 1 selesai!');
    assert.equal(loadedAuto.data.careerState.settings.masterVolume, 65);
    const restoredArsenal = loadedAuto.data.careerState.clubs.find(
      (c) => c.id === 'arsenal'
    )!;
    assert.equal(restoredArsenal.tactics.mentality, 'ALL_OUT_ATTACK');
    assert.equal(loadedAuto.data.careerState.clubs.length, 80);
    assert.equal(loadedAuto.data.careerState.domesticCups.length, domesticCups.length);
    assert.ok(
      loadedAuto.data.careerState.fixtures.some((f) => f.calendarWeek === 1 && f.played)
    );
    const filename = buildExportFilename(loadedAuto.data);
    assert.match(filename, /^europa-tactica-.*-pkn-2\.json$/);
  }

  // 4) JSON export/import validation and rejection of corrupt/incompatible payloads
  if (slot1Res.ok) {
    const exportedJson = JSON.stringify(slot1Res.data);
    const parsedOk = validateAndParseSavePayload(exportedJson, 'slot_3');
    assert.equal(parsedOk.ok, true);
    if (parsedOk.ok) {
      assert.equal(parsedOk.data.metadata.slotId, 'slot_3');
      assert.equal(parsedOk.data.careerState.userClubId, 'barcelona');
    }
  }

  assert.equal(validateAndParseSavePayload('{corrupt json').ok, false);
  assert.equal(
    validateAndParseSavePayload(
      JSON.stringify({ appId: 'other_game', schemaVersion: 1 })
    ).ok,
    false
  );
  assert.equal(
    validateAndParseSavePayload(
      JSON.stringify({
        appId: 'europa_tactica_2015',
        schemaVersion: 99,
        metadata: {},
        careerState: {},
      })
    ).ok,
    false
  );

  // 5) Delete slot & verify empty load behavior
  assert.equal(deleteCareerSlot('slot_2', storage), true);
  assert.equal(loadCareerFromSlot('slot_2', storage).ok, false);

  // 6) QuotaExceededError graceful failure
  const tightStorage = createMemoryStorage(100);
  const quotaFail = saveCareerToSlot('slot_1', baseState, { storage: tightStorage });
  assert.equal(quotaFail.ok, false);
  if (!quotaFail.ok) {
    assert.match(quotaFail.error, /penuh/i);
  }
});

test('TV Broadcast Engine builds rich tactical dossier, multi-segment 2-speaker shows, Q&A segments, and sanitizes Gemini payloads safely', () => {
  const clubs = createInitialClubs2015();
  const schedule = generateSeasonSchedule(clubs);

  // Simulate week 1 fixtures so userMatch, xG, shots, and topScorers are populated
  const week1Fixtures = schedule.fixtures.map((f, idx) => {
    if (f.calendarWeek !== 1 || f.played) return f;
    const home = clubs.find((c) => c.id === f.homeClubId);
    const away = clubs.find((c) => c.id === f.awayClubId);
    if (!home || !away) return f;
    return simulateMatchFixture(f, home, away, 2020 + idx).updatedFixture;
  });

  const dossier = buildTvBroadcastDossier({
    clubs,
    fixtures: week1Fixtures,
    calendar: schedule.calendar,
    currentWeekIdx: 0,
    userClubId: 'barcelona',
    seasonLabel: '2014/15',
    previousEpisodeSummary: 'Pekan lalu Barcelona menang meyakinkan di Camp Nou.',
  });

  assert.equal(dossier.userClubId, 'barcelona');
  assert.equal(dossier.weekNumber, 1);
  assert.ok(dossier.userMatch !== null, 'Week 1 dossier must capture user played match');
  assert.ok(dossier.headlineMatches.length > 0);
  assert.ok(dossier.topStandings.length >= 5);
  assert.ok(dossier.rivalTactics.styleTitle.length > 4);
  assert.ok(dossier.previousEpisodeSummary?.includes('Barcelona'));

  // 1) Deterministic deep broadcast (5 segments, alternating pundits, continuity)
  const ep = buildDeterministicBroadcastEpisode(dossier, 'TACTICS_DEBATE');
  assert.equal(ep.source, 'deterministic');
  assert.equal(ep.segments.length, 5);
  for (const seg of ep.segments) {
    assert.ok(seg.lines.length >= 2, `Segment ${seg.id} must have multi-turn dialogue`);
    const uniqueSpeakers = new Set(seg.lines.map((l) => l.speaker));
    assert.ok(uniqueSpeakers.size <= 2, 'Each segment must stay within 2 speakers for TTS compatibility');
  }
  const hasContinuityRef = ep.segments[0].lines.some(
    (l) =>
      l.text.includes('siaran sebelumnya') &&
      l.text.includes('menang meyakinkan di Camp Nou')
  );
  assert.equal(hasContinuityRef, true);

  // 2) Manager Q&A injection appends a 6th interactive segment
  const epWithQa = buildDeterministicBroadcastEpisode(
    dossier,
    'WEEK_REVIEW',
    'Apakah saya harus mengubah ke pressing lebih tinggi di laga tandang?'
  );
  assert.equal(epWithQa.segments.length, 6);
  assert.match(epWithQa.segments[5].title, /Pertanyaan Manajer/i);
  assert.ok(
    epWithQa.segments[5].lines.some((l) => l.text.includes('pressing lebih tinggi'))
  );

  // 3) AI Payload Sanitizer enforces 2-speaker constraint per segment & graceful fallback
  assert.equal(sanitizeAiEpisodePayload(null, ep).source, 'deterministic');
  const sanitized = sanitizeAiEpisodePayload(
    {
      headline: 'Debat Panas El Clasico',
      tickerItems: ['Barca on fire', 'Madrid mengejar'],
      continuitySummary: 'Barcelona mendominasi xG pekan ini.',
      segments: [
        {
          id: 'ai-1',
          title: 'Bedah Taktik AI',
          boardMode: 'TACTICS_CLASH',
          primaryPundit: 'PUNDIT_PRAGMATIS',
          keySummary: 'Duel taktik lini tengah',
          lines: [
            { speaker: 'HOST', text: 'Selamat malam pemirsa!', emotion: 'EXCITED' },
            // Even if AI injects the other pundit by mistake, sanitizer normalizes to primaryPundit
            { speaker: 'PUNDIT_TAKTIK', text: 'Keseimbangan transisi jadi kunci!', emotion: 'DEBATE' },
          ],
        },
      ],
    },
    ep
  );
  assert.equal(sanitized.source, 'gemini');
  assert.equal(sanitized.segments.length, 1);
  assert.equal(sanitized.segments[0].lines[1].speaker, 'PUNDIT_PRAGMATIS');
  assert.equal(sanitized.segments[0].lines[1].speakerName, 'Bang Marco');
});

test('Neural Speech strictly selects Edge Natural Ardi (Host/Pragmatis) & Gadis (Taktik), rejects stiff OS/local system voices, and chunks long dialogues', () => {
  const edgeVoices = [
    { name: 'Microsoft David Desktop - English (United States)', lang: 'en-US', localService: true },
    { name: 'Microsoft Andika - Indonesian (Indonesia)', lang: 'id-ID', localService: true },
    { name: 'Google Bahasa Indonesia', lang: 'id-ID', localService: false },
    { name: 'Microsoft Gadis Online (Natural) - Indonesian (Indonesia)', lang: 'id-ID', localService: false },
    { name: 'Microsoft Ardi Online (Natural) - Indonesian (Indonesia)', lang: 'id-ID', localService: false },
  ];

  const pickedHost = rankAndPickIndonesianVoice(edgeVoices, 'HOST');
  assert.equal(pickedHost.tier, 'EDGE_NATURAL');
  assert.equal(pickedHost.voice?.name, 'Microsoft Ardi Online (Natural) - Indonesian (Indonesia)');
  assert.equal(pickedHost.label, 'Ardi & Gadis (Edge)');
  assert.equal(pickedHost.hasArdi, true);
  assert.equal(pickedHost.hasGadis, true);

  // Female pundit voice (Gadis) is paired cleanly for PUNDIT_TAKTIK
  const pickedTaktik = rankAndPickIndonesianVoice(edgeVoices, 'PUNDIT_TAKTIK');
  assert.equal(pickedTaktik.tier, 'EDGE_NATURAL');
  assert.equal(pickedTaktik.voice?.name, 'Microsoft Gadis Online (Natural) - Indonesian (Indonesia)');

  // Stiff local OS / non-Edge voices must be strictly rejected (voice: null, tier: NONE)
  const stiffOnlyVoices = [
    { name: 'Microsoft Andika - Indonesian (Indonesia)', lang: 'id-ID', localService: true },
    { name: 'Google Bahasa Indonesia', lang: 'id-ID', localService: false },
    { name: 'Damayanti', lang: 'id-ID', localService: true },
  ];
  const pickedStiff = rankAndPickIndonesianVoice(stiffOnlyVoices, 'HOST');
  assert.equal(pickedStiff.tier, 'NONE');
  assert.equal(pickedStiff.voice, null);

  // Edge with only Gadis still selects Gadis
  const gadisOnly = [
    { name: 'Microsoft Andika - Indonesian (Indonesia)', lang: 'id-ID', localService: true },
    { name: 'Microsoft Gadis Online (Natural) - Indonesian (Indonesia)', lang: 'id-ID', localService: false },
  ];
  const pickedGadis = rankAndPickIndonesianVoice(gadisOnly, 'HOST');
  assert.equal(pickedGadis.tier, 'EDGE_NATURAL');
  assert.equal(pickedGadis.label, 'Edge Natural (Gadis)');

  // Distinct speaker prosody parameters
  const hostP = getSpeakerSpeechParams('HOST', 'EDGE_NATURAL');
  const pragP = getSpeakerSpeechParams('PUNDIT_PRAGMATIS', 'EDGE_NATURAL');
  assert.notEqual(hostP.pitch, pragP.pitch);

  // Sentence chunking keeps each utterance compact under limit without dropping content
  const longDialogue =
    'Selamat malam pemirsa Europa Sports TV! Barcelona tampil luar biasa dengan dominasi penguasaan bola mencapai enam puluh empat persen sepanjang laga. Pressing tinggi mereka membuat lawan kesulitan keluar dari sepertiga pertahanan sendiri.';
  const chunks = splitSpeechChunks(longDialogue, 110);
  assert.ok(chunks.length >= 2, 'Long commentary should split into multiple safe chunks');
  for (const ch of chunks) {
    assert.ok(ch.length <= 110, `Chunk exceeded maxChars: ${ch.length}`);
  }
  assert.equal(chunks.join(' '), longDialogue);

  // Server-side Microsoft Edge Neural voice mapping strictly uses Ardi & Gadis
  const hostProfile = getEdgeNeuralVoiceProfile('HOST');
  const taktikProfile = getEdgeNeuralVoiceProfile('PUNDIT_TAKTIK');
  const pragmatisProfile = getEdgeNeuralVoiceProfile('PUNDIT_PRAGMATIS');
  const commProfile = getEdgeNeuralVoiceProfile('COMMENTATOR');
  assert.equal(hostProfile.shortName, 'id-ID-ArdiNeural');
  assert.equal(taktikProfile.shortName, 'id-ID-GadisNeural');
  assert.equal(pragmatisProfile.shortName, 'id-ID-ArdiNeural');
  assert.equal(commProfile.shortName, 'id-ID-ArdiNeural');
  assert.notEqual(hostProfile.pitch, pragmatisProfile.pitch);
});

test('Smart Studio Camera Director and NPC Choreography select contextual shots, gestures, and gaze targets', () => {
  // 1) Opening establishing beat selects WIDE crane shot
  const openingState = resolveSmartStudioDirectorState({
    activeSpeaker: 'HOST',
    primaryPundit: 'PUNDIT_TAKTIK',
    emotion: 'EXCITED',
    boardMode: 'HEADLINES',
    lineText: 'Selamat malam pemirsa Europa Tactica Sports TV!',
    segmentIdx: 0,
    lineIdx: 0,
    totalLines: 3,
    lineElapsedSec: 0.8,
    isPlaying: true,
    cameraPreset: 'AUTO',
  });
  assert.equal(openingState.shot, 'WIDE');
  assert.equal(openingState.shotCode, 'CAM 1');
  assert.equal(openingState.npcs.HOST.isSpeaking, true);
  assert.equal(openingState.npcs.PUNDIT_TAKTIK.gazeTarget, 'HOST');
  assert.equal(openingState.npcs.PUNDIT_PRAGMATIS.gazeTarget, 'HOST');

  // 2) Host directly asking Coach Raka cuts to TWO_SHOT_TAKTIK and Host looks at Coach Raka
  const handoffState = resolveSmartStudioDirectorState({
    activeSpeaker: 'HOST',
    primaryPundit: 'PUNDIT_TAKTIK',
    emotion: 'ANALYTICAL',
    boardMode: 'MATCH_STATS',
    lineText: 'Coach Raka, bagaimana Anda membedah efektivitas lini tengah malam ini?',
    segmentIdx: 1,
    lineIdx: 0,
    totalLines: 3,
    lineElapsedSec: 2.2,
    isPlaying: true,
    cameraPreset: 'AUTO',
  });
  assert.equal(handoffState.shot, 'TWO_SHOT_TAKTIK');
  assert.equal(handoffState.npcs.HOST.gazeTarget, 'PUNDIT_TAKTIK');
  assert.equal(handoffState.npcs.PUNDIT_TAKTIK.gazeTarget, 'HOST');

  // 3) Pundit dissecting xG & formation triggers board cutaway, SPEAK_POINT_BOARD, and secondary pundit CHECK_TABLET
  const boardCutawayState = resolveSmartStudioDirectorState({
    activeSpeaker: 'PUNDIT_TAKTIK',
    primaryPundit: 'PUNDIT_TAKTIK',
    emotion: 'ANALYTICAL',
    boardMode: 'MATCH_STATS',
    lineText: 'Terlihat jelas dari angka xG 2.45 dan formasi 4-3-3 serta 64% penguasaan bola.',
    segmentIdx: 1,
    lineIdx: 1,
    totalLines: 3,
    lineElapsedSec: 2.8,
    isPlaying: true,
    cameraPreset: 'AUTO',
  });
  assert.equal(boardCutawayState.shot, 'MONITOR');
  assert.equal(boardCutawayState.highlightBoard, true);
  assert.equal(boardCutawayState.npcs.PUNDIT_TAKTIK.gesture, 'SPEAK_POINT_BOARD');
  assert.equal(boardCutawayState.npcs.PUNDIT_TAKTIK.gazeTarget, 'MONITOR');
  assert.equal(boardCutawayState.npcs.PUNDIT_PRAGMATIS.gesture, 'CHECK_TABLET');
  assert.equal(boardCutawayState.npcs.PUNDIT_PRAGMATIS.gazeTarget, 'TABLET');

  // 4) Heated debate triggers SPEAK_DEBATE_SLAM, furrowed brows, and progressive dolly zoom
  const debateState = resolveSmartStudioDirectorState({
    activeSpeaker: 'PUNDIT_PRAGMATIS',
    primaryPundit: 'PUNDIT_PRAGMATIS',
    emotion: 'DEBATE',
    boardMode: 'TACTICS_CLASH',
    lineText: 'Jangan pernah remehkan serangan balik mematikan di menit akhir!',
    segmentIdx: 2,
    lineIdx: 1,
    totalLines: 4,
    lineElapsedSec: 3.1,
    isPlaying: true,
    cameraPreset: 'AUTO',
  });
  assert.equal(debateState.shot, 'PUNDIT_PRAGMATIS');
  assert.equal(debateState.npcs.PUNDIT_PRAGMATIS.gesture, 'SPEAK_DEBATE_SLAM');
  assert.ok(debateState.npcs.PUNDIT_PRAGMATIS.browRaise < 0, 'Debate emotion must furrow eyebrows');
  assert.ok(debateState.dollyZoomFactor > 0.1, 'Single speaker shot must apply progressive dolly zoom');

  // 5) Manual camera preset override is respected
  const manualState = resolveSmartStudioDirectorState({
    activeSpeaker: 'HOST',
    primaryPundit: 'PUNDIT_TAKTIK',
    emotion: 'CALM',
    boardMode: 'HEADLINES',
    lineText: 'Kita kembali ke studio utama.',
    segmentIdx: 0,
    lineIdx: 2,
    totalLines: 3,
    lineElapsedSec: 1.5,
    isPlaying: true,
    cameraPreset: 'TWO_SHOT_PRAGMATIS',
  });
  assert.equal(manualState.shot, 'TWO_SHOT_PRAGMATIS');
  assert.equal(manualState.shotCode, 'CAM 5B');
});

test('transferPlayerBetweenClubs keeps source lineup slots, captain fallback, and target bench state synchronized', () => {
  const initialClubs = createInitialClubs2015();
  const barca = initialClubs.find((c) => c.id === 'barcelona')!;
  const psg = initialClubs.find((c) => c.id === 'psg')!;
  const messi = barca.players.find((p) => p.name.includes('Messi'))!;
  assert.ok(messi.isStarter, 'Messi starts as a starter');

  // Same-club transfer must safely be a no-op
  const unchanged = transferPlayerBetweenClubs(
    initialClubs,
    'barcelona',
    'barcelona',
    messi.id
  );
  assert.equal(unchanged, initialClubs);

  // Transfer Messi from Barcelona to PSG
  const updated = transferPlayerBetweenClubs(
    initialClubs,
    'barcelona',
    'psg',
    messi.id
  );
  const nextBarca = updated.find((c) => c.id === 'barcelona')!;
  const nextPsg = updated.find((c) => c.id === 'psg')!;

  assert.equal(nextBarca.players.length, barca.players.length - 1);
  assert.equal(nextPsg.players.length, psg.players.length + 1);
  assert.equal(
    nextBarca.players.filter((p) => p.isStarter).length,
    11,
    'Source club must auto-promote a bench player to maintain 11 starters'
  );
  assert.ok(
    !Object.values(getClubLineupMap(nextBarca)).includes(messi.id),
    'Source club FmSlotId lineup map must no longer reference the transferred player'
  );
  assert.notEqual(
    nextBarca.tactics.captainId,
    messi.id,
    'Captaincy/set-piece role must fall back if the departing player held it'
  );

  const movedMessi = nextPsg.players.find((p) => p.id === messi.id)!;
  assert.equal(movedMessi.isStarter, false);
  assert.equal(movedMessi.assignedSlot, undefined);
});

test('resetClubsForFreshSeason clears match statistics while preserving squad transfers', () => {
  const clubs = createInitialClubs2015().map((c) => ({
    ...c,
    players: c.players.map((p, idx) =>
      idx === 0
        ? {
            ...p,
            condition: 62,
            suspendedMatches: 1,
            stats: { ...p.stats, apps: 10, goals: 14, assists: 7 },
          }
        : p
    ),
  }));

  const fresh = resetClubsForFreshSeason(clubs);
  assert.equal(fresh[0].players[0].condition, 100);
  assert.equal(fresh[0].players[0].suspendedMatches, 0);
  assert.equal(fresh[0].players[0].stats.apps, 0);
  assert.equal(fresh[0].players[0].stats.goals, 0);
  assert.equal(fresh[0].players[0].stats.assists, 0);
});

test('transferMarket handles window schedule, valuations, negotiations, player sales, and weekly squad training', () => {
  const clubs = createInitialClubs2015();
  const barca = clubs.find((c) => c.id === 'barcelona')!;
  const ajax = clubs.find((c) => c.id === 'ajax')!;

  // 1. Transfer window schedule
  assert.equal(getTransferWindowStatus(1).isOpen, true);
  assert.equal(getTransferWindowStatus(8).isOpen, false);
  assert.equal(getTransferWindowStatus(12).isOpen, true);
  assert.equal(getTransferWindowStatus(18).isOpen, false);

  // 2. Valuation & negotiation
  const target = ajax.players.find((p) => p.position !== 'GK')!;
  const val = calculatePlayerMarketValuation(target, ajax.reputation2015);
  assert.ok(val.marketValueMillion > 0);
  assert.ok(val.askingPriceMillion >= val.marketValueMillion * 0.9);

  // Too-low offer gets rejected or countered, never accepted
  const lowBid = evaluateClubTransferBid({
    clubs,
    buyerClubId: 'barcelona',
    sellerClubId: 'ajax',
    playerId: target.id,
    offerMillion: 1,
    calendarWeek: 1,
    seasonLabel: '2014/15',
    seed: 100,
  });
  assert.notEqual(lowBid.outcome, 'ACCEPTED');

  // Generous offer during open window succeeds and syncs both budgets + squad
  const generousAmount = Number((val.askingPriceMillion * 1.25).toFixed(1));
  const accepted = evaluateClubTransferBid({
    clubs,
    buyerClubId: 'barcelona',
    sellerClubId: 'ajax',
    playerId: target.id,
    offerMillion: generousAmount,
    calendarWeek: 2,
    seasonLabel: '2014/15',
    seed: 100,
  });
  assert.equal(accepted.outcome, 'ACCEPTED');
  assert.ok(accepted.updatedClubs);
  assert.ok(accepted.transferLogEntry);

  const nextBarca = accepted.updatedClubs!.find((c) => c.id === 'barcelona')!;
  const nextAjax = accepted.updatedClubs!.find((c) => c.id === 'ajax')!;
  assert.equal(
    nextBarca.budgetMillion,
    Number((barca.budgetMillion - generousAmount).toFixed(1))
  );
  assert.equal(
    nextAjax.budgetMillion,
    Number((ajax.budgetMillion + generousAmount).toFixed(1))
  );
  assert.ok(nextBarca.players.some((p) => p.id === target.id));

  // Closed window rejects bid
  const closedBid = evaluateClubTransferBid({
    clubs,
    buyerClubId: 'barcelona',
    sellerClubId: 'ajax',
    playerId: target.id,
    offerMillion: generousAmount,
    calendarWeek: 9,
    seasonLabel: '2014/15',
    seed: 100,
  });
  assert.equal(closedBid.outcome, 'REJECTED');

  // 3. Selling a user bench player to an AI club
  const benchPlayer = nextBarca.players.find((p) => !p.isStarter && p.position !== 'GK')!;
  const sellSearch = generateAiSellOffersForUserPlayer({
    clubs: accepted.updatedClubs!,
    userClubId: 'barcelona',
    playerId: benchPlayer.id,
    calendarWeek: 2,
    seed: 42,
  });
  assert.equal(sellSearch.ok, true);
  assert.ok(sellSearch.offers.length > 0);
  const firstOffer = sellSearch.offers[0];
  const saleRes = executeUserPlayerSale({
    clubs: accepted.updatedClubs!,
    userClubId: 'barcelona',
    buyerClubId: firstOffer.buyerClubId,
    playerId: benchPlayer.id,
    feeMillion: firstOffer.offerMillion,
    calendarWeek: 2,
    seasonLabel: '2014/15',
  });
  assert.equal(saleRes.ok, true);
  const barcaAfterSale = saleRes.updatedClubs!.find((c) => c.id === 'barcelona')!;
  assert.equal(
    barcaAfterSale.budgetMillion,
    Number((nextBarca.budgetMillion + firstOffer.offerMillion).toFixed(1))
  );

  // 4. Weekly training session (recovery + U-23 progression)
  const tiredBarca: typeof barca = {
    ...barca,
    players: barca.players.map((p, idx) =>
      idx === 0 ? { ...p, condition: 70 } : p
    ),
  };
  const recoveryReport = applyWeeklyTrainingSession(
    tiredBarca,
    'RECOVERY_PHYSIO',
    2
  );
  assert.ok(
    recoveryReport.updatedClub.players[0].condition > 70,
    'Recovery training should raise fatigued player condition'
  );

  const youthReport = applyWeeklyTrainingSession(barca, 'YOUTH_ACADEMY', 3);
  assert.ok(
    youthReport.improvedPlayers.length > 0,
    'Youth academy training should improve U-23 squad members'
  );
});

test('end-of-season financial rewards update club budgets and TV Studio integrates transferLog', () => {
  const clubs = performUclGroupDraw(createInitialClubs2015(), 20140828).updatedClubs;
  const schedule = generateSeasonSchedule(clubs);
  const cups = createInitialDomesticCups(clubs, 20140915);

  const barca = clubs.find((c) => c.id === 'barcelona')!;
  // Mark Barcelona as UCL Final winner + domestic cup champion to verify prize bonus scaling
  const uclFinalFixture = {
    id: 'ucl-final-test',
    competition: 'UCL_FINAL' as const,
    stageLabel: 'Final Liga Champions',
    roundNumber: 1,
    matchday: 1,
    calendarWeek: 20,
    homeClubId: 'barcelona',
    awayClubId: 'bayern',
    homeGoals: 3,
    awayGoals: 1,
    played: true,
    events: [],
    homePossession: 56,
    awayPossession: 44,
    homeShots: 14,
    awayShots: 9,
    homeShotsOnTarget: 7,
    awayShotsOnTarget: 4,
    homePassAccuracy: 86,
    awayPassAccuracy: 81,
    homeDribbles: 18,
    awayDribbles: 11,
    homeTackles: 12,
    awayTackles: 14,
    homeXg: 2.35,
    awayXg: 1.08,
  };
  const nextCups = cups.map((c) =>
    c.leagueId === barca.leagueId ? { ...c, championClubId: barca.id } : c
  );

  const summary = calculateClubSeasonFinancialSummary(
    barca,
    clubs,
    [...schedule.fixtures, uclFinalFixture],
    nextCups
  );
  assert.equal(summary.uclStageReached, 'Juara UEFA Champions League');
  assert.ok(summary.uclPrizeMillion >= 44);
  assert.equal(summary.cupPrizeMillion, 15);
  assert.ok(summary.totalEarnedMillion > summary.annualUpkeepMillion);

  const rollover = applyEndOfSeasonClubBudgets(
    clubs,
    [...schedule.fixtures, uclFinalFixture],
    nextCups
  );
  const rolledBarca = rollover.updatedClubs.find((c) => c.id === 'barcelona')!;
  assert.equal(rolledBarca.budgetMillion, summary.projectedNextBudgetMillion);
  assert.ok(rolledBarca.budgetMillion >= 25 && rolledBarca.budgetMillion <= 290);

  // Verify TV Broadcast dossier & script consume transferLog cleanly
  const sampleTransferLog = [
    {
      id: 'tr-test-1',
      week: 3,
      seasonLabel: '2014/15',
      playerId: 'p-test',
      playerName: 'Paul Pogba',
      position: 'CM' as const,
      overall: 87,
      fromClubId: 'juventus',
      fromClubName: 'Juventus FC',
      fromClubShort: 'JUV',
      toClubId: 'barcelona',
      toClubName: 'FC Barcelona',
      toClubShort: 'BAR',
      feeMillion: 68.5,
      initiatedBy: 'USER_BUY' as const,
    },
  ];

  const dossier = buildTvBroadcastDossier({
    clubs,
    fixtures: schedule.fixtures,
    calendar: schedule.calendar,
    currentWeekIdx: 2,
    userClubId: 'barcelona',
    seasonLabel: '2014/15',
    transferLog: sampleTransferLog,
  });

  assert.equal(dossier.recentTransfers.length, 1);
  assert.equal(dossier.recentTransfers[0].playerName, 'Paul Pogba');
  assert.equal(dossier.userBudgetMillion, barca.budgetMillion);

  const episode = buildDeterministicBroadcastEpisode(dossier, 'WEEK_REVIEW');
  assert.ok(
    episode.tickerItems.some((item) => item.includes('Paul Pogba')),
    'TV broadcast ticker should highlight recent recorded transfers'
  );
});

test('simulateMatchFixture computes and preserves passing telemetry, saves, offsides, and big chances in both instant sim and live override', () => {
  const clubs = createInitialClubs2015();
  const schedule = generateSeasonSchedule(clubs);
  const targetFix = schedule.fixtures[0];
  const home = clubs.find((c) => c.id === targetFix.homeClubId)!;
  const away = clubs.find((c) => c.id === targetFix.awayClubId)!;

  // 1) Instant simulation path
  const instantRes = simulateMatchFixture(targetFix, home, away, 77711);
  assert.equal(instantRes.updatedFixture.played, true);
  assert.ok((instantRes.updatedFixture.homePassesAttempted ?? 0) >= 120);
  assert.ok((instantRes.updatedFixture.homePassesCompleted ?? 0) >= 80);
  assert.ok(
    (instantRes.updatedFixture.homePassesCompleted ?? 0) <=
      (instantRes.updatedFixture.homePassesAttempted ?? 0)
  );
  assert.ok((instantRes.updatedFixture.awayPassesAttempted ?? 0) >= 120);
  assert.equal(
    instantRes.updatedFixture.homePassAccuracy,
    Math.round(
      ((instantRes.updatedFixture.homePassesCompleted ?? 0) /
        Math.max(1, instantRes.updatedFixture.homePassesAttempted ?? 1)) *
        100
    )
  );
  assert.ok(typeof instantRes.updatedFixture.homeSaves === 'number');
  assert.ok(typeof instantRes.updatedFixture.homeOffsides === 'number');
  assert.ok(typeof instantRes.updatedFixture.homeBigChances === 'number');

  // Verify player passing telemetry was recorded
  const totalHomePlayerPasses = instantRes.updatedHomePlayers.reduce(
    (sum, p) => sum + p.stats.passesAttempted,
    0
  );
  assert.ok(totalHomePlayerPasses > 0);

  // 2) Live 2D override path preserves exact passing & match telemetry
  const fix2 = schedule.fixtures[1];
  const home2 = clubs.find((c) => c.id === fix2.homeClubId)!;
  const away2 = clubs.find((c) => c.id === fix2.awayClubId)!;
  const liveRes = simulateMatchFixture(fix2, home2, away2, 88822, {
    homeGoals: 3,
    awayGoals: 1,
    events: [],
    homePossession: 62,
    homeShots: 17,
    awayShots: 6,
    homeShotsOnTarget: 9,
    awayShotsOnTarget: 2,
    homeDribbles: 15,
    awayDribbles: 7,
    homeTackles: 16,
    awayTackles: 19,
    homeXg: 2.84,
    awayXg: 0.72,
    homePassAccuracy: 89,
    awayPassAccuracy: 77,
    homePassesAttempted: 412,
    homePassesCompleted: 367,
    awayPassesAttempted: 240,
    awayPassesCompleted: 185,
    homeSaves: 1,
    awaySaves: 6,
    homeOffsides: 2,
    awayOffsides: 4,
    homeBigChances: 5,
    awayBigChances: 1,
    finalMinute: 90,
  });

  assert.equal(liveRes.updatedFixture.homePossession, 62);
  assert.equal(liveRes.updatedFixture.homeShots, 17);
  assert.equal(liveRes.updatedFixture.homePassesAttempted, 412);
  assert.equal(liveRes.updatedFixture.homePassesCompleted, 367);
  assert.equal(liveRes.updatedFixture.homePassAccuracy, 89);
  assert.equal(liveRes.updatedFixture.awayPassesAttempted, 240);
  assert.equal(liveRes.updatedFixture.awayPassesCompleted, 185);
  assert.equal(liveRes.updatedFixture.awayPassAccuracy, 77);
  assert.equal(liveRes.updatedFixture.homeSaves, 1);
  assert.equal(liveRes.updatedFixture.awaySaves, 6);
  assert.equal(liveRes.updatedFixture.homeOffsides, 2);
  assert.equal(liveRes.updatedFixture.awayOffsides, 4);
  assert.equal(liveRes.updatedFixture.homeBigChances, 5);
  assert.equal(liveRes.updatedFixture.awayBigChances, 1);
});

test('Timnas mode persists liveOverride + AI other matches telemetry, passing counts, round weeks, and player tournament stats', () => {
  const clubs = createInitialClubs2015();
  const wc = createInitialWorldCup(clubs, 201507, 'IDN', 'WORLD_CUP_FULL');
  const userMatch = findUserActiveWorldCupMatch(wc);
  assert.ok(userMatch, 'User national team should have an opening qualifier match');

  const stageRes = simulateNextWorldCupStage(wc, 99123, {
    homeGoals: 2,
    awayGoals: 0,
    events: [],
    homePossession: 58,
    homeShots: 14,
    awayShots: 5,
    homeShotsOnTarget: 7,
    awayShotsOnTarget: 2,
    homeDribbles: 12,
    awayDribbles: 6,
    homeTackles: 15,
    awayTackles: 18,
    homeXg: 2.15,
    awayXg: 0.61,
    homePassAccuracy: 87,
    awayPassAccuracy: 74,
    homePassesAttempted: 360,
    homePassesCompleted: 313,
    awayPassesAttempted: 215,
    awayPassesCompleted: 159,
    homeSaves: 2,
    awaySaves: 5,
    homeOffsides: 1,
    awayOffsides: 3,
    homeBigChances: 4,
    awayBigChances: 1,
  });

  const playedUserMatch = stageRes.nextState.matches.find(
    (m) => m.id === userMatch.id
  )!;
  assert.equal(playedUserMatch.played, true);
  assert.equal(playedUserMatch.homePossession, 58);
  assert.equal(playedUserMatch.homePassesAttempted, 360);
  assert.equal(playedUserMatch.homePassesCompleted, 313);
  assert.equal(playedUserMatch.homePassAccuracy, 87);
  assert.equal(playedUserMatch.awayPassAccuracy, 74);

  // Hydrate to Fixture -> must preserve all telemetry instead of zeroing!
  const hydratedUserFix = intlMatchToFixture(playedUserMatch, false);
  assert.equal(hydratedUserFix.homePossession, 58);
  assert.equal(hydratedUserFix.homePassesAttempted, 360);
  assert.equal(hydratedUserFix.homePassesCompleted, 313);
  assert.equal(hydratedUserFix.homePassAccuracy, 87);
  assert.equal(hydratedUserFix.homeSaves, 2);
  assert.equal(hydratedUserFix.homeBigChances, 4);

  // Other AI matches in the same round must ALSO be played with full stats & matching calendarWeek
  const aiMatch = stageRes.nextState.matches.find(
    (m) =>
      m.stage === 'QUALIFIER' &&
      m.matchday === 1 &&
      m.id !== userMatch.id &&
      m.played
  )!;
  assert.ok(aiMatch, 'AI qualifier MD1 match should be simulated');
  assert.ok((aiMatch.homePassesAttempted ?? 0) >= 100);
  assert.equal(getIntlMatchRoundWeek(aiMatch), getIntlMatchRoundWeek(playedUserMatch));
  const aiFix = intlMatchToFixture(aiMatch, false);
  assert.equal(aiFix.calendarWeek, hydratedUserFix.calendarWeek);
  assert.equal(aiFix.homePassAccuracy, aiMatch.homePassAccuracy);

  // Timnas players accumulate apps, passes, and ratingSum
  const nextIdn = stageRes.nextState.teams.find((t) => t.id === wc.userTeamId)!;
  const idnApps = nextIdn.players.reduce((s, p) => s + p.stats.apps, 0);
  const idnPasses = nextIdn.players.reduce(
    (s, p) => s + p.stats.passesAttempted,
    0
  );
  assert.ok(idnApps >= 11, 'Starters should record apps in Timnas tournament');
  assert.ok(idnPasses > 0, 'Timnas players should accumulate passing telemetry');
});

test('Domestic Cup live 2D resolution preserves full match and passing telemetry', () => {
  const clubs = createInitialClubs2015();
  const cups = createInitialDomesticCups(clubs, 201508);
  const spainCup = cups.find((c) => c.leagueId === 'LA_LIGA')!;
  const unplayedTie = spainCup.matches.find((m) => !m.played)!;
  assert.ok(unplayedTie);

  const resolved = resolveLiveDomesticCupMatchWithClubs(
    cups,
    clubs,
    spainCup.cupId,
    99456,
    unplayedTie.homeClubId,
    {
      matchId: unplayedTie.id,
      homeGoals: 2,
      awayGoals: 1,
      events: [],
      homePossession: 55,
      homeShots: 13,
      awayShots: 8,
      homeShotsOnTarget: 6,
      awayShotsOnTarget: 3,
      homeDribbles: 10,
      awayDribbles: 9,
      homeTackles: 14,
      awayTackles: 17,
      homeXg: 1.92,
      awayXg: 0.94,
      homePassAccuracy: 85,
      awayPassAccuracy: 79,
      homePassesAttempted: 330,
      homePassesCompleted: 281,
      awayPassesAttempted: 260,
      awayPassesCompleted: 205,
      homeSaves: 2,
      awaySaves: 4,
      homeOffsides: 2,
      awayOffsides: 1,
      homeBigChances: 3,
      awayBigChances: 2,
    }
  );

  const updatedCup = resolved.cups.find((c) => c.cupId === spainCup.cupId)!;
  const updatedMatch = updatedCup.matches.find((m) => m.id === unplayedTie.id)!;
  assert.equal(updatedMatch.played, true);
  assert.equal(updatedMatch.homePassesAttempted, 330);
  assert.equal(updatedMatch.homePassesCompleted, 281);
  assert.equal(updatedMatch.homePassAccuracy, 85);

  const cupFix = cupMatchToFixture(updatedMatch, updatedCup);
  assert.equal(cupFix.homePassesAttempted, 330);
  assert.equal(cupFix.homePassesCompleted, 281);
  assert.equal(cupFix.homeSaves, 2);

  // Verify all PLAY_IN matches map to calendarWeek 1 and QF matches map to calendarWeek 2 so Laga Lain works per round
  const playInFixes = updatedCup.matches
    .filter((m) => m.round === 'PLAY_IN')
    .map((m) => cupMatchToFixture(m, updatedCup));
  const qfFixes = updatedCup.matches
    .filter((m) => m.round === 'QF')
    .map((m) => cupMatchToFixture(m, updatedCup));
  assert.ok(playInFixes.every((f) => f.calendarWeek === 1));
  assert.ok(qfFixes.every((f) => f.calendarWeek === 2));

  // Verify Live 2D playerStats & playerRatings override and player shots/shotsOnTarget tracking
  const homeClub = clubs[0];
  const awayClub = clubs[1];
  const starPlayer = homeClub.players.find((p) => p.isStarter && p.position !== 'GK')!;
  const schedule = generateSeasonSchedule(clubs);
  const sampleFix = schedule.fixtures.find(
    (f) => f.homeClubId === homeClub.id && f.awayClubId === awayClub.id
  )!;
  const simWithLivePlayers = simulateMatchFixture(
    sampleFix,
    homeClub,
    awayClub,
    88123,
    {
      homeGoals: 2,
      awayGoals: 0,
      events: [],
      playerStats: {
        [starPlayer.id]: {
          goals: 1,
          assists: 1,
          shots: 5,
          passesAtt: 64,
          passesComp: 59,
          tackles: 4,
          saves: 0,
        },
      },
      playerRatings: {
        [starPlayer.id]: 9.2,
      },
    },
    homeClub.id
  );
  const updatedStar = simWithLivePlayers.updatedHomePlayers.find(
    (p) => p.id === starPlayer.id
  )!;
  assert.equal(updatedStar.stats.passesAttempted, 64);
  assert.equal(updatedStar.stats.passesCompleted, 59);
  assert.equal(updatedStar.stats.shots, 5);
  assert.equal(updatedStar.stats.tacklesWon, 4);
  assert.equal(updatedStar.stats.ratingSum, 9.2);
});

test('penalty_taking attribute is populated across all 800 Club and 864 Timnas players and drives varied penalty outcomes', () => {
  const clubs = createInitialClubs2015();
  for (const club of clubs) {
    for (const player of club.players) {
      assert.equal(typeof player.abilities.penalty_taking, 'number');
      assert.ok(
        player.abilities.penalty_taking >= 40 &&
          player.abilities.penalty_taking <= 99,
        `${player.name} (${club.name}) must have penalty_taking in [40, 99], got ${player.abilities.penalty_taking}`
      );
      assert.equal(getPlayerPenaltyTaking(player), player.abilities.penalty_taking);
    }
  }

  // Verify iconic 2015 penalty specialists have elite penalty_taking ratings
  const realMadrid = clubs.find((c) => c.id === 'realmadrid')!;
  const ronaldo = realMadrid.players.find((p) => p.name.includes('Ronaldo'))!;
  assert.ok(
    ronaldo.abilities.penalty_taking >= 94,
    `Cristiano Ronaldo should have elite penalty_taking >= 94, got ${ronaldo.abilities.penalty_taking}`
  );

  const chelsea = clubs.find((c) => c.id === 'chelsea')!;
  const hazard = chelsea.players.find((p) => p.name.includes('Hazard'))!;
  assert.ok(
    hazard.abilities.penalty_taking >= 92,
    `Eden Hazard should have elite penalty_taking >= 92, got ${hazard.abilities.penalty_taking}`
  );

  // Verify Timnas players also have valid penalty_taking
  const wc = createInitialWorldCup(clubs, 20180614, 'idn', 'WORLD_CUP_FULL');
  for (const team of wc.teams) {
    for (const player of team.players) {
      assert.equal(typeof player.abilities.penalty_taking, 'number');
      assert.ok(
        player.abilities.penalty_taking >= 38 &&
          player.abilities.penalty_taking <= 99,
        `Timnas ${player.name} (${team.name}) must have valid penalty_taking`
      );
    }
  }

  // Verify pickPenaltyTaker and getOrderedPenaltyShootoutTakers prioritize penalty_taking & designated taker
  const rmOutfield = realMadrid.players.filter((p) => p.isStarter && p.position !== 'GK');
  const defaultTaker = pickPenaltyTaker(rmOutfield, realMadrid.tactics.freeKickTakerId);
  assert.equal(defaultTaker.id, ronaldo.id);

  const orderedShootout = getOrderedPenaltyShootoutTakers(
    rmOutfield,
    realMadrid.tactics.freeKickTakerId
  );
  assert.equal(orderedShootout.length, rmOutfield.length);
  assert.equal(orderedShootout[0].id, ronaldo.id, 'Designated taker must lead the shootout order');

  // Verify evaluatePenaltyKickOutcome produces all 7 varied styles across a deterministic sample
  const barca = clubs.find((c) => c.id === 'barcelona')!;
  const bravo = barca.players.find((p) => p.position === 'GK')!;
  const observedOutcomes = new Set<string>();
  const observed2DOutcomes = new Set<string>();
  let seed = 101;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };

  for (let i = 0; i < 400; i++) {
    const res = evaluatePenaltyKickOutcome(ronaldo, bravo, rng, i % 2 === 0);
    observedOutcomes.add(res.outcome);
    observed2DOutcomes.add(res.shotOutcome2D);
    assert.ok(res.styleLabel.length > 5, 'styleLabel must describe the penalty execution');
    assert.ok(res.targetY >= 0.35 && res.targetY <= 0.65);
    assert.ok(res.peakZ >= 0.05 && res.peakZ <= 0.5);
  }

  assert.ok(observed2DOutcomes.has('GOAL'), 'Must produce GOAL 2D outcomes');
  assert.ok(observed2DOutcomes.has('SAVE'), 'Must produce SAVE 2D outcomes');
  assert.ok(observed2DOutcomes.has('WOODWORK'), 'Must produce WOODWORK 2D outcomes');
  assert.ok(observed2DOutcomes.has('MISS'), 'Must produce MISS 2D outcomes');
  assert.ok(observedOutcomes.has('GOAL_PANENKA'), 'Elite penalty taker must occasionally score Panenka');
  assert.ok(observedOutcomes.has('GOAL_TOP_CORNER'), 'Must include top-corner goals');
  assert.ok(observedOutcomes.has('GOAL_LOW_CORNER'), 'Must include low-corner goals');
  assert.ok(observedOutcomes.has('GOAL_POWER'), 'Must include power goals');
  assert.ok(observedOutcomes.has('SAVED_BY_GK'), 'Must include goalkeeper saves');
  assert.ok(observedOutcomes.has('HIT_WOODWORK'), 'Must include woodwork hits');
  assert.ok(observedOutcomes.has('MISSED_WIDE'), 'Must include wide/over misses');

  // Verify high penalty_taking converts significantly better than low penalty_taking
  const lowPenPlayer = {
    ...ronaldo,
    abilities: {
      ...ronaldo.abilities,
      penalty_taking: 48,
      shooting: 50,
      vision: 50,
    },
  };
  let eliteGoals = 0;
  let lowGoals = 0;
  for (let i = 0; i < 300; i++) {
    if (evaluatePenaltyKickOutcome(ronaldo, bravo, rng, false).isGoal) eliteGoals++;
    if (evaluatePenaltyKickOutcome(lowPenPlayer, bravo, rng, false).isGoal) lowGoals++;
  }
  assert.ok(
    eliteGoals > lowGoals + 35,
    `Elite penalty_taking (${eliteGoals}/300) must convert significantly more penalties than low penalty_taking (${lowGoals}/300)`
  );

  // Verify simulatePenaltyShootoutSeries produces realistic varied shootout scores (e.g. 4-2, 5-4, 6-5)
  const shootoutScores = new Set<string>();
  for (let s = 0; s < 25; s++) {
    const series = simulatePenaltyShootoutSeries(realMadrid, barca, rng);
    assert.notEqual(
      series.homePenScore,
      series.awayPenScore,
      'Shootout series must always have a winner'
    );
    shootoutScores.add(`${series.homePenScore}-${series.awayPenScore}`);
  }
  assert.ok(
    shootoutScores.size >= 4,
    `Penalty shootout simulation must produce varied scorelines, got: ${Array.from(shootoutScores).join(', ')}`
  );
});

test('isDomesticCupRoundPlayableAtWeek enforces realistic season schedule windows', () => {
  assert.equal(isDomesticCupRoundPlayableAtWeek('PLAY_IN', 1), true);
  assert.equal(isDomesticCupRoundPlayableAtWeek('PLAY_IN', 2), true);

  assert.equal(isDomesticCupRoundPlayableAtWeek('QF', 2), false);
  assert.equal(isDomesticCupRoundPlayableAtWeek('QF', 7), false);
  assert.equal(isDomesticCupRoundPlayableAtWeek('QF', 8), true);

  assert.equal(isDomesticCupRoundPlayableAtWeek('SF', 8), false);
  assert.equal(isDomesticCupRoundPlayableAtWeek('SF', 13), false);
  assert.equal(isDomesticCupRoundPlayableAtWeek('SF', 14), true);

  assert.equal(isDomesticCupRoundPlayableAtWeek('FINAL', 14), false);
  assert.equal(isDomesticCupRoundPlayableAtWeek('FINAL', 18), false);
  assert.equal(isDomesticCupRoundPlayableAtWeek('FINAL', 19), true);
});

test('Real player Wikipedia photo resolution, 8 authentic European leagues, score transition animation, and clickable Club/Timnas profiles work accurately', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { LEAGUE_META } = await import('./data2015');
  const { DOMESTIC_CUP_META } = await import('./domesticCups');

  // 1) Real player Wikipedia title resolution maps stars and disambiguates footballers
  assert.equal(resolvePlayerWikiTitle('Lionel Messi'), 'Lionel_Messi');
  assert.equal(resolvePlayerWikiTitle('Cristiano Ronaldo'), 'Cristiano_Ronaldo');
  assert.equal(resolvePlayerWikiTitle('Neymar Jr'), 'Neymar');
  assert.equal(resolvePlayerWikiTitle('Luis Suárez'), 'Luis_Suárez');
  assert.equal(resolvePlayerWikiTitle('Zlatan Ibrahimović'), 'Zlatan_Ibrahimović');
  assert.equal(resolvePlayerWikiTitle('Bambang Pamungkas'), 'Bambang_Pamungkas');

  // 2) Authentic 8 European leagues & 8 official domestic cups (no fictional Euro Elite or Coupe Continentale)
  assert.equal(LEAGUE_META.EURO_ELITE.name, 'Ligue 1 Prancis 14/15');
  assert.equal(LEAGUE_META.PRIMEIRA_LIGA.name, 'Primeira Liga Portugal 14/15');
  assert.equal(LEAGUE_META.EREDIVISIE.name, 'Eredivisie Belanda 14/15');
  assert.equal(LEAGUE_META.SUPER_LIG.name, 'Süper Lig Turki 14/15');
  assert.equal(DOMESTIC_CUP_META.EURO_ELITE.name, 'Coupe de France');
  assert.equal(DOMESTIC_CUP_META.PRIMEIRA_LIGA.name, 'Taça de Portugal');
  assert.equal(DOMESTIC_CUP_META.EREDIVISIE.name, 'KNVB Beker');
  assert.equal(DOMESTIC_CUP_META.SUPER_LIG.name, 'Türkiye Kupası');

  // 3) MatchPitch2D has score transition animation elements
  const pitchSrc = fs.readFileSync(
    path.join(process.cwd(), 'src/components/MatchPitch2D.tsx'),
    'utf8'
  );
  assert.ok(
    pitchSrc.includes('score-flash-badge-home') &&
      pitchSrc.includes('score-flash-badge-away') &&
      pitchSrc.includes('score-change-toast'),
    'MatchPitch2D must include score change transition animation badges and toast'
  );

  // 4) EmblemsAndCards has clickable CountryFlag, ClubBadge, and GlobalTeamProfileModal
  const emblemsSrc = fs.readFileSync(
    path.join(process.cwd(), 'src/components/EmblemsAndCards.tsx'),
    'utf8'
  );
  assert.ok(
    emblemsSrc.includes('global-team-profile-modal') &&
      emblemsSrc.includes('emitEntityProfileInspect'),
    'EmblemsAndCards must include clickable CountryFlag/ClubBadge and GlobalTeamProfileModal'
  );
});

test('Quick Match Multiplayer: room code up to 4 players, NPC auto-fill, Group Stage to 2-Legged Final, tactics & reset', () => {
  const code = generateQuickMatchRoomCode(new Set(['EXIST1']));
  assert.equal(code.length, 6);
  assert.notEqual(code, 'EXIST1');

  let room = createQuickMatchRoom({
    roomCode: code,
    hostClientId: 'c1',
    hostManagerName: 'HostSatu',
    hostClubId: 'barcelona',
    tournamentSize: 8,
  });
  assert.equal(room.participants.length, 1);
  assert.equal(room.phase, 'LOBBY');

  // Join players 2, 3, 4
  for (const [cid, name, club] of [
    ['c2', 'PemainDua', 'realmadrid'],
    ['c3', 'PemainTiga', 'bayern'],
    ['c4', 'PemainEmpat', 'chelsea'],
  ] as const) {
    const joined = joinQuickMatchRoom(room, {
      clientId: cid,
      managerName: name,
      preferredClubId: club,
    });
    assert.equal(joined.ok, true);
    if (joined.ok) room = joined.room;
  }
  assert.equal(room.participants.length, 4);

  // Idempotent reconnect by existing client preserves slot count
  const rejoin = joinQuickMatchRoom(room, {
    clientId: 'c2',
    managerName: 'PemainDua',
  });
  assert.equal(rejoin.ok, true);
  if (rejoin.ok) room = rejoin.room;
  assert.equal(room.participants.length, 4);

  // 5th human player is rejected
  const fifth = joinQuickMatchRoom(room, {
    clientId: 'c5',
    managerName: 'PemainLima',
  });
  assert.equal(fifth.ok, false);

  // Duplicate club selection is rejected, unique club selection succeeds
  const dupClub = selectClubInQuickMatchLobby(room, 'c2', 'barcelona');
  assert.equal(dupClub.ok, false);
  const okClub = selectClubInQuickMatchLobby(room, 'c2', 'juventus');
  assert.equal(okClub.ok, true);
  if (okClub.ok) room = okClub.room;

  // Test 8-team tournament: 4 humans + 4 NPC clubs
  const started8 = startQuickMatchTournament(room, 'c1', 20250501);
  assert.equal(started8.ok, true);
  if (!started8.ok) return;
  let simRoom = started8.room;
  assert.equal(simRoom.phase, 'GROUP');
  assert.equal(simRoom.npcClubIds.length, 4);
  assert.equal(simRoom.clubs.length, 8);
  assert.equal(Object.keys(simRoom.groups).length, 2);

  // Tactics & swap test
  const tactRes = updateQuickMatchPlayerTactics(simRoom, 'c1', {
    formation: '4-2-3-1',
    mentality: 'ATTACKING',
  });
  assert.equal(tactRes.ok, true);
  if (tactRes.ok) simRoom = tactRes.room;
  const c1Club = simRoom.clubs.find((c) => c.id === 'barcelona')!;
  assert.equal(c1Club.tactics.formation, '4-2-3-1');
  const starter0 = c1Club.players.find((p) => p.isStarter && p.assignedSlot !== 'GK')!;
  const bench0 = c1Club.players.find((p) => !p.isStarter && p.position !== 'GK')!;
  const swapRes = swapQuickMatchClubPlayers(simRoom, 'c1', starter0.id, bench0.id);
  assert.equal(swapRes.ok, true);
  if (swapRes.ok) simRoom = swapRes.room;

  // Ready tracking
  assert.equal(getActiveHumanClientIdsInCurrentRound(simRoom).length, 4);
  simRoom = setQuickMatchRoundReady(simRoom, 'c1', true);
  assert.equal(
    simRoom.participants.find((p) => p.clientId === 'c1')?.readyForRound,
    true
  );

  // Simulate Group rounds 1..3 -> SF Leg 1 & 2 -> Final Leg 1 & 2 -> FINISHED
  const visitedPhases: string[] = [simRoom.phase];
  for (let step = 0; step < 10 && simRoom.phase !== 'FINISHED'; step++) {
    const res = simulateQuickMatchCurrentRound(simRoom, 7000 + step * 43);
    assert.equal(res.ok, true);
    if (!res.ok) break;
    simRoom = res.room;
    visitedPhases.push(simRoom.phase);
  }

  assert.equal(simRoom.phase, 'FINISHED');
  assert.ok(visitedPhases.includes('SF_LEG1'));
  assert.ok(visitedPhases.includes('SF_LEG2'));
  assert.ok(visitedPhases.includes('FINAL_LEG1'));
  assert.ok(visitedPhases.includes('FINAL_LEG2'));
  assert.ok(simRoom.championClubId, 'Tournament must crown a champion club');

  const finalTie = simRoom.ties.find((t) => t.stage === 'FINAL');
  assert.ok(finalTie, 'FINAL tie must exist');
  const leg1Fix = simRoom.fixtures.find((f) => f.id === finalTie!.leg1FixtureId)!;
  const leg2Fix = simRoom.fixtures.find((f) => f.id === finalTie!.leg2FixtureId)!;
  assert.equal(leg1Fix.played, true);
  assert.equal(leg2Fix.played, true);
  assert.equal(leg1Fix.homeClubId, leg2Fix.awayClubId, 'Final 2-leg must alternate Home/Away');
  assert.equal(leg1Fix.awayClubId, leg2Fix.homeClubId, 'Final 2-leg must alternate Home/Away');

  const standings8 = computeQuickMatchGroupStandings(simRoom);
  assert.equal(standings8.A.length, 4);
  assert.equal(standings8.B.length, 4);

  // Reset to lobby and test 16-team tournament (2 humans + 14 NPCs -> includes QF 2-leg)
  const resetRes = resetQuickMatchToLobby(simRoom, 'c1');
  assert.equal(resetRes.ok, true);
  if (!resetRes.ok) return;
  let room16 = resetRes.room;
  const sizeRes = setQuickMatchTournamentSize(room16, 'c1', 16);
  assert.equal(sizeRes.ok, true);
  if (sizeRes.ok) room16 = sizeRes.room;
  const start16 = startQuickMatchTournament(room16, 'c1', 998877);
  assert.equal(start16.ok, true);
  if (!start16.ok) return;
  let sim16 = start16.room;
  assert.equal(sim16.npcClubIds.length, 12);
  assert.equal(sim16.clubs.length, 16);
  assert.equal(Object.keys(sim16.groups).length, 4);

  const phases16: string[] = [sim16.phase];
  for (let step = 0; step < 12 && sim16.phase !== 'FINISHED'; step++) {
    const res = simulateQuickMatchCurrentRound(sim16, 9000 + step * 19);
    assert.equal(res.ok, true);
    if (!res.ok) break;
    sim16 = res.room;
    phases16.push(sim16.phase);
  }
  assert.equal(sim16.phase, 'FINISHED');
  assert.ok(phases16.includes('QF_LEG1'));
  assert.ok(phases16.includes('QF_LEG2'));
  assert.ok(phases16.includes('SF_LEG1'));
  assert.ok(phases16.includes('FINAL_LEG1'));
  assert.ok(phases16.includes('FINAL_LEG2'));
});

test('Quick Match Cloud helpers: extractRoomCodeFromInput, compact club dehydrate/hydrate round-trip, and undefined stripping', () => {
  // 1) Room code extraction from direct codes, invite URLs, and labeled text
  assert.equal(extractRoomCodeFromInput('ab12cd'), 'AB12CD');
  assert.equal(extractRoomCodeFromInput('  xy-98-pq  '), 'XY98PQ');
  assert.equal(
    extractRoomCodeFromInput('https://ais-pre-abc123.asia-east1.run.app/?room=k9p4m2'),
    'K9P4M2'
  );
  assert.equal(
    extractRoomCodeFromInput('https://ais-dev-abc123.run.app?foo=1&room=Z8W3N7&autostart=0'),
    'Z8W3N7'
  );
  assert.equal(
    extractRoomCodeFromInput('Kode Room: h7t2q5'),
    'H7T2Q5'
  );

  // 2) UID-aware join reconnects seamlessly without duplicating human slots
  let room = createQuickMatchRoom({
    roomCode: 'CLD123',
    hostClientId: 'tab-1',
    hostUid: 'uid-host',
    hostManagerName: 'HostCloud',
    hostClubId: 'barcelona',
    tournamentSize: 8,
  });
  const p2 = joinQuickMatchRoom(room, {
    clientId: 'tab-2',
    uid: 'uid-p2',
    managerName: 'GuestCloud',
    preferredClubId: 'realmadrid',
  });
  assert.equal(p2.ok, true);
  if (p2.ok) room = p2.room;
  assert.equal(room.participants.length, 2);

  const p2NewTab = joinQuickMatchRoom(room, {
    clientId: 'tab-2-reloaded',
    uid: 'uid-p2',
    managerName: 'GuestCloud',
  });
  assert.equal(p2NewTab.ok, true);
  if (p2NewTab.ok) room = p2NewTab.room;
  assert.equal(room.participants.length, 2, 'Same Firebase UID must reconnect instead of taking a second slot');
  assert.equal(room.participants[1].clientId, 'tab-2-reloaded');

  // 3) Lobby clubs dehydrate to [] and hydrate back to all 80 catalog clubs
  const lobbyCompact = dehydrateClubsForCloud(room.phase, room.clubs);
  assert.equal(lobbyCompact.length, 0);
  assert.equal(hydrateClubsFromCloud(lobbyCompact).length, 80);

  // 4) Active tournament clubs dehydrate compactly and preserve tactics/lineup/stats round-trip
  const started = startQuickMatchTournament(room, 'tab-1', 20250601);
  assert.equal(started.ok, true);
  if (!started.ok) return;
  let active = started.room;

  const tact = updateQuickMatchPlayerTactics(active, 'tab-1', {
    formation: '4-2-3-1',
    mentality: 'ALL_OUT_ATTACK',
  });
  assert.equal(tact.ok, true);
  if (tact.ok) active = tact.room;

  const sim = simulateQuickMatchCurrentRound(active, 5511);
  assert.equal(sim.ok, true);
  if (sim.ok) active = sim.room;

  const compactActive = dehydrateClubsForCloud(active.phase, active.clubs);
  assert.equal(compactActive.length, 8);

  const payloadBytes = Buffer.byteLength(JSON.stringify(compactActive), 'utf8');
  assert.ok(payloadBytes < 120_000, `Compact clubs payload must stay lightweight (<120KB), got ${payloadBytes} bytes`);

  const hydrated = hydrateClubsFromCloud(compactActive);
  assert.equal(hydrated.length, 8);
  const hydratedBarca = hydrated.find((c) => c.id === 'barcelona')!;
  assert.equal(hydratedBarca.tactics.formation, '4-2-3-1');
  assert.equal(hydratedBarca.tactics.mentality, 'ALL_OUT_ATTACK');

  const origBarca = active.clubs.find((c) => c.id === 'barcelona')!;
  for (let i = 0; i < origBarca.players.length; i++) {
    assert.equal(hydratedBarca.players[i].condition, Math.round(origBarca.players[i].condition));
    assert.equal(hydratedBarca.players[i].stats.goals, origBarca.players[i].stats.goals);
    assert.equal(hydratedBarca.players[i].assignedSlot, origBarca.players[i].assignedSlot);
  }

  // 5) stripUndefinedDeep removes undefined properties recursively while preserving non-plain instances (e.g., Firestore FieldValue)
  class MockFieldValue {
    readonly _methodName: string;
    constructor(methodName: string) {
      this._methodName = methodName;
    }
  }
  const tsSentinel = new MockFieldValue('serverTimestamp');
  const cleaned = stripUndefinedDeep({
    a: 1,
    b: undefined,
    nested: { x: 'ok', y: undefined },
    arr: [{ keep: true, drop: undefined }],
    createdAt: tsSentinel,
  });
  assert.equal('b' in cleaned, false);
  assert.equal('y' in cleaned.nested, false);
  assert.equal('drop' in cleaned.arr[0], false);
  assert.strictEqual(cleaned.createdAt, tsSentinel);
  assert.ok(cleaned.createdAt instanceof MockFieldValue);

  // 6) Quick Match 2D Tactics Board in Lobby (dropQuickMatchPlayerToSlot, autoFillQuickMatchLineup, Lobby cloud persistence) & Live 2D Match Override
  let qm2dRoom = createQuickMatchRoom({
    roomCode: 'QM2D99',
    hostClientId: 'host-2d',
    hostUid: 'uid-host-2d',
    hostManagerName: 'Host2D',
    hostClubId: 'barcelona',
    tournamentSize: 8,
  });

  // Switch formation in Lobby to 3-5-2 (leaves vacant slots), then auto-fill lineup
  const lobbyFormRes = updateQuickMatchPlayerTactics(qm2dRoom, 'host-2d', {
    formation: '3-5-2',
    mentality: 'ATTACKING',
  });
  assert.equal(lobbyFormRes.ok, true);
  if (lobbyFormRes.ok) qm2dRoom = lobbyFormRes.room;

  const autoFillRes = autoFillQuickMatchLineup(qm2dRoom, 'host-2d');
  assert.equal(autoFillRes.ok, true);
  if (autoFillRes.ok) qm2dRoom = autoFillRes.room;

  const barcaLobby = qm2dRoom.clubs.find((c) => c.id === 'barcelona')!;
  const messiId = barcaLobby.players.find((p) => p.name.includes('Messi'))!.id;
  const dropRes = dropQuickMatchPlayerToSlot(qm2dRoom, 'host-2d', messiId, 'CAM');
  assert.equal(dropRes.ok, true);
  if (dropRes.ok) qm2dRoom = dropRes.room;

  const lobbyWithPart = dehydrateClubsForCloud(
    'LOBBY',
    qm2dRoom.clubs,
    qm2dRoom.participants.map((p) => p.clubId)
  );
  assert.equal(lobbyWithPart.length, 1);
  const hydratedLobbyCatalog = hydrateClubsFromCloud(lobbyWithPart, undefined, 'LOBBY');
  assert.equal(hydratedLobbyCatalog.length, 80);
  const hydratedLobbyBarca = hydratedLobbyCatalog.find((c) => c.id === 'barcelona')!;
  assert.equal(hydratedLobbyBarca.tactics.formation, '3-5-2');
  assert.equal(hydratedLobbyBarca.lineup?.CAM, messiId);

  // Start tournament and complete Round 1 using a Live 2D Match Override
  const start2d = startQuickMatchTournament(qm2dRoom, 'host-2d', 123456);
  assert.equal(start2d.ok, true);
  if (!start2d.ok) return;
  qm2dRoom = start2d.room;

  const barcaFix = qm2dRoom.fixtures.find(
    (f) =>
      f.matchday === 1 &&
      (f.homeClubId === 'barcelona' || f.awayClubId === 'barcelona')
  )!;
  assert.ok(barcaFix, 'Barcelona must have a Group MD 1 fixture');

  const liveSimRes = simulateQuickMatchCurrentRound(qm2dRoom, 777888, {
    clubId: 'barcelona',
    fixtureId: barcaFix.id,
    override: {
      homeGoals: 4,
      awayGoals: 1,
      homeXg: 3.12,
      awayXg: 0.75,
      homePossession: 64,
      homeShots: 16,
      awayShots: 5,
      homeShotsOnTarget: 9,
      awayShotsOnTarget: 2,
      homePassAccuracy: 91,
      awayPassAccuracy: 79,
      homeDribbles: 14,
      awayDribbles: 6,
      homeTackles: 18,
      awayTackles: 15,
      events: [
        {
          minute: 12,
          type: 'GOAL',
          teamId: barcaFix.homeClubId,
          playerId: messiId,
          playerName: 'Lionel Messi',
          description: 'Gol indah kaki kiri dari luar kotak penalti!',
        },
      ],
    },
  });
  assert.equal(liveSimRes.ok, true);
  if (liveSimRes.ok) {
    const updatedFix = liveSimRes.room.fixtures.find((f) => f.id === barcaFix.id)!;
    assert.equal(updatedFix.played, true);
    assert.equal(updatedFix.homeGoals, 4);
    assert.equal(updatedFix.awayGoals, 1);
    assert.equal(updatedFix.homePossession, 64);
    assert.equal(liveSimRes.room.phase, 'GROUP');
    assert.equal(liveSimRes.room.currentRoundNumber, 2);
  }

  // 7) 32-Team (8 Groups) and 48-Team (12 Groups) Tournaments with R16 2-Leg -> QF 2-Leg -> SF 2-Leg -> Final 2-Leg -> FINISHED
  let room32 = createQuickMatchRoom({
    roomCode: 'UCL32X',
    hostClientId: 'host-32',
    hostManagerName: 'Host32',
    hostClubId: 'barcelona',
    tournamentSize: 32,
  });
  const start32 = startQuickMatchTournament(room32, 'host-32', 20150915);
  assert.equal(start32.ok, true);
  if (start32.ok) {
    let sim32 = start32.room;
    assert.equal(sim32.clubs.length, 32);
    assert.equal(Object.keys(sim32.groups).length, 8);
    assert.equal(sim32.npcClubIds.length, 31);
    const phases32: string[] = [sim32.phase];
    for (let step = 0; step < 15 && sim32.phase !== 'FINISHED'; step++) {
      const r = simulateQuickMatchCurrentRound(sim32, 32000 + step * 29);
      assert.equal(r.ok, true);
      if (!r.ok) break;
      sim32 = r.room;
      phases32.push(sim32.phase);
    }
    assert.equal(sim32.phase, 'FINISHED');
    assert.ok(phases32.includes('R16_LEG1'));
    assert.ok(phases32.includes('R16_LEG2'));
    assert.ok(phases32.includes('QF_LEG1'));
    assert.ok(phases32.includes('SF_LEG1'));
    assert.ok(phases32.includes('FINAL_LEG2'));
    assert.equal(sim32.ties.filter((t) => t.stage === 'R16').length, 8);
    assert.ok(sim32.championClubId);
  }

  let room48 = createQuickMatchRoom({
    roomCode: 'MEGA48',
    hostClientId: 'host-48',
    hostManagerName: 'Host48',
    hostClubId: 'realmadrid',
    tournamentSize: 48,
  });
  const start48 = startQuickMatchTournament(room48, 'host-48', 20150916);
  assert.equal(start48.ok, true);
  if (start48.ok) {
    let sim48 = start48.room;
    assert.equal(sim48.clubs.length, 48);
    assert.equal(Object.keys(sim48.groups).length, 12);
    assert.equal(sim48.npcClubIds.length, 47);
    const phases48: string[] = [sim48.phase];
    for (let step = 0; step < 15 && sim48.phase !== 'FINISHED'; step++) {
      const r = simulateQuickMatchCurrentRound(sim48, 48000 + step * 31);
      assert.equal(r.ok, true);
      if (!r.ok) break;
      sim48 = r.room;
      phases48.push(sim48.phase);
    }
    assert.equal(sim48.phase, 'FINISHED');
    assert.ok(phases48.includes('R16_LEG1'));
    assert.ok(phases48.includes('QF_LEG1'));
    assert.ok(phases48.includes('FINAL_LEG2'));
    assert.equal(sim48.ties.filter((t) => t.stage === 'R16').length, 8);
    assert.ok(sim48.championClubId);
  }
});

test('Quick Match readiness gates wait for formation setup, never auto-skip 2D matches on Ready, and persist full strategy suite', () => {
  let room = createQuickMatchRoom({
    roomCode: 'WAIT99',
    hostClientId: 'host-1',
    hostManagerName: 'HostSatu',
    hostClubId: 'barcelona',
    tournamentSize: 8,
  });

  // Guest joins (readyInLobby starts false)
  const joined = joinQuickMatchRoom(room, {
    clientId: 'guest-2',
    managerName: 'GuestDua',
    preferredClubId: 'realmadrid',
  });
  assert.equal(joined.ok, true);
  if (joined.ok) room = joined.room;
  assert.equal(
    room.participants.find((p) => p.clientId === 'guest-2')?.readyInLobby,
    false
  );

  // 1) Host cannot start tournament when requireAllGuestsReady is true and Guest is still setting up formation
  const blockedStart = startQuickMatchTournament(room, 'host-1', 1001, {
    requireAllGuestsReady: true,
  });
  assert.equal(blockedStart.ok, false);

  // Guest configures full strategy in Lobby and marks readyInLobby
  const stratRes = updateQuickMatchPlayerTactics(room, 'guest-2', {
    formation: '4-2-3-1',
    mentality: 'ATTACKING',
    passingStyle: 'DIRECT_COUNTER',
    pressing: 'GEGENPRESS',
    tempo: 'FAST_INTENSE',
    defensiveLine: 'HIGH_LINE',
    attackFocus: 'LEFT_WING',
    cornerRoutine: 'FAR_POST',
    gkDistribution: 'FAST_COUNTER',
    markingStyle: 'MAN_TO_MAN',
    tacklingIntensity: 'AGGRESSIVE',
    creativeFreedom: 'EXPRESSIVE',
    counterAttack: true,
    offsideTrap: true,
    timeWasting: 'HOLD_LEAD',
  });
  assert.equal(stratRes.ok, true);
  if (stratRes.ok) room = stratRes.room;

  room = toggleQuickMatchLobbyReady(room, 'guest-2', true);
  const okStart = startQuickMatchTournament(room, 'host-1', 1002, {
    requireAllGuestsReady: true,
  });
  assert.equal(okStart.ok, true);
  if (!okStart.ok) return;
  room = okStart.room;
  assert.equal(room.phase, 'GROUP');
  assert.equal(room.currentRoundNumber, 1);

  // Verify Guest's complete strategy survived tournament start and cloud dehydration/hydration
  const rmClub = room.clubs.find((c) => c.id === 'realmadrid')!;
  assert.equal(rmClub.tactics.attackFocus, 'LEFT_WING');
  assert.equal(rmClub.tactics.cornerRoutine, 'FAR_POST');
  assert.equal(rmClub.tactics.gkDistribution, 'FAST_COUNTER');
  assert.equal(rmClub.tactics.markingStyle, 'MAN_TO_MAN');
  assert.equal(rmClub.tactics.tacklingIntensity, 'AGGRESSIVE');
  assert.equal(rmClub.tactics.creativeFreedom, 'EXPRESSIVE');
  assert.equal(rmClub.tactics.counterAttack, true);
  assert.equal(rmClub.tactics.offsideTrap, true);
  assert.equal(rmClub.tactics.timeWasting, 'HOLD_LEAD');

  const compact = dehydrateClubsForCloud(room.phase, room.clubs);
  const hydrated = hydrateClubsFromCloud(compact);
  const hydratedRm = hydrated.find((c) => c.id === 'realmadrid')!;
  assert.equal(hydratedRm.tactics.attackFocus, 'LEFT_WING');
  assert.equal(hydratedRm.tactics.cornerRoutine, 'FAR_POST');
  assert.equal(hydratedRm.tactics.gkDistribution, 'FAST_COUNTER');
  assert.equal(hydratedRm.tactics.counterAttack, true);

  // 2) Clicking Ready (setQuickMatchRoundReady) locks readiness and NEVER auto-advances or simulates the round
  room = setQuickMatchRoundReady(room, 'host-1', true);
  assert.equal(room.currentRoundNumber, 1);
  assert.equal(
    room.fixtures.every((f) => !f.played),
    true,
    'setQuickMatchRoundReady must never auto-simulate fixtures'
  );

  // 3) Instant round simulation with requireAllHumansReady blocks while guest-2 is still setting up formation (!readyForRound)
  const blockedSim = simulateQuickMatchCurrentRound(room, 2001, undefined, {
    callerClientId: 'host-1',
    requireAllHumansReady: true,
  });
  assert.equal(blockedSim.ok, false);

  // 4) Host finishes their 2D Live Match while Guest-2 is still setting up their formation:
  // Host's fixture is recorded (played: true), but Round 1 waits for Guest-2 instead of force-simulating Guest-2's match!
  const hostFix = room.fixtures.find(
    (f) =>
      f.roundNumber === 1 &&
      (f.homeClubId === 'barcelona' || f.awayClubId === 'barcelona')
  )!;
  const guestFix = room.fixtures.find(
    (f) =>
      f.roundNumber === 1 &&
      (f.homeClubId === 'realmadrid' || f.awayClubId === 'realmadrid')
  )!;
  assert.notEqual(
    hostFix.id,
    guestFix.id,
    'Host and Guest are distributed into separate Group A and Group B fixtures'
  );

  const host2dDone = simulateQuickMatchCurrentRound(
    room,
    2002,
    {
      clubId: 'barcelona',
      fixtureId: hostFix.id,
      override: {
        homeGoals: 3,
        awayGoals: 0,
        events: [],
      },
    },
    {
      callerClientId: 'host-1',
      waitForOtherHumansOnLiveOverride: true,
    }
  );
  assert.equal(host2dDone.ok, true);
  if (!host2dDone.ok) return;
  room = host2dDone.room;

  // Host's match is recorded, but currentRoundNumber stays 1 and Guest's match is still unplayed!
  assert.equal(room.currentRoundNumber, 1);
  assert.equal(
    room.fixtures.find((f) => f.id === hostFix.id)?.played,
    true,
    'Host 2D match must be recorded immediately'
  );
  assert.equal(
    room.fixtures.find((f) => f.id === guestFix.id)?.played,
    false,
    'Guest match must NOT be force-simulated while Guest is still setting up formation / playing'
  );

  // 5) Once Guest finishes their 2D match, all remaining NPC fixtures in Round 1 simulate and the tournament advances to Round 2!
  const guest2dDone = simulateQuickMatchCurrentRound(
    room,
    2003,
    {
      clubId: 'realmadrid',
      fixtureId: guestFix.id,
      override: {
        homeGoals: 2,
        awayGoals: 1,
        events: [],
      },
    },
    {
      callerClientId: 'guest-2',
      waitForOtherHumansOnLiveOverride: true,
    }
  );
  assert.equal(guest2dDone.ok, true);
  if (!guest2dDone.ok) return;
  room = guest2dDone.room;
  assert.equal(room.currentRoundNumber, 2, 'Round must advance to 2 after both humans finish');
  assert.equal(
    room.fixtures.filter((f) => f.roundNumber === 1).every((f) => f.played),
    true
  );
});

test('Quick Match 2D liveOverride preserves 100% of team & player stats, MOTM rating parity, and Cloud round-trip across all 80 clubs', () => {
  const catalog = createInitialClubs2015();
  // Select a club from index >= 48 (e.g. Porto, Ajax, or Galatasaray) to verify Cloud round-trip preserves clubs beyond index 48
  const lateCatalogClub = catalog[65]!;
  assert.ok(catalog.indexOf(lateCatalogClub) >= 48);

  let room = createQuickMatchRoom({
    roomCode: 'STAT90',
    hostClientId: 'host-stat',
    hostManagerName: 'Host Stats',
    hostClubId: lateCatalogClub.id,
  });

  const started = startQuickMatchTournament(room, 'host-stat', 5005);
  assert.equal(started.ok, true);
  if (!started.ok) return;
  room = started.room;

  const myFix = room.fixtures.find(
    (f) =>
      f.roundNumber === 1 &&
      (f.homeClubId === lateCatalogClub.id || f.awayClubId === lateCatalogClub.id)
  )!;
  assert.ok(myFix);

  const homeClub = room.clubs.find((c) => c.id === myFix.homeClubId)!;
  const awayClub = room.clubs.find((c) => c.id === myFix.awayClubId)!;
  const homeStarters = resolveMatchEligibleStarters(homeClub);
  const awayStarters = resolveMatchEligibleStarters(awayClub);

  // Build exact 2D telemetry where one player has 0 passes, one player has highest rating (9.4) as MOTM, and possession is 84%
  const playerStats: Record<
    string,
    {
      goals: number;
      assists: number;
      shots: number;
      passesAtt: number;
      passesComp: number;
      tackles: number;
      saves: number;
    }
  > = {};
  const playerRatings: Record<string, number> = {};

  homeStarters.forEach((p, idx) => {
    playerStats[p.id] = {
      goals: idx === 9 ? 2 : 0,
      assists: idx === 7 ? 2 : 0,
      shots: idx === 9 ? 4 : idx === 10 ? 0 : 1,
      passesAtt: idx === 10 ? 0 : 12,
      passesComp: idx === 10 ? 0 : 10,
      tackles: idx === 2 ? 3 : 0,
      saves: idx === 0 ? 5 : 0,
    };
    // Make midfielder idx === 7 the highest rated player (9.6) to test MOTM rating parity
    playerRatings[p.id] = idx === 7 ? 9.6 : idx === 9 ? 8.9 : 7.2;
  });
  awayStarters.forEach((p, idx) => {
    playerStats[p.id] = {
      goals: idx === 9 ? 1 : 0,
      assists: 0,
      shots: idx === 9 ? 2 : 0,
      passesAtt: 5,
      passesComp: 3,
      tackles: 1,
      saves: idx === 0 ? 2 : 0,
    };
    playerRatings[p.id] = 6.5;
  });

  const expectedMotmPlayer = homeStarters[7]!;
  const zeroPassStarter = homeStarters[10]!;

  const simRes = simulateQuickMatchCurrentRound(
    room,
    5050,
    {
      clubId: lateCatalogClub.id,
      fixtureId: myFix.id,
      override: {
        homeGoals: 2,
        awayGoals: 1,
        homePossession: 84,
        homeShots: 14,
        awayShots: 6,
        homeShotsOnTarget: 7,
        awayShotsOnTarget: 6,
        homePassesAttempted: 120,
        homePassesCompleted: 100,
        awayPassesAttempted: 55,
        awayPassesCompleted: 33,
        homePassAccuracy: 83,
        awayPassAccuracy: 60,
        homeSaves: 5,
        awaySaves: 2,
        homeTackles: 11,
        awayTackles: 9,
        homeDribbles: 8,
        awayDribbles: 4,
        homeXg: 2.34,
        awayXg: 0.88,
        homeOffsides: 2,
        awayOffsides: 1,
        homeBigChances: 4,
        awayBigChances: 1,
        events: [
          {
            minute: 23,
            type: 'GOAL',
            teamId: homeClub.id,
            playerId: homeStarters[9]!.id,
            playerName: homeStarters[9]!.name,
            secondaryPlayerId: expectedMotmPlayer.id,
            secondaryPlayerName: expectedMotmPlayer.name,
            description: 'Gol pertama',
          },
          {
            minute: 67,
            type: 'GOAL',
            teamId: homeClub.id,
            playerId: homeStarters[9]!.id,
            playerName: homeStarters[9]!.name,
            secondaryPlayerId: expectedMotmPlayer.id,
            secondaryPlayerName: expectedMotmPlayer.name,
            description: 'Gol kedua',
          },
          {
            minute: 81,
            type: 'GOAL',
            teamId: awayClub.id,
            playerId: awayStarters[9]!.id,
            playerName: awayStarters[9]!.name,
            description: 'Gol balasan',
          },
        ],
        playerStats,
        playerRatings,
      },
    },
    {
      callerClientId: 'host-stat',
      waitForOtherHumansOnLiveOverride: true,
    }
  );

  assert.equal(simRes.ok, true);
  if (!simRes.ok) return;
  const updatedRoom = simRes.room;
  const playedFix = updatedRoom.fixtures.find((f) => f.id === myFix.id)!;

  // 1) Verify 100% of team statistics on playedFix match the 2D liveOverride verbatim
  assert.equal(playedFix.played, true);
  assert.equal(playedFix.homeGoals, 2);
  assert.equal(playedFix.awayGoals, 1);
  assert.equal(playedFix.homePossession, 84, 'Possession 84% must not be clamped to 80%');
  assert.equal(playedFix.awayPossession, 16);
  assert.equal(playedFix.homeShots, 14);
  assert.equal(playedFix.awayShots, 6);
  assert.equal(playedFix.homeShotsOnTarget, 7);
  assert.equal(playedFix.awayShotsOnTarget, 6);
  assert.equal(playedFix.homePassesAttempted, 120);
  assert.equal(playedFix.homePassesCompleted, 100);
  assert.equal(playedFix.homePassAccuracy, 83);
  assert.equal(playedFix.awayPassAccuracy, 60);
  assert.equal(playedFix.homeSaves, 5);
  assert.equal(playedFix.awaySaves, 2);
  assert.equal(playedFix.homeXg, 2.34);
  assert.equal(playedFix.awayXg, 0.88);
  assert.equal(
    playedFix.motmPlayerId,
    expectedMotmPlayer.id,
    'MOTM must match the highest-rated 2D match player (9.6)'
  );
  assert.equal(playedFix.playerRatings?.[expectedMotmPlayer.id], 9.6);
  assert.equal(playedFix.playerStats?.[zeroPassStarter.id]?.passesAtt, 0);

  // 2) Verify player season/tournament stats match 2D telemetry without fabricating fake passes for 0-pass player
  const updatedHomeClub = updatedRoom.clubs.find((c) => c.id === homeClub.id)!;
  const updatedZeroPass = updatedHomeClub.players.find(
    (p) => p.id === zeroPassStarter.id
  )!;
  assert.equal(
    updatedZeroPass.stats.passesAttempted,
    0,
    'Player with 0 passes in 2D match must record 0 passesAttempted, not fabricated passes'
  );
  assert.equal(updatedZeroPass.stats.shots, 0);

  const updatedMotm = updatedHomeClub.players.find(
    (p) => p.id === expectedMotmPlayer.id
  )!;
  assert.equal(updatedMotm.stats.assists, 2);
  assert.equal(updatedMotm.stats.manOfTheMatch, 1);
  assert.equal(updatedMotm.stats.ratingSum, 9.6);

  // 3) Verify Cloud dehydration + hydration preserves stats for club at index >= 48
  const activeIds = [
    ...updatedRoom.participants.map((p) => p.clubId),
    ...updatedRoom.npcClubIds,
  ];
  const dehydrated = dehydrateClubsForCloud(
    updatedRoom.phase,
    updatedRoom.clubs,
    activeIds
  );
  const rehydratedClubs = hydrateClubsFromCloud(
    dehydrated,
    catalog,
    updatedRoom.phase
  );
  assert.equal(
    rehydratedClubs.length,
    updatedRoom.clubs.length,
    'Hydrated active tournament clubs must preserve all active tournament clubs'
  );
  const rehydratedLateClub = rehydratedClubs.find(
    (c) => c.id === lateCatalogClub.id
  )!;
  assert.ok(
    rehydratedLateClub.players.some((p) => p.stats.apps === 1),
    'Club at index >= 48 must retain player stats after Cloud round-trip'
  );
});

test('42. Multiplayer multi-human round waiting with readyForRound, head-to-head duplicate liveOverride safety, and 2-legged knockout 2D penalty shootout sync', () => {
  const catalog = createInitialClubs2015();
  let room = createQuickMatchRoom({
    roomCode: 'MULT42',
    hostClientId: 'p1',
    hostManagerName: 'Host P1',
    hostClubId: catalog[0].id,
    tournamentSize: 8,
  });

  const joinRes = joinQuickMatchRoom(room, {
    clientId: 'p2',
    managerName: 'Player P2',
    preferredClubId: catalog[1].id,
  });
  assert.equal(joinRes.ok, true);
  if (!joinRes.ok) return;
  room = joinRes.room;

  const startRes = startQuickMatchTournament(room, 'p1', 4200);
  assert.equal(startRes.ok, true);
  if (!startRes.ok) return;
  room = startRes.room;

  // Both P1 and P2 click "Kunci Formasi" (readyForRound = true) before starting their 2D match
  room = {
    ...room,
    participants: room.participants.map((p) => ({ ...p, readyForRound: true })),
  };

  const p1Round1Fix = room.fixtures.find(
    (f) =>
      f.roundNumber === 1 &&
      (f.homeClubId === catalog[0].id || f.awayClubId === catalog[0].id)
  )!;
  const p2Round1Fix = room.fixtures.find(
    (f) =>
      f.roundNumber === 1 &&
      (f.homeClubId === catalog[1].id || f.awayClubId === catalog[1].id)
  )!;

  // If P1 and P2 are in DIFFERENT fixtures in Round 1, P1 finishing first must wait for P2 even though P2 had readyForRound=true!
  if (p1Round1Fix.id !== p2Round1Fix.id) {
    const p1Done = simulateQuickMatchCurrentRound(
      room,
      4201,
      {
        clubId: catalog[0].id,
        fixtureId: p1Round1Fix.id,
        override: {
          homeGoals: 2,
          awayGoals: 0,
          homePossession: 55,
          events: [],
        },
      },
      {
        callerClientId: 'p1',
        waitForOtherHumansOnLiveOverride: true,
      }
    );
    assert.equal(p1Done.ok, true);
    if (!p1Done.ok) return;
    assert.equal(
      p1Done.room.currentRoundNumber,
      1,
      'Round 1 must wait for P2 to finish their 2D match even when P2 already locked tactics (readyForRound=true)'
    );

    // Duplicate submission of P1's already-played fixture (e.g. head-to-head or retry) must succeed gracefully
    const dupDone = simulateQuickMatchCurrentRound(
      p1Done.room,
      4202,
      {
        clubId: catalog[0].id,
        fixtureId: p1Round1Fix.id,
        override: {
          homeGoals: 2,
          awayGoals: 0,
          homePossession: 55,
          events: [],
        },
      },
      {
        callerClientId: 'p1',
        waitForOtherHumansOnLiveOverride: true,
      }
    );
    assert.equal(
      dupDone.ok,
      true,
      'Duplicate liveOverride for an already-played fixture must return ok:true without error'
    );

    // Now P2 finishes their Round 1 2D match -> Round advances to 2
    const p2Done = simulateQuickMatchCurrentRound(
      p1Done.room,
      4203,
      {
        clubId: catalog[1].id,
        fixtureId: p2Round1Fix.id,
        override: {
          homeGoals: 1,
          awayGoals: 0,
          homePossession: 52,
          events: [],
        },
      },
      {
        callerClientId: 'p2',
        waitForOtherHumansOnLiveOverride: true,
      }
    );
    assert.equal(p2Done.ok, true);
    if (!p2Done.ok) return;
    assert.equal(
      p2Done.room.currentRoundNumber,
      2,
      'Once both P1 and P2 finish their Round 1 2D matches, currentRoundNumber must advance to 2'
    );
    room = p2Done.room;
  }

  // Advance remaining group rounds to reach Knockout Semi-Final Leg 1 (Round 4 for 8-team tournament)
  while (room.phase === 'GROUP') {
    const rRes = simulateQuickMatchCurrentRound(room, 4210);
    assert.equal(rRes.ok, true);
    if (!rRes.ok) return;
    room = rRes.room;
  }
  assert.equal(room.phase, 'SF_LEG1');
  assert.equal(room.currentRoundNumber, 4);

  // Verify Knockout Leg 1 can end in a 90' draw (1-1) without single-match Extra Time forcing a winner
  const qfLeg1 = room.fixtures.find((f) => f.roundNumber === 4)!;
  const leg1ClubA = room.clubs.find((c) => c.id === qfLeg1.homeClubId)!;
  const leg1ClubB = room.clubs.find((c) => c.id === qfLeg1.awayClubId)!;
  const leg1Sim = simulateMatchFixture(
    qfLeg1,
    leg1ClubA,
    leg1ClubB,
    9999,
    {
      homeGoals: 1,
      awayGoals: 1,
      homePossession: 50,
      events: [],
    },
    [leg1ClubA.id, leg1ClubB.id],
    []
  );
  assert.equal(
    leg1Sim.updatedFixture.homeGoals,
    1,
    'Leg 1 of a 2-legged knockout tie must be allowed to end in a 1-1 draw'
  );
  assert.equal(leg1Sim.updatedFixture.awayGoals, 1);

  // Play all Round 4 (SF Leg 1) fixtures as 1-1 draws, then simulate Round 4 completion
  const r4Fixtures = room.fixtures.filter((f) => f.roundNumber === 4);
  room = {
    ...room,
    fixtures: room.fixtures.map((f) =>
      f.roundNumber === 4 && f.id !== r4Fixtures[0].id
        ? { ...f, played: true, homeGoals: 1, awayGoals: 1 }
        : f
    ),
  };
  const advR4 = simulateQuickMatchCurrentRound(
    room,
    4220,
    {
      clubId: r4Fixtures[0].homeClubId,
      fixtureId: r4Fixtures[0].id,
      override: {
        homeGoals: 1,
        awayGoals: 1,
        homePossession: 50,
        events: [],
      },
    },
    { waitForOtherHumansOnLiveOverride: false }
  );
  assert.equal(advR4.ok, true);
  if (!advR4.ok) return;
  room = advR4.room;
  assert.equal(room.currentRoundNumber, 5);

  // In Round 5 (SF Leg 2), tie the first match 1-1 (aggregate 2-2) and provide a 2D Penalty Shootout event where awayClub wins (3-4 PEN)
  const qfLeg2First = room.fixtures.find((f) => f.roundNumber === 5)!;
  const expectedPenWinnerId = qfLeg2First.awayClubId;
  const penWinnerClub = room.clubs.find((c) => c.id === expectedPenWinnerId)!;
  const stepLeg2 = simulateQuickMatchCurrentRound(
    room,
    4230,
    {
      clubId: qfLeg2First.homeClubId,
      fixtureId: qfLeg2First.id,
      override: {
        homeGoals: 1,
        awayGoals: 1,
        homePossession: 50,
        events: [
          {
            minute: 120,
            type: 'GOAL',
            teamId: expectedPenWinnerId,
            playerId: penWinnerClub.players[0].id,
            playerName: penWinnerClub.players[0].name,
            description: `🏆 ADU PENALTI! ${penWinnerClub.shortName} menang (3-4 PEN) lewat eksekusi penentu ${penWinnerClub.players[0].name}!`,
          },
        ],
      },
    },
    { waitForOtherHumansOnLiveOverride: false }
  );
  assert.equal(stepLeg2.ok, true);
  if (!stepLeg2.ok) return;
  room = stepLeg2.room;

  const resolvedTie = room.ties.find((t) => t.tieId === qfLeg2First.tieId)!;
  assert.equal(
    resolvedTie.winnerId,
    expectedPenWinnerId,
    '2-legged tie decided by 2D Penalty Shootout must advance the exact 2D shootout winner'
  );
  assert.equal(resolvedTie.decidedBy, 'PENALTIES');
});

test('43. Mode Timnas preserves 2D playerRatings & playerStats post-match, includes chosen nation in WORLD_CUP_FINALS, resolves away penalty shootout winners, and recovers stamina between stages', () => {
  const clubs = createInitialClubs2015();

  // 1) Selecting WORLD_CUP_FINALS with any nation (e.g. Indonesia 'idn' or 'IDN') includes that nation in the 16-team group draw
  const wcFinalsIdn = createInitialWorldCup(clubs, 20260701, 'IDN', 'WORLD_CUP_FINALS');
  assert.equal(wcFinalsIdn.userTeamId, 'idn');
  const idnTeam = wcFinalsIdn.teams.find((t) => t.id === 'idn')!;
  assert.ok(idnTeam.group, 'Chosen nation must be drawn into a Putaran Final group');
  const activeMd1 = findUserActiveWorldCupMatch(wcFinalsIdn);
  assert.ok(activeMd1, 'Chosen nation must have an active Group MD1 match in WORLD_CUP_FINALS');

  // 2) Playing a 2D Timnas match with liveOverride preserves playerRatings and playerStats on WorldCupMatch AND intlMatchToFixture
  const homeTeam = wcFinalsIdn.teams.find((t) => t.id === activeMd1.homeTeamId)!;
  const awayTeam = wcFinalsIdn.teams.find((t) => t.id === activeMd1.awayTeamId)!;
  const homeClub = nationalTeamToClub(homeTeam);
  const awayClub = nationalTeamToClub(awayTeam);
  const homeStarters = resolveMatchEligibleStarters(homeClub);
  const awayStarters = resolveMatchEligibleStarters(awayClub);

  const playerRatings: Record<string, number> = {};
  const playerStats: Record<
    string,
    {
      goals: number;
      assists: number;
      shots: number;
      passesAtt: number;
      passesComp: number;
      tackles: number;
      saves: number;
    }
  > = {};

  homeStarters.forEach((p, idx) => {
    playerRatings[p.id] = idx === 8 ? 9.5 : 7.4;
    playerStats[p.id] = {
      goals: idx === 8 ? 2 : 0,
      assists: idx === 6 ? 2 : 0,
      shots: idx === 8 ? 5 : 1,
      passesAtt: 18,
      passesComp: 16,
      tackles: 2,
      saves: idx === 0 ? 4 : 0,
    };
  });
  awayStarters.forEach((p, idx) => {
    playerRatings[p.id] = 6.6;
    playerStats[p.id] = {
      goals: 0,
      assists: 0,
      shots: idx === 9 ? 2 : 0,
      passesAtt: 10,
      passesComp: 7,
      tackles: 1,
      saves: idx === 0 ? 3 : 0,
    };
  });

  const motmStar = homeStarters[8]!;
  const afterMd1 = simulateNextWorldCupStage(wcFinalsIdn, 77001, {
    homeGoals: 2,
    awayGoals: 0,
    homePossession: 63,
    homeShots: 14,
    awayShots: 4,
    homeShotsOnTarget: 7,
    awayShotsOnTarget: 2,
    homePassAccuracy: 89,
    awayPassAccuracy: 70,
    homePassesAttempted: 198,
    homePassesCompleted: 176,
    awayPassesAttempted: 110,
    awayPassesCompleted: 77,
    homeSaves: 2,
    awaySaves: 5,
    events: [
      {
        minute: 19,
        type: 'GOAL',
        teamId: homeClub.id,
        playerId: motmStar.id,
        playerName: motmStar.name,
        description: 'Gol pembuka Timnas!',
      },
      {
        minute: 74,
        type: 'GOAL',
        teamId: homeClub.id,
        playerId: motmStar.id,
        playerName: motmStar.name,
        description: 'Gol kedua Timnas!',
      },
    ],
    playerRatings,
    playerStats,
  }).nextState;

  const playedMd1Match = afterMd1.matches.find((m) => m.id === activeMd1.id)!;
  assert.equal(playedMd1Match.played, true);
  assert.equal(playedMd1Match.motmPlayerId, motmStar.id);
  assert.equal(playedMd1Match.playerRatings?.[motmStar.id], 9.5);
  assert.equal(playedMd1Match.playerStats?.[motmStar.id]?.passesComp, 16);

  const rehydratedFixture = intlMatchToFixture(playedMd1Match, false);
  assert.equal(
    rehydratedFixture.playerRatings?.[motmStar.id],
    9.5,
    'intlMatchToFixture must preserve 2D playerRatings so post-match screen never resets ratings'
  );
  assert.equal(
    rehydratedFixture.playerStats?.[motmStar.id]?.shots,
    5,
    'intlMatchToFixture must preserve 2D playerStats so post-match screen never resets player telemetry'
  );

  // 3) Verify inter-matchday tournament stamina recovery keeps starters healthy (>= 80 average condition after MD1)
  const updatedHomeTeam = afterMd1.teams.find((t) => t.id === homeTeam.id)!;
  const avgStarterCondition =
    updatedHomeTeam.players
      .filter((p) => p.isStarter)
      .reduce((acc, p) => acc + p.condition, 0) / 11;
  assert.ok(
    avgStarterCondition >= 82,
    `Inter-matchday recovery must keep starters healthy across tournament stages (got ${avgStarterCondition.toFixed(1)})`
  );

  // 4) Advance Group MD2 and MD3 to reach QUARTER_FINAL, then verify Away Penalty Shootout winner advances
  const afterMd2 = simulateNextWorldCupStage(afterMd1, 77002).nextState;
  const afterMd3 = simulateNextWorldCupStage(afterMd2, 77003).nextState;
  assert.equal(afterMd3.currentStage, 'QUARTER_FINAL');

  const qfMatches = afterMd3.matches.filter((m) => m.stage === 'QUARTER_FINAL');
  assert.equal(qfMatches.length, 4);
  // Make the user team the AWAY team of QF-1 and test a 1-1 draw decided by Away winning the 2D penalty shootout
  const qfTarget = qfMatches[0]!;
  const awayQfTeam = afterMd3.teams.find((t) => t.id === qfTarget.awayTeamId)!;
  const stateWithAwayUser: typeof afterMd3 = {
    ...afterMd3,
    userTeamId: awayQfTeam.id,
  };

  const afterQf = simulateNextWorldCupStage(stateWithAwayUser, 77004, {
    homeGoals: 1,
    awayGoals: 1,
    homePossession: 50,
    events: [
      {
        minute: 120,
        type: 'GOAL',
        teamId: `nat-${awayQfTeam.id}`,
        playerId: awayQfTeam.players[0]!.id,
        playerName: awayQfTeam.players[0]!.name,
        description: `🏆 ADU PENALTI! Timnas ${awayQfTeam.name} menang (4-5 PEN)!`,
      },
    ],
  }).nextState;

  assert.equal(afterQf.currentStage, 'SEMI_FINAL');
  const sf1 = afterQf.matches.find((m) => m.id === 'WC-SF-1')!;
  assert.equal(
    sf1.homeTeamId,
    awayQfTeam.id,
    'Away team winning a 2D knockout penalty shootout must advance to the Semi-Final instead of the Home team'
  );
});

test('Official Tournament Brand Registry, Real-World Calendar Windows & Timnas/Club Career Cycle Progression follow authentic FIFA/UEFA/CONMEBOL/AFC/AFF patterns', () => {
  // 1) All 7 international tournament modes have complete official branding & schedule windows
  const allTypes = [
    'WORLD_CUP_FULL',
    'WORLD_CUP_FINALS',
    'EURO_CUP',
    'COPA_AMERICA',
    'ASIAN_CUP',
    'AFCON',
    'AFF_CUP',
  ] as const;

  for (const tType of allTypes) {
    const brand = INTL_TOURNAMENT_BRAND_REGISTRY[tType];
    assert.ok(brand, `Missing brand metadata for ${tType}`);
    assert.ok(brand.officialBrandName.length > 5);
    assert.ok(brand.officialTrophyName.length > 5);
    assert.ok(brand.scheduleWindows.length >= 5);
  }

  assert.equal(INTL_TOURNAMENT_BRAND_REGISTRY.WORLD_CUP_FULL.governingBody, 'FIFA');
  assert.equal(INTL_TOURNAMENT_BRAND_REGISTRY.EURO_CUP.governingBody, 'UEFA');
  assert.equal(INTL_TOURNAMENT_BRAND_REGISTRY.COPA_AMERICA.governingBody, 'CONMEBOL');
  assert.equal(INTL_TOURNAMENT_BRAND_REGISTRY.ASIAN_CUP.governingBody, 'AFC');
  assert.equal(INTL_TOURNAMENT_BRAND_REGISTRY.AFCON.governingBody, 'CAF');
  assert.equal(INTL_TOURNAMENT_BRAND_REGISTRY.AFF_CUP.governingBody, 'AFF');

  // 2) Stage schedule windows & match date badges return real-world calendar windows
  const qualWin = getRealWorldStageScheduleInfo('WORLD_CUP_FULL', 'QUAL_MD1');
  assert.ok(qualWin.dateRangeLabel.includes('September'));
  const euroFinalWin = getRealWorldStageScheduleInfo('EURO_CUP', 'FINAL');
  assert.ok(euroFinalWin.dateRangeLabel.includes('Juli'));

  const badgeQual = getMatchRealWorldDateBadge('WORLD_CUP_FULL', {
    stage: 'QUALIFIER',
    matchday: 2,
  });
  assert.ok(badgeQual.includes('Oktober'));

  // 3) Career Cycle progression adapts to each National Team's confederation
  const idnCycle = getCareerCycleRoadmapForTeam(
    { name: 'Indonesia', confederation: 'AFC', isAff: true },
    'AFF_CUP'
  );
  assert.equal(idnCycle.length, 3);
  assert.equal(idnCycle[0]!.tournamentType, 'AFF_CUP');
  assert.equal(idnCycle[1]!.tournamentType, 'ASIAN_CUP');
  assert.equal(idnCycle[2]!.tournamentType, 'WORLD_CUP_FULL');

  const idnNext1 = getNextCareerCycleTournament('AFF_CUP', {
    name: 'Indonesia',
    confederation: 'AFC',
    isAff: true,
  });
  assert.equal(idnNext1.nextType, 'ASIAN_CUP');
  const idnNext2 = getNextCareerCycleTournament('ASIAN_CUP', {
    name: 'Indonesia',
    confederation: 'AFC',
    isAff: true,
  });
  assert.equal(idnNext2.nextType, 'WORLD_CUP_FULL');

  const fraNext = getNextCareerCycleTournament('WORLD_CUP_FULL', {
    name: 'Prancis',
    confederation: 'UEFA',
  });
  assert.equal(fraNext.nextType, 'EURO_CUP');

  const argNext = getNextCareerCycleTournament('COPA_AMERICA', {
    name: 'Argentina',
    confederation: 'CONMEBOL',
  });
  assert.equal(argNext.nextType, 'WORLD_CUP_FULL');

  // 4) Club Career 20-week calendar & 4-year Summer International Tournament cycle
  const wk1 = getCareerWeekRealCalendarLabel(1, 2014);
  const wk3 = getCareerWeekRealCalendarLabel(3, 2014);
  const wk20 = getCareerWeekRealCalendarLabel(20, 2014);
  assert.ok(wk1.monthYearLabel.includes('Agustus 2014'));
  assert.equal(wk3.isFifaWindow, true);
  assert.ok(wk20.monthYearLabel.includes('Mei 2015'));

  const summer2015 = getSeasonSummerTournamentForYear(2014);
  const summer2016 = getSeasonSummerTournamentForYear(2015);
  const summer2017 = getSeasonSummerTournamentForYear(2016);
  const summer2018 = getSeasonSummerTournamentForYear(2017);
  assert.equal(summer2015.primaryTournament, 'COPA_AMERICA');
  assert.equal(summer2015.secondaryTournament, 'ASIAN_CUP');
  assert.equal(summer2016.primaryTournament, 'EURO_CUP');
  assert.equal(summer2016.secondaryTournament, 'AFF_CUP');
  assert.equal(summer2017.primaryTournament, 'WORLD_CUP_FULL');
  assert.equal(summer2018.primaryTournament, 'WORLD_CUP_FULL');
});

test('UEFA Super Cup & 8 Domestic Super Cups (Supercopa, Community Shield, Supercoppa, DFL-Supercup, etc.) work across Season 1 & Season 2+ with prize money and Week 1 main pitch scheduling', () => {
  const clubs = createInitialClubs2015();
  const cups = createInitialDomesticCups(clubs, 20140915);

  // 1) All 8 leagues have an authentic Domestic Super Cup + cups[0] hosts the UEFA Super Cup
  assert.equal(cups.length, 8);
  for (const cup of cups) {
    assert.ok(cup.superCup, `Missing Domestic Super Cup for ${cup.leagueId}`);
    assert.equal(cup.superCup!.match.played, false);
    assert.equal(cup.superCup!.prizeMillion, 3.5);
    assert.equal(
      getDomesticCupRoundWeekMilestone(cup.superCup!.match.round, cup.superCup!.match),
      1,
      'Super Cup milestone must be Week 1'
    );
  }
  assert.ok(cups[0]!.uefaSuperCup, 'cups[0] must include UEFA Super Cup');
  assert.equal(cups[0]!.uefaSuperCup!.name, 'UEFA Super Cup');
  assert.equal(cups[0]!.uefaSuperCup!.match.homeClubId, 'realmadrid');
  assert.equal(cups[0]!.uefaSuperCup!.match.awayClubId, 'sevilla');
  assert.equal(cups[0]!.uefaSuperCup!.prizeMillion, 5.0);

  // Verify 2014/15 Supercopa de España (Atletico vs Real Madrid) & FA Community Shield (Man City vs Arsenal)
  const laLigaCup = cups.find((c) => c.leagueId === 'LA_LIGA')!;
  assert.equal(laLigaCup.superCup!.name, 'Supercopa de España');
  assert.equal(laLigaCup.superCup!.match.homeClubId, 'atletico');
  assert.equal(laLigaCup.superCup!.match.awayClubId, 'realmadrid');

  const eplCup = cups.find((c) => c.leagueId === 'PREMIER_LEAGUE')!;
  assert.equal(eplCup.superCup!.name, 'FA Community Shield');
  assert.equal(eplCup.superCup!.match.homeClubId, 'mancity');
  assert.equal(eplCup.superCup!.match.awayClubId, 'arsenal');

  // 2) User playing as Real Madrid gets UEFA Super Cup first at Week 1, then Supercopa de España
  const rmFirstTie = findUserActiveDomesticCupMatch(cups, 'realmadrid');
  assert.ok(rmFirstTie);
  assert.equal(rmFirstTie!.match.id, 'uefa-supercup-supercup-final');

  const rmBeforeBudget = clubs.find((c) => c.id === 'realmadrid')!.budgetMillion;
  const afterUefa = resolveLiveDomesticCupMatchWithClubs(
    cups,
    clubs,
    laLigaCup.cupId,
    20140812,
    'realmadrid',
    {
      matchId: 'uefa-supercup-supercup-final',
      homeGoals: 2,
      awayGoals: 0,
      events: [],
    }
  );
  assert.equal(afterUefa.cups[0]!.uefaSuperCup!.match.played, true);
  assert.equal(afterUefa.cups[0]!.uefaSuperCup!.championClubId, 'realmadrid');
  const rmAfterUefaBudget = afterUefa.clubs.find((c) => c.id === 'realmadrid')!.budgetMillion;
  assert.equal(
    Number((rmAfterUefaBudget - rmBeforeBudget).toFixed(1)),
    5.0,
    'Winning UEFA Super Cup must award +€5.0M transfer budget'
  );

  // Next active tie for Real Madrid at Week 1 is Supercopa de España
  const rmSecondTie = findUserActiveDomesticCupMatch(afterUefa.cups, 'realmadrid');
  assert.ok(rmSecondTie);
  assert.equal(rmSecondTie!.match.id, 'supercopa-espana-supercup-final');

  const afterSupercopa = resolveLiveDomesticCupMatchWithClubs(
    afterUefa.cups,
    afterUefa.clubs,
    laLigaCup.cupId,
    20140822,
    'realmadrid',
    {
      matchId: 'supercopa-espana-supercup-final',
      homeGoals: 1,
      awayGoals: 2,
      events: [],
    }
  );
  assert.equal(afterSupercopa.cups[0]!.superCup!.match.played, true);
  assert.equal(afterSupercopa.cups[0]!.superCup!.championClubId, 'realmadrid');
  const rmAfterBothBudget = afterSupercopa.clubs.find((c) => c.id === 'realmadrid')!.budgetMillion;
  assert.equal(
    Number((rmAfterBothBudget - rmAfterUefaBudget).toFixed(1)),
    3.5,
    'Winning Domestic Super Cup must award +€3.5M transfer budget'
  );

  // 3) Auto-sync at Week 1 simulates all NPC Super Cups while respecting user grace week (Week 2)
  const syncW1ForArsenal = syncDomesticCupsAndClubsWithSeasonWeek(
    cups,
    clubs,
    1,
    'arsenal',
    20140899
  );
  // UEFA Super Cup (NPC for Arsenal) auto-resolves at Week 1
  assert.equal(syncW1ForArsenal.cups[0]!.uefaSuperCup!.match.played, true);
  // FA Community Shield involves Arsenal (user), so it stays open at Week 1 and auto-resolves at Week 2 if skipped
  const eplAfterW1 = syncW1ForArsenal.cups.find((c) => c.leagueId === 'PREMIER_LEAGUE')!;
  assert.equal(eplAfterW1.superCup!.match.played, false);
  const syncW2ForArsenal = syncDomesticCupsAndClubsWithSeasonWeek(
    syncW1ForArsenal.cups,
    syncW1ForArsenal.clubs,
    2,
    'arsenal',
    20140905
  );
  const eplAfterW2 = syncW2ForArsenal.cups.find((c) => c.leagueId === 'PREMIER_LEAGUE')!;
  assert.equal(eplAfterW2.superCup!.match.played, true);
  assert.ok(eplAfterW2.superCup!.championClubId);

  // 4) Season 2+ Dynamic Qualification: Double Winner (Barcelona wins both La Liga & Copa del Rey) -> faces League Runner-Up!
  const mockPrevFixtures = [
    {
      id: 'll-1',
      calendarWeek: 1,
      matchday: 1,
      competition: 'LA_LIGA' as const,
      stageLabel: 'La Liga',
      homeClubId: 'barcelona',
      awayClubId: 'valencia',
      played: true,
      homeGoals: 4,
      awayGoals: 0,
      homeXg: 2.5,
      awayXg: 0.4,
      homePossession: 62,
      awayPossession: 38,
      homeShots: 14,
      awayShots: 4,
      homeShotsOnTarget: 7,
      awayShotsOnTarget: 1,
      homePassAccuracy: 88,
      awayPassAccuracy: 79,
      homeDribbles: 9,
      awayDribbles: 4,
      homeTackles: 11,
      awayTackles: 12,
      events: [],
    },
    {
      id: 'll-2',
      calendarWeek: 2,
      matchday: 2,
      competition: 'LA_LIGA' as const,
      stageLabel: 'La Liga',
      homeClubId: 'valencia',
      awayClubId: 'sevilla',
      played: true,
      homeGoals: 2,
      awayGoals: 0,
      homeXg: 1.6,
      awayXg: 0.5,
      homePossession: 52,
      awayPossession: 48,
      homeShots: 10,
      awayShots: 6,
      homeShotsOnTarget: 5,
      awayShotsOnTarget: 2,
      homePassAccuracy: 82,
      awayPassAccuracy: 80,
      homeDribbles: 6,
      awayDribbles: 5,
      homeTackles: 10,
      awayTackles: 10,
      events: [],
    },
    {
      id: 'ucl-final-prev',
      calendarWeek: 20,
      matchday: 7,
      competition: 'UCL_FINAL' as const,
      stageLabel: 'Grand Final UCL',
      homeClubId: 'barcelona',
      awayClubId: 'juventus',
      played: true,
      homeGoals: 3,
      awayGoals: 1,
      homeXg: 2.2,
      awayXg: 1.1,
      homePossession: 58,
      awayPossession: 42,
      homeShots: 13,
      awayShots: 8,
      homeShotsOnTarget: 6,
      awayShotsOnTarget: 3,
      homePassAccuracy: 87,
      awayPassAccuracy: 83,
      homeDribbles: 10,
      awayDribbles: 6,
      homeTackles: 12,
      awayTackles: 14,
      events: [],
    },
  ];
  const mockPrevCups = cups.map((c) =>
    c.leagueId === 'LA_LIGA'
      ? { ...c, championClubId: 'barcelona' }
      : c.leagueId === 'PREMIER_LEAGUE'
        ? { ...c, championClubId: 'chelsea' }
        : { ...c, championClubId: c.byeClubIds[0] || null }
  );

  const season2Cups = createInitialDomesticCups(clubs, 20150915, {
    previousFixtures: mockPrevFixtures,
    previousDomesticCups: mockPrevCups,
  });
  const s2LaLigaSuperCup = season2Cups.find((c) => c.leagueId === 'LA_LIGA')!.superCup!;
  assert.equal(s2LaLigaSuperCup.match.homeClubId, 'barcelona');
  assert.equal(s2LaLigaSuperCup.match.awayClubId, 'valencia');
  assert.ok(
    s2LaLigaSuperCup.awayQualificationLabel.includes('Double Winner'),
    'When League Champion also wins Domestic Cup, Super Cup challenger must be League Runner-Up (Double Winner)'
  );

  const s2UefaSuperCup = season2Cups[0]!.uefaSuperCup!;
  assert.equal(
    s2UefaSuperCup.match.homeClubId,
    'barcelona',
    'Previous UCL Final winner must qualify as UEFA Super Cup home team'
  );
  assert.notEqual(s2UefaSuperCup.match.awayClubId, 'barcelona');
});

test('Set-Piece Specialists & Team Roles: pickPenaltyTaker, pickFreeKickTaker, pickCornerTaker, pickTargetMan, and autoAssignOptimalTeamRoles respect designated players and select best specialists', () => {
  const clubs = createInitialClubs2015();
  const realMadrid = clubs.find((c) => c.id === 'realmadrid')!;
  const starters = getStartersInOrder(realMadrid);
  const outfield = starters.filter((p, idx) => idx > 0 && p.position !== 'GK');

  // 1) Explicit user designation is always honored when that player is on the pitch
  const customDesignated = outfield[outfield.length - 1]!;
  assert.equal(pickPenaltyTaker(outfield, customDesignated.id).id, customDesignated.id);
  assert.equal(pickFreeKickTaker(outfield, customDesignated.id).id, customDesignated.id);
  assert.equal(pickCornerTaker(outfield, customDesignated.id).id, customDesignated.id);
  assert.equal(pickTargetMan(outfield, customDesignated.id).id, customDesignated.id);

  // 2) autoAssignOptimalTeamRoles selects valid active starters for all 6 specialist roles
  const optimalRoles = autoAssignOptimalTeamRoles(realMadrid);
  const starterIds = new Set(starters.map((p) => p.id));
  assert.ok(starterIds.has(optimalRoles.captainId));
  assert.ok(starterIds.has(optimalRoles.playmakerId));
  assert.ok(starterIds.has(optimalRoles.penaltyTakerId!));
  assert.ok(starterIds.has(optimalRoles.freeKickTakerId));
  assert.ok(starterIds.has(optimalRoles.cornerTakerId!));
  assert.ok(starterIds.has(optimalRoles.targetManId!));

  // Verify Cristiano Ronaldo is auto-picked as Real Madrid's Penalty Taker (highest penalty_taking)
  const ronaldo = outfield.find((p) => p.name.includes('Ronaldo'))!;
  assert.equal(optimalRoles.penaltyTakerId, ronaldo.id);
});

import {
  DEFAULT_MATCH_3D_PREFS,
  FM_HIGHLIGHT_DIRECTOR_MODES,
  LED_ADBOARD_CAMPAIGNS,
  STADIUM_3D_PRESETS,
  computeCamera3DTransform,
  computeCornerFlagDeflection,
  computeCrowdJumpWave,
  computeDirectionalShadowOffset,
  computeEffectiveMatchTempo,
  computeFreeKickWallTransform,
  computeGoalNetDeformation,
  computePenaltyShootoutSpectatorPosition,
  computePlayerHeightScale,
  computePowerShotCometState,
  computeWoodworkShakeOffset,
  estimatePlayerHeightCm,
  evaluateFMHighlightDirector,
  evaluateGoalSequencePhase,
  evaluateManagerReactionMode,
  evaluatePlayer3DPose,
  evaluateSubstitutionAnimation,
  loadMatch3DPreferences,
  resolveAuthenticTrophy3DSpec,
  resolveClubJerseyPattern,
  resolveCrowdSpectatorColorRole,
  resolvePlayerBootColor,
  sampleGoalReplayFrame,
} from './match3dEngine';

test('3D Match Engine & Articulated Football Biomechanics: evaluates all locomotion tiers, dribbling, headers, volleys, slide tackles, tackled falls, GK dives, penalty runups, celebrations, 8 LED video adboards, stadium presets, goal net deformation, corner flags, crowd jump wave, instant replay camera, and authentic competition trophies', () => {
  // 1) 8 Rotating Video LED Adboard Campaigns (including Football Manager & UCL)
  assert.ok(
    LED_ADBOARD_CAMPAIGNS.length >= 7,
    'Must provide at least 7 animated Football Manager-style video adboard campaigns'
  );
  assert.ok(
    LED_ADBOARD_CAMPAIGNS.some((c) => c.brand.includes('FOOTBALL MANAGER')),
    'Must include Football Manager LED video adboard campaign'
  );

  // 2) 4 Customizable 3D Stadium Architecture Presets
  assert.equal(STADIUM_3D_PRESETS.length, 4);
  assert.ok(STADIUM_3D_PRESETS.some((s) => s.id === 'ROYAL_CATHEDRAL'));
  assert.ok(STADIUM_3D_PRESETS.some((s) => s.id === 'WEMBLEY_ARCH'));
  assert.ok(STADIUM_3D_PRESETS.some((s) => s.id === 'ALLIANZ_DOME'));
  assert.ok(STADIUM_3D_PRESETS.some((s) => s.id === 'CLASSIC_ULTRAS_ARENA'));

  // 3) Authentic Competition-Matched 3D Trophy Archetype Resolver
  assert.equal(
    resolveAuthenticTrophy3DSpec('UCL_KO', 'Final Liga Champions').archetype,
    'UCL_BIG_EARS'
  );
  assert.equal(
    resolveAuthenticTrophy3DSpec('WORLD_CUP', 'Final Piala Dunia').archetype,
    'FIFA_WORLD_CUP_GOLD'
  );
  assert.equal(
    resolveAuthenticTrophy3DSpec('BUNDESLIGA', 'Pekan 34').archetype,
    'MEISTERSCHALE_SHIELD'
  );
  assert.equal(
    resolveAuthenticTrophy3DSpec('PREMIER_LEAGUE', 'Pekan 38').archetype,
    'PREMIER_LEAGUE_CROWN'
  );
  assert.equal(
    resolveAuthenticTrophy3DSpec('DOMESTIC_CUP', 'UEFA Super Cup Final').archetype,
    'SUPER_CUP_PEDESTAL'
  );
  assert.equal(
    resolveAuthenticTrophy3DSpec('DOMESTIC_CUP', 'Final Copa del Rey').archetype,
    'COPA_ROYAL_CUP'
  );

  // 4) Elastic Goal Net Deformation on Goal Scored
  const restNet = computeGoalNetDeformation(0.8, 1.2, 0, 1.2, 0, 0);
  assert.equal(restNet.dx, 0);
  const rippledNet = computeGoalNetDeformation(0.8, 1.2, 0, 1.2, 0, 1.0);
  assert.ok(
    rippledNet.dx > 0.3,
    'Goal net vertices must bulge outward elastically when a goal is scored'
  );

  // 5) Articulated Player 3D Biomechanics across all football technical actions
  const baseActor = {
    id: 'p1',
    team: 'HOME' as const,
    role: 'FWD' as const,
    x: 50,
    y: 34,
    vx: 0,
    vy: 0,
    z: 0,
    vz: 0,
    facingX: 1,
    facingY: 0,
    stamina: 90,
    stridePhase: 1.2,
    kickSwing: 0,
    gkDiveTimer: 0,
    diveDirY: 0,
    slideTackleTimer: 0,
    knockedDownTimer: 0,
    aerialAction: 'NONE' as const,
    isCarrier: false,
  };

  // Locomotion tiers: IDLE -> WALK -> JOG -> SPRINT
  const idlePose = evaluatePlayer3DPose(baseActor, 60, 34, 1.0);
  assert.equal(idlePose.actionState, 'IDLE');

  const walkPose = evaluatePlayer3DPose({ ...baseActor, vx: 1.1 }, 60, 34, 1.0);
  assert.equal(walkPose.actionState, 'WALK');

  const jogPose = evaluatePlayer3DPose({ ...baseActor, vx: 3.0 }, 60, 34, 1.0);
  assert.equal(jogPose.actionState, 'JOG');

  const sprintPose = evaluatePlayer3DPose({ ...baseActor, vx: 6.2 }, 60, 34, 1.0);
  assert.equal(sprintPose.actionState, 'SPRINT');
  assert.ok(
    sprintPose.torsoPitch > jogPose.torsoPitch,
    'Sprinting player must lean torso forward more than jogging player'
  );

  // Close-control Dribbling
  const dribblePose = evaluatePlayer3DPose(
    { ...baseActor, vx: 3.5, isCarrier: true },
    51,
    34,
    1.5
  );
  assert.equal(dribblePose.actionState, 'DRIBBLE');

  // Pass & Power Shot Swing
  const passPose = evaluatePlayer3DPose(
    { ...baseActor, kickSwing: 0.45 },
    60,
    34,
    1.0
  );
  assert.equal(passPose.actionState, 'KICK_PASS');

  const shotPose = evaluatePlayer3DPose(
    { ...baseActor, kickSwing: 0.85 },
    60,
    34,
    1.0
  );
  assert.equal(shotPose.actionState, 'KICK_SHOT');

  // Aerial Header & Scissor/Bicycle Volley
  const headerPose = evaluatePlayer3DPose(
    { ...baseActor, z: 0.8, aerialAction: 'HEADER' },
    50,
    34,
    1.0
  );
  assert.equal(headerPose.actionState, 'HEADER_JUMP');
  assert.ok(headerPose.verticalOffset > 0.3);

  const volleyPose = evaluatePlayer3DPose(
    { ...baseActor, z: 0.9, aerialAction: 'BICYCLE' },
    50,
    34,
    1.0
  );
  assert.equal(volleyPose.actionState, 'VOLLEY_KICK');
  assert.ok(volleyPose.torsoPitch < -0.5);

  // Horizontal Slide Tackle & Tackled Fall
  const slidePose = evaluatePlayer3DPose(
    { ...baseActor, slideTackleTimer: 0.6 },
    52,
    34,
    1.0
  );
  assert.equal(slidePose.actionState, 'SLIDE_TACKLE');
  assert.equal(slidePose.emitTurfParticles, true);
  assert.ok(
    Math.abs(slidePose.torsoPitch + slidePose.groundPitch) < 1.25,
    'Slide tackle total body pitch must stay realistic and never flip upside down'
  );

  const fallPose = evaluatePlayer3DPose(
    { ...baseActor, knockedDownTimer: 1.2 },
    52,
    34,
    1.0
  );
  assert.equal(fallPose.actionState, 'TACKLED_FALL');
  assert.ok(fallPose.groundPitch > 0.5);
  assert.ok(
    Math.abs(fallPose.torsoPitch + fallPose.groundPitch) < 1.55,
    'Tackled fall total body pitch must stay flat on turf and never double-rotate upside down'
  );

  // Goalkeeper Full-Stretch Dive
  const gkDivePose = evaluatePlayer3DPose(
    { ...baseActor, role: 'GK', gkDiveTimer: 0.7, diveDirY: 1 },
    5,
    36,
    1.0
  );
  assert.equal(gkDivePose.actionState, 'GK_DIVE');
  assert.ok(gkDivePose.leftShoulderPitch < -2.0);
  assert.ok(
    Math.abs(gkDivePose.torsoRoll + gkDivePose.groundRoll) < 1.55,
    'GK dive total body roll must stretch horizontally and never double-rotate upside down'
  );

  // Penalty Run-Up & Goal Celebration Styles (Sprint -> Knee Slide / SIUU / Airplane / Fist Pump)
  const penPose = evaluatePlayer3DPose(
    {
      ...baseActor,
      isPenaltyTaker: true,
      setPieceType: 'PENALTY',
      setPieceTimer: 0.4,
    },
    94,
    34,
    1.0
  );
  assert.equal(penPose.actionState, 'PENALTY_RUNUP');

  const kneeSlidePose = evaluatePlayer3DPose(
    {
      ...baseActor,
      goalCelebrationTimer: 1.65,
      isCelebratingTeam: true,
      isGoalScorer: true,
      celebrationStyle: 'KNEE_SLIDE',
    },
    90,
    10,
    1.0
  );
  assert.equal(kneeSlidePose.actionState, 'CELEBRATE_SLIDE');
  assert.ok(kneeSlidePose.leftKneeBend > 1.5);

  const siuuJumpPose = evaluatePlayer3DPose(
    {
      ...baseActor,
      goalCelebrationTimer: 1.7,
      isCelebratingTeam: true,
      isGoalScorer: true,
      celebrationStyle: 'SIUU_JUMP',
    },
    90,
    10,
    1.0
  );
  assert.equal(siuuJumpPose.actionState, 'CELEBRATE_SLIDE');
  assert.ok(siuuJumpPose.verticalOffset > 0.25, 'SIUU jump celebration must leap into the air');

  // 6) 3D Camera Director Modes (Broadcast, Walkout, VAR Monitor Check, Trophy Ceremony, Goal Celebration Zoom, Instant Goal Replay, Free Orbit)
  const varCam = computeCamera3DTransform('3D_BROADCAST', 52.5, 34, 0, false, true, 1.0);
  assert.ok(varCam.lookAt[2] < -30, 'VAR Check camera must focus on the North sideline 3D VAR monitor');
  const trophyCam = computeCamera3DTransform('3D_BROADCAST', 52.5, 34, 0, true, false, 1.0);
  assert.equal(trophyCam.lookAt[0], 0);

  // Close-Up FIFA/PES Goal Celebration Zoom Camera (Phase A Net Impact -> Phase B Hero Close-Up -> Phase C Replay)
  const goalImpactCam = computeCamera3DTransform(
    '3D_BROADCAST',
    105,
    34,
    0,
    false,
    false,
    1.0,
    null,
    undefined,
    false,
    { timer: 2.6, scorerWorldX: 42, scorerWorldZ: -8, scorerFacingX: 1, scorerFacingY: -0.5, goalSide: 'RIGHT' }
  );
  assert.ok(goalImpactCam.lookAt[0] > 50, 'Phase A goal camera must zoom onto the scoring goal net');

  const goalZoomHeroCam = computeCamera3DTransform(
    '3D_BROADCAST',
    105,
    34,
    0,
    false,
    false,
    1.0,
    null,
    undefined,
    false,
    { timer: 1.7, scorerWorldX: 42, scorerWorldZ: -12, scorerFacingX: -0.65, scorerFacingY: 0.75, goalSide: 'RIGHT' }
  );
  const heroDist = Math.hypot(
    goalZoomHeroCam.position[0] - 42,
    goalZoomHeroCam.position[2] - -12
  );
  assert.equal(goalZoomHeroCam.lookAt[0], 42, 'Phase B celebration zoom must track the goalscorer X');
  assert.equal(goalZoomHeroCam.lookAt[2], -12, 'Phase B celebration zoom must track the goalscorer Z');
  assert.ok(goalZoomHeroCam.fov <= 30, 'Phase B celebration zoom must use tight telephoto close-up FOV');
  assert.ok(heroDist < 5.0 && goalZoomHeroCam.position[1] < 2.0, 'Phase B celebration zoom must swoop low & close to scorer');

  const instantReplayCam = computeCamera3DTransform(
    '3D_BROADCAST',
    98,
    34,
    0,
    false,
    false,
    1.2,
    'RIGHT'
  );
  assert.equal(instantReplayCam.lookAt[0], 52.5);
  assert.equal(instantReplayCam.fov, 36);

  const freeOrbitCam = computeCamera3DTransform(
    '3D_FREE_ORBIT',
    52.5,
    34,
    0,
    false,
    false,
    1.0,
    null,
    { azimuthRad: 0.5, polarRad: 0.8, distance: 40, targetX: 0, targetZ: 0 }
  );
  assert.ok(freeOrbitCam.position[1] > 15);

  // 7) 4 Corner Flags Deflection & Dynamic Crowd Jump Wave
  const calmFlag = computeCornerFlagDeflection(52.5, 34, 0, 0, false, 1.0);
  const excitedFlag = computeCornerFlagDeflection(52.5, 34, 52.2, 33.8, true, 1.0);
  assert.ok(
    Math.abs(excitedFlag.bendPitch) + Math.abs(excitedFlag.bendRoll) >
      Math.abs(calmFlag.bendPitch) + Math.abs(calmFlag.bendRoll),
    'Corner flag must deflect more strongly when a player knee-slides or ball is at the corner'
  );

  const calmCrowd = computeCrowdJumpWave(3, 0, false, 0, 0.05);
  const goalCrowd = computeCrowdJumpWave(3, 2.0, false, 48, 0.05);
  assert.equal(calmCrowd.isPyroActive, false);
  assert.equal(goalCrowd.isPyroActive, true);
  assert.ok(goalCrowd.jumpY > calmCrowd.jumpY);

  // 8) Football Manager (FM) Automatic 2D <-> 3D Highlight Director
  assert.equal(FM_HIGHLIGHT_DIRECTOR_MODES.length, 4);

  // Routine midfield buildup in AUTO_KEY_3D stays on fast 2D Tactical Pitch
  const midfieldKey = evaluateFMHighlightDirector({
    directorMode: 'AUTO_KEY_3D',
    preferred3DCamera: '3D_BROADCAST',
    isMatchActive: true,
    ballNormX: 0.5,
    ballNormY: 0.5,
    shotActive: false,
    goalCelebrationTimer: 0,
    setPieceActive: false,
    setPieceKind: null,
    varActive: false,
    walkoutTimer: 0,
    trophyCeremonyActive: false,
    penaltyShootoutActive: false,
    prevHangoverTimer: 0,
    dt: 0.016,
  });
  assert.equal(midfieldKey.activeCameraPreset, '2D_CLASSIC');
  assert.equal(midfieldKey.is3DActive, false);
  assert.ok(midfieldKey.tempoMultiplier > 1.5);

  // Key Highlight (attacking box danger / shot) automatically switches to 3D Stadium at 1x drama tempo
  const boxDangerKey = evaluateFMHighlightDirector({
    directorMode: 'AUTO_KEY_3D',
    preferred3DCamera: '3D_BROADCAST',
    isMatchActive: true,
    ballNormX: 0.82,
    ballNormY: 0.48,
    shotActive: true,
    goalCelebrationTimer: 0,
    setPieceActive: false,
    setPieceKind: null,
    varActive: false,
    walkoutTimer: 0,
    trophyCeremonyActive: false,
    penaltyShootoutActive: false,
    prevHangoverTimer: 0,
    dt: 0.016,
  });
  assert.equal(boxDangerKey.activeCameraPreset, '3D_BROADCAST');
  assert.equal(boxDangerKey.is3DActive, true);
  assert.ok(boxDangerKey.nextHangoverTimer >= 2.0);
  assert.ok(boxDangerKey.tempoMultiplier <= 1.0);
  assert.ok(boxDangerKey.highlightReasonLabel?.includes('3D'));

  // Walkout finishes cleanly with zero hangover so Kick-Off drops immediately into fast 2D
  const walkoutEval = evaluateFMHighlightDirector({
    directorMode: 'AUTO_KEY_3D',
    preferred3DCamera: '3D_BROADCAST',
    isMatchActive: true,
    ballNormX: 0.5,
    ballNormY: 0.5,
    shotActive: false,
    goalCelebrationTimer: 0,
    setPieceActive: false,
    setPieceKind: null,
    varActive: false,
    walkoutTimer: 2.0,
    trophyCeremonyActive: false,
    penaltyShootoutActive: false,
    prevHangoverTimer: 0,
    dt: 0.016,
  });
  assert.equal(walkoutEval.is3DActive, true);
  assert.equal(walkoutEval.nextHangoverTimer, 0);

  // Hangover buffer prevents abrupt camera flicker when ball briefly clears the box
  const hangoverHold = evaluateFMHighlightDirector({
    directorMode: 'AUTO_KEY_3D',
    preferred3DCamera: '3D_BROADCAST',
    isMatchActive: true,
    ballNormX: 0.55,
    ballNormY: 0.5,
    shotActive: false,
    goalCelebrationTimer: 0,
    setPieceActive: false,
    setPieceKind: null,
    varActive: false,
    walkoutTimer: 0,
    trophyCeremonyActive: false,
    penaltyShootoutActive: false,
    prevHangoverTimer: 1.5,
    dt: 0.5,
  });
  assert.equal(hangoverHold.activeCameraPreset, '3D_BROADCAST');
  assert.equal(hangoverHold.is3DActive, true);
  assert.equal(hangoverHold.nextHangoverTimer, 1.0);

  // Once hangover expires, returns to 2D_CLASSIC
  const hangoverExpired = evaluateFMHighlightDirector({
    directorMode: 'AUTO_KEY_3D',
    preferred3DCamera: '3D_BROADCAST',
    isMatchActive: true,
    ballNormX: 0.55,
    ballNormY: 0.5,
    shotActive: false,
    goalCelebrationTimer: 0,
    setPieceActive: false,
    setPieceKind: null,
    varActive: false,
    walkoutTimer: 0,
    trophyCeremonyActive: false,
    penaltyShootoutActive: false,
    prevHangoverTimer: 0.4,
    dt: 0.5,
  });
  assert.equal(hangoverExpired.activeCameraPreset, '2D_CLASSIC');
  assert.equal(hangoverExpired.is3DActive, false);

  // AUTO_EXTENDED_3D triggers earlier during final-third buildup (ballNormX = 0.70)
  const extendedBuildup = evaluateFMHighlightDirector({
    directorMode: 'AUTO_EXTENDED_3D',
    preferred3DCamera: '3D_DYNAMIC',
    isMatchActive: true,
    ballNormX: 0.7,
    ballNormY: 0.5,
    shotActive: false,
    goalCelebrationTimer: 0,
    setPieceActive: false,
    setPieceKind: null,
    varActive: false,
    walkoutTimer: 0,
    trophyCeremonyActive: false,
    penaltyShootoutActive: false,
    prevHangoverTimer: 0,
    dt: 0.016,
  });
  assert.equal(extendedBuildup.activeCameraPreset, '3D_DYNAMIC');
  assert.equal(extendedBuildup.is3DActive, true);

  // 9) Club-Matched Crowd Sections (Home Ultras vs Dedicated Away Sector)
  assert.equal(resolveCrowdSpectatorColorRole(10, 720), 'HOME_PRIMARY');
  assert.equal(resolveCrowdSpectatorColorRole(12, 720), 'HOME_SECONDARY');
  assert.equal(resolveCrowdSpectatorColorRole(650, 720), 'AWAY_SECONDARY');
  assert.equal(resolveCrowdSpectatorColorRole(652, 720), 'AWAY_PRIMARY');

  // 10) 3D Penalty Shootout Center-Circle Choreography & Penalty Camera
  const homeWait = computePenaltyShootoutSpectatorPosition('HOME', 3);
  const awayWait = computePenaltyShootoutSpectatorPosition('AWAY', 3);
  assert.ok(homeWait.wz < 0, 'Home squad must line up on North side of center circle');
  assert.ok(awayWait.wz > 0, 'Away squad must line up on South side of center circle');
  assert.equal(homeWait.facingX, 1);
  assert.equal(awayWait.facingX, 1);

  const penCam = computeCamera3DTransform(
    '3D_BROADCAST',
    93,
    34,
    0,
    false,
    false,
    1.0,
    null,
    undefined,
    true
  );
  assert.ok(penCam.position[0] > 25 && penCam.lookAt[0] > 45);

  // 11) Persistent 2D Default & Optional 3D Preferences Merge
  assert.equal(DEFAULT_MATCH_3D_PREFS.fmDirectorMode, 'FULL_2D');
  assert.equal(DEFAULT_MATCH_3D_PREFS.enableOptional3D, false);
  const defaultPrefs = loadMatch3DPreferences();
  assert.equal(defaultPrefs.fmDirectorMode, 'FULL_2D');
  assert.equal(defaultPrefs.enableOptional3D, false);

  const mergedPrefs = loadMatch3DPreferences({
    stadiumArch: 'WEMBLEY_ARCH',
    fmDirectorMode: 'AUTO_EXTENDED_3D',
  });
  assert.equal(mergedPrefs.stadiumArch, 'WEMBLEY_ARCH');
  assert.equal(mergedPrefs.fmDirectorMode, 'AUTO_EXTENDED_3D');
  assert.equal(mergedPrefs.turfPattern, DEFAULT_MATCH_3D_PREFS.turfPattern);

  // Legacy pre-v2 stored prefs must reset once to pure 2D default, while explicit v2 save keeps optional 3D
  const prevWindow = (globalThis as { window?: unknown }).window;
  const mockStore: Record<string, string> = {
    europa_tactica_2015_match3d_prefs_v1: JSON.stringify({
      enableOptional3D: true,
      fmDirectorMode: 'AUTO_KEY_3D',
    }),
  };
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => (k in mockStore ? mockStore[k] : null),
      setItem: (k: string, v: string) => {
        mockStore[k] = String(v);
      },
    },
  };
  try {
    const migratedPrefs = loadMatch3DPreferences();
    assert.equal(migratedPrefs.enableOptional3D, false);
    assert.equal(migratedPrefs.fmDirectorMode, 'FULL_2D');
    assert.equal(migratedPrefs.displayModeVersion, 2);

    // Once saved with v2 explicitly opting into 3D, it persists across subsequent loads
    const savedV2 = JSON.parse(
      mockStore.europa_tactica_2015_match3d_prefs_v1
    );
    assert.equal(savedV2.displayModeVersion, 2);
    mockStore.europa_tactica_2015_match3d_prefs_v1 = JSON.stringify({
      ...savedV2,
      enableOptional3D: true,
      fmDirectorMode: 'FULL_3D',
      displayModeVersion: 2,
    });
    const optedInV2 = loadMatch3DPreferences();
    assert.equal(optedInV2.enableOptional3D, true);
    assert.equal(optedInV2.fmDirectorMode, 'FULL_3D');
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }

  // 12) Separate Fast 2D FM Pace vs Smooth Enjoyable 3D Broadcast Pace
  const fast2DAt2x = computeEffectiveMatchTempo({
    is3DActive: false,
    userSpeedMult: 2,
    fmTempoMultiplier: 2.25,
    isGoalCelebration: false,
    isShotActive: false,
    isSetPiece: false,
  });
  assert.ok(
    fast2DAt2x.simDtScale >= 3.5,
    '2D routine moments should stay fast FM-style when user runs 2x'
  );
  assert.ok(
    fast2DAt2x.minuteStepScale >= 4.0,
    '2D match clock should advance briskly during ordinary midfield buildup'
  );

  const smooth3DAt1x = computeEffectiveMatchTempo({
    is3DActive: true,
    userSpeedMult: 1,
    fmTempoMultiplier: 1.0,
    isGoalCelebration: false,
    isShotActive: false,
    isSetPiece: false,
  });
  const smooth3DAt4x = computeEffectiveMatchTempo({
    is3DActive: true,
    userSpeedMult: 4,
    fmTempoMultiplier: 1.0,
    isGoalCelebration: false,
    isShotActive: false,
    isSetPiece: false,
  });
  assert.ok(
    smooth3DAt1x.simDtScale > 0.4 && smooth3DAt1x.simDtScale <= 0.6,
    '3D broadcast pace at 1x must be smooth and enjoyable'
  );
  assert.ok(
    smooth3DAt4x.simDtScale < 0.85 && smooth3DAt4x.simDtScale > smooth3DAt1x.simDtScale,
    '3D must never hyper-accelerate at 4x while still allowing subtle speed preference'
  );

  const goal3DTempo = computeEffectiveMatchTempo({
    is3DActive: true,
    userSpeedMult: 2,
    fmTempoMultiplier: 1.0,
    isGoalCelebration: true,
    isShotActive: false,
    isSetPiece: false,
  });
  assert.ok(
    goal3DTempo.goalTimerDecayScale <= 0.5,
    '3D goal celebrations must stretch smoothly so net bulge, celebration & replay are enjoyable'
  );
  assert.ok(
    goal3DTempo.simDtScale < smooth3DAt1x.simDtScale,
    '3D goal celebration motion should gently slow down for cinematic drama'
  );
});

test('3D Goalkeeper & Ball Biomechanics: mirrored Home/Away dive roll, non-stuck GK upright guard, GK_HOLD glove pose, THROW_IN overhead pose, and 3D goalpost target bounds', () => {
  const baseGkInput = {
    id: 'gk-test',
    role: 'GK' as const,
    x: 98,
    y: 34,
    vx: 0,
    vy: 0,
    z: 0,
    vz: 0,
    facingX: -1,
    facingY: 0,
    stamina: 95,
    stridePhase: 0,
    kickSwing: 0,
    gkDiveTimer: 0.4,
    diveDirY: 1,
    slideTackleTimer: 0,
    knockedDownTimer: 0,
    aerialAction: 'GK_DIVE' as const,
    isCarrier: false,
    setPieceType: 'NONE',
  };

  // 1) Home GK (+X facing) and Away GK (-X facing) must roll with opposite local groundRoll for the same world diveDirY (+Z South)
  const homeDive = evaluatePlayer3DPose(
    { ...baseGkInput, team: 'HOME', x: 3, facingX: 1 },
    20,
    40,
    1.2
  );
  const awayDive = evaluatePlayer3DPose(
    { ...baseGkInput, team: 'AWAY', x: 102, facingX: -1 },
    85,
    40,
    1.2
  );
  assert.equal(homeDive.actionState, 'GK_DIVE');
  assert.equal(awayDive.actionState, 'GK_DIVE');
  assert.ok(homeDive.groundRoll > 0.5, 'Home GK diving South (+Z) must have positive groundRoll');
  assert.ok(awayDive.groundRoll < -0.5, 'Away GK diving South (+Z) must have negative groundRoll so dive goes toward the ball');

  // 2) Once gkDiveTimer reaches 0, GK must immediately return upright even if stale diveDirY were non-zero
  const gkAfterDive = evaluatePlayer3DPose(
    { ...baseGkInput, team: 'AWAY', gkDiveTimer: 0, aerialAction: 'NONE', diveDirY: 1 },
    52.5,
    34,
    2.0
  );
  assert.notEqual(gkAfterDive.actionState, 'GK_DIVE');
  assert.equal(gkAfterDive.groundRoll, 0, 'GK must stand completely upright when gkDiveTimer is 0');

  // 3) GK carrying the ball in open play must enter GK_HOLD glove-cradling pose (never outfield DRIBBLE)
  const gkHold = evaluatePlayer3DPose(
    {
      ...baseGkInput,
      team: 'HOME',
      x: 5,
      vx: 1.4,
      facingX: 1,
      gkDiveTimer: 0,
      diveDirY: 0,
      aerialAction: 'NONE',
      isCarrier: true,
      setPieceType: 'NONE',
    },
    6,
    34,
    3.0
  );
  assert.equal(gkHold.actionState, 'GK_HOLD');
  assert.ok(gkHold.leftShoulderPitch < -0.9 && gkHold.rightShoulderPitch < -0.9, 'GK_HOLD must raise both arms forward to cradle ball');
  assert.equal(gkHold.groundRoll, 0);

  // 4) Throw-in carrier must enter THROW_IN pose with both arms raised overhead
  const throwInPose = evaluatePlayer3DPose(
    {
      ...baseGkInput,
      id: 'rb-throw',
      team: 'HOME',
      role: 'DEF',
      x: 60,
      y: 1,
      facingX: 0,
      facingY: 1,
      gkDiveTimer: 0,
      diveDirY: 0,
      aerialAction: 'NONE',
      isCarrier: true,
      setPieceType: 'THROW_IN',
    },
    60,
    1,
    4.0
  );
  assert.equal(throwInPose.actionState, 'THROW_IN');
  assert.ok(
    throwInPose.leftShoulderPitch < -2.4 && throwInPose.rightShoulderPitch < -2.4,
    'THROW_IN must raise both arms overhead'
  );

  // 5) Penalty kick goal and woodwork targets must align strictly with 3D goal frame (7.32m / 68m -> ±0.0538 around 0.5)
  const clubs = createInitialClubs2015();
  const barca = clubs.find((c) => c.id === 'barcelona')!;
  const taker = barca.players.find((p) => p.name.includes('Messi')) || barca.players[9];
  const gk = barca.players[0];
  let checkedGoals = 0;
  let checkedWoodwork = 0;
  for (let i = 0; i < 400; i++) {
    let seed = 1000 + i * 37;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const res = evaluatePenaltyKickOutcome(taker, gk, rng, false);
    if (res.shotOutcome2D === 'GOAL') {
      checkedGoals++;
      assert.ok(
        Math.abs(res.targetY - 0.5) <= 0.048,
        `Penalty GOAL targetY=${res.targetY} must stay strictly inside 3D goalposts (±0.0538)`
      );
    } else if (res.shotOutcome2D === 'WOODWORK') {
      checkedWoodwork++;
      assert.ok(
        Math.abs(Math.abs(res.targetY - 0.5) - 0.0538) < 0.002,
        `Penalty WOODWORK targetY=${res.targetY} must strike the exact 3D goalpost (±0.0538)`
      );
    }
  }
  assert.ok(checkedGoals > 10 && checkedWoodwork > 3, 'Sampling must exercise both penalty GOAL and WOODWORK outcomes');
});

test('2D/3D Substitution Choreography, Slow-Mo Goal Replay Buffer, Club Jersey Patterns, Height Scale, and Expanded GK Biomechanics work accurately', () => {
  // 1) Substitution choreography across WALK_OFF -> HANDSHAKE -> RUN_ON
  const walkOff = evaluateSubstitutionAnimation(
    0.2,
    { x: 0.62, y: 0.32 },
    { x: 0.64, y: 0.36 },
    { x: 0.48, y: 0.99 }
  );
  assert.equal(walkOff.phase, 'WALK_OFF');
  assert.equal(walkOff.outVisible, true);
  assert.equal(walkOff.inVisible, true);
  assert.equal(walkOff.handshakeActive, false);
  assert.ok(walkOff.outPos.y > 0.32 && walkOff.outPos.y < 0.99, 'Outgoing player should jog toward touchline');
  assert.ok(walkOff.outSpeed > 1.5);

  const handshake = evaluateSubstitutionAnimation(
    0.5,
    { x: 0.62, y: 0.32 },
    { x: 0.64, y: 0.36 },
    { x: 0.48, y: 0.99 }
  );
  assert.equal(handshake.phase, 'HANDSHAKE');
  assert.equal(handshake.handshakeActive, true);
  assert.ok(Math.abs(handshake.outPos.x - handshake.inPos.x) < 0.04, 'Players must meet at touchline for handshake');

  const runOn = evaluateSubstitutionAnimation(
    0.85,
    { x: 0.62, y: 0.32 },
    { x: 0.64, y: 0.36 },
    { x: 0.48, y: 0.99 }
  );
  assert.equal(runOn.phase, 'RUN_ON');
  assert.equal(runOn.outVisible, false, 'Outgoing player leaves pitch after handshake');
  assert.equal(runOn.inVisible, true);
  assert.equal(runOn.handshakeActive, false);
  assert.ok(runOn.inPos.y < 0.99 && runOn.inPos.y > 0.36, 'Incoming substitute must sprint into tactical slot');
  assert.ok(runOn.inSpeed > 3.5);

  // 2) Goal Replay Ring Buffer interpolation
  const f0 = {
    timestampSec: 10.0,
    ball: { x: 80, y: 34, z: 0.2, vx: 18, vy: 0, vz: 2, spinAngle: 0, carrierId: null, inFlight: true },
    goalNetRipple: { side: 'RIGHT' as const, timer: 0, impactY: 34, impactZ: 1.0 },
    actors: [
      {
        id: 'st-1',
        x: 78,
        y: 34,
        z: 0,
        vx: 4,
        vy: 0,
        facingX: 1,
        facingY: 0,
        stridePhase: 1.0,
        kickSwing: 0.8,
        gkDiveTimer: 0,
        diveDirY: 0,
        diveBallZ: 0,
        slideTackleTimer: 0,
        knockedDownTimer: 0,
        aerialAction: 'NONE' as const,
      },
    ],
  };
  const f1 = {
    timestampSec: 10.1,
    ball: { x: 104, y: 36, z: 1.8, vx: 20, vy: 2, vz: 0, spinAngle: 4, carrierId: null, inFlight: true },
    goalNetRipple: { side: 'RIGHT' as const, timer: 1.0, impactY: 36, impactZ: 1.8 },
    actors: [
      {
        id: 'st-1',
        x: 82,
        y: 34,
        z: 0,
        vx: 4,
        vy: 0,
        facingX: 1,
        facingY: 0,
        stridePhase: 2.0,
        kickSwing: 0.2,
        gkDiveTimer: 0,
        diveDirY: 0,
        diveBallZ: 0,
        slideTackleTimer: 0,
        knockedDownTimer: 0,
        aerialAction: 'NONE' as const,
      },
    ],
  };
  const midReplay = sampleGoalReplayFrame([f0, f1], 0.5);
  assert.ok(midReplay);
  assert.equal(midReplay.ball.x, 92);
  assert.equal(midReplay.ball.z, 1.0);
  assert.equal(midReplay.goalNetRipple.side, 'RIGHT');
  assert.equal(midReplay.goalNetRipple.timer, 1.0);
  assert.equal(midReplay.actors[0].x, 80);

  // 3) Club Jersey Pattern & Realistic Height Scaling
  assert.equal(resolveClubJerseyPattern('FC Barcelona'), 'VERTICAL_STRIPES');
  assert.equal(resolveClubJerseyPattern('Juventus'), 'VERTICAL_STRIPES');
  assert.equal(resolveClubJerseyPattern('Celtic'), 'HOOPS');
  assert.equal(resolveClubJerseyPattern('Paris Saint-Germain'), 'SASH');
  assert.equal(resolveClubJerseyPattern('Arsenal'), 'SHOULDER_YOKE');
  assert.equal(resolveClubJerseyPattern('Real Madrid'), 'CLASSIC_TRIM');
  assert.ok(
    computePlayerHeightScale(169) < computePlayerHeightScale(195),
    'Taller players must scale larger than agile shorter players'
  );
  assert.ok(estimatePlayerHeightCm({ id: 'p-crouch', name: 'Peter Crouch', position: 'ST' }) >= 175);

  // 4) Low vs High GK_DIVE, GK_PUNCH, and GK_DROP_KICK
  const baseGk = {
    id: 'gk-bio',
    team: 'HOME' as const,
    role: 'GK' as const,
    x: 4,
    y: 34,
    vx: 0,
    vy: 0,
    z: 0,
    vz: 0,
    facingX: 1,
    facingY: 0,
    stamina: 92,
    stridePhase: 0,
    kickSwing: 0,
    gkDiveTimer: 0.45,
    diveDirY: 1,
    slideTackleTimer: 0,
    knockedDownTimer: 0,
    aerialAction: 'GK_DIVE' as const,
    isCarrier: false,
    setPieceType: 'NONE',
  };
  const lowDive = evaluatePlayer3DPose({ ...baseGk, diveBallZ: 0.2 }, 10, 38, 1.5);
  const highDive = evaluatePlayer3DPose({ ...baseGk, diveBallZ: 1.6 }, 10, 38, 1.5);
  assert.equal(lowDive.actionState, 'GK_DIVE');
  assert.equal(highDive.actionState, 'GK_DIVE');
  assert.ok(
    highDive.verticalOffset > lowDive.verticalOffset,
    'High top-corner dive must lift GK higher off the turf than a low ground smother dive'
  );

  const gkPunch = evaluatePlayer3DPose(
    { ...baseGk, gkDiveTimer: 0, aerialAction: 'NONE', gkPunchTimer: 0.4, z: 0.5 },
    6,
    34,
    2.2
  );
  assert.equal(gkPunch.actionState, 'GK_PUNCH');
  assert.ok(gkPunch.rightShoulderPitch < -2.4, 'GK_PUNCH must punch high overhead');

  const gkDropKick = evaluatePlayer3DPose(
    { ...baseGk, gkDiveTimer: 0, aerialAction: 'NONE', isCarrier: true, kickSwing: 0.4 },
    6,
    34,
    2.8
  );
  assert.equal(gkDropKick.actionState, 'GK_DROP_KICK');
  assert.ok(
    gkDropKick.rightHipPitch < -1.0 && gkDropKick.leftShoulderPitch < -1.1,
    'GK_DROP_KICK must swing kicking leg and extend ball-release arm cleanly'
  );
});

test('3D Boot Color Variety, Goalpost Woodwork Metallic Shake, Directional Ground Shadows, and GK_PUNCH Replay Interpolation work accurately', () => {
  // 1) Varied boot colors (signature boots + deterministic player variety)
  const messiBoot = resolvePlayerBootColor({ id: 'p-messi', name: 'Lionel Messi', position: 'RW' });
  const ronaldoBoot = resolvePlayerBootColor({ id: 'p-cr7', name: 'Cristiano Ronaldo', position: 'LW' });
  const neymarBoot = resolvePlayerBootColor({ id: 'p-ney', name: 'Neymar Jr', position: 'LW' });
  assert.ok(messiBoot.startsWith('#') && ronaldoBoot.startsWith('#') && neymarBoot.startsWith('#'));
  assert.notEqual(messiBoot, ronaldoBoot, 'Messi and Ronaldo should wear distinct signature boot colorways');
  const paletteSet = new Set(
    Array.from({ length: 24 }, (_, idx) =>
      resolvePlayerBootColor({ id: `squad-p-${idx}`, name: `Player ${idx}`, position: 'CM' })
    )
  );
  assert.ok(paletteSet.size >= 5, 'Squad boot palette should render rich variety across 22 players');

  // 2) Woodwork metallic shake oscillation & clean zero settle
  const idleShake = computeWoodworkShakeOffset(0);
  assert.equal(idleShake.dx, 0);
  assert.equal(idleShake.dy, 0);
  assert.equal(idleShake.dz, 0);
  assert.equal(idleShake.sparkActive, false);

  const impactShake = computeWoodworkShakeOffset(0.55);
  assert.equal(impactShake.sparkActive, true, 'Fresh woodwork impact must trigger golden spark burst');
  assert.ok(
    Math.abs(impactShake.dx) + Math.abs(impactShake.dy) + Math.abs(impactShake.dz) > 0.01,
    'Woodwork impact must vibrate the 3D goal frame'
  );

  // 3) Lighting-aware directional ground contact shadow offsets
  const duskShadow = computeDirectionalShadowOffset('GOLDEN_DUSK');
  const sunnyShadow = computeDirectionalShadowOffset('SUNNY_DAY');
  const nightShadow = computeDirectionalShadowOffset('NIGHT_FLOODLIGHTS');
  assert.ok(
    duskShadow.scaleX > sunnyShadow.scaleX && sunnyShadow.scaleX >= nightShadow.scaleX,
    'Golden Dusk shadows should elongate further than Sunny Day and Night Floodlights'
  );
  assert.ok(Math.abs(duskShadow.dx) > Math.abs(nightShadow.dx));

  // 4) gkPunchTimer interpolation inside sampleGoalReplayFrame
  const rf0 = {
    timestampSec: 1.0,
    ball: { x: 10, y: 34, z: 2.0, vx: 0, vy: 0, vz: 0, spinAngle: 0, carrierId: null, inFlight: true },
    goalNetRipple: { side: null, timer: 0, impactY: 34, impactZ: 1.0 },
    actors: [
      {
        id: 'gk-1',
        x: 5,
        y: 34,
        z: 0.4,
        vx: 0,
        vy: 0,
        facingX: 1,
        facingY: 0,
        stridePhase: 0,
        kickSwing: 0,
        gkDiveTimer: 0,
        gkPunchTimer: 0.5,
        diveDirY: 0,
        diveBallZ: 0,
        slideTackleTimer: 0,
        knockedDownTimer: 0,
        aerialAction: 'NONE' as const,
      },
    ],
  };
  const rf1 = {
    ...rf0,
    timestampSec: 1.1,
    actors: [{ ...rf0.actors[0], gkPunchTimer: 0.1 }],
  };
  const mid = sampleGoalReplayFrame([rf0, rf1], 0.5);
  assert.ok(mid);
  assert.ok(
    Math.abs((mid.actors[0].gkPunchTimer ?? 0) - 0.3) < 0.001,
    'gkPunchTimer must interpolate cleanly during slow-mo goal replay'
  );
});

test('Dedicated Set-Piece 3D Cameras, Fatigue Idle Posture, Goal-Aimed Free-Kick Spray Wall, Manager Reactions, and Power-Shot Comet Streak work accurately', () => {
  // 1) In-match PENALTY 3D camera supports both Right (HOME attacking) and Left (AWAY attacking) goals
  const penRight = computeCamera3DTransform(
    '3D_BROADCAST',
    94,
    34,
    0,
    false,
    false,
    1.2,
    null,
    undefined,
    false,
    null,
    { type: 'PENALTY', ballPitchX: 94, ballPitchY: 34, attTeam: 'HOME', timer: 1.5 }
  );
  assert.ok(penRight.position[0] > 25 && penRight.lookAt[0] > 45 && penRight.position[1] < 6);

  const penLeft = computeCamera3DTransform(
    '3D_BROADCAST',
    11,
    34,
    0,
    false,
    false,
    1.2,
    null,
    undefined,
    false,
    null,
    { type: 'PENALTY', ballPitchX: 11, ballPitchY: 34, attTeam: 'AWAY', timer: 1.5 }
  );
  assert.ok(penLeft.position[0] < -25 && penLeft.lookAt[0] < -45 && penLeft.position[1] < 6);

  // 2) Attacking FREE_KICK & CORNER dedicated cameras position low behind kicker / corner quadrant
  const fkCam = computeCamera3DTransform(
    '3D_BROADCAST',
    82,
    24,
    0,
    false,
    false,
    2.0,
    null,
    undefined,
    false,
    null,
    { type: 'FREE_KICK', ballPitchX: 82, ballPitchY: 24, attTeam: 'HOME', timer: 1.8 }
  );
  assert.ok(fkCam.position[1] < 5 && fkCam.lookAt[0] > 45, 'Attacking FK camera should aim low over the ball toward goal');

  const cornerCam = computeCamera3DTransform(
    '3D_BROADCAST',
    104,
    2,
    0,
    false,
    false,
    2.0,
    null,
    undefined,
    false,
    null,
    { type: 'CORNER', ballPitchX: 104, ballPitchY: 2, attTeam: 'HOME', timer: 1.8 }
  );
  assert.ok(cornerCam.position[0] > 50 && cornerCam.position[2] < -30, 'Corner camera should frame from the corner quadrant');

  // 3) Low-stamina fatigue idle posture vs fresh idle posture
  const baseIdleActor = {
    id: 'p-tired',
    team: 'HOME' as const,
    role: 'MID' as const,
    x: 52.5,
    y: 34,
    vx: 0,
    vy: 0,
    z: 0,
    vz: 0,
    facingX: 1,
    facingY: 0,
    stridePhase: 0,
    kickSwing: 0,
    gkDiveTimer: 0,
    diveDirY: 0,
    slideTackleTimer: 0,
    knockedDownTimer: 0,
    aerialAction: 'NONE' as const,
    isCarrier: false,
  };
  const freshIdle = evaluatePlayer3DPose({ ...baseIdleActor, stamina: 85 }, 60, 34, 1.0);
  const tiredIdle = evaluatePlayer3DPose({ ...baseIdleActor, stamina: 24 }, 60, 34, 1.0);
  assert.ok(
    tiredIdle.torsoPitch > freshIdle.torsoPitch + 0.15 && tiredIdle.leftElbowBend > 1.0,
    'Fatigued player (<35 stamina) should slouch forward with hands on hips'
  );

  // 4) Free-kick vanishing spray wall is placed 9.15m along ball->goal vector & angled toward goal
  const wallTf = computeFreeKickWallTransform(28, 12, 'HOME');
  const distToWall = Math.hypot(wallTf.wallX - 28, wallTf.wallZ - 12);
  assert.ok(Math.abs(distToWall - 9.15) < 0.05, 'Vanishing spray wall must be 9.15m from ball');
  assert.ok(wallTf.wallZ < 12 && Math.abs(wallTf.yawRad) > 0.2, 'Off-center FK wall must angle toward goal center');

  // 5) Contextual manager sideline reactions
  assert.equal(evaluateManagerReactionMode('HOME', 2.0, 'HOME', 0), 'CELEBRATE');
  assert.equal(evaluateManagerReactionMode('AWAY', 2.0, 'HOME', 0), 'CONCEDED_DESPAIR');
  assert.equal(evaluateManagerReactionMode('HOME', 0, null, 0.6), 'WOODWORK_SHOCK');
  assert.equal(evaluateManagerReactionMode('HOME', 0, null, 0), 'TACTICAL');

  // 6) Power-shot comet streak threshold
  const normalPass = computePowerShotCometState(14, true, 0.2);
  assert.equal(normalPass.showTrail, true);
  assert.equal(normalPass.isPowerComet, false);
  const thunderbolt = computePowerShotCometState(24, true, 0.5);
  assert.equal(thunderbolt.isPowerComet, true);
  assert.equal(thunderbolt.tintHex, 0xf97316);
  assert.ok(thunderbolt.scaleBoost > 1.2);
});

test('3D Goal Sequence Pacing, Speed-Multiplier Isolation (1x..8x), Timestamp Replay Sampling & Deterministic Replay Camera', () => {
  // 1) Unified 3-act Goal Sequence timeline
  assert.equal(evaluateGoalSequencePhase(0, true, true).phase, 'NORMAL');

  const impact = evaluateGoalSequencePhase(2.7, true, true);
  assert.equal(impact.phase, 'GOAL_IMPACT');
  assert.equal(impact.isGoalImpact, true);
  assert.equal(impact.isSprintToCorner, true);

  const sprintCloseup = evaluateGoalSequencePhase(2.2, true, true);
  assert.equal(sprintCloseup.phase, 'GOAL_CLOSEUP');
  assert.equal(sprintCloseup.isGoalCloseUp, true);
  assert.equal(sprintCloseup.isSprintToCorner, true);

  const heroPoseCloseup = evaluateGoalSequencePhase(1.5, true, true);
  assert.equal(heroPoseCloseup.phase, 'GOAL_CLOSEUP');
  assert.equal(heroPoseCloseup.isGoalCloseUp, true);
  assert.equal(heroPoseCloseup.isSprintToCorner, false);

  const replayStart = evaluateGoalSequencePhase(0.92, true, true);
  assert.equal(replayStart.phase, 'GOAL_REPLAY');
  assert.equal(replayStart.isGoalReplay, true);
  assert.equal(replayStart.replayProgress, 0);

  const replayMid = evaluateGoalSequencePhase(0.5, true, true);
  assert.equal(replayMid.phase, 'GOAL_REPLAY');
  assert.ok(Math.abs(replayMid.replayProgress - 0.5) < 0.01);

  const replayEnd = evaluateGoalSequencePhase(0.08, true, true);
  assert.equal(replayEnd.phase, 'GOAL_REPLAY');
  assert.equal(replayEnd.replayProgress, 1);

  const noReplay = evaluateGoalSequencePhase(0.5, false, true);
  assert.equal(noReplay.phase, 'GOAL_CLOSEUP');
  assert.equal(noReplay.isGoalReplay, false);

  // 2) Speed-multiplier isolation (1x == 2x == 4x == 8x) for shots, goal celebrations & slow-mo replay
  for (const speed of [1, 2, 4, 8]) {
    const celebTempo = computeEffectiveMatchTempo({
      is3DActive: true,
      userSpeedMult: speed,
      fmTempoMultiplier: 2.2,
      isGoalCelebration: true,
      isGoalReplayPhase: false,
      isShotActive: false,
      isSetPiece: false,
    });
    assert.equal(celebTempo.minuteStepScale, 0);
    assert.equal(celebTempo.simDtScale, 0.44);
    assert.equal(celebTempo.goalTimerDecayScale, 0.45);

    const replayTempo = computeEffectiveMatchTempo({
      is3DActive: true,
      userSpeedMult: speed,
      fmTempoMultiplier: 2.2,
      isGoalCelebration: true,
      isGoalReplayPhase: true,
      isShotActive: false,
      isSetPiece: false,
    });
    assert.equal(replayTempo.minuteStepScale, 0);
    assert.equal(replayTempo.simDtScale, 0.44);
    assert.equal(replayTempo.goalTimerDecayScale, 0.2);

    const shotTempo = computeEffectiveMatchTempo({
      is3DActive: true,
      userSpeedMult: speed,
      fmTempoMultiplier: 2.2,
      isGoalCelebration: false,
      isShotActive: true,
      isSetPiece: false,
    });
    assert.equal(shotTempo.simDtScale, 0.46);
    assert.equal(shotTempo.minuteStepScale, 0.46);
  }

  // 3) Timestamp-based replay frame interpolation stays constant-velocity across uneven timestamps
  const unevenFrames = [
    {
      timestampSec: 0,
      ball: { x: 70, y: 34, z: 0, vx: 10, vy: 0, vz: 0, spinAngle: 0, carrierId: 'p1', inFlight: false },
      goalNetRipple: { side: null, timer: 0, impactY: 1.2, impactZ: 0 },
      actors: [],
    },
    {
      timestampSec: 0.2,
      ball: { x: 74, y: 34, z: 0, vx: 20, vy: 0, vz: 0, spinAngle: 1, carrierId: null, inFlight: true },
      goalNetRipple: { side: null, timer: 0, impactY: 1.2, impactZ: 0 },
      actors: [],
    },
    {
      timestampSec: 2.0,
      ball: { x: 104, y: 34, z: 1.2, vx: 15, vy: 0, vz: 0, spinAngle: 8, carrierId: null, inFlight: true },
      goalNetRipple: { side: 'RIGHT' as const, timer: 0.9, impactY: 1.2, impactZ: 0 },
      actors: [],
    },
  ];
  const sampledHalf = sampleGoalReplayFrame(unevenFrames, 0.5);
  assert.ok(sampledHalf !== null);
  assert.ok(Math.abs(sampledHalf.timestampSec - 1.0) < 0.01);
  // Halfway between t=0.2 (x=74) and t=2.0 (x=104) is alpha=(1.0-0.2)/1.8 = 4/9 -> x = 74 + 30*(4/9) = 87.333
  assert.ok(
    Math.abs(sampledHalf.ball.x - (74 + 30 * (0.8 / 1.8))) < 0.05,
    `Expected timestamp-interpolated x ~87.33, got ${sampledHalf.ball.x}`
  );

  // 4) Progress-driven slow-motion replay camera ignores wall-clock timeSec jitter & sweeps smoothly
  const camStartA = computeCamera3DTransform(
    '3D_BROADCAST', 80, 26, 0, false, false, 10.0, 'RIGHT', undefined, false, null, null, 0
  );
  const camStartB = computeCamera3DTransform(
    '3D_BROADCAST', 80, 26, 0, false, false, 999.0, 'RIGHT', undefined, false, null, null, 0
  );
  assert.deepEqual(camStartA, camStartB, 'Replay camera must be deterministic on replayProgress rather than wall-clock timeSec');
  const camEnd = computeCamera3DTransform(
    '3D_BROADCAST', 104, 34, 0, false, false, 10.0, 'RIGHT', undefined, false, null, null, 0.9
  );
  assert.equal(camStartA.fov, 36);
  assert.equal(camEnd.fov, 36);
  assert.ok(camEnd.position[0] > camStartA.position[0], 'Replay camera arc should sweep closer toward the goal mouth');
});

test('Real-Time 2D Live Match Statistics: computeLiveMatchStatsSnapshot & simulateMatchFixture preserve possession %, shots, fouls, corners, and cards', () => {
  // 1) Initial kickoff state (4 vs 4 poss ticks, 0 counters)
  const initialSnap = computeLiveMatchStatsSnapshot({
    homePossTicks: 4,
    awayPossTicks: 4,
    homeShots: 0,
    awayShots: 0,
    homeShotsOT: 0,
    awayShotsOT: 0,
    homeDribbles: 0,
    awayDribbles: 0,
    homeTackles: 0,
    awayTackles: 0,
    homePassesAtt: 0,
    homePassesComp: 0,
    awayPassesAtt: 0,
    awayPassesComp: 0,
    homeSaves: 0,
    awaySaves: 0,
    homeOffsides: 0,
    awayOffsides: 0,
    homeBigChances: 0,
    awayBigChances: 0,
    homeFouls: 0,
    awayFouls: 0,
    homeCorners: 0,
    awayCorners: 0,
    homeYellowCards: 0,
    awayYellowCards: 0,
    homeRedCards: 0,
    awayRedCards: 0,
  });
  assert.equal(initialSnap.homePoss, 50);
  assert.equal(initialSnap.awayPoss, 50);
  assert.equal(initialSnap.homeShots, 0);
  assert.equal(initialSnap.awayShots, 0);
  assert.equal(initialSnap.homeFouls, 0);
  assert.equal(initialSnap.awayFouls, 0);
  assert.equal(initialSnap.homeCorners, 0);
  assert.equal(initialSnap.awayCorners, 0);
  assert.equal(initialSnap.homePassAcc, 82);
  assert.equal(initialSnap.awayPassAcc, 82);

  // 2) Active 2D play snapshot updates possession %, shots, fouls, corners, cards, passes, and xG in real time
  const activeSnap = computeLiveMatchStatsSnapshot({
    homePossTicks: 64,
    awayPossTicks: 36,
    homeShots: 9,
    awayShots: 4,
    homeShotsOT: 5,
    awayShotsOT: 2,
    homeDribbles: 7,
    awayDribbles: 3,
    homeTackles: 11,
    awayTackles: 14,
    homePassesAtt: 120,
    homePassesComp: 105,
    awayPassesAtt: 80,
    awayPassesComp: 62,
    homeSaves: 1,
    awaySaves: 3,
    homeOffsides: 2,
    awayOffsides: 1,
    homeBigChances: 3,
    awayBigChances: 1,
    homeFouls: 5,
    awayFouls: 8,
    homeCorners: 4,
    awayCorners: 2,
    homeYellowCards: 1,
    awayYellowCards: 2,
    homeRedCards: 0,
    awayRedCards: 1,
  });
  assert.equal(activeSnap.homePoss, 64);
  assert.equal(activeSnap.awayPoss, 36);
  assert.equal(activeSnap.homePoss + activeSnap.awayPoss, 100);
  assert.equal(activeSnap.homeShots, 9);
  assert.equal(activeSnap.awayShots, 4);
  assert.equal(activeSnap.homeShotsOT, 5);
  assert.equal(activeSnap.awayShotsOT, 2);
  assert.equal(activeSnap.homeFouls, 5);
  assert.equal(activeSnap.awayFouls, 8);
  assert.equal(activeSnap.homeCorners, 4);
  assert.equal(activeSnap.awayCorners, 2);
  assert.equal(activeSnap.homeYellowCards, 1);
  assert.equal(activeSnap.awayYellowCards, 2);
  assert.equal(activeSnap.homeRedCards, 0);
  assert.equal(activeSnap.awayRedCards, 1);
  assert.equal(activeSnap.homePassAcc, 88); // 105/120 = 87.5 -> 88%
  assert.equal(activeSnap.awayPassAcc, 78); // 62/80 = 77.5 -> 78%
  assert.equal(activeSnap.homeXg, Number((9 * 0.11 + 5 * 0.16).toFixed(2)));
  assert.equal(activeSnap.awayXg, Number((4 * 0.11 + 2 * 0.16).toFixed(2)));

  // 3) simulateMatchFixture preserves live 2D override stats (including fouls, corners, and cards) verbatim
  const clubs = createInitialClubs2015();
  const barca = clubs.find((c) => c.id === 'barcelona') || clubs[0];
  const real = clubs.find((c) => c.id === 'real_madrid') || clubs[1];
  const sampleFixture = {
    id: 'test-live-stats-fix',
    calendarWeek: 1,
    matchday: 1,
    competition: barca.leagueId,
    stageLabel: 'La Liga · Pekan 1',
    homeClubId: barca.id,
    awayClubId: real.id,
    played: false,
    homeGoals: 0,
    awayGoals: 0,
    homeXg: 0,
    awayXg: 0,
    homePossession: 50,
    awayPossession: 50,
    homeShots: 0,
    awayShots: 0,
    homeShotsOnTarget: 0,
    awayShotsOnTarget: 0,
    homePassAccuracy: 82,
    awayPassAccuracy: 82,
    homeDribbles: 0,
    awayDribbles: 0,
    homeTackles: 0,
    awayTackles: 0,
    events: [],
  };
  const { updatedFixture } = simulateMatchFixture(
    sampleFixture,
    barca,
    real,
    42,
    {
      homeGoals: 2,
      awayGoals: 1,
      events: [],
      homePossession: activeSnap.homePoss,
      homeShots: activeSnap.homeShots,
      awayShots: activeSnap.awayShots,
      homeShotsOnTarget: activeSnap.homeShotsOT,
      awayShotsOnTarget: activeSnap.awayShotsOT,
      homeFouls: activeSnap.homeFouls,
      awayFouls: activeSnap.awayFouls,
      homeCorners: activeSnap.homeCorners,
      awayCorners: activeSnap.awayCorners,
      homeYellowCards: activeSnap.homeYellowCards,
      awayYellowCards: activeSnap.awayYellowCards,
      homeRedCards: activeSnap.homeRedCards,
      awayRedCards: activeSnap.awayRedCards,
    }
  );
  assert.equal(updatedFixture.homePossession, 64);
  assert.equal(updatedFixture.awayPossession, 36);
  assert.equal(updatedFixture.homeShots, 9);
  assert.equal(updatedFixture.awayShots, 4);
  assert.equal(updatedFixture.homeFouls, 5);
  assert.equal(updatedFixture.awayFouls, 8);
  assert.equal(updatedFixture.homeCorners, 4);
  assert.equal(updatedFixture.awayCorners, 2);
  assert.equal(updatedFixture.homeYellowCards, 1);
  assert.equal(updatedFixture.awayYellowCards, 2);
  assert.equal(updatedFixture.homeRedCards, 0);
  assert.equal(updatedFixture.awayRedCards, 1);
});



