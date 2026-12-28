import type {
  StoryObjectInteractionCapability,
  StoryPinObstacleActionMode,
  StoryPropSetup,
  StoryPropSetupRole,
} from '../../types/story';
import type { StoryActionDesignerId } from './storyActionDesigner';
import type { ObstacleClearanceAssessment } from './storyLocomotionMotion';

export type ObjectCapabilityGroupId = 'feet' | 'hands' | 'carry';

export interface ObjectCapabilityGroupDef {
  id: ObjectCapabilityGroupId;
  label: string;
}

export interface ObjectCapabilityDef {
  id: StoryObjectInteractionCapability;
  group: ObjectCapabilityGroupId;
  label: string;
  shortLabel: string;
  description: string;
  defaultRole: StoryPropSetupRole;
  /** Best matching crossing mode when encountered along an Action Chain path */
  defaultPinObstacleMode?: StoryPinObstacleActionMode;
  /** Best matching Action Designer preset for fine-tuning */
  defaultActionDesignerId?: StoryActionDesignerId;
  /** Calm accent hex used for Action Chain link & badge styling */
  accentHex: string;
}

export const OBJECT_CAPABILITY_GROUPS: ReadonlyArray<ObjectCapabilityGroupDef> = [
  { id: 'feet', label: 'Feet / Legs' },
  { id: 'hands', label: 'Hands / Climbing' },
  { id: 'carry', label: 'Carry / Throw / Rest' },
];

export const OBJECT_CAPABILITY_DEFS: ReadonlyArray<ObjectCapabilityDef> = [
  // Feet / Legs
  {
    id: 'stepOver',
    group: 'feet',
    label: 'Step Over',
    shortLabel: 'Step Over',
    description: 'High-knee stride cleanly over low rocks, roots, or curbs.',
    defaultRole: 'obstacle',
    defaultPinObstacleMode: 'stepOver',
    defaultActionDesignerId: 'stepOver',
    accentHex: '#2BB673',
  },
  {
    id: 'stepOn',
    group: 'feet',
    label: 'Step On / Walk Across',
    shortLabel: 'Step On',
    description: 'Walk up onto flat logs, stones, ledges, or platforms.',
    defaultRole: 'surface',
    defaultPinObstacleMode: 'stepOver',
    defaultActionDesignerId: 'stepOver',
    accentHex: '#34D399',
  },
  {
    id: 'jumpOverStationary',
    group: 'feet',
    label: 'Jump Over (Standing)',
    shortLabel: 'Jump',
    description: 'Plant feet and hop vertically over a barrier.',
    defaultRole: 'obstacle',
    defaultPinObstacleMode: 'hopOver',
    defaultActionDesignerId: 'jumpOver',
    accentHex: '#F3C454',
  },
  {
    id: 'jumpOverRunning',
    group: 'feet',
    label: 'Jump Over (Running)',
    shortLabel: 'Run Jump',
    description: 'Carry forward momentum into a leaping hurdle.',
    defaultRole: 'obstacle',
    defaultPinObstacleMode: 'hopOver',
    defaultActionDesignerId: 'runningJump',
    accentHex: '#F59E0B',
  },
  {
    id: 'kick',
    group: 'feet',
    label: 'Kick',
    shortLabel: 'Kick',
    description: 'Walk to object and strike/kick it forward.',
    defaultRole: 'interactive',
    defaultPinObstacleMode: 'goAround',
    accentHex: '#FB7185',
  },
  {
    id: 'stairs',
    group: 'feet',
    label: 'Stairs (Up / Down)',
    shortLabel: 'Stairs',
    description: '2-point connector for ascending or descending steps.',
    defaultRole: 'surface',
    defaultPinObstacleMode: 'stepOver',
    accentHex: '#60A5FA',
  },

  // Hands / Climbing
  {
    id: 'vaultOver',
    group: 'hands',
    label: 'Vault Over',
    shortLabel: 'Vault',
    description: 'Hand-assisted tucked vault over fences, walls, or logs.',
    defaultRole: 'obstacle',
    defaultPinObstacleMode: 'vaultOver',
    defaultActionDesignerId: 'vaultOver',
    accentHex: '#FACC15',
  },
  {
    id: 'climbOnto',
    group: 'hands',
    label: 'Climb On Top Of',
    shortLabel: 'Climb Onto',
    description: 'Mantle and pull up onto waist-to-chest-high ledges.',
    defaultRole: 'obstacle',
    defaultPinObstacleMode: 'vaultOver',
    defaultActionDesignerId: 'climbOver',
    accentHex: '#38BDF8',
  },
  {
    id: 'climbVertical',
    group: 'hands',
    label: 'Climb Vertical Surface',
    shortLabel: 'Climb Wall',
    description: '2-point vertical climb up/down walls, cliffs, or trees.',
    defaultRole: 'obstacle',
    defaultPinObstacleMode: 'vaultOver',
    defaultActionDesignerId: 'climbOver',
    accentHex: '#818CF8',
  },
  {
    id: 'ladder',
    group: 'hands',
    label: 'Climb Ladder (Up / Down)',
    shortLabel: 'Ladder',
    description: 'Bottom-to-top rung climb connector.',
    defaultRole: 'interactive',
    defaultPinObstacleMode: 'goAround',
    defaultActionDesignerId: 'climbOver',
    accentHex: '#A78BFA',
  },
  {
    id: 'rope',
    group: 'hands',
    label: 'Climb Rope (Up / Down)',
    shortLabel: 'Rope',
    description: 'Hand-over-hand rope climb connector.',
    defaultRole: 'interactive',
    defaultPinObstacleMode: 'goAround',
    defaultActionDesignerId: 'climbOver',
    accentHex: '#C084FC',
  },
  {
    id: 'pushOpen',
    group: 'hands',
    label: 'Push / Open',
    shortLabel: 'Push/Open',
    description: 'Approach and push, pull, or open doors, gates, or crates.',
    defaultRole: 'interactive',
    defaultPinObstacleMode: 'goAround',
    accentHex: '#2DD4BF',
  },

  // Carry / Throw / Rest
  {
    id: 'pickup',
    group: 'carry',
    label: 'Pick Up / Carry',
    shortLabel: 'Pick Up',
    description: 'Walk within reach, open hand, grasp, and lift object.',
    defaultRole: 'handheld',
    defaultPinObstacleMode: 'goAround',
    accentHex: '#4ADE80',
  },
  {
    id: 'throwable',
    group: 'carry',
    label: 'Throwable (Pick Up & Throw)',
    shortLabel: 'Throw',
    description: 'Grasp object and launch toward a pinned target arc.',
    defaultRole: 'handheld',
    defaultPinObstacleMode: 'goAround',
    accentHex: '#F97316',
  },
  {
    id: 'sit',
    group: 'carry',
    label: 'Sit / Rest',
    shortLabel: 'Sit',
    description: 'Turn, step in front, and sit cleanly on the top surface.',
    defaultRole: 'seat',
    defaultPinObstacleMode: 'goAround',
    accentHex: '#E879F9',
  },
];

