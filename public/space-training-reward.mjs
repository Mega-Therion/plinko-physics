// Training mini-challenge unlocked when a coin pathway connects.
// It lives inside the existing panel + chat flow. No separate dashboard.

export const TRAINING_QUESTIONS = Object.freeze([
  Object.freeze({
    id: 'layers',
    prompt: 'How many layers are in the matrix?',
    choices: Object.freeze(['11', '13', '15']),
    answer: '13',
  }),
  Object.freeze({
    id: 'yett',
    prompt: 'Which coin is #386?',
    choices: Object.freeze(['Einstein', 'R.W. Yett', 'Newton']),
    answer: 'R.W. Yett',
  }),
  Object.freeze({
    id: 'stall',
    prompt: 'At which layer does the R.W. Yett gold coin stall?',
    choices: Object.freeze(['7', '9', '13']),
    answer: '9',
  }),
]);

export function createTrainingReward() {
  return {
    unlocked: false,
    index: 0,
    correct: 0,
    done: false,
    last: null,
  };
}

export function unlockTrainingReward(reward, connected) {
  if (connected) reward.unlocked = true;
  return reward;
}

export function currentQuestion(reward) {
  if (!reward.unlocked || reward.done) return null;
  return TRAINING_QUESTIONS[reward.index] || null;
}

export function answerTrainingReward(reward, choice) {
  const question = currentQuestion(reward);
  if (!question) return { ok: false, reason: reward.unlocked ? 'done' : 'locked' };
  const correct = String(choice) === question.answer;
  if (correct) reward.correct += 1;
  reward.last = { id: question.id, choice: String(choice), correct };
  reward.index += 1;
  if (reward.index >= TRAINING_QUESTIONS.length) reward.done = true;
  return { ok: true, correct, done: reward.done, score: reward.correct, total: TRAINING_QUESTIONS.length };
}
