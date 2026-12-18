const fs = require('fs');
const path = require('path');
const { parseCsvObjects } = require('./csv');

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

function readObjects(file) {
  return parseCsvObjects(fs.readFileSync(file, 'utf8'));
}

function loadRound(dir) {
  const roundFile = path.join(dir, 'round.csv');
  const metaRows = readObjects(roundFile);
  if (metaRows.length !== 1) {
    throw new Error(`Expected exactly 1 data row in ${roundFile}, found ${metaRows.length}`);
  }
  const meta = metaRows[0];
  const name = (meta.name || '').trim();
  const description = (meta.description || '').trim();
  const emoji = (meta.emoji || '🎄').trim();
  if (!name || !description) {
    throw new Error(`Missing name or description in ${roundFile}`);
  }

  const questionsFile = path.join(dir, 'questions.csv');
  const questions = readObjects(questionsFile).map((row, i) => {
    const line = i + 2;
    const question = (row.question || '').trim();
    const options = ['option_a', 'option_b', 'option_c', 'option_d', 'option_e', 'option_f']
      .map(key => (row[key] || '').trim())
      .filter(o => o !== '');
    const correctRaw = (row.correct || '').trim().toUpperCase();
    const correctIndex = correctRaw ? LETTERS.indexOf(correctRaw) : -1;
    if (!question || options.length === 0) {
      throw new Error(`Missing question or option in ${questionsFile} line ${line}`);
    }
    if (correctIndex === -1 && correctRaw !== '') {
      throw new Error(`Invalid correct answer (use A-F) in ${questionsFile} line ${line}`);
    }
    const parsedLimit = parseInt(row.time_limit, 10);
    const q = {
      question,
      options,
      correctIndex,
      timeLimit: Number.isNaN(parsedLimit) ? 20 : parsedLimit
    };
    const asset = (row.asset || '').trim().replace(/^\/+/, '');
    if (asset) {
      const assetFile = path.resolve(dir, asset);
      if (!assetFile.startsWith(path.resolve(dir) + path.sep)) {
        throw new Error(`Asset path escapes the round folder in ${questionsFile} line ${line}`);
      }
      if (!fs.existsSync(assetFile)) {
        throw new Error(`Asset not found (${asset}) in ${questionsFile} line ${line}`);
      }
      const url = '/rounds/' + [path.basename(dir), ...asset.split('/')].map(encodeURIComponent).join('/');
      const ext = path.extname(asset).toLowerCase();
      if (['.mp3', '.wav', '.ogg', '.m4a'].includes(ext)) {
        q.audio = url;
        q.isAudioQuestion = true;
      } else if (['.jpg', '.jpeg', '.png', '.gif', '.svg', '.webp'].includes(ext)) {
        q.photo = url;
      } else {
        throw new Error(`Unknown asset type (${ext}) in ${questionsFile} line ${line}`);
      }
    }
    return q;
  });
  if (questions.length === 0) {
    throw new Error(`No questions found in ${questionsFile}`);
  }

  return { name, description, emoji, questions };
}

function loadRounds() {
  const dirs = fs.readdirSync(__dirname, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  if (dirs.length === 0) {
    throw new Error(`No round folders found in ${__dirname}`);
  }
  return dirs.map(dir => loadRound(path.join(__dirname, dir)));
}

function getDefaultRounds() {
  return loadRounds();
}

module.exports = { getDefaultRounds, loadRounds };
