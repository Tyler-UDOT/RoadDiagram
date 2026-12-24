import type {
  CustomBlockTemplate,
  ProjectState,
  ScaleMode,
} from '../types/road';
import { createId } from '../utils/id';

const AUTOSAVE_KEY = 'roadcraft-ttc-studio-autosave-v1';
const CUSTOM_BLOCKS_KEY = 'roadcraft-ttc-studio-custom-blocks-v1';
const SAVED_DESIGNS_KEY = 'roadcraft-ttc-studio-saved-designs-v1';

export interface DesignFileMeta {
  name: string;
  description?: string;
  savedAt: string;
  blockCount: number;
  connectionCount: number;
  assetCount: number;
  sheetWidthIn: number;
  sheetHeightIn: number;
  scaleMode: ScaleMode;
}

export interface RoadCraftDesignFile {
  format: 'roadcraft-ttc-design';
  schemaVersion: 2;
  savedAt: string;
  meta: DesignFileMeta;
  project: ProjectState;
  customBlocks?: CustomBlockTemplate[];
}

export interface SavedDesignEntry {
  id: string;
  name: string;
  description?: string;
  savedAt: string;
  blockCount: number;
  connectionCount: number;
  assetCount: number;
  sheetWidthIn: number;
  sheetHeightIn: number;
  scaleMode: ScaleMode;
  project: ProjectState;
}

export interface ParsedDesignResult {
  project: ProjectState;
  customBlocks: CustomBlockTemplate[];
  meta: DesignFileMeta;
  warnings: string[];
}

export function slugifyFilename(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'road-diagram'
  );
}

export function normalizeProjectState(parsed: ProjectState): ProjectState {
  const s = (parsed.sheet ?? {}) as Partial<ProjectState['sheet']>;
  const validBlocks = Array.isArray(parsed.blocks)
    ? parsed.blocks.filter(
        (b) =>
          b &&
          typeof b === 'object' &&
          typeof b.id === 'string' &&
          typeof b.type === 'string' &&
          Number.isFinite(b.x) &&
          Number.isFinite(b.y),
      )
    : [];
  const blockIds = new Set(validBlocks.map((b) => b.id));
  const validConnections = Array.isArray(parsed.connections)
    ? parsed.connections.filter(
        (c) =>
          c &&
          typeof c === 'object' &&
          blockIds.has(c.fromBlockId) &&
          blockIds.has(c.toBlockId),
      )
    : [];

  return {
    ...parsed,
    version: 1,
    sheet: {
      title: s.title || 'Untitled Road Diagram',
      subtitle: s.subtitle ?? '',
      widthIn: Number.isFinite(s.widthIn) && (s.widthIn as number) >= 6 ? (s.widthIn as number) : 72,
      heightIn: Number.isFinite(s.heightIn) && (s.heightIn as number) >= 6 ? (s.heightIn as number) : 24,
      displayUnit: s.displayUnit === 'in' ? 'in' : 'ft',
      printedLaneWidthIn:
        Number.isFinite(s.printedLaneWidthIn) && (s.printedLaneWidthIn as number) >= 0.4
          ? (s.printedLaneWidthIn as number)
          : 2.5,
      visualStyle:
        s.visualStyle === 'vector' || s.visualStyle === 'engineering' ? s.visualStyle : 'textured',
      scaleMode:
        s.scaleMode === 'real_life' || s.scaleMode === 'fit_to_page' || s.scaleMode === 'tabletop'
          ? s.scaleMode
          : 'tabletop',
      uiMode: s.uiMode === 'engineer' ? 'engineer' : 'simple',
      standardsProfile: s.standardsProfile === 'fhwa' ? 'fhwa' : 'udot',
      defaultDwsColor: s.defaultDwsColor === 'charcoal' ? 'charcoal' : 'yellow',
      showTitleBlock: s.showTitleBlock ?? true,
      showScaleBar: s.showScaleBar ?? true,
      showStationTicks: s.showStationTicks ?? true,
      stationIntervalFt:
        s.stationIntervalFt === 25 ||
        s.stationIntervalFt === 50 ||
        s.stationIntervalFt === 100 ||
        s.stationIntervalFt === 200
          ? s.stationIntervalFt
          : 50,
      showWorkZones: s.showWorkZones ?? true,
      showTransitionBadges: s.showTransitionBadges ?? true,
      showBreakIndicators: s.showBreakIndicators ?? true,
      showRealDistanceCallouts: s.showRealDistanceCallouts ?? true,
      showRoadsideAssets: s.showRoadsideAssets ?? true,
      showSolutionOverlay: s.showSolutionOverlay ?? false,
      showDimensions: s.showDimensions ?? true,
      showEngineeringQa: s.showEngineeringQa ?? false,
      showUtilities: s.showUtilities ?? true,
      showLighting: s.showLighting ?? true,
      showBomTable: s.showBomTable ?? false,
      layerVisibility: s.layerVisibility && typeof s.layerVisibility === 'object' ? s.layerVisibility : undefined,
    },
    blocks: validBlocks,
    connections: validConnections,
    workZones: Array.isArray(parsed.workZones) ? parsed.workZones : [],
    assets: Array.isArray(parsed.assets) ? parsed.assets : [],
    dimensions: Array.isArray(parsed.dimensions) ? parsed.dimensions : [],
  };
}

