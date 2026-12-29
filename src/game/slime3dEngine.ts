import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEffects } from './audio';
import {
  calculateBestScore,
  calculateLevelBonus,
  computeBoardOccupancy,
  evaluateDropOnBoard,
  isBoardComplete,
} from './gameLogic';
import {
  buildNewCutEdges,
  cellKey,
  computePrimaryColor,
  findBestCutLineForMask,
  findFaceAnchor,
  findSharedCellEdges,
  getBlockBounds,
  getValidCutLines,
  isMultiColor,
  mergeBlocks,
  rotateBlockCW,
  sliceBlockAlongLine,
  sliceCellsByKeepMask,
} from './geometry';
import { generateLevel } from './levelGen';
import { MONSTER_PALETTES } from './palette';
import {
  attachThemeAccessories,
  createThemeSharedMaterials,
  ThemeSharedMaterials,
} from './slime3dAccessories';
import { buildSmoothSlimeGeometry, groupSameColorRegions } from './slime3dContour';
import {
  createBoardParchmentTexture,
  createContactShadowTexture,
  createMeatCrossSectionTextures,
  createMinecraftDirtTexture,
  createMinecraftGrassTexture,
  createStrawberrySeedTexture,
  createTileTableTextures,
  createWoodTextures,
} from './slime3dTextures';
import { findEmptySpawnSpot } from './spawnLayout';
import { createRandomMonsterBlock, MONSTER_THEMES } from './themes';
import {
  CutLine,
  CutPlan,
  CutTechnique,
  CutToolId,
  FaceMood,
  GamePhase,
  GameSnapshot,
  LevelDefinition,
  MonsterBlock,
  MonsterColorId,
  StitchAnimation,
  StitchSeam,
  TargetHint,
  ToolMode,
  UndoSnapshot,
} from './types';

export interface FloatingCallout3D {
  id: number;
  text: string;
  subtext?: string;
  screenX: number;
  screenY: number;
  color: string;
  stroke: string;
  alpha: number;
  scale: number;
}

export interface SeamBadge3D {
  blockAId: string;
  blockBId: string;
  screenX: number;
  screenY: number;
  isFrankenstein: boolean;
}

export interface SlimeOverlayState {
  callouts: FloatingCallout3D[];
  seamBadges: SeamBadge3D[];
  binLabelPos: { x: number; y: number } | null;
  cameraTilt: '3d' | 'top';
}

interface SlimeBlockVisual {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  faceGroup: THREE.Group;
  happyFace: THREE.Group;
  panicFace: THREE.Group;
  sadFace: THREE.Group;
  frankFace: THREE.Group;
  eyeLMesh: THREE.Mesh;
  eyeRMesh: THREE.Mesh;
  pupilL: THREE.Mesh;
  pupilR: THREE.Mesh;
  shadowMesh: THREE.Mesh;
  hitProxies: THREE.Mesh[];
  squashY: number;
  squashVel: number;
  tiltX: number;
  tiltZ: number;
  prevRenderX: number;
  prevRenderZ: number;
  moodBuilt: FaceMood;
  signature: string;
}

interface ManualCutAnimation {
  blockId: string;
  line: CutLine;
  progress: number;
  duration: number;
  contactThreshold: number;
  hasEnteredFlesh: boolean;
  isHolding: boolean;
  oozeTimer: number;
  lastSnipIdx: number;
  bladeStained: boolean;
  tool: CutToolId;
  technique: CutTechnique;
  committed: boolean;
}

interface Particle3D {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
  vRot: number;
  kind: 'slime' | 'spark' | 'confetti';
}

interface Callout3D {
  id: number;
  text: string;
  subtext?: string;
  worldPos: THREE.Vector3;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  stroke: string;
  scale: number;
}

const STORAGE_BEST_KEY = 'potong_jahit_best_v1';
const STORAGE_LEVEL_KEY = 'potong_jahit_level_v1';
const CELL_SIZE = 1.0;
const BLOCK_HEIGHT = 0.62;
const BOARD_ORIGIN_X = -5.6;
const BOARD_ORIGIN_Z = -2.2;
const BIN_POS = new THREE.Vector3(5.65, 0, 2.7);
const PARTICLE_POOL_COUNT = 80;

// Scratch math helpers (zero GC inside render loop)
const _v3 = new THREE.Vector3();
const _v3b = new THREE.Vector3();
const _mouse = new THREE.Vector2();
const _dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.35);

export class Slime3DEngine {
  private container: HTMLElement;
  private onSnapshot: (snap: GameSnapshot) => void;
  private onOverlay: (overlay: SlimeOverlayState) => void;
  private sfx = new SoundEffects();

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private raycaster = new THREE.Raycaster();
  private resizeObserver: ResizeObserver | null = null;
  private frameId = 0;
  private destroyed = false;
  private lastTs = 0;
  private time = 0;
  private hitstopTimer = 0;

  // Game state
  private phase: GamePhase = 'title';
  private level = 1;
  private customSeed: number | undefined;
  private levelDef!: LevelDefinition;
  private blocks: MonsterBlock[] = [];
  private undoStack: UndoSnapshot[] = [];
  private idCounter = 1;
  private calloutIdCounter = 1;

  private tool: ToolMode = 'move';
  private cutTool: CutToolId = 'scissors';
  private cutTechnique: CutTechnique = 'snip';
  private score = 0;
  private bestScore = 0;
  private isNewBest = false;
  private cuts = 0;
  private stitches = 0;
  private frankensteins = 0;
  private elapsedSeconds = 0;
  private victoryPulse = 0;
  private lastSnapSecond = -1;

  // Camera rig
  private cameraTilt: '3d' | 'top' = '3d';
  private camPosTarget = new THREE.Vector3(0.4, 11.4, 9.4);
  private camLookTarget = new THREE.Vector3(0.4, 0, 0.25);
  private camLookCurrent = new THREE.Vector3(0.4, 0, 0.25);
  private trauma = 0;
  private width = 1280;
  private height = 720;

  // Pointer & drag
  private pointerWorld = new THREE.Vector3();
  private draggingBlockId: string | null = null;
  private dragOffsetX = 0;
  private dragOffsetZ = 0;
  private selectedBlockId: string | null = null;
  private hoveredBlockId: string | null = null;
  private overBin = false;
  private cutPlan: CutPlan | null = null;
  private cutAutoAnim = false;
  private cutHolding = false;
  private cutHasEnteredFlesh = false;
  private cutOozeTimer = 0;
  private cutBladeStained = false;
  private cutSlitMesh: THREE.Mesh | null = null;
  private lastCutEmit = 0;
  private manualCutHover: { blockId: string; line: CutLine } | null = null;
  private manualCutAnim: ManualCutAnimation | null = null;
  private stitchSeams: StitchSeam[] = [];
  private hoveredSeam: StitchSeam | null = null;
  private stitchAnim: StitchAnimation | null = null;
  private hint: TargetHint | null = null;
  private hintMessage: string | null = null;
  private hintTimer = 0;
  private postCutZoomTimer = 0;
  private spawnBlocked = false;
  private scissorStainGroup = new THREE.Group();
  private knifeStainGroup = new THREE.Group();
  private callouts: Callout3D[] = [];

  // Shared geometries & materials
  private slimeUnitGeo: RoundedBoxGeometry;
  private bridgeXGeo: RoundedBoxGeometry;
  private bridgeZGeo: RoundedBoxGeometry;
  private bubbleGeo: THREE.SphereGeometry;
  private dropGeo: THREE.SphereGeometry;
  private sparkGeo: THREE.OctahedronGeometry;
  private confettiGeo: THREE.BoxGeometry;
  private shadowGeo: THREE.PlaneGeometry;
  private contactShadowTex: THREE.CanvasTexture;
  private woodTex!: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  private strawberryTex!: THREE.CanvasTexture;
  private meatTex!: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  private meatFleshMat!: THREE.MeshPhysicalMaterial;
  private themeMats!: ThemeSharedMaterials;
  private slimeMatCache = new Map<string, THREE.MeshPhysicalMaterial>();
  private eyeWhiteMat: THREE.MeshStandardMaterial;
  private pupilMat: THREE.MeshStandardMaterial;
  private metalMat: THREE.MeshStandardMaterial;
  private orangeHandleMat: THREE.MeshStandardMaterial;
  private darkWoodHandleMat: THREE.MeshStandardMaterial;
  private brassMat: THREE.MeshStandardMaterial;
  private tearMat: THREE.MeshPhysicalMaterial;
  private darkStitchMat: THREE.MeshStandardMaterial;
  private creamStitchMat: THREE.MeshStandardMaterial;

  // Scene groups
  private boardGroup = new THREE.Group();
  private blocksGroup = new THREE.Group();
  private ghostGroup = new THREE.Group();
  private seamGroup = new THREE.Group();
  private splatterGroup = new THREE.Group();
  private particleGroup = new THREE.Group();
  private binGroup = new THREE.Group();
  private scissorsGroup = new THREE.Group();
  private knifeGroup = new THREE.Group();
  private cutPreviewGroup = new THREE.Group();
  private needleGroup = new THREE.Group();
  private cutLineMesh: THREE.Mesh | null = null;
  private hintGroup = new THREE.Group();

  private blockVisuals = new Map<string, SlimeBlockVisual>();
  private particles: Particle3D[] = [];
  private particleCursor = 0;
  private lastOverlayEmit = 0;

  // Bound event listeners
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;
  private onContextMenuBound: (e: MouseEvent) => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onBlurBound: () => void;

  constructor(
    container: HTMLElement,
    onSnapshot: (snap: GameSnapshot) => void,
    onOverlay: (overlay: SlimeOverlayState) => void
  ) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.onOverlay = onOverlay;

    // Load saved progress
    try {
      const savedBest = Number(localStorage.getItem(STORAGE_BEST_KEY) || '0');
      if (Number.isFinite(savedBest) && savedBest > 0) this.bestScore = savedBest;
      const savedLvl = Number(localStorage.getItem(STORAGE_LEVEL_KEY) || '1');
      if (Number.isFinite(savedLvl) && savedLvl >= 1) this.level = Math.floor(savedLvl);
    } catch {
      // ignore storage errors
    }

    // Software WebGL probe (used strictly for rendering cost!)
    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.tabIndex = 0;
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    this.renderer.domElement.setAttribute('aria-label', 'Papan 3D Slime Potong dan Jahit Monster');
    container.appendChild(this.renderer.domElement);

    // Scene + soft mint horizon fog matching ceramic tabletop
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#c0e1cf');
    this.scene.fog = new THREE.Fog('#c0e1cf', 24, 48);

