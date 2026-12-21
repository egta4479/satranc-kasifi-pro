export function weekly(s, kid, now = Date.now(), offset = 0) {
  const end = now - offset * 7 * 86400000,
    start = end - 7 * 86400000
  const answers = (s.attempts || []).filter((x) => x.kid === kid && x.stamp > start && x.stamp <= end)
  const games = s.events
    .filter((e) => e.closed > start && e.closed <= end)
    .flatMap((e) => e.rounds.flat())
    .filter((g) => g.b && [g.a, g.b].includes(kid))
  return {
    studied: answers.length,
    solved: answers.filter((x) => x.ok).length,
    first: answers.filter((x) => x.ok && x.tries === 1).length,
    games: games.length,
    wins: games.filter((g) => g.result === (g.a === kid ? '1-0' : '0-1')).length,
  }
}
export function recommend(s, kid, library) {
  const answers = (s.attempts || []).filter((x) => x.kid === kid).sort((a, b) => b.stamp - a.stamp)
  const completed = new Set(answers.filter((x) => x.ok).map((x) => x.assignment))
  const pending = (s.assignments || [])
    .filter((x) => x.ids.includes(kid) && !completed.has(x.id))
    .sort((a, b) => a.due.localeCompare(b.due))
  const retry = answers.find((x) => !x.ok && pending.some((j) => j.id === x.assignment))
  const job = pending.find((x) => x.id === retry?.assignment) || pending[0]
  if (job)
    return {
      job,
      task: job.task,
      why: retry ? 'Önce zorlandığın ödevi tekrar dene.' : 'Teslim tarihi yaklaşan ödevinle başla.',
    }
  const attempted = new Set(answers.map((x) => x.task))
  const level = answers
    .slice(0, 8)
    .reduce((r, x) => Math.max(800, r + (x.ok && x.tries === 1 ? 75 : x.ok ? 15 : -55)), 900)
  let best
  for (const x of library)
    if (
      x.rating &&
      !attempted.has(x.id) &&
      (!best || Math.abs(x.rating - level) < Math.abs(best.rating - level))
    )
      best = x
  return {
    task: best?.id || 'film-0',
    why: answers.length
      ? 'Son denemelerine göre önerilen zorluk ' + level + '.'
      : 'Kısa bir başlangıç bulmacasıyla seviyeni tanıyalım.',
  }
}
export function teamScores(e, host) {
  const team = new Map(e.players.map((p) => [p.id, p.team || host]))
  const rows = new Map([...new Set(team.values())].map((name) => [name, { name, played: 0, pts: 0 }]))
  for (const g of e.rounds.flat()) {
    if (!g.b || !g.result || team.get(g.a) === team.get(g.b)) continue
    const a = rows.get(team.get(g.a)),
      b = rows.get(team.get(g.b))
    a.played++
    b.played++
    const v = g.result === '½' ? 0.5 : g.result === '1-0' ? 1 : 0
    a.pts += v
    b.pts += 1 - v
  }
  return [...rows.values()].sort((a, b) => b.pts - a.pts)
}
// Keep this descriptive. Never use these counters for penalties or ratings.
export function evidence(positions, side) {
  const choices = positions.filter(
    (x) => x.i >= 10 && x.i % 2 === side && x.legal >= 3 && Number.isFinite(x.loss),
  )
  const times = choices.map((x) => x.ms).filter((x) => Number.isFinite(x) && x > 0)
  const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]
  const typical = median(times)
  const dispersion = median(times.map((t) => Math.abs(t - typical)))
  const matches = choices.filter((x) => x.best === x.m).length
  const enough = choices.length >= 15 && times.length >= 15
  return {
    count: choices.length,
    matches,
    typical,
    enough,
    inspect: enough && typical > 1500 && dispersion < typical * 0.08 && matches >= 0.9 * choices.length,
  }
}

// Host-school season overview: count only completed inter-school league matches.
export function leagueSeason(events,host){
 const teams=new Map()
 for(const e of events.filter(e=>e.type==='Lig'&&e.closed&&e.players.some(p=>p.team))){
  for(const t of teamScores(e,host)){
   if(!t.played)continue
   const row=teams.get(t.name)||{name:t.name,played:0,pts:0,events:0};row.played+=t.played;row.pts+=t.pts;row.events++;teams.set(t.name,row)
  }
 }
 return [...teams.values()].sort((a,b)=>b.pts/b.played-a.pts/a.played||b.played-a.played||a.name.localeCompare(b.name,'tr'))
}
