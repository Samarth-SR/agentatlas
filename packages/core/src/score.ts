export const BLAST_FORMULA =
  'blast = round(100 × S × K × R), where S = max sensitivity of data the sensitive tool reads (default 0.5), K = max severity of sinks the sink tool sends to (default 0.6), R = 0.85^(agents in chain − 1).';

export function blastRadius(S: number | undefined, K: number | undefined, agents: number): { score: number; explain: string } {
  const s = S ?? 0.5;
  const k = K ?? 0.6;
  const r = Math.pow(0.85, Math.max(1, agents) - 1);
  const score = Math.round(100 * s * k * r);
  return { score, explain: `100 × S ${s.toFixed(2)} × K ${k.toFixed(2)} × R ${r.toFixed(2)} = ${score}` };
}
