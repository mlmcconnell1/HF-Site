export const verdicts = [
  { value: 'supports_claim', label: 'Supports the claim', sentence: 'The evidence supports this.', shape: '●', className: 'supports' },
  { value: 'partly_supports_claim', label: 'Partly supports the claim', sentence: 'The evidence partly supports this.', shape: '◐', className: 'partly' },
  { value: 'no_meaningful_effect', label: 'No meaningful effect', sentence: "The range of effects supported by the data lies within the study's equivalence margin.", shape: '□', className: 'neutral' },
  { value: 'contradicts_claim', label: 'Contradicts the claim', sentence: 'The evidence points the other way.', shape: '×', className: 'contradicts' },
  { value: 'inconclusive', label: 'Inconclusive', sentence: "The data can't settle this.", shape: '…', className: 'inconclusive' },
  { value: 'mixed', label: 'Mixed evidence', sentence: null, shape: '◇', className: 'mixed' },
  { value: 'retracted', label: 'Retracted', sentence: null, shape: '↶', className: 'retracted' },
] as const;

export type VerdictValue = (typeof verdicts)[number]['value'];

export const defaultVerdictSentences: ReadonlySet<string> = new Set(
  verdicts.flatMap((verdict) => verdict.sentence === null ? [] : [verdict.sentence]),
);

export function getVerdict(value: string | null | undefined) {
  return verdicts.find((verdict) => verdict.value === value) ?? {
    value: 'unavailable',
    label: 'Verdict not available',
    sentence: null,
    shape: '○',
    className: 'neutral',
  };
}
