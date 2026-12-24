// Turns one GRID feed into clean rounds. Pure: takes envelopes, does no I/O.
//
// Truth rule: only rounds that survive in the last full state of the feed session
// are returned. Sides, winners and scores come from that state, never from
// partial states. Timings and positions come from the event stream.

// Undo events that do not change what happened in a round.
const SOFT_UNDO = new Set(['game-!set-gameClock', 'game-!started-gameClock', 'player-!pickedUp-item', 'player-!dropped-item', 'round-!started-freezetime', 'grid-!validated-series', 'grid-!invalidated-series', 'series-!started-game']);
const ms = t => Date.parse(t);

function newRound(at) {
  return {
    startedAt: at,
    liveAt: null,
    wonAt: null,
    streamWinner: null,
    plant: null,
    casts: [],
    kills: [],
    firstDamage: null,
    loadout: null,
    rolledBack: false
  };
}

/** Best available caster position. Follows the quality rules in the supplement README. */
export function castPosition(cast, gridPosition) {
  const near = f => f && Math.abs(f.offset_ms) <= 500;
  if (cast) {
    if ((cast.quality === 'ok' || cast.quality === 'missing_after') && cast.interpolated && cast.interpolated.weight !== 0) return {
      ...cast.interpolated.position,
      src: 'supplement'
    };
    if (cast.quality === 'ok' && cast.interpolated) return { ...cast.interpolated.position, src: 'supplement' };
    const frame = [cast.frame_before, cast.frame_after].filter(near).sort((a, b) => Math.abs(a.offset_ms) - Math.abs(b.offset_ms))[0];
    if (frame) return { ...frame.position, src: 'frame' };
  }
  return gridPosition ? { x: gridPosition.x, y: gridPosition.y, src: 'grid' } : null;
}

