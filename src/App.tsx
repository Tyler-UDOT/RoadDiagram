import { CheckCircle2, Upload } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CanvasViewport } from './components/CanvasViewport';
import { CommandPaletteModal, type CommandPaletteAction } from './components/CommandPaletteModal';
import { CorridorWizardModal } from './components/CorridorWizardModal';
import { DesignLibraryModal, type DesignModalTab } from './components/DesignLibraryModal';
const ExportModal = lazy(() => import('./components/ExportModal').then((m) => ({ default: m.ExportModal })));
import { GettingStartedModal } from './components/GettingStartedModal';
import { LeftPalette } from './components/LeftPalette';
import { QuickActionBar } from './components/QuickActionBar';
import { RightInspector } from './components/RightInspector';
import { TopBar } from './components/TopBar';
import { generateMutcdTtcSetup, snapAssetToNearestRoadside } from './engine/autoTtc';
import { spawnExtensionFromPort } from './engine/corridorBuilder';
import type { PortExtensionOptionId } from './engine/corridorBuilder';
import { propagateLinkedSync, syncEntireCorridor } from './engine/corridorGraph';
import { getBlockPorts } from './engine/ports';
import { computeEffectiveSheetScale } from './engine/scaleEngine';
import {
  centerNetworkOffsets,
  createConnection,
  findSnapCandidate,
  reconcileConnections,
} from './engine/snapAndConnect';
import { downloadDxfFile } from './export/exportDxf';
import { downloadSvgFile } from './export/exportSvg';
import {
  deleteSavedDesign,
  listSavedDesigns,
  loadDesignFile,
  mergeCustomBlocks,
  readAutosave,
  readCustomBlocks,
  saveDesignToLibrary,
  writeAutosave,
  writeCustomBlocks,
  type ParsedDesignResult,
  type SavedDesignEntry,
} from './export/projectIo';
import { LazyBoundary } from './components/LazyBoundary';
import { prewarmTextureBundle } from './engine/textures';
import { RoadMapSvg } from './renderer/RoadMapSvg';
import {
  type BuilderCategory,
  createBlankProject,
  createDefaultBlock,
  createRoadsideAsset,
  createWorkZoneOverlay,
  nextId,
  PRESETS,
} from './standards/presets';
import { runUdotComplianceCheck } from './standards/validator';
import type {
  BlockType,
  Connection,
  CustomBlockTemplate,
  DimensionCallout,
  EntranceRampType,
  ExitRampType,
  IntersectionLegKey,
  PortId,
  ProjectState,
  RoadBlock,
  RoadsideAsset,
  RoadsideAssetKind,
  ScaleMode,
  SelectionState,
  SheetSettings,
  WorkZoneKind,
  WorkZoneOverlay,
} from './types/road';

const EMPTY_ASSETS: RoadsideAsset[] = [];
const EMPTY_DIMENSIONS: DimensionCallout[] = [];

