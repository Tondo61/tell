// Plant areas come from where the spike was planted. The feed does not say which site a plant is on,
// so plants are grouped by distance and the groups get their letters from the order below, written by hand:
// on Ascent, for example, B has the lower x. No position is stored in the code.
const ORDER = {
  abyss: ['x', 'BA'],
  ascent: ['x', 'BA'],
  bind: ['y', 'BA'],
  breeze: ['y', 'BA'],
  corrode: ['x', 'BA'],
  fracture: ['y', 'BA'],
  haven: ['x', 'CBA'],
  icebox: ['x', 'AB'],
  lotus: ['y', 'CBA'],
  pearl: ['y', 'BA'],
  split: ['x', 'BA'],
  summit: ['y', 'BA'],
  sunset: ['y', 'BA'],
};
const FAR = 30; // metres: plants further than this from every group are ignored

/** Groups plants into one area per letter (k-means along the map's axis). Returns the center of each, in metres. */
export function siteLetters(map, plants) {
  if (!ORDER[map] || !plants.length) return [];
  const [axis, letters] = ORDER[map], points = plants.map(p => ({ x: p.x / 100, y: p.y / 100 })).sort((a, b) => a[axis] - b[axis]);
  let centers = [...letters].map((_, i) => points[Math.floor((i + 0.5) * points.length / letters.length)]), groups;
  const mean = (list, k) => list.reduce((a, p) => a + p[k], 0) / list.length;
  for (let step = 0; step < 50; step++) {
    groups = centers.map(() => []);
    for (const p of points) {
      const [d, i] = centers.map((c, k) => [Math.hypot(c.x - p.x, c.y - p.y), k]).sort((a, b) => a[0] - b[0])[0];
      if (d <= FAR || step < 5) groups[i].push(p);
    }
    centers = centers.map((c, i) => (groups[i].length ? { x: mean(groups[i], 'x'), y: mean(groups[i], 'y') } : c));
  }
  return [...letters].map((letter, i) => ({
    letter, ...centers[i],
    plants: groups[i].length
  })).filter(a => a.plants).sort((a, b) => a.letter.localeCompare(b.letter));
}