const CAPABILITY_BY_ID = new Map<StoryObjectInteractionCapability, ObjectCapabilityDef>(
  OBJECT_CAPABILITY_DEFS.map((d) => [d.id, d])
);

export function getObjectCapabilityDef(
  id?: StoryObjectInteractionCapability | null
): ObjectCapabilityDef | undefined {
  return id ? CAPABILITY_BY_ID.get(id) : undefined;
}

export function getObjectCapabilityLiveState(
  propSetup: StoryPropSetup | null | undefined,
  _linkedInChain = false
): 'live' | 'assigned' | 'none' {
  if (!propSetup?.capability) return 'none';
  if (propSetup.capabilityActive === false) return 'assigned';
  return 'live';
}

export function mapCapabilityToObstacleMode(
  capability?: StoryObjectInteractionCapability | null,
  fallback: StoryPinObstacleActionMode = 'stepOver'
): StoryPinObstacleActionMode {
  const def = getObjectCapabilityDef(capability);
  return def?.defaultPinObstacleMode ?? fallback;
}

/**
 * Resolves the smartest default crossing mode for an obstacle along an Action Chain path:
 * 1) Explicit user override on the path
 * 2) Object's live assigned capability from Object Properties
 * 3) Clearance assessment recommendation (height/depth vs leg length)
 * 4) Global fallback mode
 */
export function resolveObstacleCrossingMode(params: {
  propId?: string;
  overrideMap?: Record<string, StoryPinObstacleActionMode>;
  propCapability?: StoryObjectInteractionCapability | null;
  propCapabilityActive?: boolean;
  assessment?: ObstacleClearanceAssessment | null;
  fallbackMode?: StoryPinObstacleActionMode;
}): StoryPinObstacleActionMode {
  const {
    propId,
    overrideMap,
    propCapability,
    propCapabilityActive = true,
    assessment,
    fallbackMode = 'stepOver',
  } = params;
  if (propId && overrideMap && overrideMap[propId]) {
    return overrideMap[propId];
  }
  if (propCapability && propCapabilityActive !== false) {
    const def = getObjectCapabilityDef(propCapability);
    if (def?.defaultPinObstacleMode) return def.defaultPinObstacleMode;
  }
  if (assessment?.recommendedMode) {
    return assessment.recommendedMode;
  }
  return fallbackMode;
}

export const OBSTACLE_MODE_SHORT_LABELS: Record<StoryPinObstacleActionMode, string> = {
  stepOver: 'Step Over',
  hopOver: 'Jump',
  vaultOver: 'Vault',
  goAround: 'Around',
};
