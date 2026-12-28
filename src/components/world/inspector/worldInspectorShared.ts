import type React from 'react';
import type { MakerStore } from '../../../store/useMakerStore';
import type { FxLibraryTemplate } from '../../../data/fxEffectLibrary';
import type {
  BeamOrientation,
  BuildingMaterialId,
  BuildingShapeId,
  CurveGuideConfig,
  CurveGuidePresetId,
  DoorConfig,
  EntityMaterialVariant,
  FenceStyleId,
  FloraScatterSettings,
  LevelEntity,
  RoofStyleId,
  TerrainBrush,
  TerrainData,
  ViewportTool,
  VistaPropKind,
} from '../../../types/maker';
import type { AtmosphereSectionId } from '../../../utils/storage/editorPrefs';
import type { BridgePieceKind } from '../../../utils/terrain/roadBridges';

export interface ActiveBlockToolAdjustments {
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  edgeWear: number;
  rotation: number;
  scale: number;
  archStyle?: 'arched' | 'rectangular';
  windowStyle?: 'open' | 'barred' | 'shuttered' | 'paned';
  roofStyle?: RoofStyleId;
  roofMedievalTruss?: boolean;
  beamOrientation?: BeamOrientation;
  fenceStyle?: FenceStyleId;
  doorConfig?: DoorConfig;
  materialVariant?: EntityMaterialVariant;
}

export interface WorldDomainInspectorProps {
  store: MakerStore;
  activeTool: ViewportTool;
  setTool: (t: ViewportTool) => void;
  brush: TerrainBrush;
  setBrush: (b: TerrainBrush) => void;
  bridgePickActive?: boolean;
  setBridgePickActive?: (v: boolean) => void;
  bridgePickKind?: BridgePieceKind;
  setBridgePickKind?: (k: BridgePieceKind) => void;
  bridgeAnchorStart?: [number, number, number] | null;
  setBridgeAnchorStart?: (pt: [number, number, number] | null) => void;
  brushRadius: number;
  setBrushRadius: (r: number) => void;
  activeScatterAssetId: string;
  setScatterAssetId: (id: string) => void;
  addPaletteMode: 'blocks' | 'entities';
  activeBuildShape: BuildingShapeId | 'door' | 'rusticDoor';
  setActiveBuildShape: (s: BuildingShapeId | 'door' | 'rusticDoor') => void;
  activeBuildMaterial: BuildingMaterialId;
  setActiveBuildMaterial: (m: BuildingMaterialId) => void;
  keepToolAdjustments: boolean;
  toggleKeepToolAdjustments: () => void;
  activeBlockAdjustments: ActiveBlockToolAdjustments;
  setActiveBlockAdjustments: React.Dispatch<React.SetStateAction<ActiveBlockToolAdjustments>>;
  captureEntityIntoActiveTool: (ent: LevelEntity) => void;
  curveGuideEnabled: boolean;
  setCurveGuideEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  buildingCurve: CurveGuideConfig;
  setBuildingCurve: React.Dispatch<React.SetStateAction<CurveGuideConfig>>;
  curveSpan: number;
  setCurveSpan: (v: number) => void;
  curveBend: number;
  setCurveBend: (v: number) => void;
  curvePickMode: boolean;
  setCurvePickMode: React.Dispatch<React.SetStateAction<boolean>>;
  curveBlockCount: number;
  setCurveBlockCount: (v: number) => void;
  applyBuildingCurvePreset: (preset: CurveGuidePresetId, span?: number, bend?: number) => void;
  handleStampBuildingCurveBlocks: () => void;
  placementGhostSize: [number, number, number];
  onOpenChatBubbleForEntity: (entityId: string) => void;
  onTriggerFxBurst: (entityId: string) => void;
  onSaveEntityToFxLibrary: (entity: LevelEntity) => void;
  onAddVistaItem: (kind: VistaPropKind, customAssetId?: string, customLabel?: string) => void;
  atmosphereSection?: AtmosphereSectionId;
  allFxTemplates?: FxLibraryTemplate[];
  placeFxTemplateId?: string | null;
  onSelectPlaceFxTemplate?: (template: FxLibraryTemplate | null) => void;
  onQuickPlaceFxCenter?: (template: FxLibraryTemplate) => void;
  onDragStartFxTemplate?: (template: FxLibraryTemplate) => void;
  onDragEndFxTemplate?: () => void;
  isPlacingHero?: boolean;
  onStartPlaceHero?: () => void;
  embedded?: boolean;
}

export interface WorldInspectorPanelContext extends WorldDomainInspectorProps {
  terrain: TerrainData;
  floraCfg: FloraScatterSettings;
  patchFloraSettings: (updater: (cur: FloraScatterSettings) => FloraScatterSettings) => void;
  elevationLimit: number;
  highlightedCellCount: number;
  orderedCharacterIds: string[];
  asideScrollClass: string;
  asideWorldMapClass: string;
  controlHintBadge: string;
  focusEntityCamera: (ent: LevelEntity) => void;
}