export async function parseSeries(envelopes, casts = new Map()) {
  const sessions = [];
  const counters = { undoEvents: {}, restartedRounds: 0, rolledBackGames: 0, droppedRounds: 0, castsJoined: 0, castsUnjoined: 0 };
  let s = null, seriesId = null;

  for await (const env of envelopes) {
    seriesId ??= env.seriesId;
    for (const e of env.events) {
      if (e.type === 'grid-started-feed' || !s) {
        s = { games: new Map(), current: null, final: null };
        sessions.push(s);
      }
      if (e.includesFullState && e.seriesState?.games) s.final = e.seriesState;
      if (e.action?.startsWith('!')) counters.undoEvents[e.type] = (counters.undoEvents[e.type] ?? 0) + 1;

      const game = s.current && s.games.get(s.current);
      const round = game && game.rounds.get(game.current);
      // An undo inside a round that is not itself replayed leaves it partly rewritten: flag it.
      if (e.action?.startsWith('!') && round && !SOFT_UNDO.has(e.type) && e.type !== 'game-!started-round') round.rolledBack = true;
      switch (e.type) {
        case 'series-started-game':
          s.current = e.target.id;
          s.games.set(e.target.id, { rounds: new Map(), current: null });
          break;
        case 'series-!started-game':
          if (s.games.delete(e.target.id)) counters.rolledBackGames++;
          if (s.current === e.target.id) s.current = null;
          break;
        case 'game-started-round': {
          const g = s.games.get(e.actor.id);
          if (!g) break;
          if (g.rounds.has(e.target.id)) counters.restartedRounds++;
          g.rounds.set(e.target.id, newRound(env.occurredAt)); // a restart replaces the annulled attempt
          g.current = e.target.id;
          s.current = e.actor.id;
          break;
        }
        case 'game-!started-round': {
          const g = s.games.get(e.actor.id);
          g?.rounds.delete(e.target.id);
          // The feed now sits in the previous round, so later undo events belong to it.
          if (g?.current === e.target.id) g.current = [...g.rounds.keys()].at(-1) ?? null;
          break;
        }
        case 'round-ended-freezetime': {
          if (!round) break;
          round.liveAt = env.occurredAt;
          const st = e.seriesState?.games?.find(g => g.id === s.current);
          if (st?.teams) round.loadout = Object.fromEntries(st.teams.map(t => [t.id, {
            value: t.loadoutValue ?? null,
            operators: (t.players ?? []).filter(p => p.inventory?.items?.some(i => i.id === 'operator')).map(p => p.id),
          }]));
          break;
        }
        case 'round-!ended-freezetime':
          if (round) round.liveAt = null;
          break;
        case 'team-won-round':
          if (round) {
            round.wonAt = env.occurredAt;
            round.streamWinner = e.actor.id;
          }
          break;
        case 'team-!won-round':
          if (round) {
            round.wonAt = null;
            round.streamWinner = null;
          }
          break;
        case 'player-completed-plantBomb': {
          const p = e.actor.state?.game?.position;
          if (round) round.plant = {
            at: env.occurredAt,
            player: e.actor.id,
            team: e.actor.state?.teamId ?? null,
            x: p?.x ?? null,
            y: p?.y ?? null
          };
          break;
        }
        case 'player-!completed-plantBomb':
          if (round) round.plant = null;
          break;
        case 'player-used-ability': {
          if (!round) break;
          const extra = casts.get(e.id);
          extra ? counters.castsJoined++ : counters.castsUnjoined++;
          round.casts.push({
            at: env.occurredAt,
            player: e.actor.id,
            team: e.actor.state?.teamId ?? null,
            ability: e.target.id,
            slot: extra?.slot ?? null,
            pos: castPosition(extra, e.actor.state?.game?.position),
            view: extra?.quality === 'ok' ? extra.interpolated.view : null
          });
          break;
        }
        case 'player-damaged-player':
        case 'player-killed-player': {
          if (!round) break;
          const rec = {
            at: env.occurredAt,
            killer: e.actor.id,
            killerTeam: e.actor.state?.teamId ?? null,
            killerPos: e.actor.state?.game?.position ?? null,
            victim: e.target.id,
            victimTeam: e.target.state?.teamId ?? null,
            victimPos: e.target.state?.game?.position ?? null,
            weapon: Object.keys(e.actor.stateDelta?.round?.weaponKills ?? {})[0]
          };
          if (e.type === 'player-killed-player') round.kills.push(rec);
          else round.firstDamage ??= rec;
          break;
        }
      }
    }
  }

  const out = [];
  sessions.forEach((sess, i) => {
    for (const g of sess.final?.games ?? []) {
      const stream = sess.games.get(g.id);
      const rounds = [];
      for (const seg of (g.segments ?? []).filter(x => x.type === 'round' && x.finished)) {
        const r = stream?.rounds.get(seg.id);
        const attacker = seg.teams.find(t => t.side === 'attacker')?.id ?? null;
        const winner = seg.teams.find(t => t.won)?.id ?? null;
        if (!r || !r.liveAt || !attacker || !winner) {
          counters.droppedRounds++;
          continue;
        }
        const rel = t => t == null ? null : (ms(t) - ms(r.liveAt)) / 1000; // seconds since barriers dropped
        rounds.push({
          n: seg.sequenceNumber,
          attacker,
          defender: seg.teams.find(t => t.id !== attacker)?.id ?? null,
          winner,
          winType: seg.teams.find(t => t.won)?.winType ?? null,
          winnerAgrees: r.streamWinner === winner,
          rolledBack: r.rolledBack,
          endT: rel(r.wonAt),
          plant: r.plant && { ...r.plant, t: rel(r.plant.at), at: undefined },
          casts: r.casts.map(c => ({ ...c, t: rel(c.at), at: undefined })),
          kills: r.kills.map(k => ({ ...k, t: rel(k.at), at: undefined })),
          firstDamage: r.firstDamage && { ...r.firstDamage, t: rel(r.firstDamage.at), at: undefined },
          loadout: r.loadout,
        });
      }
      out.push({
        seriesId, session: i + 1, sessionValid: sess.final.valid, gameId: g.id, number: g.sequenceNumber, map: g.map?.name ?? null,
        startedAt: g.startedAt, finished: g.finished, winner: g.teams.find(t => t.won)?.id ?? null,
        teams: g.teams.map(t => ({ id: t.id, name: t.name, score: t.score })),
        agents: Object.fromEntries(g.teams.flatMap(t => (t.players ?? []).map(p => [p.id, {
          team: t.id,
          name: p.name,
          agent: p.character?.id ?? null
        }]))),
        stateRounds: (g.segments ?? []).filter(x => x.type === 'round' && x.finished).length, rounds,
      });
    }
  });
  return { seriesId, sessions: sessions.length, counters, games: out };
}
