// Turns a Google Maps Timeline export into journeys between cities.
// Runs entirely in the browser: nothing here sends data anywhere.
'use strict';
const Timeline = (() => {
  const RAD = Math.PI / 180, HOUR = 36e5;
  const dist = ([a, b], [c, d]) => {          // km between two [lon, lat] points
    const s = Math.sin((d - b) * RAD / 2) ** 2 + Math.cos(b * RAD) * Math.cos(d * RAD) * Math.sin((c - a) * RAD / 2) ** 2;
    return 12742 * Math.asin(Math.min(1, Math.sqrt(s)));
  };

  /* ---------- cities ---------- */
  let CITIES = null, GRID = null, loading = null;
  const URL_CITIES = 'https://cdn.jsdelivr.net/npm/cities-15000-structured@1.0.1/dist/cities15000.txt';
  const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  function useCities(tsv) {
    CITIES = []; GRID = new Map();
    for (const row of tsv.split('\n')) {
      const c = row.split('\t'); if (c.length < 15 || c[7] === 'PPLX') continue;   // PPLX is a district of a bigger city
      const city = { id: 'g' + c[0], name: c[1], ascii: plain(c[2] || c[1]), at: [+c[5], +c[4]], cc: c[8], region: c[8] === 'US' ? c[10] : '', pop: Math.max(+c[14] || 0, c[7] === 'PPLC' ? 2e5 : 0) };
      CITIES.push(city);
      const k = Math.floor(city.at[1]) + ',' + Math.floor(city.at[0]); GRID.has(k) ? GRID.get(k).push(city) : GRID.set(k, [city]);
    }
    CITIES.sort((a, b) => b.pop - a.pop);
  }
  const loadCities = () => loading ||= fetch(URL_CITIES).then(r => { if (!r.ok) throw new Error('cities'); return r.text(); }).then(useCities).catch(e => { loading = null; throw e; });
  const memo = new Map();
  function cityAt(p) {                        // big cities pull harder, so an airport 50 km out still says London
    const key = p[0].toFixed(2) + ',' + p[1].toFixed(2); if (memo.has(key)) return memo.get(key);
    let best = null, top = 0, near = null, nd = Infinity;
    for (const reach of [1, 4]) {
      const la = Math.floor(p[1]), lo = Math.floor(p[0]), w = Math.min(180, Math.ceil(reach * 1.1 / Math.max(.1, Math.cos(p[1] * RAD))));
      for (let i = -reach; i <= reach; i++) for (let j = -w; j <= w; j++) for (const c of GRID.get((la + i) + ',' + ((lo + j + 540) % 360 - 180)) || []) {
        const d = dist(p, c.at); if (d < nd) { nd = d; near = c; }
        const s = Math.sqrt(c.pop + 500) / (d + 8); if (d < 110 && s > top) { top = s; best = c; }
      }
      if (best) break;
    }
    best ||= near; memo.set(key, best); return best;
  }
  function search(q, n = 8) {
    const s = plain(q.split(',')[0]); if (s.length < 2 || !CITIES) return [];
    const a = [], b = []; for (const c of CITIES) { if (c.ascii === s) a.push(c); else if (b.length < n && c.ascii.startsWith(s)) b.push(c); }
    return [...a, ...b].slice(0, n);
  }

  /* ---------- reading the file ---------- */
  const point = v => {
    if (!v) return null;
    if (typeof v === 'object') return v.latLng ? point(v.latLng) : v.latitudeE7 != null ? [v.longitudeE7 / 1e7, v.latitudeE7 / 1e7] : null;
    const m = String(v).match(/(-?\d+(?:\.\d+)?)[^\d-]+(-?\d+(?:\.\d+)?)/); return m ? [+m[2], +m[1]] : null;
  };
  const MODES = [[/fly/i, 'plane'], [/ferry|boat|sail/i, 'ferry'], [/train|rail|tram|subway/i, 'train'], [/vehicle|bus|motorcycl|taxi|driv/i, 'car'], [/walk|run|cycl|hik|ski|foot|still/i, 'self']];
  const LIMIT = { car: [140, 1500], train: [330, 3500], ferry: [80, 2500] };   // the fastest average km/h, and the furthest in one go, in a straight line
  const LONG = 300;                           // km: only long journeys are checked, short ones keep what the file says
  function possible(mode, km, hours) { const l = km >= LONG && LIMIT[mode]; return !l || (km <= l[1] && km / Math.max(hours, .1) <= l[0]); }
  function modeOf(type, km, hours) {
    const m = MODES.find(([re]) => re.test(type || '')); if (m) return m[1];
    return km > 250 && km / Math.max(hours, .1) > 220 ? 'plane' : null;
  }
  function read(json) {                       // -> { visits, moves, path, format }
    const out = { visits: [], moves: [], path: [], format: '' };
    const visit = (a, b, p) => { const t0 = Date.parse(a), t1 = Date.parse(b); if (p && t1 >= t0) out.visits.push({ t0, t1, p, day: a.slice(0, 10) }); };
    const move = (a, b, s, e, type, m) => { const t0 = Date.parse(a), t1 = Date.parse(b); if (s && e && t1 >= t0) { const km = dist(s, e), h = (t1 - t0) / HOUR, mode = modeOf(type, Math.max(km, (+m || 0) / 1000), h); out.moves.push({ t0, t1, s, e, km, mode: possible(mode, km, h) ? mode : 'plane', day: a.slice(0, 10) }); } };
    if (json && Array.isArray(json.timelineObjects)) {
      out.format = 'takeout';
      for (const o of json.timelineObjects) {
        const v = o.placeVisit, s = o.activitySegment, time = d => d && [d.startTimestamp || new Date(+d.startTimestampMs).toISOString(), d.endTimestamp || new Date(+d.endTimestampMs).toISOString()];
        if (v && v.duration) visit(...time(v.duration), point(v.location));
        if (s && s.duration) move(...time(s.duration), point(s.startLocation), point(s.endLocation), s.activityType, s.distance);
      }
      return out;
    }
    const list = Array.isArray(json) ? json : json && json.semanticSegments;
    if (!Array.isArray(list)) throw new Error(json && json.locations ? 'raw' : 'unknown');
    out.format = Array.isArray(json) ? 'iphone' : 'android';
    for (const o of list) {
      if (!o || !o.startTime) continue;
      if (o.visit) { if (!(+o.visit.hierarchyLevel > 0)) visit(o.startTime, o.endTime, point(o.visit.topCandidate && o.visit.topCandidate.placeLocation)); }
      else if (o.activity) move(o.startTime, o.endTime, point(o.activity.start), point(o.activity.end), o.activity.topCandidate && o.activity.topCandidate.type, o.activity.distanceMeters);
      else if (Array.isArray(o.timelinePath)) for (const q of o.timelinePath) { const p = point(q.point), t = q.time ? Date.parse(q.time) : Date.parse(o.startTime) + (+q.durationMinutesOffsetFromStartTime || 0) * 6e4; if (p && t) out.path.push([t, p]); }
    }
    return out;
  }
  function merge(parts) {
    const all = { visits: [], moves: [], path: [], format: parts[0].format };
    for (const q of parts) for (const k of ['visits', 'moves', 'path']) for (const x of q[k]) all[k].push(x);
    all.visits.sort((a, b) => a.t0 - b.t0); all.moves.sort((a, b) => a.t0 - b.t0); all.path.sort((a, b) => a[0] - b[0]);
    return all;
  }
  const years = ev => [...new Set([...ev.visits, ...ev.moves].map(v => +v.day.slice(0, 4)))].sort((a, b) => b - a);

  /* ---------- from visits to journeys ---------- */
  const SAME = 50, FAR = 75;                  // km: one area / a journey worth drawing
  function stays(visits) {
    const out = [];
    for (const v of visits) {
      const s = out.at(-1);
      if (s && dist(s.p, v.p) < SAME) { s.t1 = Math.max(s.t1, v.t1); if (v.t1 - v.t0 > s.long) { s.long = v.t1 - v.t0; s.p = v.p; } }
      else out.push({ t0: v.t0, t1: v.t1, p: v.p, long: v.t1 - v.t0 });
    }
    return out;
  }
  const join = list => list.reduce((o, s) => { const q = o.at(-1); if (q && dist(q.p, s.p) < SAME) { q.t1 = Math.max(q.t1, s.t1); if (s.long > q.long) { q.long = s.long; q.p = s.p; } } else o.push({ ...s }); return o; }, []);
  function thin(points, n = 14) { if (points.length <= n) return points; return Array.from({ length: n }, (_, i) => points[Math.round(i * (points.length - 1) / (n - 1))]); }
  function plan(ev, first, last) {            // first and last day, as 2026-01-31
    const inside = d => d >= first && d <= last, from = Date.parse(first) - 4 * 864e5, to = Date.parse(last) + 5 * 864e5;
    const visits = ev.visits.filter(v => v.t1 > from && v.t0 < to), moves = ev.moves.filter(m => m.t1 > from && m.t0 < to);
    if (!visits.length) throw new Error('empty');
    const big = (a, b) => moves.filter(m => m.t1 > a && m.t0 < b && (m.km >= 40 || ((m.mode === 'ferry' || m.mode === 'plane') && m.km > 15)));
    let list = stays(visits);
    list = join(list.filter((s, i) => {       // drop places that were only passed through
      const a = list[i - 1], b = list[i + 1]; if (!a || !b) return true;
      const h = (s.t1 - s.t0) / HOUR, back = dist(a.p, b.p) < SAME;
      if (back) return h >= 1.5;              // the far end of a day trip
      const flewIn = big(a.t1 - HOUR, s.t0 + HOUR).at(-1), flewOut = big(s.t1 - HOUR, b.t0 + HOUR)[0];
      return h >= (flewIn?.mode === 'plane' && flewOut?.mode === 'plane' ? 18 : 4);
    }));
    const places = {}, put = c => { places[c.id] ||= { name: c.name, at: c.at, cc: c.cc }; return c.id; };
    for (const s of list) s.city = cityAt(s.p);
    const pad = Math.max(0, (365 * 864e5 - (to - from)) / 2), h0 = from - pad, h1 = to + pad;   // a two-week holiday shouldn't make the hotel home, so look at about a year around it
    const time = new Map(); for (const s of pad ? stays(ev.visits.filter(v => v.t1 > h0 && v.t0 < h1)) : list) { const c = cityAt(s.p); if (c) time.set(c, (time.get(c) || 0) + Math.min(s.t1, h1) - Math.max(s.t0, h0)); }
    const homeCity = [...time].sort((a, b) => b[1] - a[1])[0]?.[0]; if (!homeCity) throw new Error('empty');
    const home = put(homeCity), journeys = [];
    for (let i = 1; i < list.length; i++) {
      const A = list[i - 1], B = list[i]; if (!A.city || !B.city || A.city === B.city || dist(A.p, B.p) < FAR) continue;
      const legs = []; let cur = A.city, curP = A.p, guess = false;
      const hops = big(A.t1 - HOUR, B.t0 + HOUR).reduce((o, m) => {   // stretches of the same train or car ride count once
        const q = o.at(-1); const gap = q && dist(q.e, m.s);
        if (q && q.mode === m.mode && (m.mode === 'car' || m.mode === 'train') && gap < 250 && possible(m.mode, gap, (m.t0 - q.t1) / HOUR)) { q.e = m.e; q.t1 = m.t1; } else o.push({ ...m }); return o; }, []);
      const ground = (t0, t1, a, b) => { const r = ev.path.filter(q => q[0] >= t0 && q[0] <= t1).map(q => q[1]).filter(p => dist(p, a) > 8 && dist(p, b) > 8); return r.length > 1 ? thin(r).map(p => p.map(x => +x.toFixed(3))) : null; };
      const add = (mode, c, p, t0, t1) => {
        if (!c || c === cur || dist(curP, p) < 15) { curP = p; return; }
        const km = dist(cur.at, c.at); let m = mode; if (!m || m === 'self') { m = km > 900 || !possible('car', km, (t1 - t0) / HOUR) ? 'plane' : 'car'; guess ||= mode !== 'self' || m === 'plane'; }
        const via = m === 'car' || m === 'train' ? ground(t0, t1, cur.at, c.at) : null; legs.push([m, put(cur), put(c), ...(via ? [via] : [])]); cur = c; curP = p;
      };
      const snap = p => dist(p, B.p) < 60 ? B.city : dist(p, A.p) < 60 ? A.city : cityAt(p);
      let t = A.t1;
      for (const h of hops) { const s = snap(h.s); if (s && s !== cur && dist(curP, h.s) > 60) add(null, s, h.s, t, h.t0); add(h.mode, snap(h.e), h.e, h.t0, h.t1); t = h.t1; }
      if (cur !== B.city) add(legs.length || hops.length ? 'self' : null, B.city, B.p, t, B.t0);
      const day = hops[0]?.day || new Date(A.t1).toISOString().slice(0, 10);
      if (legs.length && inside(day)) journeys.push({ date: day, legs, ...(guess ? { guess } : {}) });
    }
    return { from: first, to: last, home, places, trips: group(journeys, home) };
  }
  function group(journeys, home) {            // a trip runs from leaving home to getting back
    const trips = []; let open = null;
    for (const j of journeys) { const a = j.legs[0][1], b = j.legs.at(-1)[2]; if (!open || a === home) { open = { journeys: [] }; trips.push(open); } open.journeys.push(j); if (b === home) open = null; }
    return trips;
  }
  return { dist, possible, loadCities, useCities, cityAt, search, read, merge, years, plan, group, get cities() { return CITIES; } };
})();
if (typeof module !== 'undefined') module.exports = Timeline;