    // Studio environment map (RoomEnvironment) tuned down so clearcoat gleams without washing out gummy hues!
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.4;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.2, 80);

    // Balanced warm/cool studio 3-point lighting rig for juicy candy slime contrast
    const hemi = new THREE.HemisphereLight('#ecfff6', '#699880', 0.48);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight('#fff5da', 1.18);
    key.position.set(5, 14, 8);
    if (!this.isSoftwareGl) {
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.left = -10;
      key.shadow.camera.right = 10;
      key.shadow.camera.top = 8;
      key.shadow.camera.bottom = -8;
      key.shadow.camera.near = 2;
      key.shadow.camera.far = 34;
      key.shadow.bias = -0.0005;
      key.shadow.normalBias = 0.02;
    }
    this.scene.add(key);

    const rim = new THREE.DirectionalLight('#9edbff', 0.36);
    rim.position.set(-8, 7, -9);
    this.scene.add(rim);

    // Shared geometries & materials
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.slimeUnitGeo = new RoundedBoxGeometry(CELL_SIZE * 0.96, BLOCK_HEIGHT, CELL_SIZE * 0.96, 4, 0.16);
    this.bridgeXGeo = new RoundedBoxGeometry(CELL_SIZE * 0.36, BLOCK_HEIGHT * 0.92, CELL_SIZE * 0.84, 2, 0.11);
    this.bridgeZGeo = new RoundedBoxGeometry(CELL_SIZE * 0.84, BLOCK_HEIGHT * 0.92, CELL_SIZE * 0.36, 2, 0.11);
    this.bubbleGeo = new THREE.SphereGeometry(0.065, 10, 8);
    this.dropGeo = new THREE.SphereGeometry(0.11, 10, 8);
    this.sparkGeo = new THREE.OctahedronGeometry(0.12, 0);
    this.confettiGeo = new THREE.BoxGeometry(0.18, 0.04, 0.11);
    this.shadowGeo = new THREE.PlaneGeometry(1, 1);
    this.contactShadowTex = createContactShadowTexture();
    this.woodTex = createWoodTextures(maxAniso);
    const grassTex = createMinecraftGrassTexture();
    const dirtTex = createMinecraftDirtTexture();
    this.strawberryTex = createStrawberrySeedTexture();
    this.meatTex = createMeatCrossSectionTextures(maxAniso);
    this.meatFleshMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: this.meatTex.map,
      emissive: '#ffd8dc',
      emissiveMap: this.meatTex.map,
      emissiveIntensity: 0.34,
      bumpMap: this.meatTex.bumpMap,
      bumpScale: 0.04,
      roughness: 0.28,
      metalness: 0.0,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.themeMats = createThemeSharedMaterials(grassTex, dirtTex);

    this.eyeWhiteMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.12,
      metalness: 0.0,
    });
    this.pupilMat = new THREE.MeshStandardMaterial({
      color: '#1b1412',
      roughness: 0.08,
      metalness: 0.05,
    });
    this.metalMat = new THREE.MeshStandardMaterial({
      color: '#cfdbe2',
      roughness: 0.16,
      metalness: 0.94,
    });
    this.orangeHandleMat = new THREE.MeshStandardMaterial({
      color: '#f26a1b',
      roughness: 0.25,
      metalness: 0.05,
    });
    this.darkWoodHandleMat = new THREE.MeshStandardMaterial({
      color: '#4e2e16',
      roughness: 0.58,
      metalness: 0.05,
    });
    this.brassMat = new THREE.MeshStandardMaterial({
      color: '#e5b84b',
      roughness: 0.22,
      metalness: 0.88,
    });
    this.tearMat = new THREE.MeshPhysicalMaterial({
      color: '#52d4ff',
      roughness: 0.05,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.86,
    });
    this.darkStitchMat = new THREE.MeshStandardMaterial({
      color: '#232b26',
      roughness: 0.65,
      metalness: 0.2,
    });
    this.creamStitchMat = new THREE.MeshStandardMaterial({
      color: '#fff6de',
      roughness: 0.7,
      metalness: 0.0,
    });

    // Build static tabletop, recycling bin, 3D scissors, 3D chef knife, 3D sewing needle & particle pool
    this.buildTabletop(maxAniso);
    this.buildScrapBin();
    this.buildScissors();
    this.buildKnife();
    this.buildNeedle();
    this.buildParticlePool();

    this.scene.add(
      this.boardGroup,
      this.hintGroup,
      this.splatterGroup,
      this.ghostGroup,
      this.blocksGroup,
      this.seamGroup,
      this.cutPreviewGroup,
      this.particleGroup,
      this.binGroup,
      this.scissorsGroup,
      this.knifeGroup,
      this.needleGroup
    );
    this.scissorsGroup.visible = false;
    this.knifeGroup.visible = false;
    this.needleGroup.visible = false;

    // Load initial level
    this.loadLevel(this.level);

    const autostart = new URLSearchParams(window.location.search).get('autostart') === '1';
    this.setPhase(autostart ? 'playing' : 'title');

    // Bind events
    this.onPointerDownBound = this.handlePointerDown.bind(this);
    this.onPointerMoveBound = this.handlePointerMove.bind(this);
    this.onPointerUpBound = this.handlePointerUp.bind(this);
    this.onContextMenuBound = (e: MouseEvent) => {
      e.preventDefault();
      if (this.phase === 'playing' && !this.cutPlan) {
        const target = this.draggingBlockId ?? this.hoveredBlockId ?? this.selectedBlockId;
        if (target) this.rotateBlockById(target);
      }
    };
    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onKeyUpBound = this.handleKeyUp.bind(this);
    this.onBlurBound = () => {
      this.draggingBlockId = null;
      this.ghostGroup.clear();
      this.setHoldCut(false);
    };

    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    window.addEventListener('pointercancel', this.onPointerUpBound);
    el.addEventListener('contextmenu', this.onContextMenuBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    // Snap camera immediately on first load so Title screen is framed cleanly on frame 1!
    this.camera.position.copy(this.camPosTarget);
    this.camLookCurrent.copy(this.camLookTarget);
    this.camera.lookAt(this.camLookCurrent);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTs = performance.now();
    this.scheduleNextFrame();
  }

  public destroy(): void {
    this.destroyed = true;
    this.sfx.stopMonsterScreamImmediate();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver?.disconnect();
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    window.removeEventListener('pointercancel', this.onPointerUpBound);
    el.removeEventListener('contextmenu', this.onContextMenuBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    this.slimeMatCache.forEach((m) => m.dispose());
    this.renderer.dispose();
    if (el.parentNode === this.container) {
      this.container.removeChild(el);
    }
  }

  // ===== Static Environment Construction =====

  private getSlimeMaterial(colorId: MonsterColorId, theme = 'plain'): THREE.MeshPhysicalMaterial {
    const key = `${colorId}_${theme}`;
    let mat = this.slimeMatCache.get(key);
    if (!mat) {
      const pal = MONSTER_PALETTES[colorId];
      const meta = MONSTER_THEMES[theme as keyof typeof MONSTER_THEMES];
      const isJelly = theme === 'jelly';
      const isStrawberry = theme === 'strawberry';
      const isMatte = Boolean(meta?.matte);
      const customHex = meta?.bodyColorHex;
      const customDark = meta?.bodyDarkHex;
      const baseColor = isStrawberry
        ? new THREE.Color(0xffffff)
        : customHex
        ? new THREE.Color(customHex)
        : new THREE.Color(pal.top).multiplyScalar(0.92);
      mat = new THREE.MeshPhysicalMaterial({
        color: baseColor,
        map: isStrawberry ? this.strawberryTex : null,
        emissive: customDark ?? pal.topDark,
        emissiveIntensity: isMatte ? 0.04 : isJelly ? 0.11 : 0.08,
        roughness: isMatte ? 0.62 : isJelly ? 0.04 : 0.08,
        metalness: 0.0,
        clearcoat: isMatte ? 0.12 : 1.0,
        clearcoatRoughness: isMatte ? 0.45 : 0.03,
        ior: 1.42,
        specularIntensity: isMatte ? 0.35 : 1.0,
        transparent: !isMatte,
        transmission: this.isSoftwareGl || isMatte ? 0 : isJelly ? 0.56 : 0.36,
        thickness: 0.95,
        attenuationColor: new THREE.Color(customDark ?? pal.blood),
        attenuationDistance: isJelly ? 1.85 : 1.35,
        opacity: isMatte ? 1.0 : this.isSoftwareGl ? (isJelly ? 0.72 : 0.86) : isJelly ? 0.86 : 0.94,
      });
      this.slimeMatCache.set(key, mat);
    }
    return mat;
  }

  private stainBlade(tool: CutToolId, colorId: MonsterColorId): void {
    const group = tool === 'knife' ? this.knifeStainGroup : this.scissorStainGroup;
    group.clear();
    const pal = MONSTER_PALETTES[colorId];
    const mat = new THREE.MeshPhysicalMaterial({
      color: pal.blood,
      emissive: pal.topDark,
      emissiveIntensity: 0.18,
      roughness: 0.06,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.92,
    });
    const drops = tool === 'knife' ? 6 : 5;
    for (let i = 0; i < drops; i++) {
      const r = 0.042 + (i % 3) * 0.022;
      const smear = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), mat);
      smear.scale.set(1.5 + (i % 2) * 0.5, 0.9, 0.35);
      smear.position.set(
        tool === 'knife' ? 0.12 + i * 0.23 : 0.18 + i * 0.2,
        tool === 'knife' ? 0.12 + (i % 2) * 0.08 : 0.02 + (i % 2) * 0.05,
        (i % 2 === 0 ? 1 : -1) * 0.05
      );
      group.add(smear);
    }
  }

  private buildTabletop(maxAniso: number): void {
    const tex = createTileTableTextures(maxAniso);
    const floorGeo = new THREE.PlaneGeometry(46, 46);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.map,
      roughnessMap: tex.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.receiveShadow = true;
    this.scene.add(floor);
  }

  private buildWoodBoard(): void {
    this.boardGroup.clear();
    const { cols, rows, mask } = this.levelDef.board;
    const bw = cols * CELL_SIZE;
    const bh = rows * CELL_SIZE;
    const frameThick = 0.42;
    const frameHeight = 0.56;

    const originX = BOARD_ORIGIN_X;
    const originZ = BOARD_ORIGIN_Z;
    const cx = originX + bw / 2;
    const cz = originZ + bh / 2;

    const woodMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.woodTex.map,
      bumpMap: this.woodTex.bumpMap,
      bumpScale: 0.03,
      roughness: 0.62,
      metalness: 0.02,
    });

    // Recessed parchment floor canvas
    const parchmentTex = createBoardParchmentTexture(
      cols,
      rows,
      mask,
      this.renderer.capabilities.getMaxAnisotropy()
    );
    const baseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(bw, 0.14, bh),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: parchmentTex,
        roughness: 0.88,
        metalness: 0.0,
      })
    );
    baseMesh.position.set(cx, 0.07, cz);
    baseMesh.receiveShadow = true;
    this.boardGroup.add(baseMesh);

    // 4 raised rounded wood frame rails
    const topRail = new THREE.Mesh(new RoundedBoxGeometry(bw + frameThick * 2, frameHeight, frameThick, 3, 0.08), woodMat);
    topRail.position.set(cx, frameHeight / 2, originZ - frameThick / 2);
    const botRail = topRail.clone();
    botRail.position.z = originZ + bh + frameThick / 2;
    const leftRail = new THREE.Mesh(new RoundedBoxGeometry(frameThick, frameHeight, bh, 3, 0.08), woodMat);
    leftRail.position.set(originX - frameThick / 2, frameHeight / 2, cz);
    const rightRail = leftRail.clone();
    rightRail.position.x = originX + bw + frameThick / 2;

    for (const r of [topRail, botRail, leftRail, rightRail]) {
      r.castShadow = !this.isSoftwareGl;
      r.receiveShadow = true;
      this.boardGroup.add(r);
    }

    // 4 corner brass rivets
    const rivetGeo = new THREE.CylinderGeometry(0.065, 0.075, 0.06, 12);
    const corners: Array<[number, number]> = [
      [originX - frameThick / 2, originZ - frameThick / 2],
      [originX + bw + frameThick / 2, originZ - frameThick / 2],
      [originX - frameThick / 2, originZ + bh + frameThick / 2],
      [originX + bw + frameThick / 2, originZ + bh + frameThick / 2],
    ];
    for (const [rx, rz] of corners) {
      const rv = new THREE.Mesh(rivetGeo, this.brassMat);
      rv.position.set(rx, frameHeight + 0.01, rz);
      this.boardGroup.add(rv);
    }

    // Raised wooden notch blockers for irregular procedural levels
    const notchGeo = new RoundedBoxGeometry(CELL_SIZE * 0.96, frameHeight * 0.88, CELL_SIZE * 0.96, 3, 0.1);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!mask[r][c]) {
          const blk = new THREE.Mesh(notchGeo, woodMat);
          blk.position.set(originX + c * CELL_SIZE + CELL_SIZE / 2, frameHeight * 0.44, originZ + r * CELL_SIZE + CELL_SIZE / 2);
          blk.castShadow = !this.isSoftwareGl;
          blk.receiveShadow = true;
          this.boardGroup.add(blk);
        }
      }
    }

    // Soft contact shadow directly under board
    const shadow = new THREE.Mesh(
      this.shadowGeo,
      new THREE.MeshBasicMaterial({
        map: this.contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.55,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(cx + 0.1, 0.01, cz + 0.14);
    shadow.scale.set(bw + frameThick * 3.1, bh + frameThick * 3.1, 1);
    this.boardGroup.add(shadow);
  }

  private buildScrapBin(): void {
    this.binGroup.clear();
    const binMat = new THREE.MeshStandardMaterial({
      color: '#7da18c',
      roughness: 0.45,
      metalness: 0.1,
    });
    const lidMat = new THREE.MeshStandardMaterial({
      color: '#9ec4ad',
      roughness: 0.38,
      metalness: 0.12,
    });
    const body = new THREE.Mesh(new RoundedBoxGeometry(1.15, 0.72, 0.95, 3, 0.12), binMat);
    body.position.y = 0.36;
    body.castShadow = !this.isSoftwareGl;
    body.receiveShadow = true;
    const lid = new THREE.Mesh(new RoundedBoxGeometry(1.28, 0.16, 1.08, 3, 0.06), lidMat);
    lid.position.y = 0.78;
    lid.castShadow = !this.isSoftwareGl;
    // Inner dark slot
    const slot = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.05, 0.7),
      new THREE.MeshStandardMaterial({ color: '#395244', roughness: 0.9 })
    );
    slot.position.y = 0.85;
    // Soft contact shadow
    const sh = new THREE.Mesh(
      this.shadowGeo,
      new THREE.MeshBasicMaterial({ map: this.contactShadowTex, transparent: true, depthWrite: false, opacity: 0.55 })
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.015;
    sh.scale.set(1.85, 1.65, 1);
    this.binGroup.add(sh, body, lid, slot);
    this.binGroup.position.copy(BIN_POS);
  }

  private buildScissors(): void {
    this.scissorsGroup.clear();
    // Upright kitchen shears oriented edge-down in the XY plane:
    // Blades point forward along +X (rotated -PI/2 around Y -> +Z seam)
    // Orange finger loops stay cleanly ABOVE & BEHIND the cut edge so the monster's crying face stays 100% readable!
    const makeBlade = (dir: -1 | 1) => {
      const g = new THREE.Group();
      const blade = new THREE.Mesh(new RoundedBoxGeometry(1.42, 0.2, 0.045, 2, 0.015), this.metalMat);
      blade.position.set(0.66, 0, dir * 0.024);
      const edgeHighlight = new THREE.Mesh(
        new THREE.BoxGeometry(1.36, 0.024, 0.052),
        new THREE.MeshBasicMaterial({ color: '#f8fcff' })
      );
      edgeHighlight.position.set(0.66, dir * -0.095, dir * 0.024);
      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.095, 0.048), this.metalMat);
      neck.position.set(-0.2, dir * 0.075, dir * 0.024);
      neck.rotation.z = dir * -0.24;
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.055, 10, 20), this.orangeHandleMat);
      handle.position.set(-0.56, dir * 0.2, dir * 0.024);
      g.add(blade, edgeHighlight, neck, handle);
      return g;
    };
    const b1 = makeBlade(-1);
    b1.name = 'bladeA';
    const b2 = makeBlade(1);
    b2.name = 'bladeB';
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.11, 14), this.brassMat);
    screw.rotation.x = Math.PI / 2;
    screw.position.set(0.04, 0, 0);
    this.scissorStainGroup.clear();
    this.scissorsGroup.add(b1, b2, screw, this.scissorStainGroup);
  }

  private buildKnife(): void {
    this.knifeGroup.clear();
    // Sleek glossy chef's knife oriented UPRIGHT edge-down in the XY plane!
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 0.24);
    bladeShape.lineTo(1.52, 0.24);
    bladeShape.quadraticCurveTo(1.86, 0.08, 1.98, -0.18);
    bladeShape.quadraticCurveTo(1.08, -0.28, 0, -0.26);
    bladeShape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.042,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 2,
    });
    bladeGeo.center();
    const blade = new THREE.Mesh(bladeGeo, this.metalMat);
    blade.position.set(0.66, 0.24, 0);

    // Bright sharpened bottom edge strip along -Y
    const edge = new THREE.Mesh(
      new THREE.BoxGeometry(1.72, 0.024, 0.052),
      new THREE.MeshBasicMaterial({ color: '#ffffff' })
    );
    edge.position.set(0.64, -0.02, 0);

    // Metallic bolster guard
    const bolster = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.24, 0.16, 2, 0.03), this.metalMat);
    bolster.position.set(-0.32, 0.34, 0);

    // Dark walnut handle rising gently up-back with 2 brass rivets
    const handle = new THREE.Mesh(new RoundedBoxGeometry(0.95, 0.22, 0.16, 3, 0.05), this.darkWoodHandleMat);
    handle.position.set(-0.84, 0.39, 0);
    handle.rotation.z = -0.12;
    const r1 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 10), this.brassMat);
    r1.rotation.x = Math.PI / 2;
    r1.position.set(-0.62, 0.37, 0);
    const r2 = r1.clone();
    r2.position.set(-1.04, 0.42, 0);

    this.knifeStainGroup.clear();
    this.knifeGroup.add(blade, edge, bolster, handle, r1, r2, this.knifeStainGroup);
  }

  private buildNeedle(): void {
    this.needleGroup.clear();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.055, 1.35, 12), this.metalMat);
    shaft.rotation.z = Math.PI / 2;
    const eye = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.02, 8, 16), this.metalMat);
    eye.position.x = -0.68;
    const thread = new THREE.Mesh(
      new THREE.TorusGeometry(0.35, 0.022, 6, 16, Math.PI * 1.1),
      new THREE.MeshBasicMaterial({ color: '#b8ff5c' })
    );
    thread.position.set(-0.98, 0.18, 0);
    this.needleGroup.add(shaft, eye, thread);
  }

  private buildParticlePool(): void {
    this.particles = [];
    for (let i = 0; i < PARTICLE_POOL_COUNT; i++) {
      const mat = new THREE.MeshPhysicalMaterial({
        color: '#ffd447',
        roughness: 0.08,
        clearcoat: 1.0,
      });
      const mesh = new THREE.Mesh(this.dropGeo, mat);
      mesh.visible = false;
      this.particleGroup.add(mesh);
      this.particles.push({
        mesh,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        gravity: 11,
        vRot: 0,
        kind: 'slime',
      });
    }
  }

  // ===== Composite 3D Slime Block Mesh Builder =====

  private getOrCreateBlockVisual(block: MonsterBlock): SlimeBlockVisual {
    const theme = block.theme ?? 'plain';
    const variant = block.variant ?? 0;
    const cutSig = (block.cutEdges ?? []).map((e) => `${e.x},${e.y},${e.side}`).join(',');
    const signature = `${block.cells.map((c) => `${c.x},${c.y}`).join(';')}|${block.cellColors.join(',')}|${block.stitchedEdges.length}|${cutSig}|${block.isFrankenstein ? 1 : 0}|${theme}|${variant}`;
    const existing = this.blockVisuals.get(block.id);
    if (existing && existing.signature === signature) {
      return existing;
    }
    if (existing) {
      this.blocksGroup.remove(existing.group);
    }

    const group = new THREE.Group();
    const bodyGroup = new THREE.Group();
    group.add(bodyGroup);

    const bounds = getBlockBounds(block.cells);
    const hitProxies: THREE.Mesh[] = [];
    const present = new Set(block.cells.map((c) => cellKey(c.x, c.y)));

    // 1. SEAMLESS ORGANIC SLIME BODY (zero visible grid lines inside uncut same-color segments!)
    const regions = groupSameColorRegions(block.cells, block.cellColors);
    for (const region of regions) {
      const colorId = region.color as MonsterColorId;
      if (theme === 'earth') {
        // Minecraft-style pixel earth/grass block with flush flat meat cut walls when sliced!
        const hasCuts = Boolean(block.cutEdges && block.cutEdges.length > 0);
        const dirtGeo = buildSmoothSlimeGeometry(
          region.cells,
          bounds.width,
          bounds.height,
          CELL_SIZE,
          BLOCK_HEIGHT * 0.86,
          {
            cornerRadius: 0.08,
            bevelSize: 0.03,
            bevelThickness: 0.04,
            bevelSegments: 2,
            inset: 0.02,
            cutEdges: block.cutEdges,
            emitMeatFaces: true,
            cutPlaneInset: 0.082,
          }
        );
        const dirtMesh = new THREE.Mesh(
          dirtGeo,
          hasCuts ? [this.themeMats.dirtSideMat, this.meatFleshMat] : this.themeMats.dirtSideMat
        );
        dirtMesh.castShadow = !this.isSoftwareGl;
        dirtMesh.receiveShadow = true;
        dirtMesh.userData.blockId = block.id;
        bodyGroup.add(dirtMesh);
        hitProxies.push(dirtMesh);

        const grassGeo = buildSmoothSlimeGeometry(
          region.cells,
          bounds.width,
          bounds.height,
          CELL_SIZE,
          BLOCK_HEIGHT * 0.24,
          {
            cornerRadius: 0.08,
            bevelSize: 0.035,
            bevelThickness: 0.04,
            bevelSegments: 2,
            inset: 0.015,
            cutEdges: block.cutEdges,
            cutPlaneInset: 0.085,
          }
        );
        const grassMesh = new THREE.Mesh(grassGeo, this.themeMats.grassTopMat);
        grassMesh.position.y = BLOCK_HEIGHT * 0.78;
        grassMesh.receiveShadow = true;
        grassMesh.userData.blockId = block.id;
        bodyGroup.add(grassMesh);
        hitProxies.push(grassMesh);
      } else {
        const hasCuts = Boolean(block.cutEdges && block.cutEdges.length > 0);
        const mat = this.getSlimeMaterial(colorId, theme);
        const outerGeo = buildSmoothSlimeGeometry(
          region.cells,
          bounds.width,
          bounds.height,
          CELL_SIZE,
          BLOCK_HEIGHT,
          {
            cornerRadius: 0.24,
            bevelSize: 0.045,
            bevelThickness: 0.09,
            bevelSegments: 4,
            inset: 0.03,
            cutEdges: block.cutEdges,
            emitMeatFaces: true,
            cutPlaneInset: 0.082,
          }
        );
        const outerMesh = new THREE.Mesh(outerGeo, hasCuts ? [mat, this.meatFleshMat] : mat);
        outerMesh.castShadow = !this.isSoftwareGl;
        outerMesh.receiveShadow = true;
        outerMesh.userData.blockId = block.id;
        bodyGroup.add(outerMesh);
        hitProxies.push(outerMesh);

        // Rich saturated translucent inner jelly core tucked safely behind flat sliced meat walls!
        const palCell = MONSTER_PALETTES[colorId];
        const coreGeo = buildSmoothSlimeGeometry(
          region.cells,
          bounds.width,
          bounds.height,
          CELL_SIZE,
          BLOCK_HEIGHT * 0.68,
          {
            cornerRadius: 0.28,
            bevelSize: 0.04,
            bevelThickness: 0.06,
            bevelSegments: 2,
            inset: hasCuts ? 0.2 : 0.16,
            cutEdges: block.cutEdges,
            cutPlaneInset: 0.14,
          }
        );
        const coreMesh = new THREE.Mesh(
          coreGeo,
          new THREE.MeshStandardMaterial({
            color: theme === 'strawberry' ? '#c91f3b' : palCell.topDark,
            roughness: 0.34,
            metalness: 0.0,
          })
        );
        coreMesh.position.y = BLOCK_HEIGHT * 0.1;
        bodyGroup.add(coreMesh);

        // Cute floating specular air bubbles inside the jelly!
        if (theme !== 'strawberry') {
          region.cells.forEach((c, idx) => {
            const cx = (c.x - (bounds.width - 1) / 2) * CELL_SIZE;
            const cz = (c.y - (bounds.height - 1) / 2) * CELL_SIZE;
            const b1 = new THREE.Mesh(this.bubbleGeo, this.themeMats.bubbleMat);
            b1.position.set(
              cx + Math.sin(block.seed + idx * 2.1) * 0.26,
              BLOCK_HEIGHT * 0.82,
              cz + Math.cos(block.seed + idx * 3.1) * 0.24
            );
            b1.scale.setScalar(0.55 + ((idx * 7 + block.seed) % 4) * 0.14);
            bodyGroup.add(b1);
          });
        }
      }
    }

    // 2. 3D Frankenstein Surgical X-Stitches along stitched seams (distinct from seamless uncut body!)
    for (const edge of block.stitchedEdges) {
      const horiz = edge.ay === edge.by;
      const mx = ((edge.ax + edge.bx) / 2 - (bounds.width - 1) / 2) * CELL_SIZE;
      const mz = ((edge.ay + edge.by) / 2 - (bounds.height - 1) / 2) * CELL_SIZE;
      const stitchMat = edge.isFrankenstein ? this.darkStitchMat : this.creamStitchMat;
      const count = edge.isFrankenstein ? 3 : 2;
      for (let s = 0; s < count; s++) {
        const offset = (s - (count - 1) / 2) * 0.28;
        const bar = new THREE.Mesh(
          new RoundedBoxGeometry(horiz ? 0.28 : 0.055, 0.05, horiz ? 0.055 : 0.28, 1, 0.015),
          stitchMat
        );
        bar.position.set(mx + (horiz ? 0 : offset), BLOCK_HEIGHT + 0.02, mz + (horiz ? offset : 0));
        if (edge.isFrankenstein) {
          const cross = bar.clone();
          cross.rotation.y = 0.45;
          bar.rotation.y = -0.45;
          bodyGroup.add(cross);
        }
        bodyGroup.add(bar);
      }
    }

    // 3. 3D Metallic Frankenstein Neck-Bolts on mismatched recycled monsters!
    if (block.isFrankenstein) {
      const topRow = Math.min(...block.cells.map((c) => c.y));
      const rowCells = block.cells.filter((c) => c.y === topRow);
      const minX = (Math.min(...rowCells.map((c) => c.x)) - (bounds.width - 1) / 2) * CELL_SIZE - 0.5;
      const maxX = (Math.max(...rowCells.map((c) => c.x)) - (bounds.width - 1) / 2) * CELL_SIZE + 0.5;
      const bz = (topRow - (bounds.height - 1) / 2) * CELL_SIZE;
      const addBolt = (x: number, dir: -1 | 1) => {
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.2, 12), this.metalMat);
        shaft.rotation.z = Math.PI / 2;
        shaft.position.set(x + dir * 0.08, BLOCK_HEIGHT * 0.52, bz);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 6), this.metalMat);
        cap.rotation.z = Math.PI / 2;
        cap.position.set(x + dir * 0.2, BLOCK_HEIGHT * 0.52, bz);
        bodyGroup.add(shaft, cap);
      };
      addBolt(minX, -1);
      addBolt(maxX, 1);
    }

    // 3b. Subtle wet glossy blood droplets clinging to the flush meat cut wall (NO protruding box slabs or top lips!)
    if (block.cutEdges && block.cutEdges.length > 0) {
      const cutPlaneInset = 0.082;
      for (const ce of block.cutEdges) {
        const bloodCol = ce.bloodColor ?? block.primaryColor;
        const bloodHex = MONSTER_PALETTES[bloodCol].blood;
        const bloodMat = new THREE.MeshPhysicalMaterial({
          color: bloodHex,
          emissive: MONSTER_PALETTES[bloodCol].topDark,
          emissiveIntensity: 0.16,
          roughness: 0.06,
          clearcoat: 1.0,
        });
        const cx = (ce.x - (bounds.width - 1) / 2) * CELL_SIZE;
        const cz = (ce.y - (bounds.height - 1) / 2) * CELL_SIZE;
        const isVert = ce.side === 'left' || ce.side === 'right';
        const sign = ce.side === 'right' || ce.side === 'bottom' ? 1 : -1;
        const wx = isVert ? cx + sign * (CELL_SIZE * 0.5 - cutPlaneInset) : cx;
        const wz = !isVert ? cz + sign * (CELL_SIZE * 0.5 - cutPlaneInset) : cz;

        // Tiny glossy slime-blood beads clinging directly onto the lower flat cut face
        for (let d = -1; d <= 1; d++) {
          const bead = new THREE.Mesh(
            new THREE.SphereGeometry(0.026 + (d === 0 ? 0.01 : 0), 8, 6),
            bloodMat
          );
          bead.scale.set(0.85, 1.35, 0.85);
          bead.position.set(
            isVert ? wx + sign * 0.012 : wx + d * 0.24,
            BLOCK_HEIGHT * (d === 0 ? 0.14 : 0.28),
            !isVert ? wz + sign * 0.012 : wz + d * 0.24
          );
          bodyGroup.add(bead);
        }
      }
    }

    // 4. Cute Stubby Waving 3D Slime Arms!
    const pal = MONSTER_PALETTES[block.primaryColor];
    const armMat =
      theme === 'earth' ? this.themeMats.dirtSideMat : this.getSlimeMaterial(block.primaryColor, theme);
    const anchor = findFaceAnchor(block.cells);
    const rowY = Math.round(anchor.y);
    const rowCells = block.cells.filter((c) => c.y === rowY);
    const leftEdge = (Math.min(...rowCells.map((c) => c.x)) - (bounds.width - 1) / 2) * CELL_SIZE - 0.44;
    const rightEdge = (Math.max(...rowCells.map((c) => c.x)) - (bounds.width - 1) / 2) * CELL_SIZE + 0.44;
    const armZ = (rowY - (bounds.height - 1) / 2) * CELL_SIZE;

    const makeArm = (side: -1 | 1) => {
      const ag = new THREE.Group();
      const seg = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.25, 6, 10), armMat);
      seg.rotation.z = (side * Math.PI) / 2;
      seg.position.set(side * 0.17, 0, 0);
      const fist = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), armMat);
      fist.position.set(side * 0.34, 0.02, 0);
      ag.add(seg, fist);
      ag.position.set(side === -1 ? leftEdge : rightEdge, BLOCK_HEIGHT * 0.5, armZ);
      return ag;
    };
    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);
    bodyGroup.add(leftArm, rightArm);

    // 5. Cute Raised 3D Monster Face mounted cleanly on top surface!
    const faceGroup = new THREE.Group();
    const fx = (anchor.x - (bounds.width - 1) / 2) * CELL_SIZE;
    const fz = (anchor.y - (bounds.height - 1) / 2) * CELL_SIZE;
    faceGroup.position.set(fx, BLOCK_HEIGHT + 0.025, fz);

    const eyeGap = anchor.wide ? 0.28 : 0.18;
    const eyeR = anchor.wide ? 0.14 : 0.11;

    // Attach 3D theme accessories (ears, leaves, sprinkles, cherry, starfish, seeds!)
    attachThemeAccessories(
      bodyGroup,
      theme,
      variant,
      block.primaryColor,
      block.cells,
      bounds.width,
      bounds.height,
      CELL_SIZE,
      BLOCK_HEIGHT,
      fx,
      fz,
      eyeGap,
      block.seed,
      this.themeMats,
      armMat,
      block.cutEdges
    );

    // Happy / Default Face
    const happyFace = new THREE.Group();
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(eyeR, 14, 12), this.eyeWhiteMat);
    eyeL.scale.set(1, 0.58, 1);
    eyeL.position.set(-eyeGap, 0.02, -0.04);
    const eyeRMesh = eyeL.clone();
    eyeRMesh.position.x = eyeGap;

    const pupilL = new THREE.Mesh(new THREE.SphereGeometry(eyeR * 0.5, 10, 8), this.pupilMat);
    pupilL.scale.set(1, 0.5, 1);
    pupilL.position.set(-eyeGap, 0.075, -0.03);
    const pupilR = pupilL.clone();
    pupilR.position.x = eyeGap;

    const cheekMat = new THREE.MeshBasicMaterial({ color: pal.cheek, transparent: true, opacity: 0.72 });
    const cheekL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 12), cheekMat);
    cheekL.position.set(-eyeGap - 0.11, 0.005, 0.11);
    const cheekR = cheekL.clone();
    cheekR.position.x = eyeGap + 0.11;

    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.028, 8, 16, Math.PI), this.pupilMat);
    smile.rotation.x = Math.PI / 2;
    smile.position.set(0, 0.025, 0.08);
    happyFace.add(eyeL, eyeRMesh, pupilL, pupilR, cheekL, cheekR, smile);

    // Panic Screaming Face (`> <` + wide clenched white teeth grid + cyan waterfall tears + sweat drop!)
    const panicFace = new THREE.Group();
    const makeCrossEye = (ex: number, dir: 1 | -1) => {
      const eg = new THREE.Group();
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.048, 0.052), this.pupilMat);
      b1.rotation.y = dir * 0.56;
      b1.position.set(0, 0.045, -0.042);
      const b2 = b1.clone();
      b2.rotation.y = -dir * 0.56;
      b2.position.set(0, 0.045, 0.042);
      // Streaming cyan waterfall tears pouring down both cheeks!
      const stream = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.024, 0.26), this.tearMat);
      stream.position.set(dir * -0.05, 0.026, 0.145);
      stream.rotation.y = dir * -0.18;
      const tearDrop = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), this.tearMat);
      tearDrop.scale.set(0.85, 0.5, 1.35);
      tearDrop.position.set(dir * -0.08, 0.028, 0.28);
      eg.add(b1, b2, stream, tearDrop);
      eg.position.set(ex, 0, -0.055);
      return eg;
    };
    const sweatDrop = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 6), this.tearMat);
    sweatDrop.scale.set(0.85, 0.6, 1.45);
    sweatDrop.position.set(eyeGap + 0.24, 0.06, -0.19);
    panicFace.add(makeCrossEye(-eyeGap, 1), makeCrossEye(eyeGap, -1), sweatDrop);

    // Wide clenched white teeth grid screaming mouth matching reference video!
    const mouthCavity = new THREE.Mesh(
      new RoundedBoxGeometry(0.42, 0.052, 0.24, 2, 0.024),
      new THREE.MeshStandardMaterial({ color: '#331117', roughness: 0.72 })
    );
    mouthCavity.position.set(0, 0.02, 0.165);
    const teethSlab = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.04, 0.165),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.28 })
    );
    teethSlab.position.set(0, 0.042, 0.165);
    const toothLineH = new THREE.Mesh(new THREE.BoxGeometry(0.365, 0.015, 0.018), this.pupilMat);
    toothLineH.position.set(0, 0.064, 0.165);
    panicFace.add(mouthCavity, teethSlab, toothLineH);
    for (const tx of [-0.11, -0.036, 0.036, 0.11]) {
      const toothLineV = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.015, 0.17), this.pupilMat);
      toothLineV.position.set(tx, 0.064, 0.165);
      panicFace.add(toothLineV);
    }
    panicFace.visible = false;

    // Persistent Gloomy / Sad Face after cutting (stays sad until puzzle victory!)
    const sadFace = new THREE.Group();
    const sEyeL = new THREE.Mesh(new THREE.SphereGeometry(eyeR * 0.94, 12, 10), this.eyeWhiteMat);
    sEyeL.scale.set(1, 0.56, 1);
    sEyeL.position.set(-eyeGap, 0.02, -0.04);
    const sEyeR = sEyeL.clone();
    sEyeR.position.x = eyeGap;
    const sPupL = new THREE.Mesh(new THREE.SphereGeometry(eyeR * 0.48, 10, 8), this.pupilMat);
    sPupL.scale.set(1, 0.5, 1);
    sPupL.position.set(-eyeGap, 0.072, -0.02);
    const sPupR = sPupL.clone();
    sPupR.position.x = eyeGap;
    const browL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.032, 0.038), this.pupilMat);
    browL.position.set(-eyeGap, 0.056, -0.14);
    browL.rotation.y = 0.42;
    const browR = browL.clone();
    browR.position.x = eyeGap;
    browR.rotation.y = -0.42;
    const frown = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.028, 8, 16, Math.PI), this.pupilMat);
    frown.rotation.x = Math.PI / 2;
    frown.rotation.z = Math.PI;
    frown.position.set(0, 0.026, 0.21);
    const clingTearL = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), this.tearMat);
    clingTearL.scale.set(0.8, 0.55, 1.35);
    clingTearL.position.set(-eyeGap - 0.05, 0.035, 0.055);
    const clingTearR = clingTearL.clone();
    clingTearR.position.x = eyeGap + 0.05;
    sadFace.add(sEyeL, sEyeR, sPupL, sPupR, browL, browR, frown, clingTearL, clingTearR);
    sadFace.visible = false;

    // Frankenstein Mismatched Goofy Face!
    const frankFace = new THREE.Group();
    const fEyeL = new THREE.Mesh(new THREE.SphereGeometry(eyeR * 1.15, 14, 12), this.eyeWhiteMat);
    fEyeL.scale.set(1, 0.62, 1);
    fEyeL.position.set(-eyeGap, 0.025, -0.04);
    const fEyeR = new THREE.Mesh(new THREE.SphereGeometry(eyeR * 0.85, 14, 12), this.eyeWhiteMat);
    fEyeR.scale.set(1, 0.55, 1);
    fEyeR.position.set(eyeGap, 0.02, -0.04);
    const fPupL = pupilL.clone();
    fPupL.position.set(-eyeGap, 0.085, -0.03);
    const fPupR = pupilR.clone();
    fPupR.position.set(eyeGap, 0.068, -0.03);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(eyeGap * 2.5, 0.045, 0.055), this.darkStitchMat);
    brow.position.set(0, 0.055, -0.17);
    const fSmile = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.035, 0.045), this.darkStitchMat);
    fSmile.position.set(0, 0.025, 0.16);
    for (const tx of [-0.1, 0, 0.1]) {
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.04, 0.1), this.darkStitchMat);
      tick.position.set(tx, 0.03, 0.16);
      frankFace.add(tick);
    }
    frankFace.add(fEyeL, fEyeR, fPupL, fPupR, brow, fSmile);
    frankFace.visible = false;

    faceGroup.add(happyFace, panicFace, sadFace, frankFace);
    bodyGroup.add(faceGroup);

    // 6. Soft grounded contact shadow plane underneath entire block
    const shadowMesh = new THREE.Mesh(
      this.shadowGeo,
      new THREE.MeshBasicMaterial({
        map: this.contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.44,
      })
    );
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = 0.02;
    shadowMesh.scale.set(bounds.width * CELL_SIZE + 0.5, bounds.height * CELL_SIZE + 0.5, 1);
    group.add(shadowMesh);

    this.blocksGroup.add(group);
    void present;

    const vis: SlimeBlockVisual = {
      group,
      bodyGroup,
      leftArm,
      rightArm,
      faceGroup,
      happyFace,
      panicFace,
      sadFace,
      frankFace,
      eyeLMesh: block.isFrankenstein ? fEyeL : eyeL,
      eyeRMesh: block.isFrankenstein ? fEyeR : eyeRMesh,
      pupilL: block.isFrankenstein ? fPupL : pupilL,
      pupilR: block.isFrankenstein ? fPupR : pupilR,
      shadowMesh,
      hitProxies,
      squashY: 1,
      squashVel: 0,
      tiltX: 0,
      tiltZ: 0,
      prevRenderX: block.worldX,
      prevRenderZ: block.worldY,
      moodBuilt: 'happy',
      signature,
    };
    this.blockVisuals.set(block.id, vis);
    return vis;
  }

  private removeStaleVisuals(): void {
    const alive = new Set(this.blocks.map((b) => b.id));
    for (const [id, vis] of this.blockVisuals) {
      if (!alive.has(id)) {
        this.blocksGroup.remove(vis.group);
        this.blockVisuals.delete(id);
      }
    }
  }

  // ===== Level Loading & Positioning =====

  private loadLevel(level: number, seedOverride?: number): void {
    this.sfx.stopMonsterScreamImmediate();
    this.levelDef = generateLevel(level, seedOverride);
    this.splatterGroup.clear();
    this.hintGroup.clear();
    this.ghostGroup.clear();
    this.seamGroup.clear();
    this.callouts = [];
    this.undoStack = [];
    this.draggingBlockId = null;
    this.selectedBlockId = null;
    this.hoveredBlockId = null;
    this.cutPlan = null;
    this.cutAutoAnim = false;
    this.cutHolding = false;
    this.cutHasEnteredFlesh = false;
    this.cutOozeTimer = 0;
    this.cutBladeStained = false;
    this.clearCutSlitMesh();
    this.scissorsGroup.visible = false;
    this.knifeGroup.visible = false;
    this.needleGroup.visible = false;
    this.cutPreviewGroup.clear();
    this.manualCutAnim = null;
    this.stitchAnim = null;
    this.hint = null;
    this.hintMessage = null;
    this.hintTimer = 0;
    this.cuts = 0;
    this.stitches = 0;
    this.frankensteins = 0;
    this.elapsedSeconds = 0;
    this.victoryPulse = 0;
    this.postCutZoomTimer = 0;
    this.spawnBlocked = false;
    this.scissorStainGroup.clear();
    this.knifeStainGroup.clear();
    this.isNewBest = false;
    this.tool = 'move';

    this.buildWoodBoard();

    // Clear old block meshes
    this.blocksGroup.clear();
    this.blockVisuals.clear();

    const trayItems = this.levelDef.initialBlocks.filter((b) => b.trayIndex >= 0);
    const placedItems = this.levelDef.initialBlocks.filter((b) => b.trayIndex < 0);
    this.blocks = [];

    for (const def of placedItems) {
      const bx = def.boardX ?? 0;
      const by = def.boardY ?? 0;
      const wp = this.gridToBlockCenter(def.cells, bx, by);
      this.blocks.push({
        id: `blk_${this.idCounter++}`,
        cells: def.cells.map((c) => ({ ...c })),
        cellColors: [...def.cellColors],
        primaryColor: computePrimaryColor(def.cellColors),
        theme: def.theme ?? 'plain',
        variant: def.variant ?? 0,
        boardX: bx,
        boardY: by,
        worldX: wp.x,
        worldY: wp.z,
        renderX: wp.x,
        renderY: wp.z,
        lift: 0,
        stitchedEdges: def.stitchedEdges ? def.stitchedEdges.map((e) => ({ ...e })) : [],
        isFrankenstein: isMultiColor(def.cellColors),
        seed: this.idCounter * 19 + level * 7,
        moodOverride: null,
        moodTimer: 0,
        scaleX: 1,
        scaleY: 1,
        wiggle: 0,
        prevBoardX: bx,
        prevBoardY: by,
        prevWorldX: wp.x,
        prevWorldY: wp.z,
      });
    }

    trayItems.forEach((def, idx) => {
      this.blocks.push({
        id: `blk_${this.idCounter++}`,
        cells: def.cells.map((c) => ({ ...c })),
        cellColors: [...def.cellColors],
        primaryColor: computePrimaryColor(def.cellColors),
        theme: def.theme ?? 'plain',
        variant: def.variant ?? 0,
        boardX: null,
        boardY: null,
        worldX: 0,
        worldY: 0,
        renderX: 0,
        renderY: 0,
        lift: 0,
        stitchedEdges: def.stitchedEdges ? def.stitchedEdges.map((e) => ({ ...e })) : [],
        isFrankenstein: isMultiColor(def.cellColors),
        seed: this.idCounter * 23 + idx * 13,
        moodOverride: null,
        moodTimer: 0,
        scaleX: 1,
        scaleY: 1,
        wiggle: 0,
        prevBoardX: null,
        prevBoardY: null,
        prevWorldX: 0,
        prevWorldY: 0,
      });
    });

    this.arrangeTray3D();
    this.blocks.forEach((b) => this.getOrCreateBlockVisual(b));
    this.recomputeStitchSeams();
    this.updateCameraHome();
    this.emitSnapshot();
  }

  /** World-space center of a block positioned at board cell (bx, by). */
  private gridToBlockCenter(cells: MonsterBlock['cells'], bx: number, by: number): { x: number; z: number } {
    const b = getBlockBounds(cells);
    return {
      x: BOARD_ORIGIN_X + (bx + b.width / 2) * CELL_SIZE,
      z: BOARD_ORIGIN_Z + (by + b.height / 2) * CELL_SIZE,
    };
  }

  /** Convert a block's world center back to top-left board grid (col, row). */
  private worldCenterToGrid(cells: MonsterBlock['cells'], wx: number, wz: number): { x: number; y: number } {
    const b = getBlockBounds(cells);
    return {
      x: Math.round((wx - BOARD_ORIGIN_X) / CELL_SIZE - b.width / 2),
      y: Math.round((wz - BOARD_ORIGIN_Z) / CELL_SIZE - b.height / 2),
    };
  }

  private getLayoutMode(): 'desktop' | 'mobile-portrait' | 'mobile-landscape' {
    if (this.width < this.height * 0.92) return 'mobile-portrait';
    if (this.height < 560) return 'mobile-landscape';
    return 'desktop';
  }

  /** Clean non-overlapping 3D tray shelf tuned for desktop, mobile portrait, and mobile landscape! */
  private arrangeTray3D(): void {
    const trayBlocks = this.blocks.filter((b) => b.boardX === null);
    const mode = this.getLayoutMode();
    const isPortrait = mode === 'mobile-portrait';
    const isMobileLand = mode === 'mobile-landscape';
    const startX = isPortrait ? -5.5 : 0.4;
    const maxRight = isPortrait ? -0.9 : isMobileLand ? 6.0 : 5.4;
    const startZ = isPortrait ? 2.55 : isMobileLand ? -2.4 : -2.65;
    const gapX = isPortrait ? 0.65 : isMobileLand ? 0.78 : 0.95;
    const gapZ = isPortrait ? 0.65 : isMobileLand ? 0.72 : 0.92;

    if (isPortrait) {
      BIN_POS.set(-1.35, 0, -3.1);
    } else if (isMobileLand) {
      BIN_POS.set(6.45, 0, 2.3);
    } else {
      BIN_POS.set(5.75, 0, 2.55);
    }
    this.binGroup.position.copy(BIN_POS);

    let cx = startX;
    let cz = startZ;
    let rowMaxH = 0;

    for (let i = 0; i < trayBlocks.length; i++) {
      const blk = trayBlocks[i];
      const b = getBlockBounds(blk.cells);
      const bw = b.width * CELL_SIZE;
      const bh = b.height * CELL_SIZE;
      if (i > 0 && cx + bw > maxRight) {
        cx = startX;
        cz += rowMaxH + gapZ;
        rowMaxH = 0;
      }
      blk.worldX = cx + bw / 2;
      blk.worldY = cz + bh / 2;
      blk.renderX = blk.worldX;
      blk.renderY = blk.worldY;
      blk.prevWorldX = blk.worldX;
      blk.prevWorldY = blk.worldY;
      cx += bw + gapX;
      rowMaxH = Math.max(rowMaxH, bh);
    }
  }

  private updateCameraHome(): void {
    const mode = this.getLayoutMode();
    const isPortrait = mode === 'mobile-portrait';
    const isMobileLand = mode === 'mobile-landscape';
    const boardMidX = BOARD_ORIGIN_X + (this.levelDef.board.cols * CELL_SIZE) / 2;
    const targetX = isPortrait ? boardMidX + 0.1 : isMobileLand ? -0.65 : 0.25;
    if (this.cameraTilt === 'top') {
      this.camPosTarget.set(
        targetX,
        isPortrait ? 21.8 : isMobileLand ? 14.5 : 15.6,
        isPortrait ? 2.6 : 0.85
      );
      this.camLookTarget.set(targetX, 0, isPortrait ? 2.3 : 0.35);
    } else {
      this.camPosTarget.set(
        targetX,
        isPortrait ? 18.8 : isMobileLand ? 11.4 : 12.6,
        isPortrait ? 13.6 : isMobileLand ? 8.8 : 10.2
      );
      this.camLookTarget.set(targetX, 0, isPortrait ? 2.4 : isMobileLand ? 0.35 : 0.65);
    }
    if (this.phase === 'title') {
      this.camPosTarget.y += 0.6;
    }
  }

  private resize(): void {
    const prevMode = this.getLayoutMode();
    const rect = this.container.getBoundingClientRect();
    this.width = Math.max(320, Math.round(rect.width || window.innerWidth));
    this.height = Math.max(320, Math.round(rect.height || window.innerHeight));
    const mode = this.getLayoutMode();
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.width, this.height, false);
    if (mode === 'mobile-portrait') {
      BIN_POS.set(-1.35, 0, -3.1);
    } else if (mode === 'mobile-landscape') {
      BIN_POS.set(6.45, 0, 2.3);
    } else {
      BIN_POS.set(5.75, 0, 2.55);
    }
    this.binGroup.position.copy(BIN_POS);
    if (prevMode !== mode && this.blocks.length > 0 && !this.draggingBlockId && !this.cutPlan) {
      this.arrangeTray3D();
      this.recomputeStitchSeams();
      this.renderStitchSeamVisuals();
    }
    this.updateCameraHome();
  }

  // ===== Public Control API =====

  public startGame(): void {
    this.sfx.unlock();
    this.sfx.playSquishPoke();
    this.setPhase('playing');
    this.renderer.domElement.focus?.();
  }

  public setPhase(next: GamePhase): void {
    this.phase = next;
    if (next === 'title' || next === 'paused' || next === 'victory') {
      this.sfx.fadeOutMonsterScream(0.18);
    }
    if (next === 'title') {
      this.postCutZoomTimer = 0;
    }
    document.body.dataset.state = next === 'victory' ? 'gameover' : next;
    this.updateCameraHome();
    this.emitSnapshot();
  }

  public setTool(tool: ToolMode): void {
    this.sfx.unlock();
    this.sfx.playUiClick();
    if (this.cutPlan && tool !== 'cut') this.cancelCutMode();
    this.tool = tool;
    this.manualCutHover = null;
    this.cutPreviewGroup.clear();
    if (tool === 'stitch') this.recomputeStitchSeams();
    this.renderStitchSeamVisuals();
    this.emitSnapshot();
  }

  public setCutToolAndTechnique(tool: CutToolId, technique: CutTechnique): void {
    this.sfx.unlock();
    this.sfx.playUiClick();
    this.cutTool = tool;
    this.cutTechnique = technique;
    if (this.tool !== 'cut') {
      this.tool = 'cut';
      this.renderStitchSeamVisuals();
    }
    this.emitSnapshot();
  }

  /** Unlimited random procedural spawning guarded strictly by EMPTY non-overlapping tabletop space! */
  public spawnRandomBlock(): void {
    if (this.phase !== 'playing') return;
    this.sfx.unlock();

    const blk = createRandomMonsterBlock(`blk_${this.idCounter++}`);
    const mode = this.getLayoutMode();
    const isPortrait = mode === 'mobile-portrait';
    const spawnBounds = {
      minX: isPortrait ? -6.2 : -6.6,
      maxX: isPortrait ? 0.4 : 6.6,
      minZ: isPortrait ? 2.4 : -3.4,
      maxZ: isPortrait ? 7.8 : 4.2,
      step: 0.72,
      boardOriginX: BOARD_ORIGIN_X,
      boardOriginZ: BOARD_ORIGIN_Z,
      boardCols: this.levelDef.board.cols,
      boardRows: this.levelDef.board.rows,
      cellSize: CELL_SIZE,
      binX: BIN_POS.x,
      binZ: BIN_POS.z,
      binClearance: 1.55,
      margin: 0.25,
    };

    let spot = findEmptySpawnSpot(blk.cells, this.blocks, spawnBounds);
    // If large polyomino didn't fit, gracefully try a compact 1x1 slime piece so players never get stuck!
    if (!spot && blk.cells.length > 1) {
      blk.cells = [{ x: 0, y: 0 }];
      blk.cellColors = [blk.cellColors[0]];
      spot = findEmptySpawnSpot(blk.cells, this.blocks, spawnBounds);
    }

    if (!spot) {
      this.spawnBlocked = true;
      this.sfx.playSpawnFull();
      this.hintMessage = 'Ruang penuh! Hapus ke Tong Sisa atau Jahit balok dulu untuk tambah baru.';
      this.hintTimer = 3.2;
      this.spawnCallout('PENUH!', 'Hapus / Jahit dulu', 1.8, 1.5, 0, '#ffe170', '#5c3b09', 1.0);
      this.emitSnapshot();
      return;
    }

    this.spawnBlocked = false;
    this.pushUndo();
    blk.worldX = spot.x;
    blk.worldY = spot.z;
    blk.renderX = spot.x;
    blk.renderY = spot.z;
    blk.prevWorldX = spot.x;
    blk.prevWorldY = spot.z;
    blk.lift = 0.85;
    this.blocks.push(blk);
    this.getOrCreateBlockVisual(blk);
    this.triggerSquish(blk.id, 1.48, 4.2);
    this.selectedBlockId = blk.id;
    this.sfx.playSpawnBlock();
    const themeLabel = blk.theme ? MONSTER_THEMES[blk.theme]?.label ?? 'Slime Baru' : 'Slime Baru';
    this.spawnBurst3D(spot.x, 0.75, spot.z, MONSTER_PALETTES[blk.primaryColor].topLight, 12, 'spark');
    this.spawnCallout('BARU!', themeLabel, spot.x, 1.35, spot.z, '#ffffff', '#1b5e34', 0.95);
    this.recomputeStitchSeams();
    this.emitSnapshot();
  }

  public toggleCameraAngle(): void {
    this.sfx.unlock();
    this.sfx.playRotate();
    this.cameraTilt = this.cameraTilt === '3d' ? 'top' : '3d';
    this.updateCameraHome();
    this.emitOverlay(true);
  }

  public togglePause(): void {
    this.sfx.unlock();
    this.sfx.playUiClick();
    if (this.phase === 'playing') this.setPhase('paused');
    else if (this.phase === 'paused') this.setPhase('playing');
  }

  public toggleMute(): void {
    this.sfx.setMuted(!this.sfx.isMuted());
    if (!this.sfx.isMuted()) {
      this.sfx.unlock();
      this.sfx.playUiClick();
    }
    this.emitSnapshot();
  }

  public restartLevel(): void {
    this.sfx.unlock();
    this.sfx.playSquishPoke();
    this.loadLevel(this.level, this.customSeed);
    this.setPhase('playing');
  }

  public nextLevel(): void {
    this.sfx.unlock();
    this.sfx.playUiClick();
    this.level += 1;
    this.customSeed = undefined;
    try {
      localStorage.setItem(STORAGE_LEVEL_KEY, String(this.level));
    } catch {
      // ignore
    }
    this.loadLevel(this.level);
    this.setPhase('playing');
  }

  public generateRandomLevel(): void {
    this.sfx.unlock();
    this.sfx.playSquishPoke();
    this.customSeed = Math.floor(Math.random() * 900000) + 1000;
    this.loadLevel(this.level, this.customSeed);
    this.setPhase('playing');
  }

  public goToTitle(): void {
    this.sfx.unlock();
    this.sfx.playUiClick();
    this.cancelCutMode();
    this.setPhase('title');
  }

  public rotateSelected(): void {
    this.sfx.unlock();
    const targetId = this.selectedBlockId ?? this.blocks.find((b) => b.boardX === null)?.id;
    if (targetId) this.rotateBlockById(targetId);
  }

  private pushUndo(): void {
    this.undoStack.push({
      blocks: this.blocks.map((b) => ({
        ...b,
        cells: b.cells.map((c) => ({ ...c })),
        cellColors: [...b.cellColors],
        stitchedEdges: b.stitchedEdges.map((e) => ({ ...e })),
        cutEdges: b.cutEdges ? b.cutEdges.map((e) => ({ ...e })) : [],
      })),
      cuts: this.cuts,
      stitches: this.stitches,
      frankensteins: this.frankensteins,
      score: this.score,
    });
    if (this.undoStack.length > 30) {
      this.undoStack.shift();
    }
  }

  public undo(): void {
    this.sfx.unlock();
    if (this.cutPlan) {
      this.cancelCutMode();
      return;
    }
    const prev = this.undoStack.pop();
    if (!prev) return;
    this.sfx.playRotate();
    this.blocks = prev.blocks.map((b) => ({
      ...b,
      cells: b.cells.map((c) => ({ ...c })),
      cellColors: [...b.cellColors],
      stitchedEdges: b.stitchedEdges.map((e) => ({ ...e })),
      cutEdges: b.cutEdges ? b.cutEdges.map((e) => ({ ...e })) : [],
    }));
    this.spawnBlocked = false;
    this.cuts = prev.cuts;
    this.stitches = prev.stitches;
    this.frankensteins = prev.frankensteins;
    this.score = prev.score;
    this.removeStaleVisuals();
    this.blocks.forEach((b) => {
      b.renderX = b.worldX;
      b.renderY = b.worldY;
      this.getOrCreateBlockVisual(b);
    });
    this.recomputeStitchSeams();
    this.renderStitchSeamVisuals();
    this.emitSnapshot();
  }

  public triggerHint(): void {
    this.sfx.unlock();
    this.sfx.playUiClick();
    if (this.cutPlan) return;
    this.recomputeStitchSeams();
    const occ = computeBoardOccupancy(this.levelDef.board, this.blocks);
    const uncovered = this.levelDef.solution.find((sol) =>
      sol.cells.some((c) => !occ.coveredKeys.has(cellKey(c.x, c.y)))
    );
    if (uncovered) {
      this.hint = { cells: uncovered.cells, colorId: uncovered.colorId };
      this.buildHintVisual();
      this.hintMessage =
        this.cuts === 0 && this.levelDef.cutOpportunities > 0
          ? 'Tarik slime berlebih ke papan untuk memotongnya dengan Gunting!'
          : this.frankensteins === 0 && this.levelDef.stitchOpportunities > 0
          ? 'Pilih alat Jahit lalu satukan 2 warna berbeda untuk Daur Ulang!'
          : 'Isi area menyala di papan hingga tertutup rapat!';
      this.hintTimer = 4.5;
      this.emitSnapshot();
    }
  }

  private clearCutSlitMesh(): void {
    if (this.cutSlitMesh) {
      this.scene.remove(this.cutSlitMesh);
      this.cutSlitMesh.geometry.dispose();
      (this.cutSlitMesh.material as THREE.Material).dispose();
      this.cutSlitMesh = null;
    }
  }

  private updateCutSlitMesh(
    lx: number,
    lz: number,
    floorY: number,
    axis: 'vertical' | 'horizontal',
    span: number,
    frac: number,
    bloodColorId: MonsterColorId
  ): void {
    if (frac <= 0.01) {
      this.clearCutSlitMesh();
      return;
    }
    const len = Math.max(0.06, span * Math.min(1, frac));
    const startOff = -span * 0.5;
    const midOff = startOff + len * 0.5;
    const pal = MONSTER_PALETTES[bloodColorId];
    if (!this.cutSlitMesh) {
      this.cutSlitMesh = new THREE.Mesh(
        new THREE.BoxGeometry(1, 0.038, 1),
        new THREE.MeshPhysicalMaterial({
          color: '#520914',
          emissive: pal.blood,
          emissiveIntensity: 0.22,
          roughness: 0.12,
          clearcoat: 0.9,
        })
      );
      this.scene.add(this.cutSlitMesh);
    }
    this.cutSlitMesh.scale.set(axis === 'vertical' ? 0.105 : len, 1, axis === 'vertical' ? len : 0.105);
    this.cutSlitMesh.position.set(
      axis === 'vertical' ? lx : lx + midOff,
      floorY + BLOCK_HEIGHT + 0.018,
      axis === 'vertical' ? lz + midOff : lz
    );
  }

  /** Unified hold-to-cut control invoked by pointer, keyboard, or HUD Tahan Potong button! */
  public setHoldCut(holding: boolean): void {
    if (holding) this.sfx.unlock();
    if (this.cutPlan) {
      const changed = this.cutHolding !== holding;
      this.cutHolding = holding;
      this.cutPlan.isSlicing = holding;
      if (this.cutHasEnteredFlesh) {
        this.sfx.updateMonsterScreamState(holding, this.cutPlan.progress);
      }
      if (changed) this.emitSnapshot();
      return;
    }
    if (this.manualCutAnim) {
      const changed = this.manualCutAnim.isHolding !== holding;
      this.manualCutAnim.isHolding = holding;
      if (this.manualCutAnim.hasEnteredFlesh) {
        this.sfx.updateMonsterScreamState(holding, this.manualCutAnim.progress);
      }
      if (changed) this.emitSnapshot();
    }
  }

  public confirmCut(): void {
    this.setHoldCut(true);
  }

  public cancelCutMode(): void {
    if (!this.cutPlan && !this.manualCutAnim) return;
    this.sfx.fadeOutMonsterScream(0.18);
    this.clearCutSlitMesh();

    if (this.cutPlan) {
      const block = this.blocks.find((b) => b.id === this.cutPlan!.blockId);
      if (block) {
        block.boardX = block.prevBoardX;
        block.boardY = block.prevBoardY;
        block.worldX = block.prevWorldX;
        block.worldY = block.prevWorldY;
        block.moodOverride = null;
        block.moodTimer = 0;
      }
      this.cutPlan = null;
      this.cutAutoAnim = false;
      this.cutHolding = false;
      this.cutHasEnteredFlesh = false;
      this.cutOozeTimer = 0;
      this.cutBladeStained = false;
    }

    if (this.manualCutAnim) {
      const block = this.blocks.find((b) => b.id === this.manualCutAnim!.blockId);
      if (block) {
        block.moodOverride = null;
        block.moodTimer = 0;
      }
      this.manualCutAnim = null;
    }

    this.scissorsGroup.visible = false;
    this.knifeGroup.visible = false;
    if (this.cutLineMesh) {
      this.scene.remove(this.cutLineMesh);
      this.cutLineMesh = null;
    }
    this.updateCameraHome();
    this.emitSnapshot();
  }

  private buildHintVisual(): void {
    this.hintGroup.clear();
    if (!this.hint) return;
    const pal = MONSTER_PALETTES[this.hint.colorId];
    const mat = new THREE.MeshBasicMaterial({
      color: pal.top,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const geo = new RoundedBoxGeometry(CELL_SIZE * 0.9, 0.08, CELL_SIZE * 0.9, 2, 0.06);
    for (const c of this.hint.cells) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(BOARD_ORIGIN_X + (c.x + 0.5) * CELL_SIZE, 0.19, BOARD_ORIGIN_Z + (c.y + 0.5) * CELL_SIZE);
      this.hintGroup.add(m);
    }
  }

  // ===== Raycasting & Input =====

  private updateRayFromEvent(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_mouse, this.camera);
    this.raycaster.ray.intersectPlane(_dragPlane, this.pointerWorld);
  }

  private hitTestBlock(): MonsterBlock | null {
    const proxies: THREE.Object3D[] = [];
    for (const vis of this.blockVisuals.values()) {
      proxies.push(...vis.hitProxies);
    }
    const hits = this.raycaster.intersectObjects(proxies, false);
    if (!hits.length) return null;
    const id = hits[0].object.userData.blockId as string | undefined;
    if (!id) return null;
    return this.blocks.find((b) => b.id === id) ?? null;
  }

  private triggerSquish(blockId: string, squashTarget: number, velBoost = 0): void {
    const vis = this.blockVisuals.get(blockId);
    if (!vis) return;
    vis.squashY = squashTarget;
    vis.squashVel += velBoost;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.phase === 'title') {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.startGame();
      }
      return;
    }
    if (this.phase === 'victory') {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.nextLevel();
      }
      return;
    }
    if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
      e.preventDefault();
      if (this.cutPlan || this.manualCutAnim) this.cancelCutMode();
      else this.togglePause();
      return;
    }
    if (e.key.toLowerCase() === 'm') {
      this.toggleMute();
      return;
    }
    if (this.phase !== 'playing') return;
    if ((this.cutPlan || this.manualCutAnim) && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      if (!e.repeat) this.setHoldCut(true);
      return;
    }
    const k = e.key.toLowerCase();
    if (k === 'v' || k === '1') this.setTool('move');
    else if (k === 'c' || k === '2') this.setTool('cut');
    else if (k === 's' || k === '3') this.setTool('stitch');
    else if (k === 'r') this.rotateSelected();
    else if (k === 'z') this.undo();
    else if (k === 'h') this.triggerHint();
  }

  private handleKeyUp(e: KeyboardEvent): void {
    if ((this.cutPlan || this.manualCutAnim) && (e.key === 'Enter' || e.key === ' ')) {
      this.setHoldCut(false);
    }
  }

  private handlePointerDown(e: PointerEvent): void {
    if (e.button === 2) return;
    this.sfx.unlock();
    this.updateRayFromEvent(e);

    if (this.phase !== 'playing' || this.stitchAnim) return;

    // Holding anywhere on canvas during an active cut session advances the blade!
    if (this.cutPlan || this.manualCutAnim) {
      this.setHoldCut(true);
      return;
    }

    if (this.tool === 'stitch') {
      const seam = this.findNearestSeam(this.pointerWorld.x, this.pointerWorld.z, 1.35);
      if (seam) {
        this.beginStitch(seam);
        return;
      }
    }

    if (this.tool === 'cut') {
      const hit = this.hitTestBlock();
      if (hit && hit.cells.length >= 2) {
        const line = this.findClosestCutLineOnBlock(hit, this.pointerWorld.x, this.pointerWorld.z);
        if (line) {
          this.startManualCutAnimation(hit, line, true);
          return;
        }
      }
      return;
    }

    const hit = this.hitTestBlock();
    if (hit) {
      this.selectedBlockId = hit.id;
      this.draggingBlockId = hit.id;
      this.dragOffsetX = hit.worldX - this.pointerWorld.x;
      this.dragOffsetZ = hit.worldY - this.pointerWorld.z;
      hit.prevBoardX = hit.boardX;
      hit.prevBoardY = hit.boardY;
      hit.prevWorldX = hit.worldX;
      hit.prevWorldY = hit.worldY;
      this.triggerSquish(hit.id, 1.24, 2.2);
      this.sfx.playPickup();
      this.emitSnapshot();
    } else {
      this.selectedBlockId = null;
      this.emitSnapshot();
    }
  }

  private handlePointerMove(e: PointerEvent): void {
    this.updateRayFromEvent(e);
    if (this.phase !== 'playing' || this.cutPlan || this.manualCutAnim) return;

    if (this.draggingBlockId) {
      const blk = this.blocks.find((b) => b.id === this.draggingBlockId);
      if (!blk) return;
      blk.worldX = this.pointerWorld.x + this.dragOffsetX;
      blk.worldY = this.pointerWorld.z + this.dragOffsetZ;
      this.overBin =
        Math.hypot(blk.worldX - BIN_POS.x, blk.worldY - BIN_POS.z) < 1.35;
      this.updateHoverDropGhost(blk);
      return;
    }

    if (this.tool === 'stitch') {
      this.hoveredSeam = this.findNearestSeam(this.pointerWorld.x, this.pointerWorld.z, 1.35);
      return;
    }

    const hov = this.hitTestBlock();
    this.hoveredBlockId = hov?.id ?? null;
    if (this.tool === 'cut' && hov && hov.cells.length >= 2) {
      const line = this.findClosestCutLineOnBlock(hov, this.pointerWorld.x, this.pointerWorld.z);
      this.manualCutHover = line ? { blockId: hov.id, line } : null;
      this.updateManualCutPreview(hov, line);
    } else {
      this.manualCutHover = null;
      this.cutPreviewGroup.clear();
    }
  }

  private handlePointerUp(): void {
    if (this.cutPlan || this.manualCutAnim) {
      this.setHoldCut(false);
    }
    if (!this.draggingBlockId) return;
    const blk = this.blocks.find((b) => b.id === this.draggingBlockId);
    this.draggingBlockId = null;
    this.ghostGroup.clear();
    if (!blk) return;

    // 1. Tossed into 3D Tong Sisa!
    if (this.overBin) {
      this.overBin = false;
      this.pushUndo();
      this.blocks = this.blocks.filter((b) => b.id !== blk.id);
      this.spawnBlocked = false;
      this.removeStaleVisuals();
      this.spawnBurst3D(BIN_POS.x, 0.8, BIN_POS.z, MONSTER_PALETTES[blk.primaryColor].top, 14, 'slime');
      this.spawnCallout('Daur Ulang!', 'Sisa dibersihkan', BIN_POS.x, 1.35, BIN_POS.z, '#ffffff', '#226139', 0.9);
      this.sfx.playDiscard();
      this.recomputeStitchSeams();
      this.renderStitchSeamVisuals();
      this.emitSnapshot();
      return;
    }

    // 2. Check board snap / Cut Mode!
    const gridPos = this.worldCenterToGrid(blk.cells, blk.worldX, blk.worldY);
    const evalRes = evaluateDropOnBoard(this.levelDef.board, this.blocks, blk, gridPos.x, gridPos.y);

    if (evalRes.validCount > 0) {
      if (evalRes.fitsCleanly) {
        this.pushUndo();
        const snapped = this.gridToBlockCenter(blk.cells, gridPos.x, gridPos.y);
        blk.boardX = gridPos.x;
        blk.boardY = gridPos.y;
        blk.worldX = snapped.x;
        blk.worldY = snapped.z;
        this.spawnBlocked = false;
        this.triggerSquish(blk.id, 0.62, -4.2);
        this.score += 15;
        this.sfx.playSnap(true);
        this.spawnBurst3D(snapped.x, 0.55, snapped.z, MONSTER_PALETTES[blk.primaryColor].topLight, 8, 'spark');
        this.recomputeStitchSeams();
        this.renderStitchSeamVisuals();
        this.checkVictory();
        this.emitSnapshot();
        return;
      }

      const line = findBestCutLineForMask(blk.cells, evalRes.keepMask);
      if (line) {
        this.enterCutMode(blk, gridPos.x, gridPos.y, line);
        return;
      }
    }

    // 3. Dropped onto mint ceramic tabletop — magnet-snap next to nearby slime neighbor for easy Frankenstein stitching!
    blk.boardX = null;
    blk.boardY = null;
    this.tryMagnetTrayNeighbor(blk);
    this.triggerSquish(blk.id, 0.68, -3.5);
    this.sfx.playSnap(false);
    this.recomputeStitchSeams();
    this.renderStitchSeamVisuals();
    this.emitSnapshot();
  }

  private tryMagnetTrayNeighbor(blk: MonsterBlock): void {
    const bA = getBlockBounds(blk.cells);
    const originAX = blk.worldX - (bA.width / 2) * CELL_SIZE;
    const originAZ = blk.worldY - (bA.height / 2) * CELL_SIZE;

    for (const other of this.blocks) {
      if (other.id === blk.id || other.boardX !== null) continue;
      const bB = getBlockBounds(other.cells);
      const originBX = other.worldX - (bB.width / 2) * CELL_SIZE;
      const originBZ = other.worldY - (bB.height / 2) * CELL_SIZE;

      const relX = Math.round((originAX - originBX) / CELL_SIZE);
      const relZ = Math.round((originAZ - originBZ) / CELL_SIZE);
      const snapAX = originBX + relX * CELL_SIZE + (bA.width / 2) * CELL_SIZE;
      const snapAZ = originBZ + relZ * CELL_SIZE + (bA.height / 2) * CELL_SIZE;

      if (Math.hypot(blk.worldX - snapAX, blk.worldY - snapAZ) < 0.72) {
        const shared = findSharedCellEdges(other.cells, 0, 0, blk.cells, relX, relZ);
        if (shared.length > 0) {
          blk.worldX = snapAX;
          blk.worldY = snapAZ;
          this.triggerSquish(other.id, 0.8, -1.8);
          this.spawnCallout('Rapat!', 'Siap dijahit', blk.worldX, 1.25, blk.worldY, '#fff3b0', '#5a430c', 0.82);
          return;
        }
      }
    }
  }

  private updateHoverDropGhost(blk: MonsterBlock): void {
    this.ghostGroup.clear();
    const gp = this.worldCenterToGrid(blk.cells, blk.worldX, blk.worldY);
    const evalRes = evaluateDropOnBoard(this.levelDef.board, this.blocks, blk, gp.x, gp.y);
    if (evalRes.validCount === 0) return;

    const okGeo = new RoundedBoxGeometry(CELL_SIZE * 0.9, 0.08, CELL_SIZE * 0.9, 2, 0.06);
    for (let i = 0; i < blk.cells.length; i++) {
      const c = blk.cells[i];
      const ok = evalRes.keepMask[i];
      const mat = new THREE.MeshBasicMaterial({
        color: ok ? '#49d478' : '#f2433d',
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      });
      const m = new THREE.Mesh(okGeo, mat);
      m.position.set(
        BOARD_ORIGIN_X + (gp.x + c.x + 0.5) * CELL_SIZE,
        0.18,
        BOARD_ORIGIN_Z + (gp.y + c.y + 0.5) * CELL_SIZE
      );
      this.ghostGroup.add(m);
    }
  }

  private rotateBlockById(id: string): void {
    const idx = this.blocks.findIndex((b) => b.id === id);
    if (idx < 0) return;
    const blk = this.blocks[idx];
    this.pushUndo();
    const rot = rotateBlockCW(blk);
    if (rot.boardX !== null && rot.boardY !== null) {
      const evalRes = evaluateDropOnBoard(
        this.levelDef.board,
        this.blocks.filter((b) => b.id !== id),
        rot,
        rot.boardX,
        rot.boardY
      );
      if (!evalRes.fitsCleanly) {
        rot.boardX = null;
        rot.boardY = null;
      }
    }
    this.blocks[idx] = rot;
    this.getOrCreateBlockVisual(rot);
    this.triggerSquish(rot.id, 1.2, 2.5);
    this.sfx.playRotate();
    this.recomputeStitchSeams();
    this.renderStitchSeamVisuals();
    this.emitSnapshot();
  }

  // ===== Dramatic 3D Cut Mode =====

  private enterCutMode(blk: MonsterBlock, dropX: number, dropY: number, line: CutLine): void {
    const snapped = this.gridToBlockCenter(blk.cells, dropX, dropY);
    blk.worldX = snapped.x;
    blk.worldY = snapped.z;
    blk.renderX = snapped.x;
    blk.renderY = snapped.z;
    // Stay calm/curious BEFORE the blade actually touches flesh!
    blk.moodOverride = 'curious';
    blk.moodTimer = 999;

    this.cutPlan = {
      blockId: blk.id,
      lines: [line],
      dropBoardX: dropX,
      dropBoardY: dropY,
      source: 'overlap',
      progress: 0,
      isSlicing: false,
    };
    this.cutAutoAnim = false;
    this.cutHolding = false;
    this.cutHasEnteredFlesh = false;
    this.cutOozeTimer = 0;
    this.cutBladeStained = false;
    this.clearCutSlitMesh();

    // Glowing crimson 3D cut guide bar
    const bounds = getBlockBounds(blk.cells);
    if (this.cutLineMesh) this.scene.remove(this.cutLineMesh);
    const len = (line.axis === 'vertical' ? bounds.height : bounds.width) * CELL_SIZE + 0.5;
    this.cutLineMesh = new THREE.Mesh(
      new THREE.BoxGeometry(line.axis === 'vertical' ? 0.08 : len, 0.09, line.axis === 'vertical' ? len : 0.08),
      new THREE.MeshBasicMaterial({ color: '#ff3830' })
    );
    const lx =
      line.axis === 'vertical'
        ? blk.worldX - (bounds.width / 2) * CELL_SIZE + line.index * CELL_SIZE
        : blk.worldX;
    const lz =
      line.axis === 'horizontal'
        ? blk.worldY - (bounds.height / 2) * CELL_SIZE + line.index * CELL_SIZE
        : blk.worldY;
    this.cutLineMesh.position.set(lx, 0.14 + BLOCK_HEIGHT + 0.12, lz);
    this.scene.add(this.cutLineMesh);

    const span = (line.axis === 'vertical' ? bounds.height : bounds.width) * CELL_SIZE;
    this.scissorsGroup.visible = true;
    this.knifeGroup.visible = false;
    this.scissorsGroup.position.set(
      line.axis === 'vertical' ? lx : lx - span * 0.5 - 0.55,
      0.14 + BLOCK_HEIGHT + 0.62,
      line.axis === 'vertical' ? lz - span * 0.5 - 0.55 : lz
    );
    this.scissorsGroup.rotation.set(0, line.axis === 'vertical' ? -Math.PI / 2 : 0, -0.28);

    // Smooth dramatic close-up zoom keeping BOTH crying halves fully visible!
    this.camPosTarget.set(blk.worldX + 0.55, 5.2, blk.worldY + 4.5);
    this.camLookTarget.set(blk.worldX, 0.25, blk.worldY);
    this.trauma = 0.1;
    this.emitSnapshot();
  }

  private completeOverlapCut(): void {
    const plan = this.cutPlan;
    if (!plan) return;
    const blk = this.blocks.find((b) => b.id === plan.blockId);
    if (!blk) return;

    this.pushUndo();
    const evalRes = evaluateDropOnBoard(this.levelDef.board, this.blocks, blk, plan.dropBoardX, plan.dropBoardY);
    const sliced = sliceCellsByKeepMask(blk.cells, blk.cellColors, blk.stitchedEdges, evalRes.keepMask);

    this.spawnSlimeSplatter3D(blk.worldX, blk.worldY, blk.primaryColor, 20);
    this.stainBlade(this.cutTool, blk.primaryColor);

    // Nearby blocks flinch & jiggle!
    for (const nb of this.blocks) {
      if (nb.id === blk.id) continue;
      if (Math.hypot(nb.worldX - blk.worldX, nb.worldY - blk.worldY) < 3.6) {
        nb.moodOverride = 'wince';
        nb.moodTimer = 1.65;
        this.triggerSquish(nb.id, 0.72, -3.2);
      }
    }

    this.blocks = this.blocks.filter((b) => b.id !== blk.id);
    this.removeStaleVisuals();

    for (const k of sliced.kept) {
      const bx = plan.dropBoardX + k.shiftX;
      const by = plan.dropBoardY + k.shiftY;
      const wp = this.gridToBlockCenter(k.cells, bx, by);
      const nb: MonsterBlock = {
        id: `blk_${this.idCounter++}`,
        cells: k.cells,
        cellColors: k.cellColors,
        primaryColor: computePrimaryColor(k.cellColors),
        theme: blk.theme ?? 'plain',
        variant: blk.variant ?? 0,
        boardX: bx,
        boardY: by,
        worldX: wp.x,
        worldY: wp.z,
        renderX: wp.x,
        renderY: wp.z,
        lift: 0,
        stitchedEdges: k.stitchedEdges,
        cutEdges: buildNewCutEdges(blk.cells, blk.cellColors, k.shiftX, k.shiftY, k.cells, blk.cutEdges),
        traumatized: true,
        isFrankenstein: isMultiColor(k.cellColors),
        seed: (blk.seed + 31) % 9999,
        moodOverride: 'panic',
        moodTimer: 1.4,
        scaleX: 1,
        scaleY: 1,
        wiggle: 0,
        prevBoardX: bx,
        prevBoardY: by,
        prevWorldX: wp.x,
        prevWorldY: wp.z,
      };
      this.blocks.push(nb);
      this.getOrCreateBlockVisual(nb);
      this.triggerSquish(nb.id, 0.58, -4.5);
    }

    // Pop cut-off slime leftovers onto the right tabletop ready for Frankenstein stitching!
    sliced.removed.forEach((rem, idx) => {
      const tx = 1.2 + idx * 1.4;
      const tz = 1.6 + (idx % 2) * 1.1;
      const nb: MonsterBlock = {
        id: `blk_${this.idCounter++}`,
        cells: rem.cells,
        cellColors: rem.cellColors,
        primaryColor: computePrimaryColor(rem.cellColors),
        theme: blk.theme ?? 'plain',
        variant: blk.variant ?? 0,
        boardX: null,
        boardY: null,
        worldX: tx,
        worldY: tz,
        renderX: blk.worldX,
        renderY: blk.worldY,
        lift: 0.6,
        stitchedEdges: rem.stitchedEdges,
        cutEdges: buildNewCutEdges(blk.cells, blk.cellColors, rem.shiftX, rem.shiftY, rem.cells, blk.cutEdges),
        traumatized: true,
        isFrankenstein: isMultiColor(rem.cellColors),
        seed: (blk.seed + (idx + 2) * 31) % 9999,
        moodOverride: 'panic',
        moodTimer: 1.85,
        scaleX: 1,
        scaleY: 1,
        wiggle: 0,
        prevBoardX: null,
        prevBoardY: null,
        prevWorldX: tx,
        prevWorldY: tz,
      };
      this.blocks.push(nb);
      this.getOrCreateBlockVisual(nb);
      this.triggerSquish(nb.id, 1.32, 3.8);
    });

    this.cuts += 1;
    this.score += 35;
    this.hitstopTimer = 0.055;
    this.trauma = 0.52;
    this.postCutZoomTimer = 0.85;
    this.sfx.playCutSlice();
    this.sfx.fadeOutMonsterScream(0.42);
    this.spawnCallout('KRESS!', 'Slime terpotong', blk.worldX, 1.35, blk.worldY, '#ffe97a', '#6e2309', 1.15);

    this.cutPlan = null;
    this.cutAutoAnim = false;
    this.cutHolding = false;
    this.cutHasEnteredFlesh = false;
    this.cutOozeTimer = 0;
    this.cutBladeStained = false;
    this.clearCutSlitMesh();
    this.scissorsGroup.visible = false;
    this.knifeGroup.visible = false;
    if (this.cutLineMesh) {
      this.scene.remove(this.cutLineMesh);
      this.cutLineMesh = null;
    }
    this.updateCameraHome();
    this.recomputeStitchSeams();
    this.renderStitchSeamVisuals();
    this.checkVictory();
    this.emitSnapshot();
  }

  private updateManualCutPreview(blk: MonsterBlock, line: CutLine | null): void {
    this.cutPreviewGroup.clear();
    if (!line) return;
    const bounds = getBlockBounds(blk.cells);
    const len = (line.axis === 'vertical' ? bounds.height : bounds.width) * CELL_SIZE + 0.35;
    const dashCount = Math.max(4, Math.round(len / 0.32));
    const mat = new THREE.MeshBasicMaterial({
      color: this.cutTool === 'knife' ? '#ffe56b' : '#ff453a',
    });
    const lx =
      line.axis === 'vertical'
        ? blk.worldX - (bounds.width / 2) * CELL_SIZE + line.index * CELL_SIZE
        : blk.worldX;
    const lz =
      line.axis === 'horizontal'
        ? blk.worldY - (bounds.height / 2) * CELL_SIZE + line.index * CELL_SIZE
        : blk.worldY;
    for (let i = 0; i < dashCount; i++) {
      const off = ((i + 0.5) / dashCount - 0.5) * len;
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(
          line.axis === 'vertical' ? 0.085 : 0.16,
          0.075,
          line.axis === 'vertical' ? 0.16 : 0.085
        ),
        mat
      );
      bar.position.set(
        line.axis === 'vertical' ? lx : lx + off,
        (blk.boardX !== null ? 0.14 : 0) + BLOCK_HEIGHT + 0.11,
        line.axis === 'vertical' ? lz + off : lz
      );
      this.cutPreviewGroup.add(bar);
    }
  }

  private startManualCutAnimation(blk: MonsterBlock, line: CutLine, startHolding = false): void {
    this.cutPreviewGroup.clear();
    // Do NOT scream/cry/bleed before blade physically reaches flesh!
    blk.moodOverride = 'curious';
    blk.moodTimer = 999;
    this.clearCutSlitMesh();

    const bounds = getBlockBounds(blk.cells);
    const lx =
      line.axis === 'vertical'
        ? blk.worldX - (bounds.width / 2) * CELL_SIZE + line.index * CELL_SIZE
        : blk.worldX;
    const lz =
      line.axis === 'horizontal'
        ? blk.worldY - (bounds.height / 2) * CELL_SIZE + line.index * CELL_SIZE
        : blk.worldY;
    const span = (line.axis === 'vertical' ? bounds.height : bounds.width) * CELL_SIZE;
    const floorY = blk.boardX !== null ? 0.14 : 0;

    const toolGroup = this.cutTool === 'knife' ? this.knifeGroup : this.scissorsGroup;
    toolGroup.visible = true;
    (this.cutTool === 'knife' ? this.scissorsGroup : this.knifeGroup).visible = false;
    toolGroup.position.set(
      line.axis === 'vertical' ? lx : lx - span * 0.5 - 0.55,
      floorY + BLOCK_HEIGHT + 0.62,
      line.axis === 'vertical' ? lz - span * 0.5 - 0.55 : lz
    );
    toolGroup.rotation.set(0, line.axis === 'vertical' ? -Math.PI / 2 : 0, -0.26);

    const contactThreshold = this.cutTechnique === 'chop' ? 0.26 : 0.08;
    const duration =
      this.cutTechnique === 'chop' ? 0.85 : this.cutTechnique === 'slice' ? 1.45 : 1.65;

    this.manualCutAnim = {
      blockId: blk.id,
      line,
      progress: 0,
      duration,
      contactThreshold,
      hasEnteredFlesh: false,
      isHolding: startHolding,
      oozeTimer: 0,
      lastSnipIdx: -1,
      bladeStained: false,
      tool: this.cutTool,
      technique: this.cutTechnique,
      committed: false,
    };
    // Dramatic close-up zoom framing the crying face & vertical blade cleanly!
    this.camPosTarget.set(lx + 0.85, 5.4, lz + 4.35);
    this.camLookTarget.set(lx, 0.35, lz);
    this.emitSnapshot();
  }

  private findClosestCutLineOnBlock(blk: MonsterBlock, wx: number, wz: number): CutLine | null {
    const lines = getValidCutLines(blk);
    if (!lines.length) return null;
    const bounds = getBlockBounds(blk.cells);
    const ox = blk.worldX - (bounds.width / 2) * CELL_SIZE;
    const oz = blk.worldY - (bounds.height / 2) * CELL_SIZE;
    let best: CutLine | null = null;
    let bestD = Infinity;
    for (const line of lines) {
      const d =
        line.axis === 'vertical'
          ? Math.abs(wx - (ox + line.index * CELL_SIZE))
          : Math.abs(wz - (oz + line.index * CELL_SIZE));
      if (d < bestD) {
        bestD = d;
        best = line;
      }
    }
    return best;
  }

  private performManualCut(blk: MonsterBlock, line: CutLine, technique: CutTechnique = this.cutTechnique): void {
    const parts = sliceBlockAlongLine(blk, line);
    if (parts.length < 2) {
      this.sfx.fadeOutMonsterScream(0.2);
      return;
    }

    this.pushUndo();
    const bounds = getBlockBounds(blk.cells);
    const ox = blk.worldX - (bounds.width / 2) * CELL_SIZE;
    const oz = blk.worldY - (bounds.height / 2) * CELL_SIZE;
    const cutX = line.axis === 'vertical' ? ox + line.index * CELL_SIZE : blk.worldX;
    const cutZ = line.axis === 'horizontal' ? oz + line.index * CELL_SIZE : blk.worldY;

    const stainCount = technique === 'chop' ? 28 : technique === 'slice' ? 22 : 18;
    this.spawnSlimeSplatter3D(cutX, cutZ, blk.primaryColor, stainCount, line.axis);
    this.stainBlade(technique === 'snip' ? 'scissors' : 'knife', blk.primaryColor);
    if (technique === 'chop') {
      this.sfx.playKnifeChop();
      this.hitstopTimer = 0.065;
      this.trauma = 0.56;
    } else if (technique === 'slice') {
      this.sfx.playKnifeSlice();
      this.hitstopTimer = 0.045;
      this.trauma = 0.34;
    } else {
      this.sfx.playCutSlice();
      this.hitstopTimer = 0.048;
      this.trauma = 0.38;
    }
    // Scream subsides naturally right as the cut finishes!
    this.sfx.fadeOutMonsterScream(0.42);
    this.clearCutSlitMesh();
    this.postCutZoomTimer = 0.85;

    this.blocks = this.blocks.filter((b) => b.id !== blk.id);
    this.removeStaleVisuals();

    parts.forEach((p, idx) => {
      const pb = getBlockBounds(p.cells);
      const push = p.side === 'a' ? -0.58 : 0.58;
      const wx = ox + (p.shiftX + pb.width / 2) * CELL_SIZE + (line.axis === 'vertical' ? push : 0);
      const wz = oz + (p.shiftY + pb.height / 2) * CELL_SIZE + (line.axis === 'horizontal' ? push : 0);
      const nb: MonsterBlock = {
        id: `blk_${this.idCounter++}`,
        cells: p.cells,
        cellColors: p.cellColors,
        primaryColor: computePrimaryColor(p.cellColors),
        theme: blk.theme ?? 'plain',
        variant: blk.variant ?? 0,
        boardX: null,
        boardY: null,
        worldX: wx,
        worldY: wz,
        renderX: blk.worldX,
        renderY: blk.worldY,
        lift: 0.25,
        stitchedEdges: p.stitchedEdges,
        cutEdges: buildNewCutEdges(blk.cells, blk.cellColors, p.shiftX, p.shiftY, p.cells, blk.cutEdges),
        traumatized: true,
        isFrankenstein: isMultiColor(p.cellColors),
        seed: (blk.seed + idx * 31) % 9999,
        moodOverride: 'panic',
        moodTimer: 1.65,
        scaleX: 1,
        scaleY: 1,
        wiggle: 0,
        prevBoardX: null,
        prevBoardY: null,
        prevWorldX: wx,
        prevWorldY: wz,
      };
      this.blocks.push(nb);
      this.getOrCreateBlockVisual(nb);
      this.triggerSquish(nb.id, technique === 'chop' ? 0.56 : 0.65, -4.2);
    });

    this.cuts += 1;
    this.score += technique === 'chop' ? 40 : 30;
    const label = technique === 'chop' ? 'PRAAK!' : technique === 'slice' ? 'SRIITT!' : 'KRESS!';
    this.spawnCallout(label, 'Aduh sakit!', cutX, 1.35, cutZ, '#ffe97a', '#6e2309', 1.1);
    this.recomputeStitchSeams();
    this.renderStitchSeamVisuals();
    this.emitSnapshot();
  }

  // ===== 3D Stitch Mode & Frankenstein "Daur Ulang" =====

  private recomputeStitchSeams(): void {
    const seams: StitchSeam[] = [];
    for (let i = 0; i < this.blocks.length; i++) {
      const a = this.blocks[i];
      const bA = getBlockBounds(a.cells);
      const oAX = a.worldX - (bA.width / 2) * CELL_SIZE;
      const oAZ = a.worldY - (bA.height / 2) * CELL_SIZE;
      for (let j = i + 1; j < this.blocks.length; j++) {
        const b = this.blocks[j];
        const bB = getBlockBounds(b.cells);
        const oBX = b.worldX - (bB.width / 2) * CELL_SIZE;
        const oBZ = b.worldY - (bB.height / 2) * CELL_SIZE;

        let offsetX = 0;
        let offsetY = 0;
        let valid = false;

        if (a.boardX !== null && b.boardX !== null && a.boardY !== null && b.boardY !== null) {
          offsetX = b.boardX - a.boardX;
          offsetY = b.boardY - a.boardY;
          valid = true;
        } else if (a.boardX === null && b.boardX === null) {
          const rx = Math.round((oBX - oAX) / CELL_SIZE);
          const rz = Math.round((oBZ - oAZ) / CELL_SIZE);
          if (
            Math.abs(oBX - (oAX + rx * CELL_SIZE)) < 0.48 &&
            Math.abs(oBZ - (oAZ + rz * CELL_SIZE)) < 0.48
          ) {
            offsetX = rx;
            offsetY = rz;
            valid = true;
          }
        }
        if (!valid) continue;

        const shared = findSharedCellEdges(a.cells, 0, 0, b.cells, offsetX, offsetY);
        if (!shared.length) continue;

        let sumX = 0;
        let sumZ = 0;
        const segments = shared.map((e) => {
          const x1 = oAX + e.gx1 * CELL_SIZE;
          const z1 = oAZ + e.gy1 * CELL_SIZE;
          const x2 = oAX + e.gx2 * CELL_SIZE;
          const z2 = oAZ + e.gy2 * CELL_SIZE;
          sumX += (x1 + x2) / 2;
          sumZ += (z1 + z2) / 2;
          return { x1, y1: z1, x2, y2: z2, ax: e.ax, ay: e.ay, bx: e.bx, by: e.by };
        });

        const colors = new Set([...a.cellColors, ...b.cellColors]);
        seams.push({
          blockAId: a.id,
          blockBId: b.id,
          midX: sumX / segments.length,
          midY: sumZ / segments.length,
          segments,
          isFrankenstein: colors.size > 1,
          colorA: a.primaryColor,
          colorB: b.primaryColor,
        });
      }
    }
    this.stitchSeams = seams;
  }

  private renderStitchSeamVisuals(): void {
    this.seamGroup.clear();
    if (this.tool !== 'stitch' || this.cutPlan) return;
    for (const seam of this.stitchSeams) {
      const mat = new THREE.MeshBasicMaterial({
        color: seam.isFrankenstein ? '#72ff6e' : '#ffd85e',
      });
      for (const seg of seam.segments) {
        const horiz = Math.abs(seg.y1 - seg.y2) < 0.05;
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(horiz ? CELL_SIZE * 0.92 : 0.14, 0.09, horiz ? 0.14 : CELL_SIZE * 0.92),
          mat
        );
        bar.position.set((seg.x1 + seg.x2) / 2, BLOCK_HEIGHT + 0.08, (seg.y1 + seg.y2) / 2);
        this.seamGroup.add(bar);
      }
    }
  }

  private findNearestSeam(wx: number, wz: number, maxD: number): StitchSeam | null {
    let best: StitchSeam | null = null;
    let dMin = maxD;
    for (const s of this.stitchSeams) {
      const d = Math.hypot(wx - s.midX, wz - s.midY);
      if (d < dMin) {
        dMin = d;
        best = s;
      }
    }
    return best;
  }

  public stitchSeamByIds(blockAId: string, blockBId: string): void {
    if (this.phase !== 'playing' || this.stitchAnim || this.cutPlan) return;
    this.sfx.unlock();
    const seam = this.stitchSeams.find(
      (s) =>
        (s.blockAId === blockAId && s.blockBId === blockBId) ||
        (s.blockAId === blockBId && s.blockBId === blockAId)
    );
    if (seam) this.beginStitch(seam);
  }

  private beginStitch(seam: StitchSeam): void {
    this.sfx.playStitchZip();
    this.needleGroup.visible = true;
    this.stitchAnim = { seam, progress: 0, duration: 0.45, committed: false };
    this.hoveredSeam = null;
  }

  private commitStitch(seam: StitchSeam): void {
    const a = this.blocks.find((b) => b.id === seam.blockAId);
    const b = this.blocks.find((b) => b.id === seam.blockBId);
    if (!a || !b) return;

    const bA = getBlockBounds(a.cells);
    const bB = getBlockBounds(b.cells);
    const oAX = a.worldX - (bA.width / 2) * CELL_SIZE;
    const oAZ = a.worldY - (bA.height / 2) * CELL_SIZE;
    const oBX = b.worldX - (bB.width / 2) * CELL_SIZE;
    const oBZ = b.worldY - (bB.height / 2) * CELL_SIZE;

    const offsetBX = a.boardX !== null && b.boardX !== null ? b.boardX - a.boardX : Math.round((oBX - oAX) / CELL_SIZE);
    const offsetBY = a.boardY !== null && b.boardY !== null ? b.boardY - a.boardY : Math.round((oBZ - oAZ) / CELL_SIZE);

    this.pushUndo();
    const { merged, isFrankenstein } = mergeBlocks(a, b, offsetBX, offsetBY, `blk_${this.idCounter++}`);

    if (merged.boardX !== null && merged.boardY !== null) {
      const wp = this.gridToBlockCenter(merged.cells, merged.boardX, merged.boardY);
      merged.worldX = wp.x;
      merged.worldY = wp.z;
    } else {
      const mb = getBlockBounds(merged.cells);
      merged.worldX = oAX + Math.min(0, offsetBX) * CELL_SIZE + (mb.width / 2) * CELL_SIZE;
      merged.worldY = oAZ + Math.min(0, offsetBY) * CELL_SIZE + (mb.height / 2) * CELL_SIZE;
    }
    merged.renderX = merged.worldX;
    merged.renderY = merged.worldY;

    this.blocks = this.blocks.filter((blk) => blk.id !== a.id && blk.id !== b.id);
    this.spawnBlocked = false;
    this.removeStaleVisuals();
    this.blocks.push(merged);
    this.getOrCreateBlockVisual(merged);
    this.triggerSquish(merged.id, 1.32, 3.6);
    this.selectedBlockId = merged.id;

    this.stitches += 1;
    if (isFrankenstein) {
      this.frankensteins += 1;
      this.score += 120;
      this.trauma = 0.34;
      this.sfx.playFrankenstein();
      this.spawnBurst3D(seam.midX, 0.72, seam.midY, '#b4ff5c', 18, 'spark');
      this.spawnCallout('DAUR ULANG!', 'Slime Frankenstein!', seam.midX, 1.45, seam.midY, '#c8ff66', '#184220', 1.2);
    } else {
      this.score += 45;
      this.sfx.playStitchComplete();
      this.spawnBurst3D(seam.midX, 0.68, seam.midY, '#fff3bf', 10, 'spark');
      this.spawnCallout('TERJAHIT!', undefined, seam.midX, 1.35, seam.midY, '#fff5cc', '#6b4710', 1.0);
    }

    this.recomputeStitchSeams();
    this.renderStitchSeamVisuals();
    this.checkVictory();
    this.emitSnapshot();
  }

  // ===== 3D Slime Splatter Decals & Particles =====

  private isPointInsideBoard(wx: number, wz: number): boolean {
    const bw = this.levelDef.board.cols * CELL_SIZE;
    const bh = this.levelDef.board.rows * CELL_SIZE;
    return (
      wx >= BOARD_ORIGIN_X &&
      wx <= BOARD_ORIGIN_X + bw &&
      wz >= BOARD_ORIGIN_Z &&
      wz <= BOARD_ORIGIN_Z + bh
    );
  }

  private spawnSlimeSplatter3D(
    wx: number,
    wz: number,
    colorId: MonsterColorId,
    count: number,
    cutAxis?: 'vertical' | 'horizontal'
  ): void {
    const pal = MONSTER_PALETTES[colorId];
    this.spawnBurst3D(wx, 0.68, wz, pal.blood, count, 'slime');

    const puddleMat = new THREE.MeshPhysicalMaterial({
      color: pal.blood,
      roughness: 0.05,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const decalCount = 8 + Math.floor(Math.random() * 5);
    for (let i = 0; i < decalCount; i++) {
      // Spread droplets dramatically perpendicular to the cut line so blood stains both sides & board tiles!
      const spreadAlong = (Math.random() - 0.5) * 1.45;
      const sprayOut = (Math.random() - 0.5) * 2.5;
      const dx = cutAxis === 'vertical' ? sprayOut : cutAxis === 'horizontal' ? spreadAlong : Math.cos((i / decalCount) * Math.PI * 2) * (0.45 + Math.random() * 1.35);
      const dz = cutAxis === 'vertical' ? spreadAlong : cutAxis === 'horizontal' ? sprayOut : Math.sin((i / decalCount) * Math.PI * 2) * (0.45 + Math.random() * 1.35);
      const px = wx + dx;
      const pz = wz + dz;
      const onBoard = this.isPointInsideBoard(px, pz);
      const rad = i < 3 ? 0.22 + Math.random() * 0.16 : 0.08 + Math.random() * 0.18;
      const splat = new THREE.Mesh(new THREE.SphereGeometry(rad, 10, 6), puddleMat);
      splat.scale.set(1 + Math.random() * 0.45, 0.13, 1 + Math.random() * 0.45);
      // Stains sit cleanly flush atop either the recessed board parchment tiles OR the ceramic tabletop!
      splat.position.set(px, (onBoard ? 0.148 : 0.024) + (i % 4) * 0.002, pz);
      this.splatterGroup.add(splat);
    }
    while (this.splatterGroup.children.length > 90) {
      this.splatterGroup.remove(this.splatterGroup.children[0]);
    }
  }

  private spawnBurst3D(
    x: number,
    y: number,
    z: number,
    colorHex: string,
    count: number,
    kind: Particle3D['kind']
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particles.length;
      p.kind = kind;
      p.mesh.geometry = kind === 'spark' ? this.sparkGeo : kind === 'confetti' ? this.confettiGeo : this.dropGeo;
      (p.mesh.material as THREE.MeshPhysicalMaterial).color.set(colorHex);
      p.mesh.position.set(x, y, z);
      p.mesh.scale.setScalar(kind === 'confetti' ? 1.1 : 0.7 + Math.random() * 0.8);
      p.mesh.visible = true;
      const ang = Math.random() * Math.PI * 2;
      const spd = kind === 'confetti' ? 1.5 + Math.random() * 3.8 : 1.4 + Math.random() * 3.4;
      p.vx = Math.cos(ang) * spd;
      p.vy = 2.6 + Math.random() * 3.5;
      p.vz = Math.sin(ang) * spd;
      p.gravity = kind === 'spark' ? 3.5 : 9.8;
      p.life = 0;
      p.maxLife = kind === 'confetti' ? 1.6 + Math.random() * 0.9 : 0.55 + Math.random() * 0.4;
      p.vRot = (Math.random() - 0.5) * 10;
    }
  }

  private spawnCallout(
    text: string,
    subtext: string | undefined,
    x: number,
    y: number,
    z: number,
    color: string,
    stroke: string,
    scale = 1
  ): void {
    this.callouts.push({
      id: this.calloutIdCounter++,
      text,
      subtext,
      worldPos: new THREE.Vector3(x, y, z),
      vy: 1.05,
      life: 0,
      maxLife: 1.25,
      color,
      stroke,
      scale,
    });
  }

  private checkVictory(): void {
    if (this.phase !== 'playing') return;
    if (isBoardComplete(this.levelDef.board, this.blocks)) {
      const bonus = calculateLevelBonus({
        level: this.level,
        frankensteins: this.frankensteins,
        cuts: this.cuts,
        elapsedSeconds: this.elapsedSeconds,
      });
      this.score += bonus;
      const bestRes = calculateBestScore(this.score, this.bestScore);
      this.bestScore = bestRes.best;
      this.isNewBest = bestRes.isNewBest;
      try {
        localStorage.setItem(STORAGE_BEST_KEY, String(this.bestScore));
      } catch {
        // ignore
      }
      this.victoryPulse = 1;
      this.sfx.playVictory();
      const bx = BOARD_ORIGIN_X + (this.levelDef.board.cols * CELL_SIZE) / 2;
      const bz = BOARD_ORIGIN_Z + (this.levelDef.board.rows * CELL_SIZE) / 2;
      const cols = ['#ffd447', '#f4675c', '#49b6f0', '#4ecf78', '#b17de8', '#f46ca8'];
      cols.forEach((col) => this.spawnBurst3D(bx, 1.4, bz, col, 10, 'confetti'));
      this.setPhase('victory');
    }
  }

  // ===== Main Loop (with mandatory software-WebGL afterDraw pacing!) =====

  private scheduleNextFrame(): void {
    if (this.destroyed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.destroyed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(() => this.loop(performance.now()), 75);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame((ts) => this.loop(ts));
    }
  }

  private loop(ts: number): void {
    if (this.destroyed) return;
    const rawDt = (ts - this.lastTs) / 1000;
    this.lastTs = ts;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.time += dt;

    // Smooth camera exponential damping + trauma shake
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    const shake = this.trauma * this.trauma * 0.25;
    const camEase = 1 - Math.exp(-7.5 * dt);
    this.camera.position.lerp(this.camPosTarget, camEase);
    this.camLookCurrent.lerp(this.camLookTarget, camEase);
    this.camera.lookAt(
      this.camLookCurrent.x + (Math.random() - 0.5) * shake,
      this.camLookCurrent.y + (Math.random() - 0.5) * shake,
      this.camLookCurrent.z
    );

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
    } else {
      this.stepSimulation(dt);
    }

    this.renderer.render(this.scene, this.camera);

    // Throttled 2D projected overlay update (~15Hz) so React stays silky smooth!
    if (ts - this.lastOverlayEmit > 60) {
      this.lastOverlayEmit = ts;
      this.emitOverlay(false);
    }

    this.scheduleNextFrame();
  }

  private stepSimulation(dt: number): void {
    if (this.phase === 'playing') {
      this.elapsedSeconds += dt;
      const wholeSec = Math.floor(this.elapsedSeconds);
      if (wholeSec !== this.lastSnapSecond) {
        this.lastSnapSecond = wholeSec;
        this.emitSnapshot();
      }
    }

    if (this.hintTimer > 0) {
      this.hintTimer -= dt;
      const pulse = 0.25 + Math.sin(this.time * 6) * 0.16;
      this.hintGroup.children.forEach((child) => {
        ((child as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = pulse;
      });
      if (this.hintTimer <= 0) {
        this.hint = null;
        this.hintMessage = null;
        this.hintGroup.clear();
        this.emitSnapshot();
      }
    }

    // Animate interactive HOLD-TO-CUT Overlap Cut Mode (blade freezes mid-cut on release, screaming & bleeding!)
    if (this.cutPlan) {
      const plan = this.cutPlan;
      const blk = this.blocks.find((b) => b.id === plan.blockId);
      const holding = this.cutHolding;
      if (holding) {
        plan.progress = Math.min(1, plan.progress + dt / 1.65);
      }
      const p = plan.progress;
      const contactThreshold = 0.08;

      if (blk) {
        const primary = plan.lines[0];
        const b = getBlockBounds(blk.cells);
        const lx =
          primary.axis === 'vertical'
            ? blk.worldX - (b.width / 2) * CELL_SIZE + primary.index * CELL_SIZE
            : blk.worldX;
        const lz =
          primary.axis === 'horizontal'
            ? blk.worldY - (b.height / 2) * CELL_SIZE + primary.index * CELL_SIZE
            : blk.worldY;
        const span = (primary.axis === 'vertical' ? b.height : b.width) * CELL_SIZE;
        const floorY = 0.14;

        // Gate scream, panic crying face, tears, and colored blood strictly to blade CONTACT!
        if (p >= contactThreshold && !this.cutHasEnteredFlesh) {
          this.cutHasEnteredFlesh = true;
          blk.moodOverride = 'panic';
          blk.moodTimer = 999;
          this.sfx.startMonsterScream();
          this.sfx.playScissorSnipTick();
          if (!this.cutBladeStained) {
            this.cutBladeStained = true;
            this.stainBlade('scissors', blk.primaryColor);
          }
          const contactOff = (p - 0.5) * span;
          this.spawnBurst3D(
            lx + (primary.axis === 'horizontal' ? contactOff : 0),
            floorY + BLOCK_HEIGHT + 0.14,
            lz + (primary.axis === 'vertical' ? contactOff : 0),
            MONSTER_PALETTES[blk.primaryColor].blood,
            7,
            'slime'
          );
          this.emitSnapshot();
        }

        const snip = this.cutHasEnteredFlesh
          ? holding
            ? Math.abs(Math.sin(this.time * 18)) * 0.44
            : 0.12 + Math.sin(this.time * 22) * 0.04
          : 0.24 + Math.sin(this.time * 4.2) * 0.08;
        const bA = this.scissorsGroup.getObjectByName('bladeA');
        const bB = this.scissorsGroup.getObjectByName('bladeB');
        if (bA && bB) {
          bA.rotation.z = snip;
          bB.rotation.z = -snip;
        }

        const sliceFrac = Math.max(0, (p - contactThreshold) / (1 - contactThreshold));
        const bladeOff =
          p < contactThreshold
            ? -span * 0.5 - 0.55 + (p / contactThreshold) * 0.16
            : (sliceFrac - 0.5) * span - 0.39;
        const jitter = this.cutHasEnteredFlesh && !holding ? Math.sin(this.time * 42) * 0.022 : 0;
        this.scissorsGroup.position.set(
          primary.axis === 'vertical' ? lx + jitter : lx + bladeOff,
          floorY + BLOCK_HEIGHT + (p < contactThreshold ? 0.62 - (p / contactThreshold) * 0.18 : 0.44 - sliceFrac * 0.22),
          primary.axis === 'vertical' ? lz + bladeOff : lz + jitter
        );
        this.scissorsGroup.rotation.set(0, primary.axis === 'vertical' ? -Math.PI / 2 : 0, -0.26);

        if (this.cutHasEnteredFlesh) {
          this.updateCutSlitMesh(lx, lz, floorY, primary.axis, span, sliceFrac, blk.primaryColor);
          this.sfx.updateMonsterScreamState(holding, p);
          this.cutOozeTimer += dt;
          const oozeInterval = holding ? 0.24 : 0.42;
          if (this.cutOozeTimer >= oozeInterval) {
            this.cutOozeTimer = 0;
            this.spawnBurst3D(
              lx + (primary.axis === 'horizontal' ? (sliceFrac - 0.5) * span : 0),
              floorY + BLOCK_HEIGHT + 0.14,
              lz + (primary.axis === 'vertical' ? (sliceFrac - 0.5) * span : 0),
              MONSTER_PALETTES[blk.primaryColor].blood,
              holding ? 4 : 3,
              'slime'
            );
            this.trauma = Math.max(this.trauma, holding ? 0.16 : 0.1);
            if (holding) this.sfx.playScissorSnipTick();
          }
        }

        if (this.time - this.lastCutEmit > 0.08 && holding) {
          this.lastCutEmit = this.time;
          this.emitSnapshot();
        }
        if (plan.progress >= 1) {
          this.completeOverlapCut();
        }
      }
    }

    // Animate interactive HOLD-TO-CUT Manual Cut (Scissors Jepit / Knife Iris / Knife Tebas)!
    if (this.manualCutAnim) {
      const anim = this.manualCutAnim;
      const holding = anim.isHolding;
      if (holding) {
        anim.progress = Math.min(1, anim.progress + dt / anim.duration);
      }
      const p = anim.progress;
      const blk = this.blocks.find((b) => b.id === anim.blockId);
      if (blk) {
        const b = getBlockBounds(blk.cells);
        const lx =
          anim.line.axis === 'vertical'
            ? blk.worldX - (b.width / 2) * CELL_SIZE + anim.line.index * CELL_SIZE
            : blk.worldX;
        const lz =
          anim.line.axis === 'horizontal'
            ? blk.worldY - (b.height / 2) * CELL_SIZE + anim.line.index * CELL_SIZE
            : blk.worldY;
        const span = (anim.line.axis === 'vertical' ? b.height : b.width) * CELL_SIZE;
        const floorY = blk.boardX !== null ? 0.14 : 0;
        const sliceFrac = Math.max(0, (p - anim.contactThreshold) / (1 - anim.contactThreshold));

        // Gate scream, crying face, waterfall tears & colored blood strictly to BLADE CONTACT!
        if (p >= anim.contactThreshold && !anim.hasEnteredFlesh) {
          anim.hasEnteredFlesh = true;
          blk.moodOverride = 'panic';
          blk.moodTimer = 999;
          this.sfx.startMonsterScream();
          if (anim.tool === 'scissors') this.sfx.playScissorSnipTick();
          else this.sfx.playSquishPoke();
          if (!anim.bladeStained) {
            anim.bladeStained = true;
            this.stainBlade(anim.tool, blk.primaryColor);
          }
          const contactOff = (sliceFrac - 0.5) * span;
          this.spawnBurst3D(
            lx + (anim.line.axis === 'horizontal' ? contactOff : 0),
            floorY + BLOCK_HEIGHT + 0.15,
            lz + (anim.line.axis === 'vertical' ? contactOff : 0),
            MONSTER_PALETTES[blk.primaryColor].blood,
            7,
            'slime'
          );
          this.emitSnapshot();
        }

        const jitter = anim.hasEnteredFlesh && !holding ? Math.sin(this.time * 42) * 0.022 : 0;

        if (anim.tool === 'scissors') {
          this.scissorsGroup.visible = true;
          this.knifeGroup.visible = false;
          const snip = anim.hasEnteredFlesh
            ? holding
              ? Math.abs(Math.sin(sliceFrac * Math.PI * 6)) * 0.46
              : 0.12 + Math.sin(this.time * 22) * 0.04
            : 0.24 + Math.sin(this.time * 4.2) * 0.08;
          const bA = this.scissorsGroup.getObjectByName('bladeA');
          const bB = this.scissorsGroup.getObjectByName('bladeB');
          if (bA && bB) {
            bA.rotation.z = snip;
            bB.rotation.z = -snip;
          }
          const off =
            p < anim.contactThreshold
              ? -span * 0.5 - 0.55 + (p / anim.contactThreshold) * 0.16
              : (sliceFrac - 0.5) * span - 0.39;
          this.scissorsGroup.position.set(
            anim.line.axis === 'vertical' ? lx + jitter : lx + off,
            floorY + BLOCK_HEIGHT + (p < anim.contactThreshold ? 0.62 - (p / anim.contactThreshold) * 0.18 : 0.44 - sliceFrac * 0.22),
            anim.line.axis === 'vertical' ? lz + off : lz + jitter
          );
          this.scissorsGroup.rotation.set(0, anim.line.axis === 'vertical' ? -Math.PI / 2 : 0, -0.26);
        } else {
          this.scissorsGroup.visible = false;
          this.knifeGroup.visible = true;
          if (anim.technique === 'chop') {
            // Raise knife high silently while p < contactThreshold, then cleave cleanly down through slime!
            const y =
              p < anim.contactThreshold
                ? floorY + BLOCK_HEIGHT + 0.62 + (p / anim.contactThreshold) * 1.35
                : floorY + BLOCK_HEIGHT + 0.45 - sliceFrac * (BLOCK_HEIGHT + 0.28);
            this.knifeGroup.position.set(
              anim.line.axis === 'vertical' ? lx + jitter : lx - 0.48,
              y,
              anim.line.axis === 'vertical' ? lz - 0.48 : lz + jitter
            );
            this.knifeGroup.rotation.set(
              0,
              anim.line.axis === 'vertical' ? -Math.PI / 2 : 0,
              p < anim.contactThreshold ? 0.24 : -0.05
            );
          } else {
            // Smooth tilted upright chef-knife glide straight down the grid line!
            const off =
              p < anim.contactThreshold
                ? -span * 0.5 - 0.55 + (p / anim.contactThreshold) * 0.16
                : (sliceFrac - 0.5) * (span + 0.3) - 0.42;
            this.knifeGroup.position.set(
              anim.line.axis === 'vertical' ? lx + jitter : lx + off,
              floorY + BLOCK_HEIGHT + (p < anim.contactThreshold ? 0.56 - (p / anim.contactThreshold) * 0.18 : 0.36 - Math.sin(sliceFrac * Math.PI) * 0.2),
              anim.line.axis === 'vertical' ? lz + off : lz + jitter
            );
            this.knifeGroup.rotation.set(0, anim.line.axis === 'vertical' ? -Math.PI / 2 : 0, -0.18);
          }
        }

        if (anim.hasEnteredFlesh) {
          this.updateCutSlitMesh(
            lx,
            lz,
            floorY,
            anim.line.axis,
            span,
            anim.technique === 'chop' ? Math.min(1, sliceFrac * 1.15) : sliceFrac,
            blk.primaryColor
          );
          this.sfx.updateMonsterScreamState(holding, p);

          anim.oozeTimer += dt;
          const oozeInterval = holding ? 0.24 : 0.42;
          if (anim.oozeTimer >= oozeInterval) {
            anim.oozeTimer = 0;
            const dropOff = anim.technique === 'chop' ? (Math.random() - 0.5) * span * 0.65 : (sliceFrac - 0.5) * span;
            this.spawnBurst3D(
              lx + (anim.line.axis === 'horizontal' ? dropOff : 0),
              floorY + BLOCK_HEIGHT + 0.16,
              lz + (anim.line.axis === 'vertical' ? dropOff : 0),
              MONSTER_PALETTES[blk.primaryColor].blood,
              holding ? 4 : 3,
              'slime'
            );
            this.trauma = Math.max(this.trauma, holding ? 0.18 : 0.1);
            if (holding && anim.tool === 'scissors') {
              const snipIdx = Math.floor(sliceFrac * 4);
              if (snipIdx > anim.lastSnipIdx) {
                anim.lastSnipIdx = snipIdx;
                this.sfx.playScissorSnipTick();
              }
            }
          }
        }

        if (this.time - this.lastCutEmit > 0.08 && holding) {
          this.lastCutEmit = this.time;
          this.emitSnapshot();
        }

        if (anim.progress >= 1 && !anim.committed) {
          anim.committed = true;
          this.scissorsGroup.visible = false;
          this.knifeGroup.visible = false;
          this.clearCutSlitMesh();
          this.manualCutAnim = null;
          this.performManualCut(blk, anim.line, anim.technique);
        }
      } else {
        this.sfx.fadeOutMonsterScream(0.18);
        this.clearCutSlitMesh();
        this.scissorsGroup.visible = false;
        this.knifeGroup.visible = false;
        this.manualCutAnim = null;
      }
    }

    // Animate 3D sewing needle during Stitch
    if (this.stitchAnim) {
      this.stitchAnim.progress += dt / this.stitchAnim.duration;
      const seg = this.stitchAnim.seam.segments[0];
      const p = Math.min(1, this.stitchAnim.progress);
      if (seg) {
        const nx = seg.x1 + (seg.x2 - seg.x1) * p;
        const nz = seg.y1 + (seg.y2 - seg.y1) * p;
        this.needleGroup.position.set(nx + Math.sin(p * Math.PI * 10) * 0.14, BLOCK_HEIGHT + 0.34 + Math.abs(Math.sin(p * Math.PI * 6)) * 0.25, nz);
        this.needleGroup.rotation.z = Math.sin(p * Math.PI * 8) * 0.35;
      }
      if (this.stitchAnim.progress >= 1 && !this.stitchAnim.committed) {
        this.stitchAnim.committed = true;
        this.needleGroup.visible = false;
        const done = this.stitchAnim.seam;
        this.stitchAnim = null;
        this.commitStitch(done);
      }
    }

    // Update each 3D slime block: spring-damper jiggle, velocity tilt, waving arms, eye tracking & mood!
    const posEase = 1 - Math.exp(-14 * dt);
    const springK = 190;
    const dampK = 11.5;

    for (const blk of this.blocks) {
      const vis = this.getOrCreateBlockVisual(blk);
      if (blk.id !== this.draggingBlockId) {
        blk.renderX += (blk.worldX - blk.renderX) * posEase;
        blk.renderY += (blk.worldY - blk.renderY) * posEase;
      } else {
        blk.renderX = blk.worldX;
        blk.renderY = blk.worldY;
      }

      const targetLift =
        blk.id === this.draggingBlockId ? 0.62 : this.hoveredBlockId === blk.id ? 0.14 : 0;
      blk.lift += (targetLift - blk.lift) * posEase;
      const baseFloorY = blk.boardX !== null ? 0.14 : 0.0;

      // Second-order slime spring wobble!
      const force = (1 - vis.squashY) * springK - vis.squashVel * dampK;
      vis.squashVel += force * dt;
      vis.squashY += vis.squashVel * dt;
      const breathe = Math.sin(this.time * 2.8 + blk.seed) * 0.025;
      const sY = Math.max(0.45, Math.min(1.5, vis.squashY + breathe));
      const sXZ = 1 / Math.sqrt(sY); // volume-preserving slime squish!

      // Velocity-driven playful jelly lean!
      const vx = (blk.renderX - vis.prevRenderX) / Math.max(0.008, dt);
      const vz = (blk.renderY - vis.prevRenderZ) / Math.max(0.008, dt);
      vis.prevRenderX = blk.renderX;
      vis.prevRenderZ = blk.renderY;
      const tX = Math.max(-0.22, Math.min(0.22, vz * 0.022));
      const tZ = Math.max(-0.22, Math.min(0.22, -vx * 0.022));
      vis.tiltX += (tX - vis.tiltX) * posEase;
      vis.tiltZ += (tZ - vis.tiltZ) * posEase;

      const isPanic =
        (this.cutPlan?.blockId === blk.id && this.cutHasEnteredFlesh) ||
        (this.manualCutAnim?.blockId === blk.id && this.manualCutAnim.hasEnteredFlesh);
      const shakeX = isPanic ? Math.sin(this.time * 56) * 0.068 : 0;
      vis.group.position.set(blk.renderX + shakeX, baseFloorY, blk.renderY);
      vis.bodyGroup.position.y = blk.lift;
      vis.bodyGroup.scale.set(sXZ, sY, sXZ);
      vis.bodyGroup.rotation.set(vis.tiltX, 0, vis.tiltZ);
      vis.shadowMesh.scale.set(
        (getBlockBounds(blk.cells).width + 0.45 + blk.lift * 0.5) * sXZ,
        (getBlockBounds(blk.cells).height + 0.45 + blk.lift * 0.5) * sXZ,
        1
      );

      // Cute organic blinking animation per monster!
      const blinkCycle = (this.time + blk.seed * 0.37) % 4.1;
      const eyeBlink = blinkCycle > 3.94 && !isPanic ? 0.14 : 1.0;
      vis.eyeLMesh.scale.y = (blk.isFrankenstein ? 0.62 : 0.58) * eyeBlink;
      vis.eyeRMesh.scale.y = (blk.isFrankenstein ? 0.55 : 0.58) * eyeBlink;

      if (blk.moodTimer > 0) {
        blk.moodTimer -= dt;
        if (blk.moodTimer <= 0) blk.moodOverride = null;
      }

      if (this.postCutZoomTimer > 0 && !this.cutPlan && !this.manualCutAnim) {
        this.postCutZoomTimer -= dt;
        if (this.postCutZoomTimer <= 0) {
          this.updateCameraHome();
        }
      }

      // Mood faces: cut monsters scream during/right after slice, then stay sad permanently until victory!
      const mood: FaceMood = isPanic
        ? 'panic'
        : this.victoryPulse > 0
        ? 'celebrate'
        : blk.moodOverride && blk.moodTimer > 0
        ? blk.moodOverride
        : blk.traumatized
        ? 'sad'
        : blk.isFrankenstein
        ? 'frankenstein'
        : 'happy';
      const showPanic = mood === 'panic' || mood === 'wince';
      const showSad = !showPanic && mood === 'sad';
      const showFrank = !showPanic && !showSad && mood === 'frankenstein';
      vis.happyFace.visible = !showPanic && !showSad && !showFrank;
      vis.panicFace.visible = showPanic;
      vis.sadFace.visible = showSad;
      vis.frankFace.visible = showFrank;

      // Waving stubby slime arms (slumped when sad/gloomy!)
      const wave =
        mood === 'panic'
          ? Math.sin(this.time * 24 + blk.seed) * 0.75 + 0.65
          : mood === 'sad'
          ? -0.28 + Math.sin(this.time * 1.8 + blk.seed) * 0.06
          : mood === 'celebrate'
          ? Math.sin(this.time * 12 + blk.seed) * 0.55 + 0.55
          : Math.sin(this.time * 3.2 + blk.seed) * 0.22;
      vis.leftArm.rotation.z = -wave;
      vis.rightArm.rotation.z = wave;

      // Gentle cursor gaze tracking on pupils
      const dx = this.pointerWorld.x - blk.renderX;
      const dz = this.pointerWorld.z - blk.renderY;
      const dist = Math.hypot(dx, dz) || 1;
      const lx = Math.min(1, dist / 3) * (dx / dist) * 0.036;
      const lz = Math.min(1, dist / 3) * (dz / dist) * 0.036;
      const gap = findFaceAnchor(blk.cells).wide ? 0.28 : 0.18;
      vis.pupilL.position.x = -gap + lx;
      vis.pupilL.position.z = -0.03 + lz;
      vis.pupilR.position.x = gap + lx;
      vis.pupilR.position.z = -0.03 + lz;
    }

    // Recycle bin bounce when dragging scrap near it
    const binTargetScale = this.overBin ? 1.15 : 1.0;
    const bs = this.binGroup.scale.x + (binTargetScale - this.binGroup.scale.x) * posEase;
    this.binGroup.scale.setScalar(bs);

    // Update 3D particles
    for (const p of this.particles) {
      if (!p.mesh.visible) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.mesh.visible = false;
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      if (p.mesh.position.y < 0.08) {
        p.mesh.position.y = 0.08;
        p.vy *= -0.3;
        p.vx *= 0.6;
        p.vz *= 0.6;
      }
      p.mesh.rotation.x += p.vRot * dt;
      p.mesh.rotation.y += p.vRot * 0.7 * dt;
      const shrink = 1 - Math.pow(p.life / p.maxLife, 2);
      p.mesh.scale.setScalar(Math.max(0.01, shrink));
    }

    // Update floating callouts
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life += dt;
      c.worldPos.y += c.vy * dt;
      c.vy *= Math.exp(-2.2 * dt);
      if (c.life >= c.maxLife) this.callouts.splice(i, 1);
    }
  }

  private projectToScreen(pos: THREE.Vector3): { x: number; y: number; visible: boolean } {
    _v3.copy(pos).project(this.camera);
    const visible = _v3.z >= -1 && _v3.z <= 1;
    return {
      x: ((_v3.x + 1) / 2) * this.width,
      y: ((-_v3.y + 1) / 2) * this.height,
      visible,
    };
  }

  private emitOverlay(force: boolean): void {
    void force;
    const callouts: FloatingCallout3D[] = this.callouts
      .map((c) => {
        const sp = this.projectToScreen(c.worldPos);
        const t = c.life / c.maxLife;
        const alpha = t < 0.15 ? t / 0.15 : t > 0.7 ? (1 - t) / 0.3 : 1;
        return {
          id: c.id,
          text: c.text,
          subtext: c.subtext,
          screenX: sp.x,
          screenY: sp.y,
          color: c.color,
          stroke: c.stroke,
          alpha: sp.visible ? Math.max(0, Math.min(1, alpha)) : 0,
          scale: c.scale,
        };
      })
      .filter((c) => c.alpha > 0.01);

    const seamBadges: SeamBadge3D[] =
      this.tool === 'stitch' && !this.cutPlan && !this.stitchAnim
        ? this.stitchSeams
            .map((s) => {
              _v3b.set(s.midX, BLOCK_HEIGHT + 0.35, s.midY);
              const sp = this.projectToScreen(_v3b);
              return {
                blockAId: s.blockAId,
                blockBId: s.blockBId,
                screenX: sp.x,
                screenY: sp.y,
                isFrankenstein: s.isFrankenstein,
              };
            })
        : [];

    let binLabelPos: { x: number; y: number } | null = null;
    if (this.phase === 'playing') {
      _v3b.set(BIN_POS.x, 1.05, BIN_POS.z);
      const sp = this.projectToScreen(_v3b);
      if (sp.visible) binLabelPos = { x: sp.x, y: sp.y };
    }

    this.onOverlay({
      callouts,
      seamBadges,
      binLabelPos,
      cameraTilt: this.cameraTilt,
    });
  }

  private emitSnapshot(): void {
    const occ = computeBoardOccupancy(this.levelDef.board, this.blocks);
    const frankSeams = this.stitchSeams.filter((s) => s.isFrankenstein).length;
    this.onSnapshot({
      phase: this.phase,
      level: this.level,
      seed: this.levelDef.seed,
      score: Math.round(this.score),
      bestScore: Math.round(this.bestScore),
      filledCells: occ.filledCount,
      totalCells: occ.totalCells,
      cuts: this.cuts,
      stitches: this.stitches,
      frankensteins: this.frankensteins,
      elapsedSeconds: Math.floor(this.elapsedSeconds),
      tool: this.tool,
      muted: this.sfx.isMuted(),
      canUndo: this.undoStack.length > 0 || this.cutPlan !== null,
      canRotate: this.selectedBlockId !== null || this.blocks.some((b) => b.boardX === null),
      inCutMode: this.cutPlan !== null,
      cutSource: this.cutPlan?.source ?? (this.manualCutAnim ? 'manual' : null),
      cutTool: this.cutTool,
      cutTechnique: this.cutTechnique,
      cutActive: this.cutPlan !== null || this.manualCutAnim !== null,
      cutProgress: this.cutPlan?.progress ?? this.manualCutAnim?.progress ?? 0,
      cutHolding: this.cutPlan ? this.cutHolding : Boolean(this.manualCutAnim?.isHolding),
      cutEnteredFlesh: this.cutPlan
        ? this.cutHasEnteredFlesh
        : Boolean(this.manualCutAnim?.hasEnteredFlesh),
      activeBlockCount: this.blocks.length,
      stitchSeamCount: this.stitchSeams.length,
      frankensteinSeamCount: frankSeams,
      hintMessage: this.hintTimer > 0 ? this.hintMessage : null,
      isNewBest: this.isNewBest,
      spawnBlocked: this.spawnBlocked,
    });
  }
}
