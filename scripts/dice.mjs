import { CF } from './chat-i18n.mjs';
import { F } from './util.mjs';

export function applyMessageMode(messageData) {
  const Cls = ChatMessage.implementation;
  if (typeof Cls.applyMode === 'function') return Cls.applyMode(messageData);
  return Cls.applyRollMode(messageData, game.settings.get('core', 'rollMode'));
}

async function rollD6s(count) {
  const rolls = [];
  for (let i = 0; i < count; i++) {
    const r = await new Roll('d6').evaluate();
    rolls.push(r.total);
  }
  return rolls;
}

export async function successRollData(rollCount, flavor, chatData = {}, modifier = 0, reRolls = 0) {
  rollCount = Math.max(0, Math.floor(rollCount));
  if (rollCount > 999) throw new Error('You cannot roll more than 999 dice');

  const rolls = await rollD6s(rollCount);
  const rollsRE = await rollD6s(Math.min(reRolls, rolls.filter(r => r < 4).length));
  const successCount = Math.min(
    rolls.filter(r => r > 3).length + rollsRE.filter(r => r > 3).length, rolls.length
  ) + modifier;

  let text = `<b>${CF('Roll.Successes', { n: successCount })}`;
  text += rollsRE.length ? ` ${CF('Roll.Rerolls', { n: rollsRE.length, of: reRolls })}</b>` : '</b>';

  let list = '<div class="dice-tooltip"><div class="dice"><ol class="dice-rolls">';
  let rerolled = 0;
  for (const r of rolls) {
    let cls = r > 3 ? 'max' : '';
    if (r < 4 && rerolled < rollsRE.length) { cls += ' rerolled'; rerolled++; }
    list += `<li class="roll die d6 ${cls}">${r}</li>`;
  }
  for (const r of rollsRE) list += `<li class="roll die d6 ${r > 3 ? 'max' : ''}">${r}</li>`;
  list += '</ol></div></div>';

  let messageData = { content: text + list, flavor, ...chatData };
  messageData = applyMessageMode(messageData);

  if (game.dice3d?.show && rolls.length && rolls.length <= 50) {
    await game.dice3d.show({
      throws: [{ dice: [...rolls, ...rollsRE].map(r => ({ result: r, resultLabel: r, type: 'd6', vectors: [], options: {} })) }]
    }, game.user, true, messageData.whisper?.length ? messageData.whisper : undefined);
  }

  return [successCount, messageData];
}
