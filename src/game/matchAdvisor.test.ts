import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAssistantMatchAdvice,
  computeExcitingMatchMetrics,
  computeLiveWinProbability,
  filterMatchTimelineEvents,
} from './matchAdvisor';
import { MatchEvent, Player, TeamTactics } from './types';

function makeDummyPlayer(id: string, name: string, condition: number): Player {
  return {
    id,
    name,
    number: 10,
    position: 'CM',
    age: 24,
    nationality: 'ESP',
    overall2015: 84,
    abilities: {
      pace: 80,
      shooting: 80,
      passing: 85,
      dribbling: 84,
      defending: 72,
      physical: 76,
      vision: 84,
      stamina: 82,
      penalty_taking: 78,
    },
    condition,
    morale: 80,
    isStarter: true,
    slotIndex: 0,
    traits: [],
    stats: {
      apps: 0,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      shots: 0,
      shotsOnTarget: 0,
      passesAttempted: 0,
      passesCompleted: 0,
      dribblesAttempted: 0,
      dribblesCompleted: 0,
      tacklesWon: 0,
      yellowCards: 0,
      ratingSum: 0,
      manOfTheMatch: 0,
    },
  };
}

const baseTactics: TeamTactics = {
  formation: '4-3-3',
  mentality: 'BALANCED',
  passingStyle: 'MIXED',
  pressing: 'MID_BLOCK',
  tempo: 'STANDARD',
  width: 'BALANCED',
  defensiveLine: 'STANDARD',
  captainId: 'p1',
  playmakerId: 'p1',
  freeKickTakerId: 'p1',
};

test('computeLiveWinProbability always sums to 100 and reflects lead & FT state', () => {
  const tied = computeLiveWinProbability({
    minute: 45,
    homeGoals: 1,
    awayGoals: 1,
    homeXg: 1.2,
    awayXg: 0.7,
    homePossession: 58,
    homeStrength: 86,
    awayStrength: 82,
  });
  assert.equal(tied.homeWinPct + tied.drawPct + tied.awayWinPct, 100);
  assert.ok(tied.homeWinPct > tied.awayWinPct);

  const lateLead = computeLiveWinProbability({
    minute: 84,
    homeGoals: 2,
    awayGoals: 0,
    homeXg: 2.1,
    awayXg: 0.5,
    homePossession: 55,
    homeStrength: 85,
    awayStrength: 84,
  });
  assert.equal(lateLead.homeWinPct + lateLead.drawPct + lateLead.awayWinPct, 100);
  assert.ok(lateLead.homeWinPct >= 85);

  const ftWin = computeLiveWinProbability({
    minute: 90,
    played: true,
    homeGoals: 1,
    awayGoals: 2,
    homeXg: 1.1,
    awayXg: 1.9,
    homePossession: 49,
    homeStrength: 83,
    awayStrength: 85,
  });
  assert.deepEqual(ftWin, { homeWinPct: 0, drawPct: 0, awayWinPct: 100 });
});

test('computeAssistantMatchAdvice detects tired starters, trailing push, and protecting lead', () => {
  const fatiguedAdvice = computeAssistantMatchAdvice({
    minute: 68,
    userIsHome: true,
    userGoals: 0,
    oppGoals: 1,
    userPossession: 39,
    userXg: 0.9,
    oppXg: 1.1,
    userShots: 5,
    userShotsOnTarget: 2,
    userYellowCards: 1,
    userSubsUsed: 1,
    userTactics: baseTactics,
    oppTactics: { ...baseTactics, pressing: 'LOW_BLOCK' },
    userLineup: [makeDummyPlayer('p1', 'Andrés Iniesta', 52)],
  });

  assert.ok(fatiguedAdvice.some((a) => a.id === 'TIRED_STARTER_SUB' && a.openSubModal));
  assert.ok(fatiguedAdvice.some((a) => a.id === 'EQUALIZE_PUSH' && a.tacticsPatch?.mentality === 'ATTACKING'));

  const holdLeadAdvice = computeAssistantMatchAdvice({
    minute: 79,
    userIsHome: true,
    userGoals: 2,
    oppGoals: 1,
    userPossession: 51,
    userXg: 1.8,
    oppXg: 1.0,
    userShots: 11,
    userShotsOnTarget: 6,
    userYellowCards: 3,
    userSubsUsed: 5,
    userTactics: { ...baseTactics, mentality: 'ATTACKING' },
    oppTactics: baseTactics,
    userLineup: [makeDummyPlayer('p1', 'Sergio Busquets', 70)],
  });

  assert.ok(holdLeadAdvice.some((a) => a.id === 'PROTECT_LEAD' && a.tacticsPatch?.mentality === 'DEFENSIVE'));
  assert.ok(holdLeadAdvice.some((a) => a.id === 'DISCIPLINE_CAREFUL'));
});

