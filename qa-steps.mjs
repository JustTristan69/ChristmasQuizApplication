export default async function run(page, ui) {
  const out = {};
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.fill('#password', 'TristanAdmin');
  await page.click('#authBtn');
  await page.waitForFunction(() => document.getElementById('app').style.display === 'block', null, { timeout: 10000 });
  await page.waitForFunction(() => /^[A-Z]+$/.test(document.getElementById('roomcode').textContent), null, { timeout: 10000 });
  await page.evaluate(() => {
    showFinalReveal({
      isFinal: true, roundName: 'Op good gelök', leaderboard: [
        { name: 'A', score: 300, persistentId: 'a' },
        { name: 'B', score: 250, persistentId: 'b' },
        { name: 'C', score: 200, persistentId: 'c' },
        { name: 'D', score: 150, persistentId: 'd' }
      ]
    });
  });
  await page.click('#frStartBtn');
  const timeline = [];
  const t0 = Date.now();
  const seen = { lineup: false, mystery: false, drumroll: false, podium: false, champion: false };
  for (let i = 0; i < 220; i++) {
    const s = await page.evaluate(() => ({
      big: (document.querySelector('#finalReveal .fr-big') || {}).textContent || null,
      cards: document.querySelectorAll('#finalReveal .fr-card').length,
      mystery: document.querySelectorAll('#finalReveal .fr-card.mystery').length,
      drum: !!document.querySelector('.fr-drumroll'),
      pods: document.querySelectorAll('#finalReveal .fr-pod').length,
      champ: !!document.querySelector('#finalReveal .fr-ch-name'),
    }));
    if (s.cards > 0 && !seen.lineup) { seen.lineup = true; timeline.push({ t: Date.now() - t0, step: 'lineup', cards: s.cards, mystery: s.mystery }); }
    if (s.drum && !seen.drumroll) { seen.drumroll = true; timeline.push({ t: Date.now() - t0, step: 'drumroll' }); }
    if (s.pods > 0 && !seen.podium) { seen.podium = true; timeline.push({ t: Date.now() - t0, step: 'podium', pods: s.pods }); }
    if (s.champ && !seen.champion) { seen.champion = true; timeline.push({ t: Date.now() - t0, step: 'champion' }); break; }
    await page.waitForTimeout(100);
  }
  out.timeline = timeline;
  return out;
}