export function buildDesignFile(
  project: ProjectState,
  opts?: {
    name?: string;
    description?: string;
    customBlocks?: CustomBlockTemplate[];
  },
): RoadCraftDesignFile {
  const normalized = normalizeProjectState(project);
  const now = new Date().toISOString();
  const name = opts?.name?.trim() || normalized.sheet.title || 'Untitled Road Diagram';
  const description = opts?.description ?? normalized.sheet.subtitle ?? '';
  const mergedProject: ProjectState = {
    ...normalized,
    sheet: {
      ...normalized.sheet,
      title: name,
      subtitle: description,
    },
  };

  return {
    format: 'roadcraft-ttc-design',
    schemaVersion: 2,
    savedAt: now,
    meta: {
      name,
      description,
      savedAt: now,
      blockCount: mergedProject.blocks.length,
      connectionCount: mergedProject.connections.length,
      assetCount: (mergedProject.assets ?? []).length,
      sheetWidthIn: mergedProject.sheet.widthIn,
      sheetHeightIn: mergedProject.sheet.heightIn,
      scaleMode: mergedProject.sheet.scaleMode,
    },
    project: mergedProject,
    customBlocks: opts?.customBlocks && opts.customBlocks.length > 0 ? opts.customBlocks : undefined,
  };
}

export function serializeDesignJson(
  project: ProjectState,
  opts?: {
    name?: string;
    description?: string;
    customBlocks?: CustomBlockTemplate[];
  },
): string {
  const envelope = buildDesignFile(project, opts);
  return JSON.stringify(envelope, null, 2);
}

export function saveProjectJson(
  project: ProjectState,
  filename?: string,
  opts?: {
    name?: string;
    description?: string;
    customBlocks?: CustomBlockTemplate[];
  },
): void {
  const json = serializeDesignJson(project, opts);
  const baseName = filename || `${slugifyFilename(opts?.name || project.sheet.title)}.roadmat.json`;
  const finalName = baseName.endsWith('.roadmat.json') ? baseName : `${baseName}.roadmat.json`;
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = finalName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Parses either a v2 RoadCraftDesignFile envelope or a legacy v1 ProjectState JSON string.
 * Validates geometry, strips dangling connections, and returns rich preview metadata.
 */
export function parseDesignJson(rawText: string): ParsedDesignResult {
  let raw: unknown;
  try {
    raw = JSON.parse(rawText);
  } catch {
    throw new Error('File is not valid JSON.');
  }

  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid design file: expected a JSON object.');
  }

  const obj = raw as Record<string, unknown>;
  const warnings: string[] = [];

  let candidateProject: ProjectState | null = null;
  let customBlocks: CustomBlockTemplate[] = [];
  let savedAt = new Date().toISOString();
  let metaName = '';
  let metaDesc = '';

  if (obj.format === 'roadcraft-ttc-design' && obj.project && typeof obj.project === 'object') {
    candidateProject = obj.project as ProjectState;
    if (Array.isArray(obj.customBlocks)) {
      customBlocks = obj.customBlocks as CustomBlockTemplate[];
    }
    if (typeof obj.savedAt === 'string') savedAt = obj.savedAt;
    if (obj.meta && typeof obj.meta === 'object') {
      const m = obj.meta as Partial<DesignFileMeta>;
      if (typeof m.name === 'string') metaName = m.name;
      if (typeof m.description === 'string') metaDesc = m.description;
    }
  } else if (obj.sheet && Array.isArray(obj.blocks)) {
    candidateProject = raw as ProjectState;
    warnings.push('Upgraded v1 project file to v2 format automatically.');
  } else {
    throw new Error('Unrecognized file format. Please select a .roadmat.json design file.');
  }

  if (!candidateProject.sheet || !Array.isArray(candidateProject.blocks)) {
    throw new Error('Design file is missing required sheet or blocks data.');
  }

  const rawBlockCount = candidateProject.blocks.length;
  const rawConnCount = Array.isArray(candidateProject.connections) ? candidateProject.connections.length : 0;
  const normalized = normalizeProjectState(candidateProject);

  if (normalized.blocks.length < rawBlockCount) {
    warnings.push(`Skipped ${rawBlockCount - normalized.blocks.length} invalid block entry.`);
  }
  if (normalized.connections.length < rawConnCount) {
    warnings.push(`Cleaned ${rawConnCount - normalized.connections.length} dangling connection(s).`);
  }

  const meta: DesignFileMeta = {
    name: metaName || normalized.sheet.title || 'Imported Road Diagram',
    description: metaDesc || normalized.sheet.subtitle || '',
    savedAt,
    blockCount: normalized.blocks.length,
    connectionCount: normalized.connections.length,
    assetCount: (normalized.assets ?? []).length,
    sheetWidthIn: normalized.sheet.widthIn,
    sheetHeightIn: normalized.sheet.heightIn,
    scaleMode: normalized.sheet.scaleMode,
  };

  return {
    project: normalized,
    customBlocks,
    meta,
    warnings,
  };
}