test('computeExcitingMatchMetrics & filterMatchTimelineEvents compute leaders and filter highlights', () => {
  const h1 = makeDummyPlayer('h1', 'Lionel Messi', 88);
  const a1 = makeDummyPlayer('a1', 'Cristiano Ronaldo', 86);
  const metrics = computeExcitingMatchMetrics({
    homeGoals: 2,
    awayGoals: 1,
    homeShots: 10,
    awayShots: 8,
    homeShotsOT: 6,
    awayShotsOT: 4,
    homeTackles: 14,
    awayTackles: 12,
    homeDribbles: 11,
    awayDribbles: 7,
    homeLineup: [h1],
    awayLineup: [a1],
    liveRatings: { h1: 9.2, a1: 7.8 },
    livePlayerStats: {
      h1: { goals: 2, assists: 0, shots: 5, passesAtt: 48, passesComp: 44, tackles: 1, saves: 0 },
      a1: { goals: 1, assists: 0, shots: 4, passesAtt: 22, passesComp: 18, tackles: 0, saves: 0 },
    },
  });

  assert.equal(metrics.homeShotAccuracyPct, 60);
  assert.equal(metrics.awayShotAccuracyPct, 50);
  assert.equal(metrics.homeConversionPct, 20);
  assert.equal(metrics.totalDuels, 44);
  assert.equal(metrics.duelIntensityLabel, 'Sengit');
  assert.equal(metrics.topRated?.player.id, 'h1');
  assert.equal(metrics.topThreat?.player.id, 'h1');
  assert.equal(metrics.topPasser?.player.id, 'h1');

  const events: MatchEvent[] = [
    { minute: 12, type: 'GOAL', teamId: 'barcelona', playerId: 'h1', playerName: 'Messi', description: 'Gol!' },
    { minute: 28, type: 'YELLOW', teamId: 'madrid', playerId: 'a2', playerName: 'Ramos', description: 'Kartu kuning' },
    { minute: 64, type: 'SUB', teamId: 'barcelona', playerId: 'h2', playerName: 'Pedri', description: 'Pergantian' },
  ];
  assert.equal(filterMatchTimelineEvents(events, 'ALL').length, 3);
  assert.equal(filterMatchTimelineEvents(events, 'KEY_MOMENTS').length, 1);
  assert.equal(filterMatchTimelineEvents(events, 'CARDS_SUBS').length, 2);

  const gk: Player = { ...makeDummyPlayer('gk', 'Claudio Bravo', 100), position: 'GK', overall2015: 85 };
  const st: Player = { ...makeDummyPlayer('st', 'Lionel Messi', 100), position: 'RW', overall2015: 94 };
  const cm: Player = { ...makeDummyPlayer('cm', 'Andrés Iniesta', 100), position: 'CM', overall2015: 90 };
  const preKickMetrics = computeExcitingMatchMetrics({
    homeGoals: 0,
    awayGoals: 0,
    homeShots: 0,
    awayShots: 0,
    homeShotsOT: 0,
    awayShotsOT: 0,
    homeTackles: 0,
    awayTackles: 0,
    homeDribbles: 0,
    awayDribbles: 0,
    homeLineup: [gk, cm, st],
    awayLineup: [],
    liveRatings: {},
    livePlayerStats: {},
  });
  assert.equal(preKickMetrics.topThreat?.player.id, 'st');
  assert.equal(preKickMetrics.topPasser?.player.id, 'cm');
});
