export default async function run(page) {
  await page.waitForSelector('#roomcode');
  const player = await page.context().newPage();
  await player.goto('http://localhost:3100/player/?room=KERST');
  await player.locator('#name').fill('Testspeler');
  await player.locator('#joinBtn').click();
  await player.waitForSelector('#waiting', { state: 'visible' });
  await page.waitForFunction(() => document.querySelector('#playerCount').textContent === '1');
  await page.locator('#startBtn').click();
  const expected = [
    'Wat vieren christenen met kerst?',
    'Waarom leggen mensen cadeautjes onder de kerstboom?',
    'Hoe heet de plant waaronder mensen elkaar traditioneel mogen kussen met kerst?',
    'Wat wordt traditioneel boven op de kerstboom geplaatst?',
    'Welk kerstlied wordt afgespeeld?',
    'Hoe heet het rendier met de rode neus?',
    'Hoeveel rendieren trekken de slee van de Kerstman als je Rudolph meetelt?',
    'Wat zit er traditioneel in een kerststol?',
    'Hoe heet de periode van vier zondagen vóór kerst?',
    'Welke kleur had de kerstman vroeger in sommige oude afbeeldingen'
  ];
  const seen = [];
  let audioQuestionCheck = null;
  for (let i = 0; i < expected.length; i++) {
    await page.waitForFunction(index => document.querySelector('#qtext').textContent.startsWith((index + 1) + '.'), i);
    const text = await page.locator('#qtext').innerText();
    seen.push(text.includes(expected[i]));
    if (i === 4) audioQuestionCheck = {
      presenterAudioPanelVisible: await page.locator('#audioHost').isVisible(),
      audioFilePickerVisible: await page.locator('#audioFile').isVisible(),
      playerHasNoAudioPlayer: await player.locator('audio').count() === 0,
      playerOptions: await player.locator('#options button').count()
    };
    await player.locator('#options button').nth([0,0,1,0,1,2,2,0,0,0][i]).click();
    await player.waitForFunction(() => document.querySelector('#status').classList.contains('result'));
    if (i < expected.length - 1) {
      await page.locator('#nextBtn').click();
    }
  }
  return { totalQuestions: seen.length, expectedQuestionTextMatches: seen, audioQuestionCheck, finalTitle: await page.locator('#qtext').innerText() };
}
