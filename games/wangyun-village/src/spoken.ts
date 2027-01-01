/** 檔名綁定角色與實際台詞。改詞後若未錄新句，寧可無聲也不播舊句。 */
export function spoken(id: string, line: string) {
  const text = line.replace(/（[^）]*）/gu, '').trim();
  if (!/[\u3400-\u9fff]/u.test(text)) return null;
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return { id, text, file: id + '-' + (hash >>> 0).toString(16).padStart(8, '0') + '.mp3' };
}
