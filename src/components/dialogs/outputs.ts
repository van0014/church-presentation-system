import type { AppSettings, OutputRole } from '../../types';
import {
  detectScreens,
  findScreen,
  openOutput,
  type ScreenInfo,
} from '../../utils/screens';

export interface OpenResult {
  opened: OutputRole[];
  blocked: OutputRole[];
  warnings: string[];
}

/**
 * Open output windows on the screens they were assigned to. Screens are matched by
 * their characteristics (not position), so re-plugged displays still land correctly.
 */
export async function openOutputs(settings: AppSettings, roles: OutputRole[]): Promise<OpenResult> {
  const { screens } = await detectScreens();
  const taken: ScreenInfo[] = [];
  const result: OpenResult = { opened: [], blocked: [], warnings: [] };

  for (const role of roles) {
    const sig = settings.screenAssignments[role];
    let target: ScreenInfo | undefined;
    if (sig) {
      const { screen, exact } = findScreen(sig, screens, taken);
      target = screen;
      if (!screen) result.warnings.push(`The ${role} screen isn’t connected — opened on this screen instead.`);
      else if (!exact) result.warnings.push(`The ${role} screen matched by resolution only — check it’s the right one.`);
    }
    if (target) taken.push(target);
    const w = openOutput(role, target);
    if (w) result.opened.push(role);
    else result.blocked.push(role);
  }
  return result;
}