export function App() {
  const [priorAutosave] = useState<ProjectState | null>(() => {
    const saved = readAutosave();
    return saved && saved.blocks.length > 0 ? saved : null;
  });
  const [project, setProject] = useState<ProjectState>(() => createBlankProject());
  const [gettingStartedOpen, setGettingStartedOpen] = useState(true);
  const [wizardCategory, setWizardCategory] = useState<BuilderCategory>('intersection');
  const [historyPast, setHistoryPast] = useState<ProjectState[]>([]);
  const [historyFuture, setHistoryFuture] = useState<ProjectState[]>([]);
  const [selection, setSelection] = useState<SelectionState>(null);
  const [customBlocks, setCustomBlocks] = useState<CustomBlockTemplate[]>(() => readCustomBlocks());
  const [savedDesigns, setSavedDesigns] = useState<SavedDesignEntry[]>(() => listSavedDesigns());
  const [activeDesignId, setActiveDesignId] = useState<string | null>(null);
  const [designModalOpen, setDesignModalOpen] = useState(false);
  const [designModalTab, setDesignModalTab] = useState<DesignModalTab>('save');
  const [pendingDropImport, setPendingDropImport] = useState<ParsedDesignResult | null>(null);
  const [isWindowFileDrag, setIsWindowFileDrag] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [includeSolutionOnExport, setIncludeSolutionOnExport] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [dimToolActive, setDimToolActive] = useState(false);
  const [pendingDimStart, setPendingDimStart] = useState<{ x: number; y: number } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const fitRef = useRef<(() => void) | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const fileDragCounterRef = useRef(0);
  const allowAutosaveRef = useRef(false);

  const assets = project.assets ?? EMPTY_ASSETS;
  const dimensions = project.dimensions ?? EMPTY_DIMENSIONS;

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    prewarmTextureBundle();
  }, []);

  useEffect(() => {
    // Keep prior autosave intact while user sits on the initial blank Getting Started screen
    if (!allowAutosaveRef.current && project.blocks.length === 0) return;
    // Debounce longer (drags mutate project every frame) and serialize during idle time
    // so JSON.stringify never competes with pointer handling.
    let idleId: number | undefined;
    const t = window.setTimeout(() => {
      const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number })
        .requestIdleCallback;
      if (ric) idleId = ric(() => writeAutosave(project), { timeout: 2000 });
      else writeAutosave(project);
    }, 700);
    return () => {
      window.clearTimeout(t);
      if (idleId !== undefined) (window as unknown as { cancelIdleCallback?: (n: number) => void }).cancelIdleCallback?.(idleId);
    };
  }, [project]);

  const commitProject = useCallback((next: ProjectState, recordHistory = true) => {
    allowAutosaveRef.current = true;
    setProject((curr) => {
      if (recordHistory) {
        setHistoryPast((past) => [...past.slice(-29), curr]);
        setHistoryFuture([]);
      }
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0) return past;
      const prev = past[past.length - 1];
      setHistoryFuture((f) => [project, ...f.slice(0, 29)]);
      setProject(prev);
      setSelection(null);
      return past.slice(0, -1);
    });
  }, [project]);

  const handleRedo = useCallback(() => {
    setHistoryFuture((future) => {
      if (future.length === 0) return future;
      const next = future[0];
      setHistoryPast((p) => [...p.slice(-29), project]);
      setProject(next);
      setSelection(null);
      return future.slice(1);
    });
  }, [project]);

  const handleUpdateSheet = useCallback(
    (patch: Partial<SheetSettings>) => {
      commitProject({ ...project, sheet: { ...project.sheet, ...patch } }, false);
    },
    [project, commitProject],
  );

  const handleChangeScaleMode = useCallback(
    (mode: ScaleMode) => {
      commitProject({ ...project, sheet: { ...project.sheet, scaleMode: mode } }, true);
      notify(
        mode === 'fit_to_page'
          ? 'Fit-to-Page Scale: entire network auto-scaled to printout'
          : mode === 'real_life'
            ? 'Real-Life 1:1 Scale active'
            : 'Tabletop Training Scale active (miniature lane width locked)',
      );
    },
    [project, commitProject, notify],
  );

  const handleLoadPreset = useCallback(
    (presetId: string) => {
      const preset = PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      const built = preset.build();
      commitProject({
        ...built,
        sheet: {
          ...built.sheet,
          visualStyle: project.sheet.visualStyle,
          uiMode: project.sheet.uiMode,
        },
      });
      setSelection(null);
      notify(`Loaded preset: ${preset.name}`);
      setTimeout(() => fitRef.current?.(), 40);
    },
    [project.sheet.visualStyle, project.sheet.uiMode, commitProject, notify],
  );

  const handleUpdateBlock = useCallback(
    (id: string, updater: (b: RoadBlock) => RoadBlock) => {
      const updatedBlocks = project.blocks.map((b) => (b.id === id ? updater(b) : b));
      const syncedBlocks = propagateLinkedSync(updatedBlocks, project.connections, id);
      const reconciled = reconcileConnections(syncedBlocks, project.connections, id);
      commitProject({
        ...project,
        blocks: reconciled.blocks,
        connections: reconciled.connections,
      });
    },
    [project, commitProject],
  );

  const handleResizeBlock = useCallback(
    (blockId: string, newLength: number, commit = false) => {
      setProject((curr) => {
        const updated = curr.blocks.map((b) => (b.id === blockId ? { ...b, length: newLength } : b));
        const rec = reconcileConnections(updated, curr.connections, blockId);
        if (commit) {
          setHistoryPast((p) => [...p.slice(-29), curr]);
          setHistoryFuture([]);
        }
        return { ...curr, blocks: rec.blocks, connections: rec.connections };
      });
    },
    [],
  );

  const handleResizeTurnPocket = useCallback(
    (blockId: string, legKey: IntersectionLegKey, newBayLengthFt: number, commit = false) => {
      setProject((curr) => {
        const updated = curr.blocks.map((b) => {
          if (b.id !== blockId || !b.legs?.[legKey]) return b;
          return {
            ...b,
            legs: {
              ...b.legs,
              [legKey]: {
                ...b.legs[legKey],
                turnBayLengthFt: newBayLengthFt,
              },
            },
          };
        });
        if (commit) {
          setHistoryPast((p) => [...p.slice(-29), curr]);
          setHistoryFuture([]);
        }
        return { ...curr, blocks: updated };
      });
    },
    [],
  );

  const handleExtendPort = useCallback(
    (blockId: string, portId: PortId, optionId: PortExtensionOptionId) => {
      const srcBlock = project.blocks.find((b) => b.id === blockId);
      if (!srcBlock) return;
      const spawned = spawnExtensionFromPort(srcBlock, portId, optionId);
      if (!spawned) return;
      const nextBlocks = [...project.blocks, spawned.block];
      const nextConns = [...project.connections, spawned.connection];
      const rec = reconcileConnections(nextBlocks, nextConns);
      commitProject({ ...project, blocks: rec.blocks, connections: rec.connections });
      setSelection({ type: 'block', id: spawned.block.id });
      notify(
        spawned.connection.syncMode === 'linked'
          ? `Extended ${portId} leg (linked flush)`
          : `Extended ${portId} leg (${spawned.connection.spec.summary})`,
      );
    },
    [project, commitProject, notify],
  );

  const handleSkewIntersection = useCallback(
    (blockId: string, newSkewDeg: number, commit = false) => {
      setProject((curr) => {
        const updated = curr.blocks.map((b) =>
          b.id === blockId ? { ...b, skewAngleDeg: newSkewDeg } : b,
        );
        const rec = reconcileConnections(updated, curr.connections, blockId);
        if (commit) {
          setHistoryPast((p) => [...p.slice(-29), curr]);
          setHistoryFuture([]);
        }
        return { ...curr, blocks: rec.blocks, connections: rec.connections };
      });
    },
    [],
  );

  const handleCurbRadiusIntersection = useCallback(
    (blockId: string, newRadiusFt: number, commit = false) => {
      setProject((curr) => {
        const updated = curr.blocks.map((b) => {
          if (b.id !== blockId || !b.legs) return b;
          return {
            ...b,
            legs: {
              west: { ...b.legs.west, curbRadiusFt: newRadiusFt },
              east: { ...b.legs.east, curbRadiusFt: newRadiusFt },
              north: { ...b.legs.north, curbRadiusFt: newRadiusFt },
              south: { ...b.legs.south, curbRadiusFt: newRadiusFt },
            },
          };
        });
        if (commit) {
          setHistoryPast((p) => [...p.slice(-29), curr]);
          setHistoryFuture([]);
        }
        return { ...curr, blocks: updated };
      });
    },
    [],
  );

  const handleSyncCorridor = useCallback(
    (blockId: string) => {
      const synced = syncEntireCorridor(project.blocks, project.connections, blockId);
      const rec = reconcileConnections(synced.blocks, synced.connections);
      commitProject({ ...project, blocks: rec.blocks, connections: rec.connections });
      notify('Synced cross-section across entire corridor (0.0 ft flush)');
    },
    [project, commitProject, notify],
  );

  const handleMoveDriveway = useCallback((blockId: string, drivewayId: string, newOffsetRatio: number) => {
    setProject((curr) => ({
      ...curr,
      blocks: curr.blocks.map((b) =>
        b.id === blockId
          ? {
              ...b,
              driveways: (b.driveways ?? []).map((dw) =>
                dw.id === drivewayId ? { ...dw, offsetRatio: newOffsetRatio } : dw,
              ),
            }
          : b,
      ),
    }));
  }, []);

  const handleDeleteBlock = useCallback(
    (id: string) => {
      const idsToDelete = new Set<string>([id]);
      if (selection?.type === 'block' && (selection.id === id || selection.extraIds?.includes(id))) {
        idsToDelete.add(selection.id);
        for (const ex of selection.extraIds ?? []) idsToDelete.add(ex);
      }
      const nextBlocks = project.blocks.filter((b) => !idsToDelete.has(b.id));
      const nextConns = project.connections.filter(
        (c) => !idsToDelete.has(c.fromBlockId) && !idsToDelete.has(c.toBlockId),
      );
      commitProject({ ...project, blocks: nextBlocks, connections: nextConns });
      setSelection(null);
      notify(idsToDelete.size > 1 ? `Removed ${idsToDelete.size} blocks` : 'Block removed');
    },
    [project, selection, commitProject, notify],
  );

  const handleDuplicateBlock = useCallback(
    (blockId: string) => {
      const orig = project.blocks.find((b) => b.id === blockId);
      if (!orig) return;
      const copy: RoadBlock = JSON.parse(JSON.stringify(orig));
      copy.id = nextId('dup');
      copy.x += 24;
      copy.y += 24;
      copy.label = `${orig.label} (Copy)`;
      commitProject({ ...project, blocks: [...project.blocks, copy] });
      setSelection({ type: 'block', id: copy.id });
      notify(`Duplicated ${orig.label}`);
    },
    [project, commitProject, notify],
  );

  const handleSaveCustomBlock = useCallback(
    (blockId: string) => {
      const orig = project.blocks.find((b) => b.id === blockId);
      if (!orig) return;
      const { id: _id, x: _x, y: _y, ...rest } = JSON.parse(JSON.stringify(orig)) as RoadBlock;
      const tpl: CustomBlockTemplate = {
        id: nextId('tpl'),
        name: orig.label || orig.type,
        savedAt: new Date().toISOString(),
        block: rest,
      };
      const next = [tpl, ...customBlocks];
      setCustomBlocks(next);
      writeCustomBlocks(next);
      notify(`Saved "${tpl.name}" to My Blocks`);
    },
    [project.blocks, customBlocks, notify],
  );

  const handleDeleteCustomBlock = useCallback(
    (tplId: string) => {
      const next = customBlocks.filter((t) => t.id !== tplId);
      setCustomBlocks(next);
      writeCustomBlocks(next);
      notify('Removed saved block');
    },
    [customBlocks, notify],
  );

  const handleMoveBlocks = useCallback(
    (ids: string[], dx: number, dy: number, commit = false) => {
      const idSet = new Set(ids);
      setProject((curr) => {
        const nextBlocks = curr.blocks.map((b) =>
          idSet.has(b.id) ? { ...b, x: b.x + dx, y: b.y + dy } : b,
        );
        if (!commit) {
          return { ...curr, blocks: nextBlocks };
        }
        // Single-block drag release: try magnetic snap!
        if (ids.length === 1) {
          const blockId = ids[0];
          const moving = nextBlocks.find((b) => b.id === blockId);
          if (moving) {
            const snap = findSnapCandidate(moving, nextBlocks, curr.connections, 22);
            if (snap) {
              const snappedBlocks = nextBlocks.map((b) =>
                b.id === blockId ? { ...b, x: snap.snappedX, y: snap.snappedY } : b,
              );
              const fromBlk = snappedBlocks.find((b) => b.id === snap.fromBlockId);
              const toBlk = snappedBlocks.find((b) => b.id === snap.toBlockId);
              const newConn =
                fromBlk && toBlk ? createConnection(fromBlk, snap.fromPortId, toBlk, snap.toPortId) : null;
              const nextConns = newConn ? [...curr.connections, newConn] : curr.connections;
              const reconciled = reconcileConnections(snappedBlocks, nextConns);
              if (newConn) {
                notify(
                  newConn.spec.kind === 'flush' ? 'Snapped flush!' : `Auto-connected: ${newConn.spec.summary}`,
                );
              }
              setHistoryPast((p) => [...p.slice(-29), curr]);
              setHistoryFuture([]);
              return { ...curr, blocks: reconciled.blocks, connections: reconciled.connections };
            }
          }
        }
        setHistoryPast((p) => [...p.slice(-29), curr]);
        setHistoryFuture([]);
        return { ...curr, blocks: nextBlocks };
      });
    },
    [notify],
  );

  const handleCenterNetwork = useCallback(() => {
    const eff = computeEffectiveSheetScale(project.sheet, project.blocks, project.workZones, assets, dimensions);
    const { dx, dy } = centerNetworkOffsets(project.blocks, eff.viewBoxWidthFt, eff.viewBoxHeightFt);
    const offX = eff.viewBoxX + dx;
    const offY = eff.viewBoxY + dy;
    commitProject({
      ...project,
      blocks: project.blocks.map((b) => ({ ...b, x: b.x + offX, y: b.y + offY })),
      workZones: project.workZones.map((w) => ({ ...w, x: w.x + offX, y: w.y + offY })),
      assets: assets.map((a) => ({ ...a, x: a.x + offX, y: a.y + offY })),
      dimensions: dimensions.map((d) => ({
        ...d,
        x1: d.x1 + offX,
        y1: d.y1 + offY,
        x2: d.x2 + offX,
        y2: d.y2 + offY,
      })),
    });
    notify('Centered network on sheet');
  }, [project, assets, dimensions, commitProject, notify]);

  const handleMoveWorkZone = useCallback((wzId: string, x: number, y: number, commit = false) => {
    setProject((curr) => {
      const nextWz = curr.workZones.map((w) => (w.id === wzId ? { ...w, x, y } : w));
      if (commit) {
        setHistoryPast((p) => [...p.slice(-29), curr]);
        setHistoryFuture([]);
      }
      return { ...curr, workZones: nextWz };
    });
  }, []);

  const handleMoveAsset = useCallback((assetId: string, x: number, y: number, commit = false) => {
    setProject((curr) => {
      const nextAssets = (curr.assets ?? []).map((a) => (a.id === assetId ? { ...a, x, y } : a));
      if (commit) {
        setHistoryPast((p) => [...p.slice(-29), curr]);
        setHistoryFuture([]);
      }
      return { ...curr, assets: nextAssets };
    });
  }, []);

  const appendBlock = useCallback(
    (newBlock: RoadBlock, dropWorld?: { x: number; y: number }) => {
      const occupied = new Set<string>();
      for (const c of project.connections) {
        occupied.add(`${c.fromBlockId}:${c.fromPortId}`);
        occupied.add(`${c.toBlockId}:${c.toPortId}`);
      }

      if (dropWorld) {
        newBlock.x = dropWorld.x;
        newBlock.y = dropWorld.y;
        const snap = findSnapCandidate(newBlock, project.blocks, project.connections, 26);
        if (snap) {
          newBlock.x = snap.snappedX;
          newBlock.y = snap.snappedY;
          const nextBlocks = [...project.blocks, newBlock];
          const fromBlk = nextBlocks.find((b) => b.id === snap.fromBlockId);
          const newConn = fromBlk ? createConnection(fromBlk, snap.fromPortId, newBlock, snap.toPortId) : null;
          const nextConns = newConn ? [...project.connections, newConn] : project.connections;
          const rec = reconcileConnections(nextBlocks, nextConns);
          commitProject({ ...project, blocks: rec.blocks, connections: rec.connections });
          setSelection({ type: 'block', id: newBlock.id });
          notify(newConn ? `Auto-connected: ${newConn.spec.summary}` : `Added ${newBlock.label}`);
          return;
        }
        commitProject({ ...project, blocks: [...project.blocks, newBlock] });
        setSelection({ type: 'block', id: newBlock.id });
        notify(`Placed ${newBlock.label}`);
        return;
      }

      let rightmostPort: ReturnType<typeof getBlockPorts>[number] | null = null;
      for (const b of project.blocks) {
        for (const p of getBlockPorts(b)) {
          if (occupied.has(`${p.blockId}:${p.portId}`)) continue;
          if (Math.abs(p.angleDeg - 0) > 25 && Math.abs(p.angleDeg - 360) > 25) continue;
          if (!rightmostPort || p.x > rightmostPort.x) rightmostPort = p;
        }
      }

      if (rightmostPort) {
        const fromBlk = project.blocks.find((b) => b.id === rightmostPort!.blockId)!;
        const westPort = getBlockPorts(newBlock).find((p) => p.portId === 'west');
        if (westPort) {
          const tempConn = createConnection(fromBlk, rightmostPort.portId, newBlock, 'west');
          const gap = tempConn?.spec.recommendedLengthFt ?? 0;
          newBlock.x = rightmostPort.x + gap + newBlock.length / 2;
          newBlock.y = rightmostPort.y;
          const nextBlocks = [...project.blocks, newBlock];
          const finalConn = createConnection(fromBlk, rightmostPort.portId, newBlock, 'west');
          const nextConns = finalConn ? [...project.connections, finalConn] : project.connections;
          const rec = reconcileConnections(nextBlocks, nextConns);
          commitProject({ ...project, blocks: rec.blocks, connections: rec.connections });
          setSelection({ type: 'block', id: newBlock.id });
          notify(
            finalConn && finalConn.spec.kind !== 'flush'
              ? `Appended ${newBlock.label} (${finalConn.spec.summary})`
              : `Appended ${newBlock.label}`,
          );
          return;
        }
      }

      commitProject({ ...project, blocks: [...project.blocks, newBlock] });
      setSelection({ type: 'block', id: newBlock.id });
      notify(`Added ${newBlock.label}`);
    },
    [project, commitProject, notify],
  );

  const handleAddBlock = useCallback(
    (
      type: BlockType,
      opts?: { exitRampDesign?: ExitRampType; entranceRampDesign?: EntranceRampType },
      dropWorld?: { x: number; y: number },
    ) => {
      const eff = computeEffectiveSheetScale(project.sheet, project.blocks, project.workZones, assets, dimensions);
      const nb = createDefaultBlock(
        type,
        dropWorld?.x ?? eff.viewBoxX + eff.viewBoxWidthFt / 2,
        dropWorld?.y ?? eff.viewBoxY + eff.viewBoxHeightFt / 2,
        opts,
      );
      appendBlock(nb, dropWorld);
    },
    [project, assets, dimensions, appendBlock],
  );

  const handleAddCustomBlock = useCallback(
    (tpl: CustomBlockTemplate) => {
      const eff = computeEffectiveSheetScale(project.sheet, project.blocks, project.workZones, assets, dimensions);
      const nb: RoadBlock = {
        ...JSON.parse(JSON.stringify(tpl.block)),
        id: nextId('my'),
        x: eff.viewBoxX + eff.viewBoxWidthFt / 2,
        y: eff.viewBoxY + eff.viewBoxHeightFt / 2,
      };
      appendBlock(nb);
    },
    [project, assets, dimensions, appendBlock],
  );

  const handleAddWorkZone = useCallback(
    (kind: WorkZoneKind, dropWorld?: { x: number; y: number }) => {
      const eff = computeEffectiveSheetScale(project.sheet, project.blocks, project.workZones, assets, dimensions);
      const wz = createWorkZoneOverlay(
        kind,
        dropWorld?.x ?? eff.viewBoxX + eff.viewBoxWidthFt / 2,
        dropWorld?.y ?? eff.viewBoxY + eff.viewBoxHeightFt / 2,
      );
      commitProject({
        ...project,
        sheet: { ...project.sheet, showWorkZones: true },
        workZones: [...project.workZones, wz],
      });
      setSelection({ type: 'workzone', id: wz.id });
      notify(`Added ${wz.label}`);
    },
    [project, assets, dimensions, commitProject, notify],
  );

  const handleAddAsset = useCallback(
    (kind: RoadsideAssetKind, dropWorld?: { x: number; y: number }) => {
      const eff = computeEffectiveSheetScale(project.sheet, project.blocks, project.workZones, assets, dimensions);
      const rawX = dropWorld?.x ?? eff.viewBoxX + eff.viewBoxWidthFt / 2;
      const rawY = dropWorld?.y ?? eff.viewBoxY + eff.viewBoxHeightFt / 2;
      const snapped = snapAssetToNearestRoadside(project.blocks, rawX, rawY, kind);
      const ast = createRoadsideAsset(kind, snapped.x, snapped.y);
      ast.rotation = snapped.rotation;
      commitProject({
        ...project,
        sheet: {
          ...project.sheet,
          showRoadsideAssets: true,
          showSolutionOverlay: ast.isSolutionDevice ? true : project.sheet.showSolutionOverlay,
        },
        assets: [...assets, ast],
      });
      setSelection({ type: 'asset', id: ast.id });
      notify(
        `Placed ${ast.label}${snapped.snapped ? ' (snapped facing traffic)' : ''}${ast.isSolutionDevice ? ' · Solution Layer' : ''}`,
      );
    },
    [project, assets, dimensions, commitProject, notify],
  );

  const handleAutoBuildTtc = useCallback(
    (wzId: string) => {
      const wz = project.workZones.find((w) => w.id === wzId);
      if (!wz) return;
      const gen = generateMutcdTtcSetup(wz, project.blocks);
      commitProject({
        ...project,
        sheet: {
          ...project.sheet,
          showRoadsideAssets: true,
          showSolutionOverlay: true,
        },
        assets: [...assets, ...gen.assets],
      });
      notify(gen.summary);
    },
    [project, assets, commitProject, notify],
  );

  const handleCanvasWorldClick = useCallback(
    (wx: number, wy: number) => {
      if (!dimToolActive) return;
      if (!pendingDimStart) {
        setPendingDimStart({ x: wx, y: wy });
        notify('Click second point to finish CAD dimension callout');
      } else {
        const dist = Math.hypot(wx - pendingDimStart.x, wy - pendingDimStart.y);
        const newDim: DimensionCallout = {
          id: nextId('dim'),
          x1: pendingDimStart.x,
          y1: pendingDimStart.y,
          x2: wx,
          y2: wy,
          label: `${dist.toFixed(1)}'`,
          offsetFt: -12,
          color: '#D81B60',
        };
        commitProject({
          ...project,
          sheet: { ...project.sheet, showDimensions: true },
          dimensions: [...dimensions, newDim],
        });
        setPendingDimStart(null);
        setDimToolActive(false);
        setSelection({ type: 'dimension', id: newDim.id });
        notify(`Placed dimension callout (${dist.toFixed(1)}')`);
      }
    },
    [dimToolActive, pendingDimStart, project, dimensions, commitProject, notify],
  );

  const handleUpdateConnection = useCallback(
    (id: string, patch: Partial<Connection>) => {
      const nextConns = project.connections.map((c) => (c.id === id ? { ...c, ...patch } : c));
      const targetConn = nextConns.find((c) => c.id === id);
      const syncedBlocks =
        patch.syncMode === 'linked' && targetConn
          ? propagateLinkedSync(project.blocks, nextConns, targetConn.fromBlockId)
          : project.blocks;
      const rec = reconcileConnections(syncedBlocks, nextConns);
      commitProject({ ...project, blocks: rec.blocks, connections: rec.connections });
    },
    [project, commitProject],
  );

  const handleDeleteConnection = useCallback(
    (id: string) => {
      commitProject({ ...project, connections: project.connections.filter((c) => c.id !== id) });
      setSelection(null);
      notify('Disconnected blocks');
    },
    [project, commitProject, notify],
  );

  const handleUpdateWorkZone = useCallback(
    (id: string, patch: Partial<WorkZoneOverlay>) => {
      commitProject({ ...project, workZones: project.workZones.map((w) => (w.id === id ? { ...w, ...patch } : w)) });
    },
    [project, commitProject],
  );

  const handleDeleteWorkZone = useCallback(
    (id: string) => {
      commitProject({ ...project, workZones: project.workZones.filter((w) => w.id !== id) });
      setSelection(null);
      notify('Work zone deleted');
    },
    [project, commitProject, notify],
  );

  const handleUpdateAsset = useCallback(
    (id: string, patch: Partial<RoadsideAsset>) => {
      commitProject({ ...project, assets: assets.map((a) => (a.id === id ? { ...a, ...patch } : a)) });
    },
    [project, assets, commitProject],
  );

  const handleDeleteAsset = useCallback(
    (id: string) => {
      commitProject({ ...project, assets: assets.filter((a) => a.id !== id) });
      setSelection(null);
      notify('Asset deleted');
    },
    [project, assets, commitProject, notify],
  );

  const handleUpdateDimension = useCallback(
    (id: string, patch: Partial<DimensionCallout>) => {
      commitProject({ ...project, dimensions: dimensions.map((d) => (d.id === id ? { ...d, ...patch } : d)) });
    },
    [project, dimensions, commitProject],
  );

  const handleDeleteDimension = useCallback(
    (id: string) => {
      commitProject({ ...project, dimensions: dimensions.filter((d) => d.id !== id) });
      setSelection(null);
      notify('Callout deleted');
    },
    [project, dimensions, commitProject, notify],
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        setPendingDropImport(null);
        setDesignModalTab('save');
        setDesignModalOpen(true);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        setPendingDropImport(null);
        setDesignModalTab('import');
        setDesignModalOpen(true);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        e.preventDefault();
        handleRedo();
      } else if (e.key.toLowerCase() === 'f') {
        fitRef.current?.();
      } else if (e.key.toLowerCase() === 'd') {
        setDimToolActive((v) => !v);
        setPendingDimStart(null);
      } else if (e.key.toLowerCase() === 'r' && selection?.type === 'block') {
        handleUpdateBlock(selection.id, (p) => ({ ...p, rotation: (p.rotation + 90) % 360 }));
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selection?.type === 'block') handleDeleteBlock(selection.id);
        else if (selection?.type === 'connection') handleDeleteConnection(selection.id);
        else if (selection?.type === 'workzone') handleDeleteWorkZone(selection.id);
        else if (selection?.type === 'asset') handleDeleteAsset(selection.id);
        else if (selection?.type === 'dimension') handleDeleteDimension(selection.id);
      } else if (e.key === 'Escape') {
        setSelection(null);
        setExportOpen(false);
        setDesignModalOpen(false);
        setWizardOpen(false);
        setDimToolActive(false);
        setPendingDimStart(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    selection,
    handleUndo,
    handleRedo,
    handleUpdateBlock,
    handleDeleteBlock,
    handleDeleteConnection,
    handleDeleteWorkZone,
    handleDeleteAsset,
    handleDeleteDimension,
  ]);

  const getExportSvg = () => document.getElementById('export-roadmap-svg') as SVGSVGElement | null;

  const handleQuickExportSvg = () => {
    const svg = getExportSvg();
    if (!svg) return;
    const slug = project.sheet.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'road-diagram';
    downloadSvgFile(svg, `${slug}.svg`);
    notify(`Exported layered SVG (${project.sheet.widthIn}" × ${project.sheet.heightIn}")`);
  };

  const handleOpenSaveModal = () => {
    setPendingDropImport(null);
    setDesignModalTab('save');
    setDesignModalOpen(true);
  };

  const handleOpenImportModal = () => {
    setPendingDropImport(null);
    setDesignModalTab('import');
    setDesignModalOpen(true);
  };

  const handleSaveToLibrary = useCallback(
    (name: string, description: string, overwriteId?: string) => {
      const { entry, all } = saveDesignToLibrary(project, name, description, overwriteId);
      setSavedDesigns(all);
      setActiveDesignId(entry.id);
      commitProject(
        {
          ...project,
          sheet: {
            ...project.sheet,
            title: entry.name,
            subtitle: description || project.sheet.subtitle,
          },
        },
        false,
      );
      notify(overwriteId ? `Updated "${entry.name}" in Saved Designs` : `Saved "${entry.name}" to Browser Library`);
    },
    [project, commitProject, notify],
  );

  const handleOpenSavedDesign = useCallback(
    (entry: SavedDesignEntry) => {
      commitProject(entry.project);
      setActiveDesignId(entry.id);
      setSelection(null);
      notify(`Opened "${entry.name}"`);
      setTimeout(() => fitRef.current?.(), 40);
    },
    [commitProject, notify],
  );

  const handleDeleteSavedDesign = useCallback(
    (id: string) => {
      const next = deleteSavedDesign(id);
      setSavedDesigns(next);
      if (activeDesignId === id) setActiveDesignId(null);
      notify('Deleted saved design');
    },
    [activeDesignId, notify],
  );

  const handleImportDesign = useCallback(
    (parsed: ParsedDesignResult, includeCustomBlocks: boolean) => {
      commitProject(parsed.project);
      setActiveDesignId(null);
      setSelection(null);
      if (includeCustomBlocks && parsed.customBlocks.length > 0) {
        const merged = mergeCustomBlocks(customBlocks, parsed.customBlocks);
        setCustomBlocks(merged);
        writeCustomBlocks(merged);
      }
      notify(`Imported "${parsed.meta.name}" (${parsed.meta.blockCount} blocks)`);
      setTimeout(() => fitRef.current?.(), 40);
    },
    [commitProject, customBlocks, notify],
  );

  // Global drag-and-drop for .roadmat.json files onto the app window
  const hasFilePayload = (e: React.DragEvent) =>
    Array.from(e.dataTransfer?.types ?? []).includes('Files');

  const handleWindowDragEnter = (e: React.DragEvent) => {
    if (!hasFilePayload(e)) return;
    e.preventDefault();
    fileDragCounterRef.current += 1;
    setIsWindowFileDrag(true);
  };

  const handleWindowDragOver = (e: React.DragEvent) => {
    if (!hasFilePayload(e)) return;
    e.preventDefault();
  };

  const handleWindowDragLeave = (e: React.DragEvent) => {
    if (!hasFilePayload(e)) return;
    e.preventDefault();
    fileDragCounterRef.current = Math.max(0, fileDragCounterRef.current - 1);
    if (fileDragCounterRef.current === 0) setIsWindowFileDrag(false);
  };

  const handleWindowDrop = async (e: React.DragEvent) => {
    if (!hasFilePayload(e)) return;
    e.preventDefault();
    fileDragCounterRef.current = 0;
    setIsWindowFileDrag(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.json')) {
      notify('Please drop a .roadmat.json design file.');
      return;
    }
    try {
      const parsed = await loadDesignFile(file);
      setPendingDropImport(parsed);
      setDesignModalTab('import');
      setDesignModalOpen(true);
    } catch (err) {
      notify(`Could not import ${file.name}: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const eff = useMemo(
    () => computeEffectiveSheetScale(project.sheet, project.blocks, project.workZones, assets, dimensions),
    [project.sheet, project.blocks, project.workZones, assets, dimensions],
  );
  const complianceFindings = useMemo(() => runUdotComplianceCheck(project), [project]);
  const autoTransitionsCount = project.connections.filter((c) => c.spec.kind !== 'flush').length;

  const commandActions = useMemo<CommandPaletteAction[]>(() => {
    const list: CommandPaletteAction[] = [
      { id: 'add-int4', title: 'Add 4-Way Intersection', subtitle: 'Turn pockets, dual ramps, skew, + leg builder', category: 'Add Road', keywords: 'intersection 4way signalized crossroad', run: () => handleAddBlock('intersection_4way') },
      { id: 'add-intt', title: 'Add T-Intersection', subtitle: '3-leg T-intersection with turn bays', category: 'Add Road', keywords: 'intersection t-intersection 3way', run: () => handleAddBlock('intersection_t') },
      { id: 'add-urban', title: 'Add Urban Arterial Street', subtitle: 'Lanes, bike, median bus, driveways, utilities', category: 'Add Road', keywords: 'urban street road arterial', run: () => handleAddBlock('urban_street') },
      { id: 'add-interstate', title: 'Add I-15 Interstate Freeway', subtitle: 'Express lane 10" buffer, 10ft shoulders', category: 'Add Road', keywords: 'interstate freeway i15 highway', run: () => handleAddBlock('interstate') },
      { id: 'add-exit', title: 'Add Freeway Exit Ramp', subtitle: 'UDOT DM 10.2 off-ramp / lane drop', category: 'Add Road', keywords: 'exit ramp off-ramp gore', run: () => handleAddBlock('exit_ramp') },
      { id: 'add-ent', title: 'Add Freeway Entrance Ramp', subtitle: 'UDOT DM 10.4 on-ramp / metered HOV', category: 'Add Road', keywords: 'entrance ramp on-ramp merge', run: () => handleAddBlock('entrance_ramp') },
      { id: 'add-rural', title: 'Add Rural Highway', subtitle: '2-lane rural road with rumble strips', category: 'Add Road', keywords: 'rural highway 2lane canyon', run: () => handleAddBlock('rural_highway') },
      { id: 'add-curve', title: 'Add Horizontal Curve (45°)', subtitle: 'Smooth circular arc with utilities & lighting', category: 'Add Road', keywords: 'curve bend turn arc', run: () => handleAddBlock('curve') },
      { id: 'add-bridge', title: 'Add River Crossing Bridge', subtitle: 'Bridge deck, river, banks & guardrails', category: 'Add Road', keywords: 'bridge river crossing overpass', run: () => handleAddBlock('bridge_river') },
      { id: 'add-wz-lane', title: 'Add Lane Closure Work Zone', subtitle: 'Drop work zone & run 1-click Auto-Build TTC', category: 'Add Feature / Sign', keywords: 'work zone lane closure ttc', run: () => handleAddWorkZone('lane_closure') },
      { id: 'add-wz-exc', title: 'Add Excavation Work Zone (811)', subtitle: 'Automatic Blue Stakes 811 utility conflict check', category: 'Add Feature / Sign', keywords: 'excavation trench dig 811 utility', run: () => handleAddWorkZone('excavation') },
      { id: 'add-vms', title: 'Add UDOT VMS / DMS Gantry', subtitle: 'Overhead freeway variable message sign', category: 'Add Feature / Sign', keywords: 'vms dms gantry its message board', run: () => handleAddAsset('its_vms_gantry') },
      { id: 'add-stop', title: 'Add STOP Sign (R1-1)', subtitle: 'Auto-snaps facing oncoming traffic', category: 'Add Feature / Sign', keywords: 'stop sign regulatory mutcd', run: () => handleAddAsset('sign_stop') },
      { id: 'add-speed', title: 'Add SPEED LIMIT Sign (R2-1)', subtitle: 'Auto-snaps facing oncoming traffic', category: 'Add Feature / Sign', keywords: 'speed limit sign regulatory', run: () => handleAddAsset('sign_speed_limit') },
      { id: 'add-light', title: 'Add Streetlight Pole', subtitle: 'Cobra-head pole with light pool', category: 'Add Feature / Sign', keywords: 'light streetlight luminaire pole', run: () => handleAddAsset('streetlight_pole') },
      { id: 'tog-qa', title: `${project.sheet.showEngineeringQa ? 'Hide' : 'Show'} UDOT DM 9.1 Engineering QA Overlay`, subtitle: 'Through-lane tracking lines & seam continuity badges', category: 'View & Tools', keywords: 'qa overlay alignment dm91 check', run: () => handleUpdateSheet({ showEngineeringQa: !project.sheet.showEngineeringQa }) },
      { id: 'tog-sta', title: `${project.sheet.showStationTicks ? 'Hide' : 'Show'} Centerline Stationing (STA 0+00)`, subtitle: 'Corridor station ticks, curve PC/PT & junctions', category: 'View & Tools', keywords: 'station ticks sta pc pt', run: () => handleUpdateSheet({ showStationTicks: !project.sheet.showStationTicks }) },
      { id: 'tog-bom', title: `${project.sheet.showBomTable ? 'Hide' : 'Show'} Materials / BOM Schedule Table`, subtitle: 'Stamp live quantity takeoff onto sheet', category: 'View & Tools', keywords: 'bom quantities schedule materials', run: () => handleUpdateSheet({ showBomTable: !project.sheet.showBomTable }) },
      { id: 'tog-cad', title: `${project.sheet.visualStyle === 'engineering' ? 'Exit' : 'Switch to'} CAD Plan (Road Engineering Drawing)`, subtitle: 'UDOT civil plan sheet view with border, grid, North arrow, legend & title block', category: 'View & Tools', keywords: 'cad plan engineering drawing blueprint udot title block', run: () => handleUpdateSheet({ visualStyle: project.sheet.visualStyle === 'engineering' ? 'textured' : 'engineering' }) },
      { id: 'tog-mode', title: `Switch to ${project.sheet.uiMode === 'simple' ? 'Engineer' : 'Simple'} Mode`, subtitle: 'Toggle between streamlined and full OpenRoads CAD controls', category: 'View & Tools', keywords: 'simple engineer mode ui', run: () => handleUpdateSheet({ uiMode: project.sheet.uiMode === 'simple' ? 'engineer' : 'simple' }) },
      { id: 'open-wizard', title: 'Open Corridor & Intersection Builder Wizard', subtitle: 'Guided Interstate, Intersection & Rural generator', category: 'View & Tools', keywords: 'wizard builder generator', run: () => setWizardOpen(true) },
      { id: 'export-dxf', title: 'Export AutoCAD / OpenRoads Layered DXF (.dxf)', subtitle: 'Download 1:1 world-feet CAD drawing across 12 NCS/UDOT layers', category: 'View & Tools', keywords: 'dxf autocad openroads cad export dwg', run: () => { const slug = project.sheet.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'road-diagram'; downloadDxfFile(project, `${slug}.dxf`); notify(`Saved AutoCAD / OpenRoads DXF "${slug}.dxf"`); } },
      { id: 'open-export', title: 'Export Engineering Plan Set / PDF / DXF / SVG', subtitle: '3-Sheet UDOT Plan Set, CAD Sheet, DXF, Vector/Textured PDF, Cutouts', category: 'View & Tools', keywords: 'export pdf svg dxf plan set print download', run: () => setExportOpen(true) },
    ];
    return [
      ...list,
      ...PRESETS.map((p): CommandPaletteAction => ({
        id: `preset-${p.id}`,
        title: `Load Preset: ${p.name}${p.city ? ` (${p.city})` : ''}`,
        subtitle: p.description,
        category: 'Preset',
        keywords: `preset ${p.category} ${p.name} ${p.city ?? ''} ${p.tags.join(' ')}`,
        run: () => handleLoadPreset(p.id),
      })),
    ];
  }, [
    project,
    handleAddBlock,
    handleAddWorkZone,
    handleAddAsset,
    handleUpdateSheet,
    handleLoadPreset,
    notify,
  ]);

  return (
    <div
      className="studio-shell"
      onDragEnter={handleWindowDragEnter}
      onDragOver={handleWindowDragOver}
      onDragLeave={handleWindowDragLeave}
      onDrop={handleWindowDrop}
    >
      <TopBar
        sheet={project.sheet}
        effectiveScaleLabel={eff.engineeringScaleLabel}
        canUndo={historyPast.length > 0}
        canRedo={historyFuture.length > 0}
        leftOpen={leftOpen}
        rightOpen={rightOpen}
        onToggleLeft={() => setLeftOpen((v) => !v)}
        onToggleRight={() => setRightOpen((v) => !v)}
        onOpenCommandPalette={() => setCmdOpen(true)}
        onUpdateSheet={handleUpdateSheet}
        onChangeScaleMode={handleChangeScaleMode}
        onLoadPreset={handleLoadPreset}
        onOpenGettingStarted={() => setGettingStartedOpen(true)}
        onOpenWizard={() => setWizardOpen(true)}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onSaveJson={handleOpenSaveModal}
        onOpenJson={handleOpenImportModal}
        onOpenExport={() => setExportOpen(true)}
        onQuickExportSvg={handleQuickExportSvg}
      />

      <div className="studio-body">
        {leftOpen && (
          <LeftPalette
            uiMode={project.sheet.uiMode}
            dimToolActive={dimToolActive}
            blocks={project.blocks}
            workZones={project.workZones}
            assets={assets}
            customBlocks={customBlocks}
            complianceFindings={complianceFindings}
            onToggleDimTool={() => {
              setDimToolActive((v) => !v);
              setPendingDimStart(null);
            }}
            onAddBlock={(type, opts) => handleAddBlock(type, opts)}
            onAddCustomBlock={handleAddCustomBlock}
            onDeleteCustomBlock={handleDeleteCustomBlock}
            onAddWorkZone={(kind) => handleAddWorkZone(kind)}
            onAddAsset={(kind) => handleAddAsset(kind)}
            defaultSpeedLimit={project.blocks[0]?.profile.speedLimit ?? 35}
            defaultRoadClass={project.blocks[0]?.profile.roadClass ?? 'urban'}
          />
        )}

        <CanvasViewport
          sheet={project.sheet}
          blocks={project.blocks}
          connections={project.connections}
          workZones={project.workZones}
          assets={assets}
          dimensions={dimensions}
          selection={selection}
          dimToolActive={dimToolActive}
          pendingDimStart={pendingDimStart}
          onSelect={setSelection}
          onMoveBlocks={handleMoveBlocks}
          onResizeBlock={handleResizeBlock}
          onResizeTurnPocket={handleResizeTurnPocket}
          onSkewIntersection={handleSkewIntersection}
          onCurbRadiusIntersection={handleCurbRadiusIntersection}
          onExtendPort={handleExtendPort}
          onMoveDriveway={handleMoveDriveway}
          onMoveWorkZone={handleMoveWorkZone}
          onMoveAsset={handleMoveAsset}
          onCanvasWorldClick={handleCanvasWorldClick}
          onCenterNetwork={handleCenterNetwork}
          onAutoSizeSheet={(wIn, hIn) => {
            handleUpdateSheet({ widthIn: Math.min(360, wIn), heightIn: Math.min(240, hIn) });
            notify(`Auto-sized sheet to ${(wIn / 12).toFixed(1)} ft × ${(hIn / 12).toFixed(1)} ft`);
          }}
          onSwitchFitToPage={() => handleChangeScaleMode('fit_to_page')}
          onDuplicateBlock={handleDuplicateBlock}
          onRotateBlock={(id) => handleUpdateBlock(id, (p) => ({ ...p, rotation: (p.rotation + 90) % 360 }))}
          onSaveCustomBlock={handleSaveCustomBlock}
          onDeleteBlock={handleDeleteBlock}
          onFitRequestRef={fitRef}
          quickActionBar={
            <QuickActionBar
              sheet={project.sheet}
              blocks={project.blocks}
              connections={project.connections}
              workZones={project.workZones}
              assets={assets}
              selection={selection}
              onUpdateSheet={handleUpdateSheet}
              onUpdateBlock={handleUpdateBlock}
              onDuplicateBlock={handleDuplicateBlock}
              onRotateBlock={(id) => handleUpdateBlock(id, (p) => ({ ...p, rotation: (p.rotation + 90) % 360 }))}
              onDeleteBlock={handleDeleteBlock}
              onUpdateConnection={handleUpdateConnection}
              onDeleteConnection={handleDeleteConnection}
              onAutoBuildTtc={handleAutoBuildTtc}
              onDeleteWorkZone={handleDeleteWorkZone}
              onUpdateAsset={handleUpdateAsset}
              onDeleteAsset={handleDeleteAsset}
            />
          }
          onDropPaletteItem={(payload, wx, wy) => {
            if (payload.blockType) {
              handleAddBlock(
                payload.blockType,
                { exitRampDesign: payload.exitRampDesign, entranceRampDesign: payload.entranceRampDesign },
                { x: wx, y: wy },
              );
            } else if (payload.workZoneKind) {
              handleAddWorkZone(payload.workZoneKind, { x: wx, y: wy });
            } else if (payload.assetKind) {
              handleAddAsset(payload.assetKind, { x: wx, y: wy });
            }
          }}
        />

        {rightOpen && (
          <RightInspector
            sheet={project.sheet}
            blocks={project.blocks}
            connections={project.connections}
            workZones={project.workZones}
            assets={assets}
            dimensions={dimensions}
            selection={selection}
            onUpdateSheet={handleUpdateSheet}
            onChangeScaleMode={handleChangeScaleMode}
            onUpdateBlock={handleUpdateBlock}
            onSyncCorridor={handleSyncCorridor}
            onSaveCustomBlock={handleSaveCustomBlock}
            onDeleteBlock={handleDeleteBlock}
            onUpdateConnection={handleUpdateConnection}
            onDeleteConnection={handleDeleteConnection}
            onUpdateWorkZone={handleUpdateWorkZone}
            onAutoBuildTtc={handleAutoBuildTtc}
            onDeleteWorkZone={handleDeleteWorkZone}
            onUpdateAsset={handleUpdateAsset}
            onDeleteAsset={handleDeleteAsset}
            onUpdateDimension={handleUpdateDimension}
            onDeleteDimension={handleDeleteDimension}
          />
        )}
      </div>

      {cmdOpen && <CommandPaletteModal actions={commandActions} onClose={() => setCmdOpen(false)} />}

      <footer className="statusbar" role="status">
        <div className="status-group">
          <span className="status-item">
            <span className="status-badge" />
            {project.sheet.standardsProfile === 'udot' ? 'UDOT / UTAH MUTCD' : 'FHWA MUTCD 11TH'}
          </span>
          <span className="status-item">
            {project.blocks.length} blocks · {project.connections.length} links ({autoTransitionsCount} auto-transitions) · {assets.length} assets
          </span>
        </div>
        <div className="status-group">
          <span className="status-item">
            {project.sheet.scaleMode.replace(/_/g, ' ').toUpperCase()} · {eff.viewBoxWidthFt.toFixed(0)}&apos;×{eff.viewBoxHeightFt.toFixed(0)}&apos; · 12&apos; lane = {eff.effectiveLaneWidthIn.toFixed(2)}&quot;
          </span>
          <span className="status-item" style={{ opacity: 0.72 }}>
            Ctrl+K Quick Find · Ctrl+S Save · D Dimension · F Fit · Ctrl+Z Undo
          </span>
        </div>
      </footer>

      {/* Hidden Clean Offscreen Export SVG */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          left: '-99999px',
          top: '-99999px',
          pointerEvents: 'none',
          width: 0,
          height: 0,
          overflow: 'hidden',
        }}
      >
        <RoadMapSvg
          svgId="export-roadmap-svg"
          sheet={project.sheet}
          blocks={project.blocks}
          connections={project.connections}
          workZones={project.workZones}
          assets={assets}
          dimensions={dimensions}
          forExport
          includeSolutionOnExport={includeSolutionOnExport}
        />
      </div>

      {isWindowFileDrag && (
        <div className="window-drop-overlay" aria-hidden="true">
          <div className="window-drop-card">
            <Upload size={28} color="var(--accent)" />
            <span>Drop your .roadmat.json design file to import</span>
          </div>
        </div>
      )}

      {gettingStartedOpen && (
        <GettingStartedModal
          hasPriorAutosave={Boolean(priorAutosave)}
          priorAutosaveTitle={priorAutosave?.sheet.title}
          savedDesignsCount={savedDesigns.length}
          onSelectPreset={(presetId) => {
            setGettingStartedOpen(false);
            handleLoadPreset(presetId);
          }}
          onOpenBuilder={(cat) => {
            setGettingStartedOpen(false);
            setWizardCategory(cat);
            setWizardOpen(true);
          }}
          onStartBlank={() => {
            setGettingStartedOpen(false);
            if (project.blocks.length > 0) {
              commitProject(createBlankProject({ visualStyle: project.sheet.visualStyle, uiMode: project.sheet.uiMode }));
              setActiveDesignId(null);
              setSelection(null);
              notify('Started clean blank sheet');
            }
          }}
          onResumeAutosave={() => {
            if (priorAutosave) {
              setGettingStartedOpen(false);
              commitProject(priorAutosave);
              setSelection(null);
              notify(`Resumed: ${priorAutosave.sheet.title}`);
              setTimeout(() => fitRef.current?.(), 40);
            }
          }}
          onOpenDesignLibrary={() => {
            setGettingStartedOpen(false);
            setDesignModalTab(savedDesigns.length > 0 ? 'library' : 'import');
            setDesignModalOpen(true);
          }}
        />
      )}

      {wizardOpen && (
        <CorridorWizardModal
          currentStyle={project.sheet.visualStyle}
          initialCategory={wizardCategory}
          onApply={(next) => {
            commitProject(next);
            setActiveDesignId(null);
            setSelection(null);
            notify(`Generated: ${next.sheet.title}`);
            setTimeout(() => fitRef.current?.(), 40);
          }}
          onClose={() => setWizardOpen(false)}
        />
      )}

      {designModalOpen && (
        <DesignLibraryModal
          initialTab={designModalTab}
          initialPendingImport={pendingDropImport}
          project={project}
          customBlocks={customBlocks}
          savedDesigns={savedDesigns}
          activeDesignId={activeDesignId}
          onSaveToLibrary={handleSaveToLibrary}
          onOpenSavedDesign={handleOpenSavedDesign}
          onDeleteSavedDesign={handleDeleteSavedDesign}
          onImportDesign={handleImportDesign}
          onUpdateTitleSubtitle={(title, subtitle) => handleUpdateSheet({ title, subtitle })}
          onClose={() => {
            setDesignModalOpen(false);
            setPendingDropImport(null);
          }}
          onNotify={notify}
        />
      )}

      {exportOpen && (
        <LazyBoundary onClose={() => setExportOpen(false)} onError={notify}>
        <Suspense fallback={null}>
        <ExportModal
          project={project}
          customBlocks={customBlocks}
          includeSolution={includeSolutionOnExport}
          onChangeIncludeSolution={setIncludeSolutionOnExport}
          getExportSvg={getExportSvg}
          onClose={() => setExportOpen(false)}
          onNotify={notify}
        />
        </Suspense>
        </LazyBoundary>
      )}

      {toast && (
        <div className="toast" role="alert">
          <CheckCircle2 size={14} color="#4ADE80" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

export default App;
