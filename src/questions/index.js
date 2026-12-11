const fs = require('fs');
const path = require('path');
const { parseCsvObjects } = require('./csv');

const LETTERS = ['A', 'B', 'C', 'D'];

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
  if (!name || !description) {
    throw new Error(`Missing name or description in ${roundFile}`);
  }

  const questionsFile = path.join(dir, 'questions.csv');
  const questions = readObjects(questionsFile).map((row, i) => {
    const line = i + 2;
    const question = (row.question || '').trim();
    const options = ['option_a', 'option_b', 'option_c', 'option_d'].map(key => (row[key] || '').trim());
    const correctIndex = LETTERS.indexOf((row.correct || '').trim().toUpperCase());
    if (!question || options.some(o => !o)) {
      throw new Error(`Missing question or option in ${questionsFile} line ${line}`);
    }
    if (correctIndex === -1) {
      throw new Error(`Invalid correct answer (use A, B, C or D) in ${questionsFile} line ${line}`);
    }
    const parsedLimit = parseInt(row.time_limit, 10);
    const q = {
      question,
      options,
      correctIndex,
      timeLimit: Number.isNaN(parsedLimit) ? 20 : parsedLimit
    };
    if (/^(true|1|yes|ja)$/i.test((row.is_audio || '').trim())) {
      q.isAudioQuestion = true;
    }
    return q;
  });
  if (questions.length === 0) {
    throw new Error(`No questions found in ${questionsFile}`);
  }

  return { name, description, questions };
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
