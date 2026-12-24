// Exact tests and intervals. No dependencies.
const lf = [0];
const logFact = n => {
  for (let i = lf.length; i <= n; i++) lf[i] = lf[i - 1] + Math.log(i);
  return lf[n];
};
const logChoose = (n, k) => logFact(n) - logFact(k) - logFact(n - k);

/** P(X = x) when n rounds are drawn from N of which K are hits. */
export const hyperPmf = (x, n, K, N) => (x < Math.max(0, n + K - N) || x > Math.min(n, K)) ? 0 : Math.exp(logChoose(K, x) + logChoose(N - K, n - x) - logChoose(N, n));

/** One-sided Fisher exact test: P(X >= x). */
export function fisherUpper(x, n, K, N) {
  let p = 0;
  for (let i = x; i <= Math.min(n, K); i++) p += hyperPmf(i, n, K, N);
  return Math.min(1, p);
}

/** Two-sided Fisher exact test: total probability of tables no likelier than this one. */
export function fisherTwoSided(x, n, K, N) {
  const p0 = hyperPmf(x, n, K, N) * (1 + 1e-7);
  let p = 0;
  for (let i = Math.max(0, n + K - N); i <= Math.min(n, K); i++) {
    const q = hyperPmf(i, n, K, N);
    if (q <= p0) p += q;
  }
  return Math.min(1, p);
}

/** One-sided binomial test: P(X >= x) for n tries at rate p. */
export function binomUpper(x, n, p) {
  let s = 0;
  for (let i = x; i <= n; i++) s += Math.exp(logChoose(n, i) + i * Math.log(p) + (n - i) * Math.log(1 - p));
  return Math.min(1, s);
}

/** Wilson 95% interval for x hits in n. */
export function wilson(x, n, z = 1.959964) {
  if (!n) return [0, 1];
  const p = x / n, d = 1 + z * z / n, c = p + z * z / (2 * n), h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [Math.max(0, (c - h) / d), Math.min(1, (c + h) / d)];
}

export function benjaminiHochberg(ps) {
  const order = ps.map((p, i) => [p, i]).sort((a, b) => b[0] - a[0]);
  const q = Array(ps.length);
  let min = 1;
  order.forEach(([p, i], r) => {
    min = Math.min(min, p * ps.length / (ps.length - r));
    q[i] = min;
  });
  return q;
}

export function holm(ps) {
  const order = ps.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]);
  const out = Array(ps.length);
  let max = 0;
  order.forEach(([p, i], r) => {
    max = Math.max(max, Math.min(1, p * (ps.length - r)));
    out[i] = max;
  });
  return out;
}

/** Small seeded generator so permutation results repeat. */
export function rng(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
