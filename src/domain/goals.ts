import { isActiveContribution } from './increasing';
import type { Contribution } from './types';

export interface GoalProgress {
  targetPesewas: number;
  recordedPesewas: number;
  remainingPesewas: number;
  percent: number; // integer or rounded 1 decimal? Let's provide integer floor/round + exact clamped
  achieved: boolean;
}

/**
 * Compute goal progress from target and goal contributions.
 * Contributions above target are allowed; remaining floors at 0 and percent can exceed 100%.
 */
export function computeGoalProgress(
  targetPesewas: number,
  contributions: Contribution[]
): GoalProgress {
  const recordedPesewas = contributions
    .filter((c) => c.owner_type === 'goal' && c.kind === 'goal' && isActiveContribution(c))
    .reduce((sum, c) => sum + c.amount_pesewas, 0);

  const remainingPesewas = Math.max(0, targetPesewas - recordedPesewas);
  const percent =
    targetPesewas > 0 ? Math.floor((recordedPesewas / targetPesewas) * 100) : 0;

  return {
    targetPesewas,
    recordedPesewas,
    remainingPesewas,
    percent,
    achieved: targetPesewas > 0 && recordedPesewas >= targetPesewas,
  };
}
