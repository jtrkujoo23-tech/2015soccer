import { TvBoardMode, TvBroadcastDossier } from './tvBroadcastEngine';

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function drawStudioMonitorCanvas(
  canvas: HTMLCanvasElement,
  dossier: TvBroadcastDossier,
  boardMode: TvBoardMode,
  segmentTitle: string
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = canvas.width;
  const H = canvas.height;

  // Broadcast backdrop gradient
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#071124');
  grad.addColorStop(0.55, '#0b1b36');
  grad.addColorStop(1, '#06101f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle architectural studio grid lines
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= W; gx += 64) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, H);
    ctx.stroke();
  }
  for (let gy = 0; gy <= H; gy += 64) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(W, gy);
    ctx.stroke();
  }

  // Top broadcast header bar
  ctx.fillStyle = '#040915';
  ctx.fillRect(0, 0, W, 68);
  ctx.fillStyle = '#10b981';
  ctx.fillRect(0, 66, W, 3);

  ctx.fillStyle = '#10b981';
  roundRectPath(ctx, 28, 16, 220, 36, 6);
  ctx.fill();
  ctx.fillStyle = '#041219';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('EUROPA SPORTS TV', 42, 40);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(segmentTitle.toUpperCase().slice(0, 42), 268, 41);

  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 16px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(
    `${dossier.seasonLabel} · PEKAN ${dossier.weekNumber}/${dossier.totalWeeks}`,
    W - 28,
    40
  );
  ctx.textAlign = 'left';

  if (boardMode === 'MATCH_STATS' && dossier.userMatch) {
    const m = dossier.userMatch;
    // Match scoreboard header (compact upper band visible above presenters)
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    roundRectPath(ctx, 36, 82, W - 72, 108, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = m.homeColor;
    ctx.fillRect(52, 98, 12, 76);
    ctx.fillStyle = m.awayColor;
    ctx.fillRect(W - 64, 98, 12, 76);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(m.homeName, 80, 134);
    ctx.textAlign = 'right';
    ctx.fillText(m.awayName, W - 80, 134);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#10b981';
    ctx.font = 'bold 50px monospace';
    ctx.fillText(`${m.homeGoals} - ${m.awayGoals}`, W / 2, 146);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '15px sans-serif';
    ctx.fillText(m.competition, W / 2, 174);
    ctx.textAlign = 'left';

    // Stat comparison bars placed cleanly in upper-middle band (y: 214..326)
    const statsRows = [
      {
        label: 'Expected Goals (xG)',
        left: m.homeXg,
        right: m.awayXg,
        fmt: (v: number) => v.toFixed(2),
      },
      {
        label: 'Penguasaan Bola (%)',
        left: m.homePossession,
        right: m.awayPossession,
        fmt: (v: number) => `${Math.round(v)}%`,
      },
      {
        label: 'Total Tembakan',
        left: m.homeShots,
        right: m.awayShots,
        fmt: (v: number) => `${v}`,
      },
    ];

    statsRows.forEach((row, idx) => {
      const y = 222 + idx * 54;
      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(row.label, W / 2, y);

      ctx.font = 'bold 20px monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#38bdf8';
      ctx.fillText(row.fmt(row.left), 56, y + 4);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fbbf24';
      ctx.fillText(row.fmt(row.right), W - 56, y + 4);
      ctx.textAlign = 'left';

      const total = Math.max(0.01, row.left + row.right);
      const ratio = row.left / total;
      const barX = 140;
      const barW = W - 280;
      ctx.fillStyle = '#1e293b';
      roundRectPath(ctx, barX, y + 12, barW, 14, 5);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      roundRectPath(ctx, barX, y + 12, Math.max(12, barW * ratio), 14, 5);
      ctx.fill();
    });

    ctx.fillStyle = '#94a3b8';
    ctx.font = '15px monospace';
    ctx.fillText(`Momen Kunci: ${m.goalSummary.slice(0, 72)}`, 44, H - 28);
    return;
  }

  if (boardMode === 'TACTICS_CLASH') {
    const ut = dossier.userTactics;
    const rt = dossier.rivalTactics;

    // Draw mini tactical pitch in center
    const px = W / 2 - 165;
    const py = 86;
    const pw = 330;
    const ph = 310;
    ctx.fillStyle = '#0d4a29';
    roundRectPath(ctx, px, py, pw, ph, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 3;
    ctx.strokeRect(px + 14, py + 14, pw - 28, ph - 28);
    ctx.beginPath();
    ctx.moveTo(px + 14, py + ph / 2);
    ctx.lineTo(px + pw - 14, py + ph / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px + pw / 2, py + ph / 2, 38, 0, Math.PI * 2);
    ctx.stroke();

    // User dots (bottom half) & Rival dots (top half)
    const drawTeamDots = (isTop: boolean, color: string) => {
      const yBase = isTop ? py + 44 : py + ph - 44;
      const dir = isTop ? 1 : -1;
      const coords = [
        [0.5, 0],
        [0.2, 30],
        [0.4, 26],
        [0.6, 26],
        [0.8, 30],
        [0.25, 68],
        [0.5, 64],
        [0.75, 68],
        [0.24, 106],
        [0.5, 112],
        [0.76, 106],
      ];
      for (const [rx, dy] of coords) {
        ctx.beginPath();
        ctx.arc(px + pw * rx, yBase + dy * dir, 8, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    };
    drawTeamDots(false, ut.primaryColor || '#38bdf8');
    drawTeamDots(true, rt.primaryColor || '#ef4444');

    const drawSideCard = (
      x: number,
      t: typeof ut,
      accent: string,
      tag: string
    ) => {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      roundRectPath(ctx, x, 86, 290, 310, 12);
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = accent;
      ctx.font = 'bold 14px monospace';
      ctx.fillText(tag, x + 18, 114);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 23px sans-serif';
      ctx.fillText(t.clubName.slice(0, 18), x + 18, 144);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '15px sans-serif';
      ctx.fillText(t.managerName, x + 18, 168);

      ctx.fillStyle = '#10b981';
      ctx.font = 'bold 32px monospace';
      ctx.fillText(t.formation, x + 18, 212);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(t.styleTitle.slice(0, 30), x + 18, 244);

      const lines = [
        `Mentalitas: ${t.mentality}`,
        `Umpan: ${t.passingStyle}`,
        `Pressing: ${t.pressing}`,
        `Tempo: ${t.tempo}`,
        `Garis Bek: ${t.defensiveLine}`,
      ];
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '14px monospace';
      lines.forEach((ln, i) => {
        ctx.fillText(ln, x + 18, 276 + i * 23);
      });
    };

    drawSideCard(28, ut, '#38bdf8', 'KLUB ANDA');
    drawSideCard(W - 318, rt, '#f59e0b', 'FILOSOFI LAWAN');
    return;
  }

  if (boardMode === 'STANDINGS') {
    // Left: Top 6 Standings Table
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    roundRectPath(ctx, 28, 84, 590, 344, 12);
    ctx.fill();

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText(`KLASEMEN ${dossier.userLeagueName.toUpperCase()}`, 48, 114);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('#   KLUB                     MN   M   SG   PTS', 48, 142);

    dossier.topStandings.slice(0, 6).forEach((row, idx) => {
      const y = 176 + idx * 42;
      const isUser = row.clubId === dossier.userClubId;
      if (isUser) {
        ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
        roundRectPath(ctx, 40, y - 24, 566, 32, 6);
        ctx.fill();
      }
      ctx.fillStyle = isUser ? '#34d399' : '#f1f5f9';
      ctx.font = 'bold 17px monospace';
      const sgStr = `${row.gd >= 0 ? '+' : ''}${row.gd}`.padStart(3, ' ');
      const line = `${String(row.rank).padEnd(3)} ${row.clubName.slice(0, 22).padEnd(23)} ${String(row.played).padStart(2)}  ${String(row.won).padStart(2)}  ${sgStr}   ${String(row.points).padStart(2)}`;
      ctx.fillText(line, 48, y);
    });

    // Right: Top Scorers
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    roundRectPath(ctx, 640, 84, W - 668, 344, 12);
    ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText('TOP SKOR & BALLON D’OR', 664, 114);

    dossier.topScorers.slice(0, 4).forEach((sc, idx) => {
      const y = 160 + idx * 64;
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 19px sans-serif';
      ctx.fillText(`${idx + 1}. ${sc.playerName}`, 664, y);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '15px monospace';
      ctx.fillText(`${sc.clubShort} · ${sc.goals} Gol · ${sc.assists} Assist`, 688, y + 24);
    });
    return;
  }

  if (boardMode === 'NEXT_FIXTURE' && dossier.upcomingMatch) {
    const up = dossier.upcomingMatch;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    roundRectPath(ctx, 64, 88, W - 128, 226, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(`AGENDA BERIKUTNYA · ${up.competition.toUpperCase()}`, W / 2, 126);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 36px sans-serif';
    ctx.fillText(`${up.homeName}  VS  ${up.awayName}`, W / 2, 186);

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`Sorotan Taktik Lawan: ${up.opponentManagerName}`, W / 2, 238);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '18px sans-serif';
    ctx.fillText(up.opponentStyleTitle, W / 2, 272);
    ctx.textAlign = 'left';
    return;
  }

  // Default HEADLINES mode (placed cleanly in upper studio zone y: 82..300 so visible above presenters)
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText(
    dossier.headlineMatches.length > 0 ? 'HASIL UTAMA PEKAN INI' : 'SOROTAN UTAMA PRA-PERTANDINGAN',
    36,
    98
  );

  const list = dossier.headlineMatches.slice(0, 4);
  if (list.length === 0) {
    // Left card: Spotlight upcoming match / club focus
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    roundRectPath(ctx, 36, 114, 536, 190, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#10b981';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(`KLUB FOKUS · ${dossier.userLeagueName.toUpperCase()}`, 56, 144);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(dossier.userClubName, 56, 182);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '16px sans-serif';
    ctx.fillText(
      `Formasi ${dossier.userTactics.formation} · Pelatih ${dossier.userTactics.managerName}`,
      56,
      216
    );
    ctx.fillStyle = '#38bdf8';
    ctx.font = '15px monospace';
    ctx.fillText(
      `Posisi #${dossier.userRank} (${dossier.userPoints} Pts) · ${dossier.userTactics.mentality}`,
      56,
      250
    );

    // Right card: Tactical Opponent & UCL Snapshot
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    roundRectPath(ctx, 592, 114, W - 628, 190, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('TANTANGAN PEKAN INI', 614, 144);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(
      dossier.upcomingMatch
        ? `${dossier.upcomingMatch.homeShort} vs ${dossier.upcomingMatch.awayShort} (${dossier.rivalTactics.formation})`
        : `${dossier.rivalTactics.clubName} (${dossier.rivalTactics.formation})`,
      614,
      182
    );
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '15px sans-serif';
    ctx.fillText(
      `Pelatih: ${dossier.rivalTactics.managerName}`,
      614,
      214
    );
    ctx.fillStyle = '#94a3b8';
    ctx.font = '14px sans-serif';
    ctx.fillText(dossier.rivalTactics.styleTitle.slice(0, 44), 614, 242);
    ctx.fillText(dossier.uclNote.slice(0, 48), 614, 272);
  } else {
    list.forEach((m, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const bx = 36 + col * 484;
      const by = 112 + row * 124;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      roundRectPath(ctx, bx, by, 464, 110, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 13px monospace';
      ctx.fillText(m.competition.toUpperCase(), bx + 18, by + 24);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText(m.homeShort, bx + 18, by + 60);
      ctx.textAlign = 'right';
      ctx.fillText(m.awayShort, bx + 446, by + 60);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#10b981';
      ctx.font = 'bold 34px monospace';
      ctx.fillText(`${m.homeGoals} - ${m.awayGoals}`, bx + 232, by + 64);

      ctx.fillStyle = '#38bdf8';
      ctx.font = '14px monospace';
      ctx.fillText(
        `xG ${m.homeXg.toFixed(2)} vs ${m.awayXg.toFixed(2)} · Poss ${m.homePossession}%-${m.awayPossession}%`,
        bx + 232,
        by + 92
      );
      ctx.textAlign = 'left';
    });
  }
}