export function loadDesignFile(file: File): Promise<ParsedDesignResult> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        resolve(parseDesignJson(String(reader.result)));
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error('Failed to read design file from disk.'));
    reader.readAsText(file);
  });
}

export async function loadProjectJson(file: File): Promise<ProjectState> {
  const res = await loadDesignFile(file);
  return res.project;
}

// ---------------------------------------------------------------------------
// Local Autosave
// ---------------------------------------------------------------------------
export function writeAutosave(project: ProjectState): void {
  try {
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(project));
  } catch {
    // ignore storage quota errors
  }
}

export function readAutosave(): ProjectState | null {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ProjectState;
    if (parsed && parsed.sheet && Array.isArray(parsed.blocks) && parsed.blocks.length > 0) {
      return normalizeProjectState(parsed);
    }
    return null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Saved Designs Library (Browser localStorage for resuming multiple designs)
// ---------------------------------------------------------------------------
export function listSavedDesigns(): SavedDesignEntry[] {
  try {
    const raw = localStorage.getItem(SAVED_DESIGNS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((d) => d && typeof d.id === 'string' && d.project && d.project.sheet)
      .sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
  } catch {
    return [];
  }
}

function writeSavedDesigns(entries: SavedDesignEntry[]): void {
  try {
    localStorage.setItem(SAVED_DESIGNS_KEY, JSON.stringify(entries));
  } catch {
    // ignore storage quota errors
  }
}

export function saveDesignToLibrary(
  project: ProjectState,
  name: string,
  description = '',
  existingId?: string,
): { entry: SavedDesignEntry; all: SavedDesignEntry[] } {
  const normalized = normalizeProjectState(project);
  const cleanName = name.trim() || normalized.sheet.title || 'Untitled Road Diagram';
  const cleanDesc = description.trim();
  const stampedProject: ProjectState = {
    ...normalized,
    sheet: {
      ...normalized.sheet,
      title: cleanName,
      subtitle: cleanDesc || normalized.sheet.subtitle,
    },
  };

  const entry: SavedDesignEntry = {
    id: existingId || createId('dsn'),
    name: cleanName,
    description: cleanDesc,
    savedAt: new Date().toISOString(),
    blockCount: stampedProject.blocks.length,
    connectionCount: stampedProject.connections.length,
    assetCount: (stampedProject.assets ?? []).length,
    sheetWidthIn: stampedProject.sheet.widthIn,
    sheetHeightIn: stampedProject.sheet.heightIn,
    scaleMode: stampedProject.sheet.scaleMode,
    project: stampedProject,
  };

  const current = listSavedDesigns();
  const next = [entry, ...current.filter((d) => d.id !== entry.id)].slice(0, 30);
  writeSavedDesigns(next);
  return { entry, all: next };
}

export function deleteSavedDesign(id: string): SavedDesignEntry[] {
  const next = listSavedDesigns().filter((d) => d.id !== id);
  writeSavedDesigns(next);
  return next;
}

// ---------------------------------------------------------------------------
// Custom "My Blocks" Library
// ---------------------------------------------------------------------------
export function readCustomBlocks(): CustomBlockTemplate[] {
  try {
    const raw = localStorage.getItem(CUSTOM_BLOCKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeCustomBlocks(templates: CustomBlockTemplate[]): void {
  try {
    localStorage.setItem(CUSTOM_BLOCKS_KEY, JSON.stringify(templates));
  } catch {
    // ignore storage errors
  }
}

export function mergeCustomBlocks(
  existing: CustomBlockTemplate[],
  incoming: CustomBlockTemplate[],
): CustomBlockTemplate[] {
  if (incoming.length === 0) return existing;
  const seen = new Set(existing.map((t) => `${t.name.toLowerCase()}::${t.block.type}`));
  const merged = [...existing];
  for (const tpl of incoming) {
    const key = `${(tpl.name || '').toLowerCase()}::${tpl.block?.type}`;
    if (!seen.has(key) && tpl.block) {
      merged.push(tpl);
      seen.add(key);
    }
  }
  return merged;
}
