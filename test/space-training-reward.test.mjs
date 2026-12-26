import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  TRAINING_QUESTIONS,
  createTrainingReward,
  unlockTrainingReward,
  currentQuestion,
  answerTrainingReward,
} from '../public/space-training-reward.mjs';

test('training stays locked until the pathway connects', () => {
  const reward = createTrainingReward();
  assert.equal(reward.unlocked, false);
  assert.equal(currentQuestion(reward), null);
  assert.equal(answerTrainingReward(reward, '13').reason, 'locked');
  unlockTrainingReward(reward, false);
  assert.equal(reward.unlocked, false);
  unlockTrainingReward(reward, true);
  assert.equal(reward.unlocked, true);
  assert.equal(currentQuestion(reward).id, 'layers');
});

test('training challenge scores the three space questions', () => {
  const reward = createTrainingReward();
  unlockTrainingReward(reward, true);
  assert.equal(answerTrainingReward(reward, '13').correct, true);
  assert.equal(answerTrainingReward(reward, 'Einstein').correct, false);
  const last = answerTrainingReward(reward, '9');
  assert.equal(last.correct, true);
  assert.equal(last.done, true);
  assert.equal(last.score, 2);
  assert.equal(TRAINING_QUESTIONS.length, 3);
});

test('chat-matrix merges the training reward into the panel and chat flow', async () => {
  const html = await readFile(new URL('../public/chat-matrix.html', import.meta.url), 'utf8');
  assert.match(html, /space-training-reward\.mjs/);
  assert.match(html, /id="spaceTrainingReward"/);
  assert.match(html, /Training reward/);
});
