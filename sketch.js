// Otto
// An AR window into a floor/tabletop world. Point the rear camera at a centred
// ArUco marker: the marker fixes the play area's centre, scale and orientation.
// Food and other players' Ottos live inside that square, and this Otto wanders,
// eats, flees or hunts according to its six stats.

const SCAN_W = 480;
const SCAN_H = 270;
const SCAN_EVERY = 4;

const SHARE_HOST = 'https://p5-phone-share.npuckett.workers.dev';
const SHARE_ROOM = 'a1-orbit';
const SHARE_APP = 'my-project';

// Transparent bounds around the creature inside the 360 × 360 GIF.
const OTTO_CROP = { x: 109, y: 135, w: 135, h: 149 };

// The marker sits at the centre of the play area. The field square bleeds out
// from it by this many marker widths across. Raise it for a larger physical
// play area, lower it for a tighter one.
const ARUCO_FIELD_SPAN_DEFAULT = 10;
const ARUCO_FIELD_SPAN_MIN = 2;
const ARUCO_FIELD_SPAN_MAX = 40;
let ARUCO_FIELD_SPAN = ARUCO_FIELD_SPAN_DEFAULT;

// The play area is the square around the marker. Its four detected corners map
// the unit square onto the floor in perspective, so every phone shares the same
// boundary. Sight, speed and food distances use these field units.
const FIELD_UNITS_ACROSS = 36;
const FIELD_HALF = FIELD_UNITS_ACROSS / 2;
const OTTO_UNITS_TALL = 3.2;
const OTTO_SPACING = 1.5; // minimum centre distance per unit of combined Size
const OTTO_COLLISION_SPACING = 0.9; // gentler per-frame spacing so food can be shared
const EAT_RADIUS = 1.3; // field units per point of Size
const CONTACT_RADIUS = 1.9;
const FIGHT_STANDOFF = 0.85; // fraction of combined sprite half-widths
const ATTACK_REACH_SLOP = 0.5; // tolerance for interpolated remote positions
const HEAL_SEEK_FRACTION = 0.25; // only travel to food for healing at or below this HP
const FLEE_RANGE = 12;
const FLEE_MIN_TIME = 2.5; // seconds of committed fleeing
const FLEE_SAFE_MULT = 1.5; // threat must be this many sight radii away
const CHASE_NO_DAMAGE_TIMEOUT = 4; // stop chasing if contact lands no damage
const FRIEND_SPACE = 0.8; // personal-space radius per combined half-width
const FRIEND_STEER = 0.9; // how strongly friends bend the path

// Food and time.
const FOOD_AMOUNT = 25;
const FOOD_PER_COLONY_DEFAULT = 15;
const FOOD_PER_COLONY_MIN = 0;
const FOOD_PER_COLONY_MAX = 100;
const FOOD_PER_COLONY_STEP = 5;
let FOOD_PER_COLONY = FOOD_PER_COLONY_DEFAULT;
const FOOD_RADIUS = 0.45;
const HEAL_FRACTION = 0.25; // fraction of max HP restored by eating

const DAY_SECONDS = 60; // one day: food is tallied and reproduction is checked
const DAY_INTRO_MS = 2400; // day-transition overlay duration
const PLACEMENT_REVEAL_MS = 3000; // keep the pause visible after placing
const BIRTH_REVEAL_MS = 5500; // show newborns before the pause can skip

// An Otto burns ENERGY_PER_SIZE × its Size every day. The requirement is
// derived from Size alone, so no editor or inheritance path can change it.
const ENERGY_PER_SIZE = 50;
const ENERGY_STORE_MULT = 2; // two days of food starts a child at day's end
const MAX_OTTOS = 12;
const MUTATE = 0.25; // child stat spread, ±25%
const MUTATE_SIZE = 0.25; // every stat uses the same ±25% range

// Extend this table for future mutations. `chance` is the base chance for a
// newborn; `parentChance` replaces it when a parent already has that mutation.
const MUTATIONS = [
  {
    key: 'fire',
    label: 'FIRE',
    chance: 0.1,
    parentChance: 0.2,
    burnOnHit: { fraction: 0.1, ticks: 3, interval: 1 },
    tone: [255, 120, 70],
  },
  {
    key: 'regen',
    label: 'REGEN',
    chance: 0.1,
    parentChance: 0.2,
    regenPerSecond: 0.05,
    tone: [126, 255, 190],
    darkText: true,
  },
];
const MUTATION_BY_KEY = Object.fromEntries(
  MUTATIONS.map((mutation) => [mutation.key, mutation])
);
const REGEN_FLASH_MS = 450; // green proc flash duration

// Colony-themed names. Generated names avoid duplicates in the colony when
// possible; manual renames may collide and are disambiguated by birth order.
const OTTO_NAME_POOL = [
  'Acorn', 'Alder', 'Amber', 'Ash', 'Aspen', 'Badger', 'Bark', 'Basil',
  'Birch', 'Blaze', 'Bloom', 'Bramble', 'Briar', 'Bristle', 'Brook',
  'Burrow', 'Cedar', 'Chime', 'Cinder', 'Clover', 'Coal', 'Cove',
  'Cricket', 'Cypress', 'Daisy', 'Dapple', 'Dawn', 'Dew', 'Drift', 'Dune',
  'Dust', 'Echo', 'Elder', 'Elm', 'Ember', 'Fern', 'Fennel', 'Fig',
  'Finch', 'Flint', 'Fog', 'Fox', 'Frost', 'Glade', 'Glen', 'Gorse',
  'Grove', 'Hail', 'Haze', 'Hazel', 'Heath', 'Heather', 'Hickory',
  'Holly', 'Honey', 'Ivy', 'Juniper', 'Kestrel', 'Lark', 'Leaf',
  'Lichen', 'Lily', 'Linden', 'Maple', 'Marrow', 'Meadow', 'Mesa', 'Mint',
  'Moss', 'Moth', 'Mud', 'Nettle', 'Night', 'Oak', 'Oat', 'Onyx',
  'Pebble', 'Pepper', 'Petal', 'Pine', 'Plum', 'Quill', 'Rain', 'Reed',
  'Ridge', 'Rill', 'Rowan', 'Rush', 'Rust', 'Sage', 'Sand', 'Sap',
  'Shade', 'Shadow', 'Shell', 'Silver', 'Sky', 'Slate', 'Smoke', 'Snow',
  'Sorrel', 'Spark', 'Spruce', 'Stone', 'Storm', 'Sunny', 'Thistle',
  'Thorn', 'Timber', 'Topaz', 'Vale', 'Vine', 'Wisp', 'Willow', 'Wind',
  'Yarrow',
];
const OTTO_NAME_MAX = 18;

const FIGHT_COOLDOWN = 1.1;
const MAX_HP = 100;
const DEATH_LINGER = 0.8; // dead Ottos stay visible briefly so peers see hp reach 0
const HP_NUMBER_STACK_MS = 750; // nearby hits combine into one number
const HP_NUMBER_LIFE_MS = 1000; // number stays after the last hit

// Colony colours. Players choose a swatch; the sorted map is only a fallback
// for older clients that did not broadcast a colour.
// Fifteen palette entries, kept as far apart as bright colours can be. The
// first ten are the original set (yellow and amber were nudged apart); the
// last five are the additional choices.
const COLONY_COLORS = [
  [63, 208, 255], // cyan
  [255, 150, 70], // orange
  [255, 92, 180], // magenta
  [250, 255, 140], // lemon
  [170, 130, 255], // violet
  [255, 90, 90], // red
  [80, 235, 170], // mint
  [80, 120, 255], // blue
  [166, 255, 92], // lime
  [255, 205, 120], // peach
  [60, 190, 80], // green
  [205, 70, 250], // purple
  [180, 120, 60], // brown
  [50, 190, 180], // teal
  [255, 160, 190], // rose
];
const OTTO_TINT_ALPHA = 0.2; // ink shifts slightly towards the colony colour
const OTTO_FILL_ALPHA = 0.42; // soft fill inside the line art

const STAT_DEFS = {
  attack: { label: 'ATTACK', min: 1, max: 30, step: 1 },
  speed: { label: 'SPEED', min: 0.5, max: 8, step: 0.1 },
  size: { label: 'SIZE', min: 0.4, max: 2.5, step: 0.05 },
  sight: { label: 'SIGHT', min: 2, max: 20, step: 1 },
  aggression: { label: 'AGGRESSION', min: 0, max: 30, step: 1 },
};
const STAT_KEYS = Object.keys(STAT_DEFS);
const STAT_ROWS = STAT_KEYS.map((key) => ({ key, ...STAT_DEFS[key] }));
const BASE_SPEED = 2; // default SPEED stat; movement is in field units per second

let cam;
let scan;
let arucoDetector = null;
let cameraOff = true; // board view is the default; AR is opt-in
let manualFieldId = 0;
let activeFieldId = 0;
let noCamView = { panX: 0, panY: 0, zoom: 1, angle: Math.PI / 4 };
let noCamTouchGesture = null;
let noCamRightMouseDown = false;
let noCamNativeRightX = null;
let noCamGestureLastX = null;
let noCamGestureLastY = null;
let lastCameraFieldScale = 0;
let cameraToggleHit = null;
let cameraStartHit = null;
let fieldIdHit = null;
let fieldPickerOpen = false;
let fieldPickerValue = 0;
let fieldPickerDragging = false;
let fieldPickerDragStartY = 0;
let fieldPickerDragStartValue = 0;
let fieldPickerRowH = 40;
let fieldPickerCenterY = 0;
let fieldPickerWheelHit = null;
let fieldPickerCloseHit = null;
let fieldPickerConfirmHit = null;
let fieldPickerCardHit = null;
let nameEditorOpen = false;
let nameEditorMode = null;
let nameEditorValue = '';
let nameEditorTitle = '';
let nameEditorRequired = false;
let nameEditorHits = [];
let nameEditorCardHit = null;
let playerName = '';
let scoreboardCollapsed = true;
let scoreboardManual = false;
let scoreboardHit = null;
let scoreboardHeaderHit = null;
let scoreboardPanelHit = null;
let scoreboardPressBlocked = false;
let scorePopups = [];
let scoreSeenEvents = new Set();
let scorePopupsPrimed = false;
let localScoreEvents = {};
let noCamZoomInHit = null;
let noCamZoomOutHit = null;
let boardSizeSliderHit = null;
let boardSizeSliderDrag = false;
let noCamRotateLeftHit = null;
let noCamRotateRightHit = null;

let marker;
let ottos = [];
let nextOttoId = 1;
let hpNumberStates = new Map();
let damageNumbersOn = true;
let healingNumbersOn = true;
let compoundNumbersOn = true;
let ottoAssets = []; // { gif, layer, fills } for each sprite asset
let fireFrames = []; // downscaled frames of OttoFire.gif
let fireFrameDelays = [];
let regenFrames = []; // downscaled frames of OttoRegen.gif
let regenFrameDelays = [];
let burnIcon = null; // cropped OttoBurnIcon.gif
let logoImg = null;
let field;
let remote = new Map();
let localFood = {};
let localFoodDay = 0;

let fieldEntered = false;
let fieldLock = 0;
let markerLost = 0;
let dayClock = 0;
let dayNumber = 1;
let simClock = 0;
let clockSyncTimer = 0;
let lastElapsedAt = 0;
let lastSyncedElapsed = 0;
let wasDayLeader = false;
let lastSeenTimeScale = 1;
let wasPausedForClock = false;

let lastMillis = 0;
let scanTick = 0;
let joinHit = null;
let fullscreenHit = null;
let yesHit = null;
let voteBannerVisible = false;
let voteBannerBottom = 0;
let autoHit = null;
let autoSkipDay = false;
let speedHits = [];
let timeScale = 1; // 1×, 2×, 5× or 10× for testing
let foodMinusHit = null;
let foodPlusHit = null;
let fieldSliderHit = null;
let fieldSliderDrag = false;
let pauseAllHit = null;
let resetLobbyHit = null;
let resetLobbyArmedUntil = 0;
let lastLobbyResetId = 0;
let mainMenuOpen = true;
let settingsOpen = false;
let infoOpen = false;
let spectateMode = false;
let spectateRestoreCameraOff = null;
let playActive = false;
let fieldPickerPurpose = null;
let hamburgerHit = null;
let menuPlayHit = null;
let menuSpectateHit = null;
let menuInfoHit = null;
let menuSettingsHit = null;
let menuRetryHit = null;
let settingsBackHit = null;
let settingsNameHit = null;
let settingsDamageHit = null;
let settingsHealingHit = null;
let settingsCompoundHit = null;
let settingsLogHit = null;
let settingsArHit = null;
let settingsScroll = 0;
let settingsScrollMax = 0;
let settingsDrag = null;
let settingsViewTop = 0;
let settingsViewBottom = 0;
let settingsViewLeft = 0;
let settingsViewRight = 0;
let settingsAutoHit = null;
let settingsFullHit = null;
let settingsDevHit = null;
let infoBackHit = null;
let infoView = null;
let infoScroll = 0;
let infoScrollMax = 0;
let infoDrag = null;
let ottoPromptOpen = false;
let ottoPromptArmed = false;
let ottoPromptField = null;
let ottoPromptStoredHit = null;
let ottoPromptCreateHit = null;
let ottoPromptBackHit = null;
let ottoPromptDismissedField = null;
let dayLog = [];
let dayLogCounts = {
  born: 0,
  starved: 0,
  killed: 0,
  lost: 0,
  burns: 0,
  mutations: 0,
};
let dayLogSnapshot = null;
let dayLogDismissed = false;
let dayLogAutoShow = true;
let dayLogToggleHit = null;
let dayLogHit = null;
let dayLogCloseHit = null;
let dayLogScroll = 0;
let dayLogScrollMax = 0;
let dayLogView = null;
let dayLogDrag = null;
let fieldLogStates = {}; // { [fieldId]: { entries, counts, snapshot, dismissed, scroll } }
let processedFieldDay = {}; // local: last day processed for each field
let fieldBirthRevealUntil = {}; // fieldId -> timestamp
let seenFieldIntroTokens = new Set();
let panel = { open: false, rows: [], drag: null };

// Pause state. Solo toggles locally; multiplayer waits for every connected
// phone to tap YES at the start of a new day.
let paused = false;
let pauseDay = 0;
let localReady = false;
let showField = false;
let dayIntroVisible = null;
let dayIntroLocalStart = 0;
let seenDayIntroToken = null;

// Click-to-examine: a temporary screen-space copy floats to the centre with a
// stats card. The original Otto is never modified.
let examineRef = null;
let examineSnapshot = null;
let examineClone = null;
let examineT = 0; // 0 = at the Otto, 1 = floating at centre
let examineLeaving = false;
let examineKind = 'local'; // 'local' or 'dev'

// Dev mode: spawn fake enemy Ottos in solo space and edit their stats.
const DEV_PIN = '0210';
let devMode = false;
let devHit = null;
let spawnHit = null;
let devHits = [];
let mutationHits = [];
let nextDevId = 1;
let devPinOpen = false;
let devPinEntry = '';
let devPinErrorUntil = 0;
let devPinHits = [];
let devPinCloseHit = null;

// Lobby: allocation and placement.
let allocationActive = false;
let allocationPoints = {
  attack: 0,
  speed: 0,
  size: 0,
  sight: 0,
  aggression: 0,
  hp: 0,
};
let allocationRemaining = 10;
let allocationHits = [];
let allocationConfirmHit = null;
let allocationRandomizeHit = null;
let founderNameHit = null;
let nameEditHit = null;
let draftOttoName = '';
let draftIsFounder = false;
let founderProfile = null;
let pendingName = '';
let pendingFounder = false;
let pendingFieldId = 0;
let colorHits = [];
let teamColorIndex = 0;
let pendingAssetIndex = 0;
let pendingStats = null;
let pendingMaxHp = MAX_HP;
let placementActive = false;
let placementQueued = false;
let queuedPlacements = [];
let placementCancelHit = null;
let placementRevealUntil = 0;
let placementMode = 'new'; // 'new' or 'stored'
let placementDragActive = false;
let placementDragReturning = false;
let placementDragX = 0;
let placementDragY = 0;
let placementDragVX = 0;
let placementDragTilt = 0;
let placementDragTiltVel = 0;
let placementDragFacing = 1;
let placementDragMoved = false;
let placementDragStartX = 0;
let placementDragStartY = 0;
let placementDragLastX = 0;
let placementDragLastAt = 0;
let placementDragGrabDX = 0;
let placementDragGrabDY = 0;
let placementDragPointerX = 0;
let placementDragPointerY = 0;
let placementSizeT = 0;
let placementSizeTarget = 0;
let colonySpawned = false;
let colonyLost = false;
let storedOttos = [];
let storageOpen = false;
let storageDismissed = false;
let storageSelectedId = null;
let storagePage = 0;
let storageDiscardArmed = false;
let pendingStoredId = null;
let storageHit = null;
let storeHit = null;
let deleteOttoHit = null;
let deleteConfirmOpen = false;
let deleteConfirmName = '';
let deleteConfirmYesHit = null;
let deleteConfirmNoHit = null;
let deleteConfirmCardHit = null;
let storageHits = [];
let storageCloseHit = null;
let storageNewHit = null;
let storageBackHit = null;
let storagePlaceHit = null;
let storageDiscardHit = null;
let storagePrevHit = null;
let storageNextHit = null;
const STORAGE_KEY = 'otto-stored-v2';
const LEGACY_STORAGE_KEY = 'otto-stored-v1';
const FOUNDER_STORAGE_KEY = 'otto-founder-v1';
const USERNAME_KEY = 'otto-username-v1';
const DAMAGE_NUMBERS_KEY = 'otto-damage-numbers-v1';
const HEALING_NUMBERS_KEY = 'otto-healing-numbers-v1';
const COMPOUND_NUMBERS_KEY = 'otto-compound-numbers-v1';
const DAILY_LOG_KEY = 'otto-daily-log-v1';
const CAMERA_MODE_KEY = 'otto-camera-mode-v1';
const FIELD_ID_KEY = 'otto-field-id-v1';
const CAMERA_SCALE_KEY = 'otto-camera-scale-v1';
const NO_CAM_TILT = 0.58;
const NO_CAM_ZOOM_MIN = 0.35;
const NO_CAM_ZOOM_MAX = 3;
const NO_CAM_BG = [4, 10, 16];

async function setup() {
  createCanvas(windowWidth, windowHeight);
  const canvasEl = document.querySelector('canvas');
  if (canvasEl) {
    canvasEl.addEventListener('contextmenu', (event) => event.preventDefault());
  }
  window.addEventListener(
    'contextmenu',
    (event) => {
      if (cameraOff) event.preventDefault();
    },
    true
  );
  window.addEventListener(
    'mousedown',
    (event) => {
      if (event.button === 2) {
        noCamRightMouseDown = true;
        noCamNativeRightX = event.clientX;
      }
    },
    true
  );
  window.addEventListener(
    'mousemove',
    (event) => {
      if (!noCamRightMouseDown) return;
      const dx =
        noCamNativeRightX == null ? 0 : event.clientX - noCamNativeRightX;
      noCamNativeRightX = event.clientX;
      if (cameraOff && noCamGesturesAllowed()) {
        noCamView.angle += dx * 0.01;
      }
    },
    true
  );
  window.addEventListener(
    'mouseup',
    (event) => {
      if (event.button === 2) {
        noCamRightMouseDown = false;
        noCamNativeRightX = null;
      }
    },
    true
  );
  window.addEventListener('blur', () => {
    noCamRightMouseDown = false;
    noCamNativeRightX = null;
  });
  pixelDensity(min(2, displayDensity()));
  frameRate(60);
  lockGestures();
  enableMobileFullscreen();
  fitCanvasToViewport();
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', fitCanvasToViewport);
  }
  textFont('monospace');

  loadPlayerName();

  // Shared room for the class session. `me.ottos` is this phone's colony;
  // the other phones see it in `guests`. Food lives in `shared.food`.
  shareSetup({
    host: SHARE_HOST,
    room: SHARE_ROOM,
    app: SHARE_APP,
    shared: {
      food: {},
      timeScale: 1,
      arucoFieldSpan: ARUCO_FIELD_SPAN,
      foodPerColony: FOOD_PER_COLONY,
      lobbyResetId: 0,
      dayIntro: null,
      scoreEvents: {},
    },
    me: {
      name: playerName || 'Player',
      ottos: [],
      colorIndex: -1,
      autoSkip: false,
      queued: {},
    },
  });

  scan = createGraphics(SCAN_W, SCAN_H);
  scan.pixelDensity(1);

  try {
    arucoDetector = new AR.Detector({ dictionaryName: 'ARUCO_MIP_36h12' });
  } catch (e) {
    arucoDetector = null;
    console.warn('Could not start the ArUco detector', e);
  }

  ottoAssets = [];
  for (const name of ['Otto1.gif', 'Otto2.gif', 'Otto3.gif']) {
    try {
      const gif = await loadImage(name);
      ottoAssets.push(prepareOttoAsset(gif));
    } catch (e) {
      console.warn('Could not load ' + name, e);
    }
  }

  try {
    logoImg = await loadImage('OttoBoxLOGO.png');
  } catch (e) {
    console.warn('Could not load OttoBoxLOGO.png', e);
  }

  fireFrames = await prepareFireFrames('OttoFire.gif');
  regenFrames = await prepareRegenFrames('OttoRegen.gif');
  burnIcon = await prepareBurnIcon('OttoBurnIcon.gif');

  resetTracking();
  loadFounderProfile();
  loadStoredOttos();
  loadViewPreferences();
  if (cameraOff) {
    const previousZoom = noCamView.zoom;
    noCamView.zoom = 1;
    applyNoCamFieldTransform();
    const naturalScale = fieldScreenScale(0, 0).avg;
    if (lastCameraFieldScale > 0 && naturalScale > 0) {
      noCamView.zoom = constrain(
        lastCameraFieldScale / naturalScale,
        0.5,
        3
      );
    } else {
      noCamView.zoom = previousZoom;
    }
    applyNoCamFieldTransform();
  }
  lastMillis = millis() / 1000;

  cam = null;
  document.addEventListener('fullscreenchange', fullscreenChanged);
  document.addEventListener('webkitfullscreenchange', fullscreenChanged);

  // Solo mode is gone; join the shared room automatically.
  if (typeof shareConnect === 'function' && !shareConnected && shareStatus !== 'connecting') {
    try {
      const p = shareConnect();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (e) {
      // The reconnect screen will pick this up.
    }
  }

  // First run asks for a player name using the in-game keyboard, so the phone's
  // native keyboard never interrupts fullscreen.
  if (!playerName) {
    openNameEditor('username', '', 'CHOOSE A PLAYER NAME', true);
  }
}

function shareReady() {
  // Keep the shared schema stable even if another client created the room.
  if (!shared.food || typeof shared.food !== 'object') shared.food = {};
  if (typeof shared.foodSeedDay !== 'number') shared.foodSeedDay = 0;
  ensureFieldFoodSchema();
  if (window.me && !Array.isArray(me.ottos)) me.ottos = [];
  if (window.me && (!me.queued || typeof me.queued !== 'object')) {
    me.queued = {};
  }
  if (!shared.pause || typeof shared.pause !== 'object') {
    shared.pause = { active: false, day: 0, votes: {} };
  }
  remote.clear();
  if (typeof shared.day !== 'number') shared.day = 1;
  if (typeof shared.dayElapsed !== 'number') shared.dayElapsed = 0;
  if (typeof shared.timeScale !== 'number') shared.timeScale = 1;
  if (typeof shared.started !== 'boolean') shared.started = false;
  if (shared.dayIntro === undefined) shared.dayIntro = null;
  if (!shared.scoreEvents || typeof shared.scoreEvents !== 'object') {
    shared.scoreEvents = {};
  }

  // Migrate the old single-room day state into field 0, then give every field
  // its own independent lobby, clock, pause and intro.
  if (!shared.fieldStates || typeof shared.fieldStates !== 'object') {
    shared.fieldStates = {};
  }
  for (let fieldId = 0; fieldId <= 9; fieldId++) {
    ensureFieldState(fieldId);
  }
  const firstField = ensureFieldState(0);
  if (shared.fieldStateVersion !== 2) {
    firstField.started = !!shared.started;
    firstField.day = numberOr(shared.day, 1);
    firstField.dayElapsed = numberOr(shared.dayElapsed, 0);
    firstField.pause = shared.pause;
    firstField.dayIntro = shared.dayIntro;
    shared.fieldStateVersion = 2;
  }
  syncActiveFieldView();
  initProcessedFieldDays();

  dayIntroVisible = null;
  seenDayIntroToken = null;
  dayIntroLocalStart = 0;

  // Dev-mode room settings are shared so one phone changes them for everyone.
  if (typeof shared.arucoFieldSpan !== 'number') {
    shared.arucoFieldSpan = ARUCO_FIELD_SPAN;
  }
  if (typeof shared.foodPerColony !== 'number') {
    shared.foodPerColony = FOOD_PER_COLONY;
  }
  shared.arucoFieldSpan = Math.round(
    constrain(
      shared.arucoFieldSpan,
      ARUCO_FIELD_SPAN_MIN,
      ARUCO_FIELD_SPAN_MAX
    )
  );
  shared.foodPerColony = Math.round(
    constrain(
      shared.foodPerColony,
      FOOD_PER_COLONY_MIN,
      FOOD_PER_COLONY_MAX
    )
  );
  if (typeof shared.lobbyResetId !== 'number') shared.lobbyResetId = 0;
  lastLobbyResetId = shared.lobbyResetId;
  ARUCO_FIELD_SPAN = shared.arucoFieldSpan;
  FOOD_PER_COLONY = shared.foodPerColony;

  // Adopt the active field's current day, clock and pause.
  syncActiveFieldView();
  if (placementQueued) commitQueuedPlacement();
}

function hasLivingOtto(list) {
  if (!Array.isArray(list)) return false;
  return list.some(
    (o) => o && (typeof o.hp !== 'number' || o.hp > 0)
  );
}

function hasLivingOttoInField(list, fieldId) {
  if (!Array.isArray(list)) return false;
  return list.some(
    (o) =>
      o &&
      (o.fieldId | 0) === (fieldId | 0) &&
      (typeof o.hp !== 'number' || o.hp > 0)
  );
}

function zeroLogCounts() {
  return {
    born: 0,
    starved: 0,
    killed: 0,
    lost: 0,
    burns: 0,
    mutations: 0,
  };
}

function ensureFieldState(fieldId) {
  if (!shared.fieldStates || typeof shared.fieldStates !== 'object') {
    shared.fieldStates = {};
  }
  const key = String(fieldId | 0);
  let st = shared.fieldStates[key];
  if (!st || typeof st !== 'object') {
    st = {
      started: false,
      day: 1,
      dayElapsed: 0,
      pause: { active: false, day: 0, votes: {} },
      dayIntro: null,
    };
    shared.fieldStates[key] = st;
  }
  if (typeof st.started !== 'boolean') st.started = false;
  if (typeof st.day !== 'number' || !isFinite(st.day)) st.day = 1;
  if (typeof st.dayElapsed !== 'number' || !isFinite(st.dayElapsed)) {
    st.dayElapsed = 0;
  }
  if (!st.pause || typeof st.pause !== 'object') {
    st.pause = { active: false, day: 0, votes: {} };
  }
  if (!st.pause.votes || typeof st.pause.votes !== 'object') {
    st.pause.votes = {};
  }
  if (st.dayIntro === undefined) st.dayIntro = null;
  return st;
}

function activeFieldState() {
  return ensureFieldState(activeFieldId);
}

function ensureFieldLogState(fieldId) {
  const key = String(fieldId | 0);
  if (!fieldLogStates[key]) {
    fieldLogStates[key] = {
      entries: [],
      counts: zeroLogCounts(),
      snapshot: null,
      dismissed: false,
      manualOpen: false,
      scroll: 0,
    };
  }
  return fieldLogStates[key];
}

function activeFieldLog() {
  return ensureFieldLogState(activeFieldId);
}

function resetAllFieldLogs() {
  fieldLogStates = {};
  for (let fieldId = 0; fieldId <= 9; fieldId++) {
    ensureFieldLogState(fieldId);
  }
}

function syncActiveFieldView() {
  const st = activeFieldState();
  dayNumber = st.day | 0;
  dayClock = numberOr(st.dayElapsed, 0);
  paused = !!(st.pause && st.pause.active && st.pause.day === dayNumber);
  pauseDay = st.pause && st.pause.day != null ? st.pause.day : 0;
  localReady = !!(
    paused &&
    st.pause.votes &&
    window.shareClientId &&
    st.pause.votes[window.shareClientId]
  );
  shared.day = dayNumber;
  shared.dayElapsed = dayClock;
  shared.started = anyFieldStarted();
}

function anyFieldStarted() {
  for (let fieldId = 0; fieldId <= 9; fieldId++) {
    if (ensureFieldState(fieldId).started) return true;
  }
  return false;
}

function fieldIntroActive(fieldId) {
  const intro = ensureFieldState(fieldId).dayIntro;
  if (!intro || !intro.token) return false;
  const duration = numberOr(intro.duration, DAY_INTRO_MS);
  const age = typeof intro.at === 'number' ? Date.now() - intro.at : 0;
  return age < duration;
}

function playerIdsForField(fieldId) {
  const ids = [];
  if (window.shareClientId && hasLivingOttoInField(ottos, fieldId)) {
    ids.push(window.shareClientId);
  }
  if (Array.isArray(guests)) {
    for (const g of guests) {
      if (!g || !g.id) continue;
      const list = Array.isArray(g.ottos)
        ? g.ottos
        : g.otto
        ? [g.otto]
        : [];
      if (hasLivingOttoInField(list, fieldId)) ids.push(g.id);
    }
  }
  return [...new Set(ids)].sort();
}

function initProcessedFieldDays() {
  for (let fieldId = 0; fieldId <= 9; fieldId++) {
    processedFieldDay[String(fieldId)] = ensureFieldState(fieldId).day | 0;
  }
}

function resetAllFieldStates() {
  for (let fieldId = 0; fieldId <= 9; fieldId++) {
    const st = ensureFieldState(fieldId);
    st.started = false;
    st.day = 1;
    st.dayElapsed = 0;
    st.pause = { active: false, day: 0, votes: {} };
    st.dayIntro = null;
  }
  shared.food = { '0': {} };
  shared.foodSeedDay = 0;
  shared.foodSeeds = {};
  shared.foodVersion = 2;
  shared.fieldStateVersion = 2;
  shared.started = false;
  shared.day = 1;
  shared.dayElapsed = 0;
  shared.pause = { active: false, day: 0, votes: {} };
  shared.dayIntro = null;
  fieldBirthRevealUntil = {};
  syncActiveFieldView();
  initProcessedFieldDays();
}

function localCombatId(o) {
  return window.shareClientId ? window.shareClientId + '#' + o.id : null;
}

function isHuntingMe(r, o) {
  const id = localCombatId(o);
  return !!(id && r && r.mode === 'hunt' && r.targetId === id);
}

// Only phones with a living colony take part in the day clock and pause vote.
// Empty tabs, inspectors, and phones still in creation must not block the room.
function playerIds() {
  const ids = [];
  if (window.shareClientId && hasLivingOtto(ottos)) {
    ids.push(window.shareClientId);
  }
  if (Array.isArray(guests)) {
    for (const g of guests) {
      if (!g || !g.id) continue;
      const list = Array.isArray(g.ottos)
        ? g.ottos
        : g.otto
        ? [g.otto]
        : [];
      if (hasLivingOtto(list)) ids.push(g.id);
    }
  }
  return [...new Set(ids)].sort();
}

function pauseTally(votes, fieldId = activeFieldId) {
  const ids = playerIdsForField(fieldId);
  const voters = new Set(ids);
  let have = 0;
  for (const id in votes || {}) {
    if (votes[id] && voters.has(id)) have++;
  }
  return {
    have,
    needed: ids.length,
    majority: ids.length > 0 && have > ids.length / 2,
  };
}

// Placement is allowed in the initial lobby, while paused, or when there is
// no active colony left to keep the room running.
function placementWindowOpen() {
  if (fieldIntroActive(activeFieldId)) return false;
  const st = activeFieldState();
  return (
    !shareConnected ||
    !st.started ||
    !!(st.pause && st.pause.active && st.pause.day === st.day) ||
    playerIdsForField(activeFieldId).length === 0
  );
}

// Auto-skip lets every active player cast their pause vote automatically.
function allAutoSkip(fieldId = activeFieldId) {
  const ids = playerIdsForField(fieldId);
  if (!ids.length) return false;
  const guestList = Array.isArray(guests) ? guests : [];
  return ids.every((id) => {
    if (id === window.shareClientId) return autoSkipDay;
    const g = guestList.find((entry) => entry && entry.id === id);
    return !!(g && g.autoSkip === true);
  });
}

function updateDayIntroState() {
  const st = activeFieldState();
  const intro = shareConnected ? st.dayIntro : null;
  if (!intro || typeof intro !== 'object' || !intro.token) {
    dayIntroVisible = null;
    return;
  }
  const token = `${activeFieldId}:${intro.token}`;
  if (seenFieldIntroTokens.has(token)) return;

  seenFieldIntroTokens.add(token);
  const age = typeof intro.at === 'number' ? Date.now() - intro.at : 0;
  if (age > 12000) {
    dayIntroVisible = null;
    return;
  }
  dayIntroVisible = intro;
  dayIntroLocalStart =
    millis() - (age > 0 ? Math.min(age, 400) : 0);
}

function dayIntroActive() {
  if (!dayIntroVisible) return false;
  const duration = numberOr(dayIntroVisible.duration, DAY_INTRO_MS);
  return millis() - dayIntroLocalStart < duration;
}

function clearFieldFood(fieldId) {
  const key = String(fieldId | 0);
  if (!shared.food || typeof shared.food !== 'object') shared.food = {};
  shared.food[key] = {};
  if (!shared.foodSeeds || typeof shared.foodSeeds !== 'object') {
    shared.foodSeeds = {};
  }
  shared.foodSeeds[key] = 0;
}

function finishPauseVoteForField(p, fieldId) {
  const st = ensureFieldState(fieldId);
  const startLobby = !!p.initial && !st.started;

  if (startLobby) {
    st.started = true;
    st.day = 1;
    st.dayElapsed = 0;
    st.pause = { active: false, day: 1, votes: {} };
    st.dayIntro = {
      token: `field-${fieldId}-day-1-start`,
      from: 0,
      to: 1,
      at: Date.now(),
      duration: DAY_INTRO_MS,
      startsGame: true,
    };
    clearFieldFood(fieldId);
    processedFieldDay[String(fieldId)] = 1;
    shared.started = true;
  } else {
    st.pause = { active: false, day: st.day, votes: {} };
  }

  // Lay out the day's food as soon as the vote passes. This counts both
  // active colonies and players whose Ottos are still queued for the field.
  if (shareConnected && isDayLeader()) seedFoodForField(fieldId);

  const log = ensureFieldLogState(fieldId);
  log.dismissed = true;
  log.manualOpen = false;
  log.scroll = 0;

  if (fieldId === activeFieldId) {
    paused = false;
    localReady = false;
    syncActiveFieldView();
  }
  syncMe();
}

function beginLobbyPause() {
  const st = activeFieldState();
  if (!shareConnected) {
    st.started = true;
    return;
  }
  if (st.started || fieldIntroActive(activeFieldId)) return;

  const intro = st.dayIntro;
  if (intro && intro.startsGame) return;

  const p = st.pause;
  if (p && p.active && p.day === st.day) return;

  const day = st.day | 0;
  st.pause = { active: true, day, votes: {}, initial: true };
  paused = true;
  pauseDay = day;
  localReady = false;
}

// The lowest connected client id owns the shared day clock. If that phone
// leaves, the next lowest id takes over automatically.
function isDayLeader() {
  if (!shareConnected || !window.shareClientId) return false;
  const ids = playerIds();
  return ids.length > 0 && ids[0] === window.shareClientId;
}

function processFieldDayChanges(fieldId) {
  const key = String(fieldId | 0);
  const st = ensureFieldState(fieldId);
  if (processedFieldDay[key] == null) {
    processedFieldDay[key] = st.day | 0;
    return;
  }
  let processed = processedFieldDay[key] | 0;
  while (processed < (st.day | 0)) {
    const endedDay = processed;
    processed += 1;
    processColonyDayEndForField(fieldId, endedDay);
    processedFieldDay[key] = processed;
  }
}

function updateSharedDayClock(dt) {
  if (!shareConnected) {
    syncActiveFieldView();
    return;
  }

  // Normalize old shared rooms that still carry unsupported speeds.
  if (
    shared.timeScale !== 1 &&
    shared.timeScale !== 2 &&
    shared.timeScale !== 5 &&
    shared.timeScale !== 10
  ) {
    shared.timeScale = 1;
  }
  const scale = shared.timeScale;
  const leader = isDayLeader();

  for (let fieldId = 0; fieldId <= 9; fieldId++) {
    const st = ensureFieldState(fieldId);
    processFieldDayChanges(fieldId);
    if (!st.started) continue;
    if (playerIdsForField(fieldId).length === 0) continue;

    const pausedHere = !!(
      st.pause &&
      st.pause.active &&
      st.pause.day === st.day
    );
    if (pausedHere || fieldIntroActive(fieldId)) continue;

    if (!leader) continue;

    st.dayElapsed = numberOr(st.dayElapsed, 0) + dt * scale;
    if (st.dayElapsed < DAY_SECONDS) continue;

    const prevDay = st.day | 0;
    const next = prevDay + 1;
    st.dayIntro = {
      token: `field-${fieldId}-day-${next}`,
      from: prevDay,
      to: next,
      at: Date.now(),
      duration: DAY_INTRO_MS,
      startsGame: false,
    };
    st.day = next;
    st.dayElapsed = 0;
    st.pause = { active: true, day: next, votes: {} };
    clearFieldFood(fieldId);
    processFieldDayChanges(fieldId);
    if (
      placementQueued &&
      hasQueuedPlacementForField(fieldId)
    ) {
      commitQueuedPlacement(fieldId);
    }
  }

  syncActiveFieldView();
}

function resetTracking() {
  marker = {
    found: false,
    id: null,
    corners: null,
    detectedCorners: null,
    center: { x: 0, y: 0 },
    size: 0,
    lastSeenAt: 0,
  };
  field = { ok: false, corners: null, M: null, invM: null };
  localFood = {};
  localFoodDay = 0;

  ARUCO_FIELD_SPAN = ARUCO_FIELD_SPAN_DEFAULT;
  FOOD_PER_COLONY = FOOD_PER_COLONY_DEFAULT;
  speedHits = [];
  foodMinusHit = null;
  foodPlusHit = null;
  fieldSliderHit = null;
  fieldSliderDrag = false;
  boardSizeSliderDrag = false;
  pauseAllHit = null;
  resetLobbyHit = null;
  resetLobbyArmedUntil = 0;
  lastLobbyResetId = 0;

  nextOttoId = 1;
  ottos = [];
  fieldEntered = false;
  fieldLock = 0;
  markerLost = 0;
  dayClock = 0;
  dayNumber = 1;
  simClock = 0;
  clockSyncTimer = 0;
  lastElapsedAt = 0;
  lastSyncedElapsed = 0;
  wasDayLeader = false;
  lastSeenTimeScale = 1;
  timeScale = 1;
  wasPausedForClock = false;
  paused = false;
  pauseDay = 0;
  localReady = false;
  dayLogScroll = 0;
  dayLogDrag = null;
  resetAllFieldLogs();
  processedFieldDay = {};
  fieldBirthRevealUntil = {};
  seenFieldIntroTokens.clear();
  dayIntroVisible = null;
  dayIntroLocalStart = 0;
  seenDayIntroToken = null;
  examineRef = null;
  examineSnapshot = null;
  examineClone = null;
  examineT = 0;
  examineLeaving = false;
  examineKind = 'local';
  devMode = false;
  devHit = null;
  spawnHit = null;
  devHits = [];
  mutationHits = [];
  nextDevId = 1;
  devPinOpen = false;
  devPinEntry = '';
  devPinErrorUntil = 0;
  devPinHits = [];
  devPinCloseHit = null;
  allocationActive = false;
  allocationPoints = {
    attack: 0,
    speed: 0,
    size: 0,
    sight: 0,
    aggression: 0,
    hp: 0,
  };
  allocationRemaining = 10;
  allocationHits = [];
  allocationConfirmHit = null;
  allocationRandomizeHit = null;
  founderNameHit = null;
  nameEditHit = null;
  draftOttoName = '';
  draftIsFounder = false;
  pendingName = '';
  pendingFounder = false;
  pendingFieldId = 0;
  colorHits = [];
  teamColorIndex = 0;
  pendingAssetIndex = randomAssetIndex();
  pendingStats = null;
  pendingMaxHp = MAX_HP;
  placementActive = false;
  placementQueued = false;
  queuedPlacements = [];
  placementCancelHit = null;
  placementMode = 'new';
  placementDragActive = false;
  placementDragReturning = false;
  placementDragX = 0;
  placementDragY = 0;
  placementDragVX = 0;
  placementDragTilt = 0;
  placementDragTiltVel = 0;
  placementDragFacing = 1;
  placementDragMoved = false;
  colonySpawned = false;
  colonyLost = false;
  storedOttos = [];
  storageOpen = false;
  storageDismissed = false;
  storageSelectedId = null;
  storagePage = 0;
  storageDiscardArmed = false;
  pendingStoredId = null;
  storageHit = null;
  storeHit = null;
  storageHits = [];
  storageCloseHit = null;
  storageNewHit = null;
  storageBackHit = null;
  storagePlaceHit = null;
  storageDiscardHit = null;
  storagePrevHit = null;
  storageNextHit = null;
  reconnectHit = null;
  failRetryHit = null;
}

function defaultStats() {
  return {
    attack: 10,
    speed: BASE_SPEED,
    size: 1,
    sight: 8,
    aggression: 9,
  };
}

function allocationStepFor(key) {
  return key === 'speed' || key === 'size' ? 0.1 : 1;
}

function statsFromAllocation(points) {
  const base = defaultStats();
  const stats = {
    attack: base.attack + points.attack * allocationStepFor('attack'),
    speed: base.speed + points.speed * allocationStepFor('speed'),
    size: base.size + points.size * allocationStepFor('size'),
    sight: base.sight + points.sight * allocationStepFor('sight'),
    aggression:
      base.aggression + points.aggression * allocationStepFor('aggression'),
  };
  for (const key of STAT_KEYS) {
    const def = STAT_DEFS[key];
    stats[key] = constrain(stats[key], def.min, def.max);
  }
  return stats;
}

function maxHpFromAllocation(points) {
  return Math.max(50, MAX_HP + points.hp * 10);
}

// ------------------------------------------------------------- otto names

function cleanOttoName(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, OTTO_NAME_MAX);
}

function nameKey(value) {
  return cleanOttoName(value).toLowerCase();
}

function ottoBirthNumber(o) {
  if (!o) return 0;
  const raw = o.id;
  const tail =
    typeof raw === 'number'
      ? raw
      : parseInt(String(raw == null ? '' : raw).split('#').pop(), 10);
  return Number.isFinite(tail) ? tail : 0;
}

function ottoIsFounder(o) {
  if (!o) return false;
  if (o.founder === true) return true;
  if (o.client) return false;
  return ottoBirthNumber(o) === 1;
}

function localColonyNameSource() {
  const list = [];
  const seen = new Set();
  for (const o of ottos) {
    if (!o || seen.has(o.id)) continue;
    seen.add(o.id);
    list.push(o);
  }
  for (const o of storedOttos) {
    if (!o || seen.has(o.id)) continue;
    seen.add(o.id);
    list.push(o);
  }
  return list;
}

function remoteColonyNameSource(target) {
  const client = target && target.client;
  const list = [];
  for (const r of remote.values()) {
    if (!r) continue;
    if (client && r.client !== client) continue;
    list.push(r);
  }
  return list;
}

function duplicateNameRank(target, source) {
  const key = nameKey(target && target.name);
  if (!key || !Array.isArray(source)) return 1;
  const matches = source
    .filter((o) => o && nameKey(o.name) === key)
    .sort((a, b) => ottoBirthNumber(a) - ottoBirthNumber(b));
  let index = matches.findIndex((o) => o === target);
  if (index < 0 && target && target.id != null) {
    index = matches.findIndex((o) => o.id === target.id);
  }
  return index >= 0 ? index + 1 : 1;
}

// Detail views add the birth number. Everywhere else the name is shown alone,
// unless two Ottos share it; then the later one gets 2, 3, and so on.
function ottoDisplayName(target, options = {}) {
  const remote = options.remote === true;
  const showNumber = options.number === true;
  const fallback = remote
    ? 'Rival ' + ottoBirthNumber(target)
    : 'Otto ' + ottoBirthNumber(target);
  const name = cleanOttoName(target && target.name) || fallback;
  const number = ottoBirthNumber(target);

  if (showNumber) {
    return number > 0 ? `${name} #${number}` : name;
  }

  const source =
    options.source ||
    (remote ? remoteColonyNameSource(target) : localColonyNameSource());
  const withTarget = source.some(
    (o) => o === target || (o && target && o.id === target.id)
  )
    ? source
    : source.concat([target]);
  const rank = duplicateNameRank(target, withTarget);
  return rank > 1 ? `${name} ${rank}` : name;
}

function colonyNameList(excludeId = null) {
  const names = [];
  for (const o of ottos) {
    if (!o || o.id === excludeId) continue;
    const name = cleanOttoName(o.name);
    if (name) names.push(name);
  }
  for (const o of storedOttos) {
    if (!o || o.id === excludeId) continue;
    const name = cleanOttoName(o.name);
    if (name) names.push(name);
  }
  return names;
}

function randomOttoName(excludeId = null) {
  const used = new Set(colonyNameList(excludeId).map(nameKey));
  const free = OTTO_NAME_POOL.filter((name) => !used.has(nameKey(name)));
  const pool = free.length ? free : OTTO_NAME_POOL;
  return pool[Math.floor(Math.random() * pool.length)];
}

// Daily energy cost is a pure function of Size, so it cannot be edited or
// passed down directly. Every other system asks for it here.
function energyRequirementFor(size) {
  return Math.max(5, Math.round(ENERGY_PER_SIZE * size));
}

function eatRadiusFor(size) {
  return EAT_RADIUS * Math.max(0.4, numberOr(size, 1));
}

function createOtto(stats, x, y, maxHp = MAX_HP, assetIndex = null) {
  const st = stats || defaultStats();
  return {
    id: nextOttoId++,
    name: '',
    founder: false,
    fieldId: 0,
    pos: { x: x || 0, y: y || 0 },
    maxHp,
    hp: maxHp,
    assetIndex,
    facing: 1,
    moving: false,
    pop: 0,
    spawn: 1,
    mode: 'wander',
    target: null,
    wander: null,
    think: 0,
    fightCd: 0,
    hurtUntil: 0,
    fleeUntil: 0,
    fleeThreat: null,
    threatX: null,
    threatY: null,
    threatAt: 0,
    lastHitBy: null,
    lastHitAt: 0,
    chaseStartDist: 0,
    chaseElapsed: 0,
    chaseLastTargetHp: null,
    chaseNoDamageSince: null,
    chaseLastHitToken: null,
    chaseIgnoreId: null,
    chaseIgnoreUntil: 0,
    dead: false,
    death: 0,
    energy: 0, // food eaten so far today; every Otto starts the day empty
    stats: st,
    mutations: [],
    burns: {},
    regenTimer: 0,
    regenProcAt: 0,
  };
}

function normalizeMutations(list) {
  if (!Array.isArray(list)) return [];
  return [
    ...new Set(
      list.filter(
        (key) => typeof key === 'string' && MUTATION_BY_KEY[key]
      )
    ),
  ];
}

function hasMutation(o, key) {
  return !!(o && Array.isArray(o.mutations) && o.mutations.includes(key));
}

function hasBurns(o) {
  return !!(o && o.burns && Object.keys(o.burns).length > 0);
}

function burnStackCount(o) {
  return o && o.burns ? Object.keys(o.burns).length : 0;
}

function burnRemainingFraction(o) {
  if (!o || !o.burns) return 0;
  let remaining = 0;
  for (const burn of Object.values(o.burns)) {
    const interval = burn.interval || 1;
    remaining = Math.max(
      remaining,
      Math.max(0, (burn.ticks - 1) * interval + burn.timer)
    );
  }
  const def = MUTATION_BY_KEY.fire && MUTATION_BY_KEY.fire.burnOnHit;
  const total = def ? def.ticks * def.interval : 3;
  return total > 0 ? constrain(remaining / total, 0, 1) : 0;
}

function rollMutations(parent) {
  const out = [];
  for (const def of MUTATIONS) {
    const chance = hasMutation(parent, def.key)
      ? def.parentChance == null
        ? def.chance
        : def.parentChance
      : def.chance;
    if (Math.random() < chance) out.push(def.key);
  }
  return out;
}

// A child copies its parent with an independent wobble on every stat.
function mutateStats(parent) {
  const out = {};
  for (const key of STAT_KEYS) {
    const def = STAT_DEFS[key];
    const spread = key === 'size' ? MUTATE_SIZE : MUTATE;
    const factor = 1 + (Math.random() * 2 - 1) * spread;
    let v = parent[key] * factor;
    v = def.min + Math.round((v - def.min) / def.step) * def.step;
    v = Math.round(v * 1000) / 1000;
    out[key] = constrain(v, def.min, def.max);
  }
  return out;
}

function mutateMaxHp(parentMaxHp) {
  const factor = 1 + (Math.random() * 2 - 1) * MUTATE;
  const value = Math.round((numberOr(parentMaxHp, MAX_HP) * factor) / 5) * 5;
  return Math.max(50, value);
}

// ------------------------------------------------------------- daily log

function resetDayLog(fieldId = activeFieldId) {
  const log = ensureFieldLogState(fieldId);
  log.entries = [];
  log.counts = zeroLogCounts();
  log.snapshot = null;
  log.dismissed = false;
  log.manualOpen = false;
  log.scroll = 0;
}

// Names go into the log without a birth number. Duplicate names get a 2, 3,
// and so on, while the stat card keeps the actual colony birth number.
function dayLogOttoName(target, local = true) {
  let o = target;
  if (!o || typeof o !== 'object') {
    if (local) {
      o =
        ottos.find((entry) => entry && entry.id === target) ||
        storedOttos.find((entry) => entry && entry.id === target) ||
        { id: target, name: '' };
    } else {
      o = remote.get(target) || { id: target, name: '' };
    }
  }
  return ottoDisplayName(o, { remote: !local });
}

function logDayEvent(a, b, c, d) {
  let fieldId = activeFieldId;
  let text;
  let tone = 'note';
  let countKey = null;
  if (typeof a === 'number') {
    fieldId = a;
    text = b;
    tone = c == null ? 'note' : c;
    countKey = d == null ? null : d;
  } else {
    text = a;
    tone = b == null ? 'note' : b;
    countKey = c == null ? null : c;
  }

  const log = ensureFieldLogState(fieldId);
  log.entries.push({ text, tone });
  if (log.entries.length > 80) log.entries.shift();
  if (countKey && log.counts[countKey] != null) {
    log.counts[countKey] += 1;
  }
}

function buildFieldLogSnapshot(fieldId, endedDay, showEmpty = false) {
  const log = ensureFieldLogState(fieldId);
  const total = Object.values(log.counts).reduce((a, b) => a + b, 0);
  if (!showEmpty && !log.entries.length && total === 0) {
    log.snapshot = null;
  } else {
    log.snapshot = {
      day: endedDay,
      entries: log.entries.slice(),
      counts: { ...log.counts },
    };
  }
  log.dismissed = !dayLogAutoShow;
  log.manualOpen = false;
  log.scroll = 0;
  log.entries = [];
  log.counts = zeroLogCounts();
}

function buildDayLogSnapshot(endedDay, showEmpty = false) {
  buildFieldLogSnapshot(activeFieldId, endedDay, showEmpty);
}

// --------------------------------------------------------------- examine view

function ottoHit(o, x, y) {
  const p = fieldToScreen(o.pos.x, o.pos.y);
  const h =
    OTTO_UNITS_TALL *
    o.stats.size *
    fieldScreenScale(o.pos.x, o.pos.y).avg;
  const cy = p.y - h * 0.5;
  const r = Math.max(20, h * 0.5);
  return Math.hypot(x - p.x, y - cy) < r;
}

function devOttoHit(r, x, y) {
  const p = fieldToScreen(r.x, r.y);
  const h = OTTO_UNITS_TALL * r.size * fieldScreenScale(r.x, r.y).avg;
  const cy = p.y - h * 0.5;
  const rad = Math.max(20, h * 0.5);
  return Math.hypot(x - p.x, y - cy) < rad;
}

function startExamine(target, kind = 'local') {
  deleteConfirmOpen = false;
  examineKind = kind;
  examineRef = target;
  const isLocal = kind === 'local';
  const color = isLocal
    ? colonyColorFor(window.shareClientId)
    : target.color || COLONY_COLORS[0];

  if (isLocal) {
    examineSnapshot = {
      id: target.id,
      name: cleanOttoName(target.name),
      founder: ottoIsFounder(target),
      fieldId: target.fieldId | 0,
      stats: { ...target.stats },
      hp: target.hp,
      maxHp: target.maxHp || MAX_HP,
      energy: target.energy,
      color,
      mutations: (target.mutations || []).slice(),
      burning: hasBurns(target),
      burnStacks: burnStackCount(target),
      burnFraction: burnRemainingFraction(target),
    };
  } else {
    examineSnapshot = {
      id: target.id,
      name: cleanOttoName(target.name),
      founder: target.founder === true,
      client: target.client,
      fieldId: target.fieldId | 0,
      maxHp: target.maxHp || MAX_HP,
      stats: {
        attack: target.attack,
        speed: target.speed || BASE_SPEED,
        size: target.size,
        sight: target.sight,
        aggression: target.aggression,
      },
      hp: target.hp,
      energy: 0,
      color,
      mutations: (target.mutations || []).slice(),
      burning: target.burning === true,
      burnStacks: Math.max(0, target.burnStacks || 0),
      burnFraction: target.burnFraction || 0,
    };
  }

  const px = isLocal ? target.pos.x : target.x;
  const py = isLocal ? target.pos.y : target.y;
  const startSize = isLocal ? target.stats.size : target.size;
  const p = fieldToScreen(px, py);
  const groundScale = fieldScreenScale(px, py).avg;
  const targetHeight = Math.min(height * 0.34, width * 0.55);
  const targetSize = Math.max(
    0.4,
    targetHeight / (OTTO_UNITS_TALL * Math.max(1, groundScale))
  );
  examineClone = {
    x: p.x,
    y: p.y,
    size: startSize,
    startX: p.x,
    startY: p.y,
    startSize,
    targetX: width * 0.58,
    targetY: height * 0.5,
    targetSize,
    scale: groundScale,
    facing: target.facing || 1,
    color,
    name: cleanOttoName(target.name),
    founder: isLocal ? ottoIsFounder(target) : target.founder === true,
    fieldId: target.fieldId | 0,
    asset:
      isLocal && target.assetIndex != null
        ? ottoAssets[target.assetIndex] || ottoAssetFor(target.id)
        : ottoAssetFor(target.id),
    mutations: (target.mutations || []).slice(),
    burning: isLocal ? hasBurns(target) : target.burning === true,
    burnStacks: isLocal
      ? burnStackCount(target)
      : Math.max(0, target.burnStacks || 0),
    burnFraction: isLocal
      ? burnRemainingFraction(target)
      : target.burnFraction || 0,
  };
  examineT = 0;
  examineLeaving = false;
}

function toggleExaminedMutation(key) {
  if (!examineRef || !MUTATION_BY_KEY[key]) return;
  const list = Array.isArray(examineRef.mutations)
    ? examineRef.mutations.slice()
    : [];
  const at = list.indexOf(key);
  if (at >= 0) list.splice(at, 1);
  else list.push(key);
  examineRef.mutations = normalizeMutations(list);
  if (examineSnapshot) {
    examineSnapshot.mutations = examineRef.mutations.slice();
  }
  if (examineClone) {
    examineClone.mutations = examineRef.mutations.slice();
  }
  if (examineKind === 'local') syncMe();
}

function renameExaminedOtto() {
  const o = examineRef;
  if (!o || examineKind !== 'local') return;
  const current =
    cleanOttoName(o.name) || randomOttoName(o.id) || 'Otto';
  openNameEditor('examine', current, 'RENAME OTTO');
}

function spawnDevEnemy() {
  if (shareConnected) return;
  const n = nextDevId++;
  const a = Math.random() * Math.PI * 2;
  const reach = Math.max(2, fieldHalf() * 0.55);
  const r = 3 + Math.random() * reach;
  const entry = {
    id: 'dev#' + n,
    client: 'dev-' + n,
    dev: true,
    name: OTTO_NAME_POOL[n % OTTO_NAME_POOL.length],
    founder: false,
    fieldId: activeFieldId,
    x: Math.cos(a) * r,
    y: Math.sin(a) * r,
    tx: Math.cos(a) * r,
    ty: Math.sin(a) * r,
    size: 0.7 + Math.random() * 0.9,
    speed: 1.5 + Math.random() * 2,
    attack: 6 + Math.floor(Math.random() * 10),
    aggression: 6 + Math.floor(Math.random() * 10),
    sight: 6 + Math.floor(Math.random() * 8),
    hp: MAX_HP,
    maxHp: MAX_HP,
    credited: false,
    deadTime: 0,
    facing: 1,
    lock: 1,
    mutations: [],
    burning: false,
    color: COLONY_COLORS[1 + (n % Math.max(1, COLONY_COLORS.length - 1))],
  };
  remote.set(entry.id, entry);
}

function adjustDevStat(key, dir) {
  if (!examineRef) return;
  const isLocal = examineKind === 'local';
  const def = STAT_DEFS[key];
  const step = key === 'hp' ? 5 : def ? def.step : 1;

  if (key === 'hp') {
    examineRef.hp = constrain(
      Math.round(examineRef.hp + dir * step),
      1,
      examineRef.maxHp || MAX_HP
    );
  } else if (isLocal) {
    let v = examineRef.stats[key] + dir * step;
    v = def.min + Math.round((v - def.min) / def.step) * def.step;
    v = Math.round(v * 1000) / 1000;
    examineRef.stats[key] = constrain(v, def.min, def.max);
  } else {
    let v = (examineRef[key] == null ? def.min : examineRef[key]) + dir * step;
    v = def.min + Math.round((v - def.min) / def.step) * def.step;
    v = Math.round(v * 1000) / 1000;
    examineRef[key] = constrain(v, def.min, def.max);
  }

  if (examineSnapshot) {
    if (key === 'hp') examineSnapshot.hp = examineRef.hp;
    else {
      examineSnapshot.stats[key] = isLocal
        ? examineRef.stats[key]
        : examineRef[key];
    }
  }

  if (isLocal && ottoIsFounder(examineRef)) {
    saveFounderProfile(examineRef);
  }
}

function dismissExamine() {
  if (!examineClone) return;
  examineLeaving = true;
}

function openDeleteConfirm() {
  if (!examineRef) return;
  deleteConfirmOpen = true;
  deleteConfirmName =
    (examineSnapshot && cleanOttoName(examineSnapshot.name)) ||
    cleanOttoName(examineRef.name) ||
    'this Otto';
  deleteConfirmYesHit = null;
  deleteConfirmNoHit = null;
  deleteConfirmCardHit = null;
  dayLogDrag = null;
  panel.drag = null;
}

function closeDeleteConfirm() {
  deleteConfirmOpen = false;
  deleteConfirmYesHit = null;
  deleteConfirmNoHit = null;
  deleteConfirmCardHit = null;
}

function deleteExaminedOtto() {
  const ref = examineRef;
  if (ref) {
    if (examineKind === 'dev') {
      remote.delete(ref.id);
    } else {
      const index = ottos.indexOf(ref);
      if (index >= 0) ottos.splice(index, 1);
      syncMe();
    }
  }
  deleteConfirmOpen = false;
  examineClone = null;
  examineRef = null;
  examineSnapshot = null;
  examineT = 0;
  examineLeaving = false;
}

function handleDeleteConfirmPress() {
  if (hitRect(deleteConfirmYesHit, mouseX, mouseY)) {
    deleteExaminedOtto();
    return;
  }
  if (hitRect(deleteConfirmNoHit, mouseX, mouseY)) {
    closeDeleteConfirm();
    return;
  }
  if (!hitRect(deleteConfirmCardHit, mouseX, mouseY)) {
    closeDeleteConfirm();
  }
}

function updateExamine(dt) {
  if (!examineClone) return;

  const speed = examineLeaving ? 8 : 4;
  examineT = examineT + (examineLeaving ? -1 : 1) * dt * speed;
  examineT = constrain(examineT, 0, 1);

  if (examineLeaving && examineT <= 0.001) {
    examineClone = null;
    examineRef = null;
    examineSnapshot = null;
    examineLeaving = false;
    return;
  }

  const t = examineT * examineT * (3 - 2 * examineT); // smoothstep
  examineClone.x = lerp(examineClone.startX, examineClone.targetX, t);
  examineClone.y = lerp(examineClone.startY, examineClone.targetY, t);
  examineClone.size = lerp(examineClone.startSize, examineClone.targetSize, t);
}

function drawExamineClone() {
  if (spectateMode) return;
  if (!examineClone) return;
  const c = examineClone;
  const regenPulse =
    examineKind === 'local'
      ? regenPulseFor(examineRef)
      : examineRef
      ? examineRef.regenPulse || 0
      : 0;
  drawOttoAt(
    c.x,
    c.y,
    c.size,
    1,
    c.facing,
    0,
    1,
    c.color,
    c.asset,
    c.scale,
    0,
    hasMutation(c, 'fire'),
    c.burning ? burnVisualPulse(Math.max(1, c.burnStacks || 0)) : 0,
    hasMutation(c, 'regen'),
    regenPulse
  );
}

function drawStatsCard() {
  if (spectateMode) return;
  devHits = [];
  mutationHits = [];
  storeHit = null;
  deleteOttoHit = null;
  nameEditHit = null;
  if (!examineClone || examineT < 0.15) return;
  const ref = examineRef;
  const snap = examineSnapshot;
  if (!snap) return;

  const isLocal = examineKind === 'local';
  const refUsable =
    ref && (isLocal ? !ref.dead : true);
  const st = refUsable
    ? isLocal
      ? ref.stats
      : {
          attack: ref.attack,
          speed: ref.speed == null ? BASE_SPEED : ref.speed,
          size: ref.size,
          sight: ref.sight,
          aggression: ref.aggression,
        }
    : snap.stats;
  const hp = refUsable ? ref.hp : snap.hp;
  const maxHp = (refUsable && ref.maxHp) || snap.maxHp || MAX_HP;
  const energy = refUsable && isLocal ? ref.energy : snap.energy;
  const need = energyRequirementFor(st.size);
  const editable = devMode && !shareConnected;
  const canStore =
    shareConnected && paused && isLocal && refUsable && !ref.dead;
  const canDelete =
    !!ref && (isLocal || examineKind === 'dev');

  const s = constrain(width * 0.031, 10, 16);
  const cardW = isLocal || editable ? s * 18 : s * 16;
  const mutationToolsH = devMode ? s * 1.8 : 0;
  const cardH =
    (editable ? s * 12.5 : canStore ? s * 14 : s * 11) + mutationToolsH;
  let cardX = examineClone.x - cardW - s * 3;
  let cardY = examineClone.y - cardH * 0.55;
  cardX = constrain(cardX, 12, width - cardW - 12);
  cardY = constrain(cardY, 12, height - cardH - 12);

  push();

  // Leader line from the card to the floating copy.
  stroke(126, 255, 190, 120);
  strokeWeight(1);
  drawingContext.setLineDash([5, 4]);
  line(cardX + cardW, cardY + cardH * 0.5, examineClone.x, examineClone.y);
  drawingContext.setLineDash([]);

  noStroke();
  fill(4, 10, 16, 220);
  rect(cardX, cardY, cardW, cardH, 10);
  stroke(editable ? color(255, 200, 110, 150) : color(126, 255, 190, 120));
  strokeWeight(1);
  noFill();
  rect(cardX, cardY, cardW, cardH, 10);
  noStroke();

  textAlign(LEFT, TOP);
  const displayTarget = refUsable ? ref : snap;
  const founder = refUsable
    ? isLocal
      ? ottoIsFounder(ref)
      : ref.founder === true
    : snap.founder === true;
  const mutations =
    (refUsable && Array.isArray(ref.mutations)
      ? ref.mutations
      : snap.mutations) || [];
  const burning = refUsable
    ? isLocal
      ? hasBurns(ref)
      : ref.burning === true
    : snap.burning === true;
  const burnStacksNow = burning
    ? Math.max(
        1,
        refUsable
          ? isLocal
            ? burnStackCount(ref)
            : ref.burnStacks || 0
          : snap.burnStacks || 0
      )
    : 0;

  let badgeX = cardX + cardW - 10;
  const badgeY = cardY + 6;
  const badgeH = s * 1.0;
  textSize(s * 0.5);
  const mutationBadges = [];
  if (burning && burnStacksNow > 0) {
    const label = `BURN ×${burnStacksNow}`;
    mutationBadges.push({
      label,
      tone: [255, 120, 70],
      bw: textWidth(label) + 12,
    });
  }
  for (let i = mutations.length - 1; i >= 0; i--) {
    const def = MUTATION_BY_KEY[mutations[i]];
    if (!def) continue;
    mutationBadges.push({
      label: def.label,
      tone: def.tone || [255, 120, 70],
      darkText: def.darkText === true,
      bw: textWidth(def.label) + 12,
    });
  }
  for (const badge of mutationBadges) {
    const bx = badgeX - badge.bw;
    const tone = badge.tone || [255, 120, 70];
    noStroke();
    fill(tone[0], tone[1], tone[2], 220);
    rect(bx, badgeY, badge.bw, badgeH, badgeH / 2);
    fill(
      badge.darkText
        ? color(6, 30, 24, 235)
        : color(255, 240, 225, 235)
    );
    textAlign(CENTER, CENTER);
    textSize(s * 0.5);
    text(badge.label, bx + badge.bw / 2, badgeY + badgeH / 2 + 1);
    badgeX = bx - 5;
  }

  if (founder) {
    textSize(s * 0.5);
    const fw = textWidth('FOUNDER') + 12;
    const fx = badgeX - fw;
    drawFounderPill(fx, badgeY, fw, badgeH, 'FOUNDER', s * 0.5);
    badgeX = fx - 5;
  }

  if (canDelete) {
    textSize(s * 0.5);
    const dw = textWidth('DELETE') + 12;
    const dx = badgeX - dw;
    deleteOttoHit = { x: dx, y: badgeY, w: dw, h: badgeH };
    noFill();
    stroke(255, 130, 120, 155);
    strokeWeight(1);
    rect(dx, badgeY, dw, badgeH, badgeH / 2);
    noStroke();
    fill(255, 145, 130, 230);
    textAlign(CENTER, CENTER);
    textSize(s * 0.5);
    text('DELETE', dx + dw / 2, badgeY + badgeH / 2 + 1);
    badgeX = dx - 5;
  }

  let editX = null;
  let editW = 0;
  if (isLocal) {
    textSize(s * 0.5);
    editW = textWidth('EDIT') + 10;
    editX = badgeX - editW;
    noFill();
    stroke(140, 230, 255, 130);
    strokeWeight(1);
    rect(editX, badgeY, editW, badgeH, badgeH / 2);
    noStroke();
    fill(190, 235, 250, 220);
    textAlign(CENTER, CENTER);
    textSize(s * 0.5);
    text('EDIT', editX + editW / 2, badgeY + badgeH / 2 + 1);
    badgeX = editX - 5;
  }

  const nameMax = Math.max(s * 5, badgeX - (cardX + 10) - 4);
  fill(240, 252, 255, 235);
  textAlign(LEFT, TOP);
  textSize(s * 0.8);
  text(
    fitLogText(
      ottoDisplayName(displayTarget, { number: true, remote: !isLocal }),
      nameMax
    ),
    cardX + 10,
    cardY + 7
  );

  if (isLocal && editX != null) {
    nameEditHit = {
      x: cardX + 10,
      y: cardY + 4,
      w: Math.max(s * 6, editX + editW - (cardX + 10)),
      h: s * 1.2,
    };
  }
  textAlign(LEFT, TOP);

  if (devMode) {
    const rowY = cardY + 7 + s * 1.05;
    fill(150, 200, 225, 190);
    textAlign(LEFT, CENTER);
    textSize(s * 0.5);
    text('GIVE MUTATION', cardX + 10, rowY + s * 0.55);

    let mx = cardX + cardW - 10;
    for (let i = MUTATIONS.length - 1; i >= 0; i--) {
      const def = MUTATIONS[i];
      textSize(s * 0.5);
      const bw = textWidth(def.label) + 14;
      const bh = s * 1.15;
      const bx = mx - bw;
      const by = rowY;
      const active = mutations.includes(def.key);
      noFill();
      stroke(
        active ? color(126, 255, 190, 180) : color(255, 200, 110, 120)
      );
      strokeWeight(1);
      rect(bx, by, bw, bh, bh / 2);
      noStroke();
      fill(active ? color(126, 255, 190, 225) : color(255, 220, 150, 210));
      textAlign(CENTER, CENTER);
      text(def.label, bx + bw / 2, by + bh / 2 + 1);
      mutationHits.push({ x: bx, y: by, w: bw, h: bh, key: def.key });
      mx = bx - 6;
    }
    textAlign(LEFT, TOP);
  }

  if (editable) {
    const keys = ['attack', 'speed', 'size', 'sight', 'aggression', 'hp'];
    const labels = ['ATTACK', 'SPEED', 'SIZE', 'SIGHT', 'AGGRO', 'HP'];
    const rowH = s * 1.22;
    const firstY = cardY + s * 1.7 + mutationToolsH;
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      const y = firstY + i * rowH;
      const value =
        key === 'hp'
          ? `${Math.ceil(hp)}`
          : key === 'speed'
          ? Number(st.speed).toFixed(1)
          : key === 'size'
          ? Number(st.size).toFixed(2)
          : String(Math.round(st[key]));

      fill(150, 200, 225, 190);
      textAlign(LEFT, TOP);
      textSize(s * 0.58);
      text(labels[i], cardX + 10, y);

      fill(240, 252, 255, 220);
      textAlign(RIGHT, TOP);
      text(value, cardX + cardW - s * 7.0, y);

      const bw = s * 1.9;
      const bh = s * 1.0;
      const by = y - s * 0.12;
      const minusX = cardX + cardW - s * 5.9;
      const plusX = cardX + cardW - s * 3.3;

      for (const [bx, label, dir] of [
        [minusX, '−', -1],
        [plusX, '+', 1],
      ]) {
        noFill();
        stroke(140, 230, 255, 90);
        strokeWeight(1);
        rect(bx, by, bw, bh, bh / 2);
        noStroke();
        fill(150, 235, 255, 210);
        textAlign(CENTER, CENTER);
        textSize(s * 0.7);
        text(label, bx + bw / 2, by + bh / 2 + 1);
        devHits.push({ x: bx, y: by, w: bw, h: bh, key, dir });
      }
    }
  } else {
    const rows = [
      ['ATTACK', st.attack],
      ['SPEED', st.speed.toFixed(1)],
      ['SIZE', st.size.toFixed(2)],
      ['SIGHT', st.sight.toFixed(0)],
      ['AGGRESSION', st.aggression],
      ['ENERGY/DAY', need],
      ['HP', `${Math.max(0, Math.ceil(hp))}/${maxHp}`],
      ['ENERGY', Math.round(energy)],
    ];

    textSize(s * 0.62);
    for (let i = 0; i < rows.length; i++) {
      const y = cardY + 7 + s * 1.5 + mutationToolsH + i * s * 1.0;
      fill(150, 200, 225, 190);
      textAlign(LEFT, TOP);
      text(rows[i][0], cardX + 10, y);
      fill(240, 252, 255, 220);
      textAlign(RIGHT, TOP);
      text(String(rows[i][1]), cardX + cardW - 10, y);
    }
  }

  if (canStore) {
    const bw = cardW - 20;
    const bh = s * 2.0;
    const bx = cardX + 10;
    const by = cardY + cardH - s * 4.6;
    storeHit = { x: bx, y: by, w: bw, h: bh };
    noFill();
    stroke(126, 255, 190, 150);
    strokeWeight(1);
    rect(bx, by, bw, bh, bh / 2);
    noStroke();
    fill(126, 255, 190, 225);
    textAlign(CENTER, CENTER);
    textSize(s * 0.68);
    text('STORE OTTO', bx + bw / 2, by + bh / 2 + 1);
  }

  fill(140, 190, 215, 150);
  textAlign(CENTER, TOP);
  textSize(s * 0.55);
  text(editable ? 'EDIT · CLICK TO CLOSE' : 'CLICK TO CLOSE', cardX + cardW / 2, cardY + cardH - s * 1.4);

  pop();
}

function drawDeleteConfirm() {
  deleteConfirmYesHit = null;
  deleteConfirmNoHit = null;
  deleteConfirmCardHit = null;
  if (!deleteConfirmOpen) return;

  const s = constrain(width * 0.031, 10, 16);
  const cardW = Math.min(width - 28, 400);
  const cardH = Math.min(height - 24, 220);
  const cardX = (width - cardW) / 2;
  const cardY = (height - cardH) / 2;

  push();
  noStroke();
  fill(4, 10, 16, 215);
  rect(0, 0, width, height);
  fill(8, 14, 20, 248);
  rect(cardX, cardY, cardW, cardH, 14);
  noFill();
  stroke(255, 130, 120, 170);
  strokeWeight(1.2);
  rect(cardX, cardY, cardW, cardH, 14);
  noStroke();

  textAlign(LEFT, TOP);
  fill(255, 195, 185, 240);
  textSize(Math.max(14, s * 1.0));
  text(
    fitLogText(`DELETE ${deleteConfirmName.toUpperCase()}?`, cardW - 32),
    cardX + 16,
    cardY + 16
  );

  fill(220, 235, 245, 215);
  textSize(Math.max(10, s * 0.68));
  const lines = wrapInfoText(
    'Deleting this Otto is permanent and cannot be undone.',
    Math.max(10, s * 0.68),
    cardW - 32
  );
  let y = cardY + 16 + s * 1.7;
  for (const line of lines) {
    text(line, cardX + 16, y);
    y += s * 0.95;
  }

  const btnH = Math.max(34, s * 2.2);
  const gap = s * 0.7;
  const btnW = (cardW - 32 - gap) / 2;
  const btnY = cardY + cardH - btnH - 16;

  deleteConfirmNoHit = { x: cardX + 16, y: btnY, w: btnW, h: btnH };
  noFill();
  stroke(140, 230, 255, 120);
  strokeWeight(1);
  rect(cardX + 16, btnY, btnW, btnH, btnH / 2);
  noStroke();
  fill(190, 235, 250, 225);
  textAlign(CENTER, CENTER);
  textSize(s * 0.68);
  text('CANCEL', cardX + 16 + btnW / 2, btnY + btnH / 2 + 1);

  const yesX = cardX + 16 + btnW + gap;
  deleteConfirmYesHit = { x: yesX, y: btnY, w: btnW, h: btnH };
  noFill();
  stroke(255, 120, 110, 200);
  strokeWeight(1.2);
  rect(yesX, btnY, btnW, btnH, btnH / 2);
  noStroke();
  fill(255, 125, 110, 235);
  textAlign(CENTER, CENTER);
  text('DELETE', yesX + btnW / 2, btnY + btnH / 2 + 1);

  deleteConfirmCardHit = { x: cardX, y: cardY, w: cardW, h: cardH };
  pop();
}


function draw() {
  const now = millis() / 1000;
  const dt = constrain(now - lastMillis, 0, 0.1);
  lastMillis = now;
  voteBannerVisible = false;
  voteBannerBottom = 0;
  yesHit = null;

  // Shared dev settings can change the world for every phone.
  updateSharedDevState();
  updateDayIntroState();

  // The shared day clock runs even before the camera is live, so a connected
  // room keeps the same time even if one phone is not viewing the field.
  updateSharedDayClock(dt);
  if (cameraOff) applyNoCamFieldTransform();
  updatePlacementDrag(dt);

  const cameraLive =
    !cameraOff &&
    window.cameraEnabled &&
    cam &&
    cam.ready &&
    cam.videoElement &&
    cam.videoElement.readyState >= 2;

  if (!cameraLive && !cameraOff) {
    drawWaiting(now);
    drawLobbyOverlays();
    drawPlacementPrompt();
    drawDayIntro();
    drawDayLog();
    drawHamburgerButton();
    drawCameraEscapeButton();
    drawFullscreenButton();
    drawOttoPrompt();
    drawMainMenu();
    drawFieldPicker();
    drawDevPinOverlay();
    drawNameEditor();
    drawDeleteConfirm();
    return;
  }

  if (cameraOff) {
    background(NO_CAM_BG[0], NO_CAM_BG[1], NO_CAM_BG[2]);
    marker.found = false;
    fieldLock = 1;
    if (!fieldEntered) fieldEntered = true;
  } else {
    image(cam);

    if (++scanTick >= SCAN_EVERY) {
      scanTick = 0;
      scanForMarker();
    }

    updateField(dt);
    if (field.ok) {
      const camScale = fieldScreenScale(0, 0).avg;
      if (isFinite(camScale) && camScale > 0) lastCameraFieldScale = camScale;
    }
    if (field.ok && !fieldEntered) {
      enterField();
      maybeShowOttoPrompt();
    }
    if (marker.found) {
      markerLost = 0;
      fieldLock += (1 - fieldLock) * (1 - Math.exp(-dt / 0.12));
    } else {
      markerLost += dt;
      if (markerLost > 0.25) fieldLock *= Math.exp(-dt / 0.45);
    }
  }

  if (field.ok) maybeShowOttoPrompt();
  updateRemote(dt);
  updateExamine(dt);

  if (!shareConnected || anyFieldStarted()) {
    // Full-simulation speed boost. Substepping keeps movement and collisions
    // stable when the day clock is running at 5×.
    const activeTimeScale = shareConnected && typeof shared.timeScale === 'number'
      ? shared.timeScale
      : timeScale;
    const simDt = dt * activeTimeScale;
    const steps = constrain(Math.ceil(simDt / 0.05), 1, 40);
    const stepDt = simDt / steps;
    for (let i = 0; i < steps; i++) {
      if (fieldEntered) updateBehaviour(stepDt, false);
      updateFood(stepDt);
    }
    if (fieldEntered) syncMe();
  }

  if (cameraOff) drawNoCamGround();
  drawFood();
  drawFieldBoundary();
  drawQueuedPlacementGhost();
  if (showField) drawFieldDebug();
  drawColonyRings();
  drawRemoteOttos();
  drawLocalOttos();
  drawBurnIndicators();
  drawHpNumbers();
  drawExamineClone();
  drawStatsCard();
  drawHud();
  drawNoCamControls();
  if (panel.open) drawPanel();

  if (
    playActive &&
    !mainMenuOpen &&
    !spectateMode &&
    !ottoPromptOpen &&
    !ottoPromptArmed &&
    colonySpawned &&
    ottos.length === 0 &&
    !allocationActive &&
    !placementActive &&
    !placementQueued &&
    !storageOpen
  ) {
    if (storedOttos.length && !storageDismissed) {
      storageOpen = true;
      storageDismissed = false;
      colonyLost = false;
    } else if (!storedOttos.length) {
      colonyLost = true;
    }
  }
  drawLobbyOverlays();
  drawPlacementPrompt();
  drawDayIntro();
  drawDayLog();
  if (shareConnected) drawPauseOverlay();
  drawFullscreenButton();
  drawOttoPrompt();
  drawMainMenu();
  drawFieldPicker();
  drawDevPinOverlay();
  drawNameEditor();
  drawDeleteConfirm();
}

// ---------------------------------------------------------------- detection

// js-aruco2 markers are square and carry their own orientation. The marker at
// the centre of the play area fixes the field's origin, scale and rotation.
const ARUCO_MARKER_MIN_ID = 0;
const ARUCO_MARKER_MAX_ID = 9;

function applyHomography(m, u, v) {
  const den = m[6] * u + m[7] * v + m[8];
  if (Math.abs(den) < 1e-6) return null;
  return {
    x: (m[0] * u + m[1] * v + m[2]) / den,
    y: (m[3] * u + m[4] * v + m[5]) / den,
  };
}

function scanForMarker() {
  if (!arucoDetector) {
    marker.found = false;
    return;
  }
  const video = cam.video || cam.videoElement;
  if (!video) {
    marker.found = false;
    return;
  }

  scan.image(video, 0, 0, SCAN_W, SCAN_H);
  const imageData = scan.drawingContext.getImageData(0, 0, SCAN_W, SCAN_H);

  let markers = [];
  try {
    markers = arucoDetector.detect(imageData) || [];
  } catch (e) {
    marker.found = false;
    return;
  }

  // Accept only the centre-marker IDs printed for this set. If more than one is
  // visible, use the largest/closest detection.
  let best = null;
  let bestArea = 0;
  for (const detected of markers) {
    if (
      detected.id < ARUCO_MARKER_MIN_ID ||
      detected.id > ARUCO_MARKER_MAX_ID ||
      !detected.corners ||
      detected.corners.length !== 4
    ) {
      continue;
    }
    const area = quadArea(detected.corners);
    if (area > bestArea) {
      bestArea = area;
      best = detected;
    }
  }

  if (!best) {
    marker.found = false;
    return;
  }

  // Convert the detected corners into the camera's on-screen rectangle.
  const dims = cam.getDimensions();
  const screenCorners = best.corners.map((p) => ({
    x: dims.x + ((p.x + 0.5) / SCAN_W) * dims.width,
    y: dims.y + ((p.y + 0.5) / SCAN_H) * dims.height,
  }));

  const markerMatrix = quadHomography(screenCorners);
  if (!markerMatrix) {
    marker.found = false;
    return;
  }

  // The marker's own corner order is top-left, top-right, bottom-right,
  // bottom-left. The play field is a larger square centred on it.
  const fieldCorners = [];
  const span = Math.max(1, ARUCO_FIELD_SPAN);
  const lo = 0.5 - span / 2;
  const hi = 0.5 + span / 2;
  for (const [u, v] of [
    [lo, lo],
    [hi, lo],
    [hi, hi],
    [lo, hi],
  ]) {
    const p = applyHomography(markerMatrix, u, v);
    if (!p || !isFinite(p.x) || !isFinite(p.y)) {
      marker.found = false;
      return;
    }
    fieldCorners.push(p);
  }

  marker.id = best.id;
  if (activeFieldId !== best.id) {
    activeFieldId = best.id;
    manualFieldId = best.id;
    field.ok = false;
    field.corners = null;
    saveViewPreferences();
    syncActiveFieldView();
    dayLogDrag = null;
    dayIntroVisible = null;
    maybeShowOttoPrompt();
  }
  marker.corners = fieldCorners;
  marker.detectedCorners = screenCorners;
  marker.center = {
    x: fieldCorners.reduce((sum, p) => sum + p.x, 0) / 4,
    y: fieldCorners.reduce((sum, p) => sum + p.y, 0) / 4,
  };
  const sideLengths = [];
  for (let i = 0; i < 4; i++) {
    const a = fieldCorners[i];
    const b = fieldCorners[(i + 1) % 4];
    sideLengths.push(Math.hypot(a.x - b.x, a.y - b.y));
  }
  marker.size =
    sideLengths.reduce((sum, side) => sum + side, 0) / sideLengths.length;
  marker.lastSeenAt = millis();
  marker.found = true;
}

function quadArea(points) {
  let twice = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    twice += a.x * b.y - b.x * a.y;
  }
  return Math.abs(twice) * 0.5;
}

// -------------------------------------------------------------------- field

// Closed-form homography from the unit square to a screen quadrilateral.
// Corner order is (0,0), (1,0), (1,1), (0,1).
function quadHomography(corners) {
  const p0 = corners[0];
  const p1 = corners[1];
  const p2 = corners[2];
  const p3 = corners[3];

  const dx1 = p1.x - p2.x;
  const dx2 = p3.x - p2.x;
  const dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y;
  const dy2 = p3.y - p2.y;
  const dy3 = p0.y - p1.y + p2.y - p3.y;

  let a, b, c, d, e, f, g, h;

  if (Math.abs(dx3) < 1e-6 && Math.abs(dy3) < 1e-6) {
    a = p1.x - p0.x;
    b = p2.x - p1.x;
    c = p0.x;
    d = p1.y - p0.y;
    e = p2.y - p1.y;
    f = p0.y;
    g = 0;
    h = 0;
  } else {
    const den = dx1 * dy2 - dx2 * dy1;
    if (Math.abs(den) < 1e-6) return null;
    g = (dx3 * dy2 - dx2 * dy3) / den;
    h = (dx1 * dy3 - dx3 * dy1) / den;
    a = p1.x - p0.x + g * p1.x;
    b = p3.x - p0.x + h * p3.x;
    c = p0.x;
    d = p1.y - p0.y + g * p1.y;
    e = p3.y - p0.y + h * p3.y;
    f = p0.y;
  }

  return [a, b, c, d, e, f, g, h, 1];
}

function invert3x3(m) {
  const a = m[0], b = m[1], c = m[2];
  const d = m[3], e = m[4], f = m[5];
  const g = m[6], h = m[7], i = m[8];

  const A = e * i - f * h;
  const B = f * g - d * i;
  const C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-9) return null;

  const invDet = 1 / det;
  return [
    A * invDet,
    (c * h - b * i) * invDet,
    (b * f - c * e) * invDet,
    B * invDet,
    (a * i - c * g) * invDet,
    (c * d - a * f) * invDet,
    C * invDet,
    (b * g - a * h) * invDet,
    (a * e - b * d) * invDet,
  ];
}

function updateFieldTransform() {
  if (!field.corners || field.corners.length !== 4) {
    field.ok = false;
    return;
  }
  const matrix = quadHomography(field.corners);
  const inverse = matrix ? invert3x3(matrix) : null;
  if (!matrix || !inverse) {
    field.ok = false;
    return;
  }
  field.M = matrix;
  field.invM = inverse;
  field.ok = true;
}

function updateField(dt) {
  if (!marker.found || !marker.corners || marker.corners.length !== 4) {
    return;
  }

  if (!field.ok) {
    // First lock: snap straight to the marker field instead of sliding in.
    field.corners = marker.corners.map((p) => ({ x: p.x, y: p.y }));
  } else {
    const k = 1 - Math.exp(-dt / 0.1);
    for (let i = 0; i < 4; i++) {
      field.corners[i].x = lerp(field.corners[i].x, marker.corners[i].x, k);
      field.corners[i].y = lerp(field.corners[i].y, marker.corners[i].y, k);
    }
  }
  updateFieldTransform();
}

function fieldToScreen(fx, fy) {
  if (!field.ok || !field.M) {
    return { x: width / 2, y: height / 2 };
  }
  const u = (fx + FIELD_HALF) / FIELD_UNITS_ACROSS;
  const v = (fy + FIELD_HALF) / FIELD_UNITS_ACROSS;
  const m = field.M;
  const den = m[6] * u + m[7] * v + 1;
  if (Math.abs(den) < 1e-6) return { x: width / 2, y: height / 2 };
  return {
    x: (m[0] * u + m[1] * v + m[2]) / den,
    y: (m[3] * u + m[4] * v + m[5]) / den,
  };
}

function screenToField(sx, sy) {
  if (!field.ok || !field.invM) return null;
  const m = field.invM;
  const den = m[6] * sx + m[7] * sy + m[8];
  if (Math.abs(den) < 1e-6) return null;
  const u = (m[0] * sx + m[1] * sy + m[2]) / den;
  const v = (m[3] * sx + m[4] * sy + m[5]) / den;
  return {
    x: u * FIELD_UNITS_ACROSS - FIELD_HALF,
    y: v * FIELD_UNITS_ACROSS - FIELD_HALF,
  };
}

// Local screen size of one field unit at this point, including perspective.
function fieldScreenScale(fx, fy) {
  const p = fieldToScreen(fx, fy);
  const px = fieldToScreen(fx + 1, fy);
  const py = fieldToScreen(fx, fy + 1);
  const sx = Math.hypot(px.x - p.x, px.y - p.y);
  const sy = Math.hypot(py.x - p.x, py.y - p.y);
  return {
    x: Math.max(0.001, sx),
    y: Math.max(0.001, sy),
    avg: Math.max(0.001, Math.sqrt(sx * sy)),
  };
}

function fieldGroundBasis(fx, fy) {
  const p = fieldToScreen(fx, fy);
  const px = fieldToScreen(fx + 1, fy);
  const py = fieldToScreen(fx, fy + 1);
  return {
    x: p.x,
    y: p.y,
    ax: { x: px.x - p.x, y: px.y - p.y },
    ay: { x: py.x - p.x, y: py.y - p.y },
  };
}

function clampToField(x, y, margin = 0) {
  const half = Math.max(0.1, FIELD_HALF - margin);
  return { x: constrain(x, -half, half), y: constrain(y, -half, half) };
}

function clampOttoToField(o) {
  const margin = Math.max(0.8, 1.5 * (o.stats.size || 1));
  const p = clampToField(o.pos.x, o.pos.y, margin);
  o.pos.x = p.x;
  o.pos.y = p.y;
}

function setArucoFieldSpanFromSlider(sx) {
  if (!fieldSliderHit) return;
  const t = constrain(
    (sx - fieldSliderHit.trackX) / fieldSliderHit.trackW,
    0,
    1
  );
  const span = Math.round(
    ARUCO_FIELD_SPAN_MIN +
      t * (ARUCO_FIELD_SPAN_MAX - ARUCO_FIELD_SPAN_MIN)
  );
  setArucoFieldSpan(span, { broadcast: true });
}

function fieldHalf() {
  return FIELD_HALF;
}

function setArucoFieldSpan(value, opts = {}) {
  const next = Math.round(
    constrain(value, ARUCO_FIELD_SPAN_MIN, ARUCO_FIELD_SPAN_MAX)
  );
  ARUCO_FIELD_SPAN = next;
  if (opts.broadcast && shareConnected) {
    shared.arucoFieldSpan = next;
  }
}

function enterField() {
  fieldEntered = true;
  fieldLock = 0;
  const first = ottos.find(
    (o) => (o.fieldId | 0) === activeFieldId
  );
  if (first) {
    first.pos.x = 0;
    first.pos.y = 0;
    first.mode = 'wander';
    first.target = null;
    first.wander = null;
    first.think = 0;
    first.fightCd = 0;
    first.hurtUntil = 0;
  }
}

// ---------------------------------------------------------------- behaviour

function updateBehaviour(dt, sync = true) {
  simClock += dt;

  for (const o of ottos) {
    const fst = ensureFieldState(o.fieldId);
    const fieldRunning =
      fst.started &&
      !(fst.pause && fst.pause.active && fst.pause.day === fst.day) &&
      !fieldIntroActive(o.fieldId);
    if (!fieldRunning) continue;

    if (o.dead) {
      o.death += dt;
      o.pop *= Math.exp(-dt / 0.18);
      continue;
    }

    o.fightCd = Math.max(0, o.fightCd - dt);
    o.spawn = Math.min(1, o.spawn + dt / 0.5);
    o.pop *= Math.exp(-dt / 0.18);

    updateBurns(o, dt);
    if (o.dead) continue;
    updateRegen(o, dt);

    const store = currentFoodFor(o.fieldId);
    if (store) eatNearby(o, store);

    o.think -= dt;
    if (o.think <= 0) {
      o.think = 0.25;
      chooseIntent(o);
    }

    moveOtto(o, dt);

    // Keep the Otto inside the field.
    clampOttoToField(o);
    receiveIncomingAttack(o);
  }

  // Keep only this phone's own Ottos from overlapping. Remote colonies are a
  // different team, so they are intentionally left alone. The per-frame radius
  // is smaller than the post-reproduction one so two Ottos can share food.
  separateOttos(1, OTTO_COLLISION_SPACING);

  // Remove Ottos once their death fade has played out.
  for (let i = ottos.length - 1; i >= 0; i--) {
    const o = ottos[i];
    if (o.dead && o.death >= DEATH_LINGER) ottos.splice(i, 1);
  }

  if (sync) syncMe();
}

// Colony-only end-of-day work. In a shared room every phone runs this once
// when the shared day advances; the day counter itself is shared.
function clearFieldStatusEffects(fieldId) {
  for (const o of ottos) {
    if ((o.fieldId | 0) === (fieldId | 0)) o.burns = {};
  }
  for (const r of remote.values()) {
    if ((r.fieldId | 0) !== (fieldId | 0)) continue;
    r.burning = false;
    r.burnStacks = 0;
    r.burnFraction = 0;
  }
}

function processColonyDayEndForField(fieldId, endedDay) {
  const fieldKey = fieldId | 0;
  clearFieldStatusEffects(fieldKey);
  const parents = [];
  const colonyWasPresent = ottos.some(
    (o) => (o.fieldId | 0) === fieldKey
  );

  // Any local Otto in this field that did not eat its daily requirement
  // starves and is removed.
  for (let i = ottos.length - 1; i >= 0; i--) {
    const o = ottos[i];
    if ((o.fieldId | 0) !== fieldKey) continue;
    if (o.dead) continue;
    const need = energyRequirementFor(o.stats.size);
    if (o.energy < need) {
      o.hp = 0;
      o.dead = true;
      ottos.splice(i, 1);
      logDayEvent(
        fieldKey,
        `${dayLogOttoName(o)} starved`,
        'bad',
        'starved'
      );
      continue;
    }
    if (o.energy >= need * ENERGY_STORE_MULT) parents.push(o);
  }

  const before = ottos.filter((o) => (o.fieldId | 0) === fieldKey).length;
  for (const parent of parents) reproduce(parent);
  const after = ottos.filter((o) => (o.fieldId | 0) === fieldKey).length;

  // One survival bonus per player per field-day, credited by that player's own
  // phone. A colony that starved out during the day earns nothing.
  if (after > 0) awardSurvivalScore(fieldKey, endedDay);

  if (after > before) {
    fieldBirthRevealUntil[fieldKey] = Date.now() + BIRTH_REVEAL_MS;
    separateOttos();
    for (const o of ottos) {
      if ((o.fieldId | 0) !== fieldKey) continue;
      o.think = 0;
      o.target = null;
      o.wander = null;
    }
  }

  // Close the book on the ended day after births have been logged, so the
  // birth notifications appear at the end of the day they were made.
  buildFieldLogSnapshot(fieldKey, endedDay, colonyWasPresent);

  for (const o of ottos) {
    if ((o.fieldId | 0) === fieldKey) o.energy = 0;
  }
  let storedChanged = false;
  for (const o of storedOttos) {
    if ((o.fieldId | 0) !== fieldKey) continue;
    o.energy = 0;
    storedChanged = true;
  }
  if (storedChanged) saveStoredOttos();

  syncMe();
}

function processColonyDayEnd(endedDay = dayNumber) {
  processColonyDayEndForField(activeFieldId, endedDay);
}

// Solo day end: colony work plus the local field day/pause transition.
function endOfDay() {
  const st = activeFieldState();
  const prev = st.day | 0;
  processColonyDayEndForField(activeFieldId, prev);
  st.day = prev + 1;
  st.dayElapsed = 0;
  st.pause = { active: true, day: st.day, votes: {} };
  st.dayIntro = {
    token: `field-${activeFieldId}-day-${st.day}`,
    from: prev,
    to: st.day,
    at: Date.now(),
    duration: DAY_INTRO_MS,
    startsGame: false,
  };
  clearFieldFood(activeFieldId);
  processedFieldDay[String(activeFieldId)] = st.day;
  syncActiveFieldView();
  localFood = {};
  paused = true;
  pauseDay = dayNumber;
  localReady = false;
  if (autoSkipDay) paused = false;
}

// The child inherits a mutated genome but starts the new day with no food.
function reproduce(parent) {
  if (ottos.length >= MAX_OTTOS) return;
  const need = energyRequirementFor(parent.stats.size);
  if (parent.energy < need * ENERGY_STORE_MULT) return;

  const stats = mutateStats(parent.stats);
  const childMaxHp = mutateMaxHp(parent.maxHp || MAX_HP);
  const a = Math.random() * Math.PI * 2;
  const d = 1.1 + Math.random() * 0.7;
  const child = createOtto(
    stats,
    parent.pos.x + Math.cos(a) * d,
    parent.pos.y + Math.sin(a) * d,
    childMaxHp
  );
  child.name = randomOttoName(child.id);
  child.founder = false;
  child.fieldId = parent.fieldId | 0;
  child.spawn = 0;
  child.facing = parent.facing;
  child.pop = 1;
  child.mutations = rollMutations(parent);
  parent.pop = 1;
  ottos.push(child);

  logDayEvent(
    child.fieldId | 0,
    `${dayLogOttoName(child)} born`,
    'good',
    'born'
  );
  for (const key of child.mutations) {
    const def = MUTATION_BY_KEY[key];
    if (!def) continue;
    logDayEvent(
      child.fieldId | 0,
      `${dayLogOttoName(child)} mutated: ${def.label}`,
      'mut',
      'mutations'
    );
  }
}

// Sprites are nearly three field units wide, so a newborn at the parent's
// feet would be hidden behind it. Push overlapping pairs apart after births.
function separateOttos(rounds = 6, spacing = OTTO_SPACING) {
  for (let r = 0; r < rounds; r++) {
    let moved = false;

    for (let i = 0; i < ottos.length; i++) {
      for (let j = i + 1; j < ottos.length; j++) {
        const a = ottos[i];
        const b = ottos[j];
        if ((a.fieldId | 0) !== (b.fieldId | 0)) continue;
        const dx = b.pos.x - a.pos.x;
        const dy = b.pos.y - a.pos.y;
        const min = spacing * (a.stats.size + b.stats.size);
        const d = Math.hypot(dx, dy);
        if (d >= min) continue;

        let nx;
        let ny;
        if (d < 0.001) {
          const angle = Math.random() * Math.PI * 2;
          nx = Math.cos(angle);
          ny = Math.sin(angle);
        } else {
          nx = dx / d;
          ny = dy / d;
        }

        const push = (min - d) / 2 + 0.02;
        a.pos.x -= nx * push;
        a.pos.y -= ny * push;
        b.pos.x += nx * push;
        b.pos.y += ny * push;
        moved = true;
      }
    }

    for (const o of ottos) clampOttoToField(o);

    if (!moved) break;
  }
}

function corneredInField(o) {
  const margin = Math.max(2.2, FIELD_HALF * 0.14);
  return (
    Math.abs(o.pos.x) > FIELD_HALF - margin ||
    Math.abs(o.pos.y) > FIELD_HALF - margin
  );
}

function shouldStopFleeingAndFight(o, threat, distance) {
  if (!threat) return false;
  const maxHp = o.maxHp || MAX_HP;
  if (o.hp <= maxHp * HEAL_SEEK_FRACTION) return false;
  const reach =
    fightStandoff(o.stats.size, threat.size) + ATTACK_REACH_SLOP;
  if (distance <= reach) return true;
  return corneredInField(o) && distance <= o.stats.sight * 0.8;
}

function startRetaliation(o, threat, distance) {
  o.mode = 'hunt';
  o.fleeThreat = null;
  o.fleeUntil = 0;
  o.chaseIgnoreId = null;
  o.chaseIgnoreUntil = 0;
  o.chaseStartDist = distance;
  o.chaseElapsed = 0;
  o.chaseLastTargetHp = threat.hp;
  o.chaseNoDamageSince = null;
  o.chaseLastHitToken = null;
  o.target = { x: threat.x, y: threat.y, foe: threat };
}

function chooseIntent(o) {
  const st = o.stats;
  const need = energyRequirementFor(st.size);

  // Nearest other Otto inside the sight radius, plus the nearest one that is
  // specifically hunting this Otto.
  let enemy = null;
  let enemyD = Infinity;
  let threat = null;
  let threatD = Infinity;
  const myId = localCombatId(o);
  for (const r of remote.values()) {
    if (r.hp <= 0) continue;
    if ((r.fieldId | 0) !== (o.fieldId | 0)) continue;
    const d = Math.hypot(r.x - o.pos.x, r.y - o.pos.y);
    if (
      myId &&
      r.mode === 'hunt' &&
      r.targetId === myId &&
      d <= st.sight + r.size * 0.6 &&
      d < threatD
    ) {
      threat = r;
      threatD = d;
    }
    if (
      o.chaseIgnoreId === r.id &&
      simClock < o.chaseIgnoreUntil
    ) {
      continue;
    }
    if (d <= st.sight + r.size * 0.6 && d < enemyD) {
      enemy = r;
      enemyD = d;
    }
  }

  // Commit to fleeing for a minimum time, and keep going while the hunter is
  // still inside 1.5× sight. A target that stops hunting this Otto is not a
  // threat anymore, so the flee state clears immediately.
  if (o.mode === 'flee' && o.fleeThreat) {
    const threatAlive =
      remote.has(o.fleeThreat.id) &&
      o.fleeThreat.hp > 0 &&
      isHuntingMe(o.fleeThreat, o);

    if (threatAlive) {
      o.threatX = o.fleeThreat.x;
      o.threatY = o.fleeThreat.y;
      o.threatAt = simClock;

      const dThreat =
        o.threatX == null || o.threatY == null
          ? Infinity
          : Math.hypot(o.threatX - o.pos.x, o.threatY - o.pos.y);
      const stillClose = dThreat < st.sight * FLEE_SAFE_MULT;

      if (
        (simClock < o.fleeUntil || stillClose) &&
        shouldStopFleeingAndFight(o, o.fleeThreat, dThreat)
      ) {
        startRetaliation(o, o.fleeThreat, dThreat);
        return;
      }

      if (simClock < o.fleeUntil || stillClose) {
        o.mode = 'flee';
        o.target = {
          x: o.threatX == null ? o.pos.x : o.threatX,
          y: o.threatY == null ? o.pos.y : o.threatY,
          foe: o.fleeThreat,
        };
        return;
      }
    }

    o.fleeThreat = null;
    o.fleeUntil = 0;
    o.threatX = null;
    o.threatY = null;
    o.threatAt = 0;
  }

  // Food: prefer pieces away from the last known threat position.
  let food = null;
  let foodD = Infinity;
  let safeFood = null;
  let safeFoodD = Infinity;
  const threatRecent = o.threatX != null && simClock < o.threatAt + 6;
  const store = currentFoodFor(o.fieldId);
  if (store) {
    for (const id in store) {
      const f = store[id];
      if (!f || typeof f.x !== 'number') continue;
      const d = Math.hypot(f.x - o.pos.x, f.y - o.pos.y);
      if (d > st.sight) continue;

      if (d < foodD) {
        food = f;
        foodD = d;
      }
      if (threatRecent) {
        const td = Math.hypot(f.x - o.threatX, f.y - o.threatY);
        if (td > st.sight * 0.9 && d < safeFoodD) {
          safeFood = f;
          safeFoodD = d;
        }
      }
    }
  }
  if (threatRecent && safeFood) {
    food = safeFood;
    foodD = safeFoodD;
  }

  // Aggression against the hunter's Size decides fight or flight.
  const scared = threat && st.aggression < threat.size * 10;
  const hungry = o.energy < need;
  const needsHeal =
    o.hp <= (o.maxHp || MAX_HP) * HEAL_SEEK_FRACTION;
  const wantsSurplus = o.energy < need * ENERGY_STORE_MULT;

  if (scared) {
    if (shouldStopFleeingAndFight(o, threat, threatD)) {
      startRetaliation(o, threat, threatD);
      return;
    }
    o.mode = 'flee';
    o.fleeThreat = threat;
    o.fleeUntil = simClock + FLEE_MIN_TIME;
    o.threatX = threat.x;
    o.threatY = threat.y;
    o.threatAt = simClock;
    o.target = { x: threat.x, y: threat.y, foe: threat };
    return;
  }

  if (food && (hungry || needsHeal)) {
    o.mode = 'eat';
    o.target = { x: food.x, y: food.y };
    return;
  }

  if (enemy) {
    if (!o.target || !o.target.foe || o.target.foe.id !== enemy.id) {
      o.chaseStartDist = Math.hypot(enemy.x - o.pos.x, enemy.y - o.pos.y);
      o.chaseElapsed = 0;
      o.chaseLastTargetHp = enemy.hp;
      o.chaseNoDamageSince = null;
      o.chaseLastHitToken = null;
    }
    o.mode = 'hunt';
    o.target = { x: enemy.x, y: enemy.y, foe: enemy };
    return;
  }

  // Fed for the day but not yet ready to reproduce: keep grazing if it can.
  if (food && wantsSurplus) {
    o.mode = 'eat';
    o.target = { x: food.x, y: food.y };
    return;
  }

  o.mode = 'wander';
  if (
    !o.wander ||
    Math.hypot(o.wander.x - o.pos.x, o.wander.y - o.pos.y) < 1.5
  ) {
    if (threatRecent) {
      const away = Math.atan2(o.pos.y - o.threatY, o.pos.x - o.threatX);
      const a = away + (Math.random() * 2 - 1) * Math.PI * 0.45;
      const r = 2 + Math.random() * Math.min(6, fieldHalf() * 0.5);
      o.wander = {
        x: o.pos.x + Math.cos(a) * r,
        y: o.pos.y + Math.sin(a) * r,
      };
    } else {
      const a = Math.random() * Math.PI * 2;
      const r = 1 + Math.random() * Math.min(8, fieldHalf() * 0.6);
      o.wander = { x: Math.cos(a) * r, y: Math.sin(a) * r };
    }
  }
  o.target = o.wander;
}

// Bend the desired direction around friendly Ottos. The separation pass is
// still kept as a last-resort overlap fix.
function applyFriendlySteering(o, ux, uy) {
  let rx = 0;
  let ry = 0;

  for (const b of ottos) {
    if (b === o || b.dead) continue;

    const dx = o.pos.x - b.pos.x;
    const dy = o.pos.y - b.pos.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.001) continue;

    const personal =
      FRIEND_SPACE * (ottoHalfWidth(o.stats.size) + ottoHalfWidth(b.stats.size));

    // Soft repulsion inside the personal space.
    if (d < personal) {
      const w = (personal - d) / personal;
      rx += (dx / d) * w;
      ry += (dy / d) * w;
    }

    // If the friend is directly ahead, add a sideways component to walk around.
    const relX = b.pos.x - o.pos.x;
    const relY = b.pos.y - o.pos.y;
    const along = relX * ux + relY * uy;
    const leftX = -uy;
    const leftY = ux;
    const perp = relX * leftX + relY * leftY;
    const sep = Math.hypot(relX, relY);
    const front = personal * 1.8;
    if (along > 0 && sep < front && Math.abs(perp) < personal * 0.9) {
      let side = perp > 0 ? -1 : 1;
      if (Math.abs(perp) < 0.001) side = o.id % 2 ? -1 : 1;
      const w =
        (1 - Math.abs(perp) / (personal * 0.9)) * (1 - sep / front);
      rx += leftX * side * w * 1.1;
      ry += leftY * side * w * 1.1;
    }
  }

  let sx = ux + rx * FRIEND_STEER;
  let sy = uy + ry * FRIEND_STEER;
  const len = Math.hypot(sx, sy);
  if (len > 0.001) {
    sx /= len;
    sy /= len;
  }
  return { x: sx, y: sy };
}

function giveUpChase(o, foe) {
  o.chaseIgnoreId = foe.id;
  o.chaseIgnoreUntil = simClock + 5;
  o.mode = 'wander';
  o.target = null;
  o.wander = null;
  o.think = 0;
  o.chaseElapsed = 0;
  o.chaseLastTargetHp = null;
  o.chaseNoDamageSince = null;
  o.chaseLastHitToken = null;
}

function updateChase(o, dt) {
  const foe = o.target && o.target.foe;
  if (!foe || !remote.has(foe.id) || foe.hp <= 0) return;

  const d = Math.hypot(foe.x - o.pos.x, foe.y - o.pos.y);
  const inReach =
    d <= fightStandoff(o.stats.size, foe.size) + ATTACK_REACH_SLOP;

  // Reset the no-damage timer only when this Otto is the last hitter. Damage
  // from another colony does not count as a successful hit for this chase.
  const myCombatId = localCombatId(o);
  const hitToken =
    myCombatId && foe.lastHitId === myCombatId
      ? `${foe.lastHitId}|${numberOr(foe.lastHitAt, 0)}`
      : null;
  if (hitToken && hitToken !== o.chaseLastHitToken) {
    o.chaseLastHitToken = hitToken;
    o.chaseNoDamageSince = inReach ? simClock : null;
  }

  if (inReach) {
    if (o.chaseNoDamageSince == null) {
      o.chaseNoDamageSince = simClock;
    } else if (
      simClock - o.chaseNoDamageSince >=
      CHASE_NO_DAMAGE_TIMEOUT
    ) {
      giveUpChase(o, foe);
      return;
    }
  } else {
    o.chaseNoDamageSince = null;
  }

  o.chaseElapsed += dt;
  if (o.chaseElapsed < 1.0) return;

  const foeSpeed = numberOr(foe.speed, BASE_SPEED);
  const faster = foeSpeed > o.stats.speed * 1.05;
  const grown = d - o.chaseStartDist;

  // A faster target that keeps pulling away is not worth chasing. A target
  // that has gained a lot of ground is abandoned even if it is slower.
  if ((faster && grown > 0.25) || grown > 0.8) {
    giveUpChase(o, foe);
  }
}

// Pick an escape direction that still has room inside the field. If the
// direct route away from the threat points into a wall or corner, rotate it
// along the wall instead of pressing the Otto into the boundary.
function chooseFleeDirection(o, awayX, awayY) {
  const awayLen = Math.hypot(awayX, awayY);
  if (awayLen < 0.001) {
    const d = Math.hypot(o.pos.x, o.pos.y);
    if (d > 0.001) return { x: -o.pos.x / d, y: -o.pos.y / d };
    return { x: 0, y: 0 };
  }
  awayX /= awayLen;
  awayY /= awayLen;

  // If the direct escape route still has room, use it.
  const lookAhead = 4.0;
  const inner = FIELD_HALF - 0.8;
  const px = o.pos.x + awayX * lookAhead;
  const py = o.pos.y + awayY * lookAhead;
  if (Math.abs(px) <= inner && Math.abs(py) <= inner) {
    return { x: awayX, y: awayY };
  }

  // The direct route hits a wall or corner. Rotate onto the tangent and let
  // the field clamp slide the Otto along the boundary. Keeping the turn
  // direction fixed per Otto prevents left/right oscillation in corners.
  const turn = o.id % 2 ? 1 : -1;
  return {
    x: turn * awayY,
    y: -turn * awayX,
  };
}

function moveOtto(o, dt) {
  const st = o.stats;
  const t = o.target;
  o.moving = false;
  if (!t) return;

  let tx = t.x;
  let ty = t.y;
  let speed = st.speed;

  if (o.mode === 'flee') {
    const dx = o.pos.x - t.x;
    const dy = o.pos.y - t.y;
    const dir = chooseFleeDirection(o, dx, dy);
    tx = o.pos.x + dir.x * FLEE_RANGE;
    ty = o.pos.y + dir.y * FLEE_RANGE;
    speed *= 1.2;
  } else if (o.mode === 'wander') {
    speed *= 0.45;
  }

  const dx = tx - o.pos.x;
  const dy = ty - o.pos.y;
  const d = Math.hypot(dx, dy);
  if (d > 0.06) {
    const ux = dx / d;
    const uy = dy / d;
    const steer = applyFriendlySteering(o, ux, uy);
    const step = Math.min(d, speed * dt);
    o.pos.x += steer.x * step;
    o.pos.y += steer.y * step;
    o.facing = steer.x >= 0 ? 1 : -1;
    o.moving = true;
  }

  if (o.mode === 'hunt') {
    fightIfTouching(o);
    keepBesideFoe(o);
    updateChase(o, dt);
  }
}

function ottoHalfWidth(size) {
  return 0.5 * OTTO_UNITS_TALL * size * (OTTO_CROP.w / OTTO_CROP.h);
}

function fightStandoff(aSize, bSize) {
  const bodyReach = FIGHT_STANDOFF * (ottoHalfWidth(aSize) + ottoHalfWidth(bSize));
  const pickupReach = eatRadiusFor(aSize) + eatRadiusFor(bSize);
  return Math.max(1.4, bodyReach, pickupReach);
}

// While hunting, hold the local Otto at the standoff edge so it fights beside
// the foe rather than sliding inside it. Only this phone moves its own Otto;
// the other phone applies the same rule to its own.
function keepBesideFoe(o) {
  const foe = o.target && o.target.foe;
  if (!foe || !remote.has(foe.id) || foe.hp <= 0) return;

  const standoff = fightStandoff(o.stats.size, foe.size);
  let dx = o.pos.x - foe.x;
  let dy = o.pos.y - foe.y;
  let d = Math.hypot(dx, dy);
  if (d >= standoff) return;

  if (d < 0.001) {
    const a = Math.random() * Math.PI * 2;
    dx = Math.cos(a);
    dy = Math.sin(a);
    d = 1;
  }

  const push = (standoff - d) * 0.35;
  o.pos.x += (dx / d) * push;
  o.pos.y += (dy / d) * push;
}

function markOttoDead(o) {
  const wasDead = o.dead;
  o.hp = 0;
  o.dead = true;
  o.death = 0;
  o.mode = 'dead';
  o.moving = false;
  o.target = null;
  if (!wasDead) awardKillScore(o);
}

// Real remote Ottos are authoritative for their own HP. Each phone applies
// incoming damage to its own Ottos from a nearby attacker that is hunting
// them. A fleeing target cannot retaliate until it turns to fight. The
// victim's hurtUntil is a real-time encounter cooldown shared by all attackers,
// so a 5x day cannot turn it into per-frame damage.
function applyBurn(o, sourceId, attackDamage) {
  const def = MUTATION_BY_KEY.fire && MUTATION_BY_KEY.fire.burnOnHit;
  if (!def || !o || o.dead) return false;
  if (!o.burns) o.burns = {};
  const source = remote.get(sourceId);
  const fresh = !o.burns[sourceId];
  const burn = o.burns[sourceId] || { ticks: 0, timer: 0, damage: 0 };
  burn.ticks = def.ticks;
  burn.timer = def.interval;
  burn.interval = def.interval;
  burn.damage = attackDamage * def.fraction;
  burn.client =
    (source && source.client) ||
    String(sourceId || '').split('#')[0] ||
    null;
  burn.name = (source && source.name) || '';
  burn.combatId = sourceId || null;
  o.burns[sourceId] = burn;
  o.pop = 1;
  return fresh;
}

function updateBurns(o, dt) {
  if (!o.burns || o.dead) return;
  for (const sourceId of Object.keys(o.burns)) {
    const burn = o.burns[sourceId];
    burn.timer -= dt;
    while (burn.timer <= 0 && burn.ticks > 0 && !o.dead) {
      const before = o.hp;
      o.hp = Math.max(0, o.hp - burn.damage);
      noteHpNumberLocal(o, before - o.hp, 'damage');
      if (burn.client) {
        o.lastHitBy = {
          client: burn.client,
          name: burn.name || '',
          id: burn.combatId || null,
        };
        o.lastHitAt = Date.now();
      }
      burn.ticks -= 1;
      burn.timer += burn.interval || 1;
      o.pop = 1;
      if (o.hp <= 0) {
        markOttoDead(o);
        logDayEvent(
          o.fieldId | 0,
          `${dayLogOttoName(o)} burned out`,
          'bad',
          'lost'
        );
      }
    }
    if (burn.ticks <= 0 || o.dead) delete o.burns[sourceId];
  }
  if (o.dead) o.burns = {};
}

function burnPulse() {
  return 0.5 + 0.5 * Math.sin(millis() / 160);
}

function burnVisualPulse(stacks) {
  if (!stacks || stacks <= 0) return 0;
  return (
    burnPulse() *
    (1 + Math.min(0.5, Math.max(0, stacks - 1) * 0.12))
  );
}

function updateRegen(o, dt) {
  if (!hasMutation(o, 'regen') || o.dead) return;
  const maxHp = o.maxHp || MAX_HP;
  if (o.hp >= maxHp) {
    o.regenTimer = 0;
    return;
  }
  const def = MUTATION_BY_KEY.regen;
  const fraction = def && def.regenPerSecond ? def.regenPerSecond : 0.05;
  o.regenTimer = (o.regenTimer || 0) + dt;
  let guard = 0;
  while (o.regenTimer >= 1 && guard < 20) {
    o.regenTimer -= 1;
    guard += 1;
    if (o.hp >= maxHp) {
      o.regenTimer = 0;
      break;
    }
    const before = o.hp;
    o.hp = Math.min(maxHp, o.hp + maxHp * fraction);
    noteHpNumberLocal(o, o.hp - before, 'healing');
    o.regenProcAt = Date.now();
  }
}

function regenPulseFor(o) {
  if (!o || o.dead || !o.regenProcAt) return 0;
  const elapsed = Date.now() - o.regenProcAt;
  if (elapsed >= REGEN_FLASH_MS) return 0;
  return 1 - elapsed / REGEN_FLASH_MS;
}

function clearStatusEffects() {
  for (const o of ottos) o.burns = {};
  for (const r of remote.values()) {
    r.burning = false;
    r.burnStacks = 0;
    r.burnFraction = 0;
  }
}

function receiveIncomingAttack(o) {
  if (
    o.dead ||
    Date.now() < o.hurtUntil ||
    !shareConnected ||
    !window.shareClientId
  ) {
    return;
  }

  const myId = localCombatId(o);
  if (!myId) return;
  let attacker = null;
  let best = Infinity;
  const burnSources = [];

  for (const r of remote.values()) {
    if (r.dev || r.hp <= 0 || r.targetId !== myId) continue;
    if ((r.fieldId | 0) !== (o.fieldId | 0)) continue;
    // Only a hunting Otto deals contact damage. A fleeing target must turn and
    // fight back before it can hurt the chaser.
    if (r.mode !== 'hunt') continue;
    const reach = fightStandoff(o.stats.size, r.size) + ATTACK_REACH_SLOP;
    const ax = numberOr(r.tx, r.x);
    const ay = numberOr(r.ty, r.y);
    const d = Math.hypot(ax - o.pos.x, ay - o.pos.y);
    if (d <= reach) {
      burnSources.push(r);
      if (d < best) {
        best = d;
        attacker = r;
      }
    }
  }

  if (!attacker) return;

  o.hurtUntil = Date.now() + FIGHT_COOLDOWN * 1000;
  o.lastHitBy = {
    client: attacker.client || String(attacker.id || '').split('#')[0] || null,
    name: attacker.name || '',
    id: attacker.id || null,
  };
  o.lastHitAt = Date.now();
  const hitDamage = Math.max(1, attacker.attack);
  const hpBeforeHit = o.hp;
  o.hp = Math.max(0, o.hp - hitDamage);
  noteHpNumberLocal(o, hpBeforeHit - o.hp, 'damage');
  o.pop = 1;
  if (o.hp <= 0) {
    markOttoDead(o);
    logDayEvent(
      o.fieldId | 0,
      `${dayLogOttoName(o)} was killed by ${dayLogOttoName(attacker, false)}`,
      'bad',
      'lost'
    );
  } else {
    // The nearest attacker lands the direct hit, but every nearby Fire Otto
    // gets its own burn stack so multiple attackers actually stack.
    let freshBurn = false;
    for (const r of burnSources) {
      if (!hasMutation(r, 'fire')) continue;
      if (applyBurn(o, r.id, Math.max(1, r.attack))) freshBurn = true;
    }
    if (freshBurn) {
      logDayEvent(
        o.fieldId | 0,
        `${dayLogOttoName(o)} was set ablaze`,
        'warn',
        'burns'
      );
    }
  }
}

function fightIfTouching(o) {
  if (o.dead || o.fightCd > 0) return;
  const foe = o.target && o.target.foe;
  if (!foe || !remote.has(foe.id) || foe.hp <= 0) return;
  if ((foe.fieldId | 0) !== (o.fieldId | 0)) return;

  const standoff = fightStandoff(o.stats.size, foe.size);
  const d = Math.hypot(foe.x - o.pos.x, foe.y - o.pos.y);
  if (d > standoff + ATTACK_REACH_SLOP) return;

  o.fightCd = FIGHT_COOLDOWN;

  // Dev enemies have no phone to apply damage to them, nor an incoming-damage
  // simulation, so resolve both sides here.
  if (foe.dev) {
    o.lastHitBy = null;
    const oHpBefore = o.hp;
    const foeHpBefore = foe.hp;
    o.hp = Math.max(0, o.hp - Math.max(1, foe.attack));
    foe.hp = Math.max(0, foe.hp - Math.max(1, o.stats.attack));
    noteHpNumberLocal(o, oHpBefore - o.hp, 'damage');
    noteHpNumberRemote(foe, foeHpBefore - foe.hp, 'damage');
    if (foe.hp < foeHpBefore) {
      foe.lastHitId = localCombatId(o);
      foe.lastHitAt = Date.now();
    }
    if (foe.hp <= 0 && !foe.loggedDeath) {
      foe.loggedDeath = true;
      foe.deadTime = 0;
      logDayEvent(
        o.fieldId | 0,
        `${dayLogOttoName(o)} killed ${dayLogOttoName(foe, false)}`,
        'good',
        'killed'
      );
    }
    if (o.hp <= 0) {
      markOttoDead(o);
      logDayEvent(
        o.fieldId | 0,
        `${dayLogOttoName(o)} was killed by ${dayLogOttoName(foe, false)}`,
        'bad',
        'lost'
      );
    }
  }

  // Do not snap the attacker outward here. The old hard knockback read as a
  // repeated backward jitter during combat; keepBesideFoe already maintains
  // the standoff smoothly.
  o.pop = 1;
  o.wander = null;
  o.chaseStartDist = d;
  o.chaseElapsed = 0;
}

function healOtto(o, fraction = HEAL_FRACTION) {
  const maxHp = o.maxHp || MAX_HP;
  const before = o.hp;
  o.hp = Math.min(maxHp, o.hp + maxHp * fraction);
  noteHpNumberLocal(o, o.hp - before, 'healing');
}

function eatNearby(o, store) {
  const maxEnergy = energyRequirementFor(o.stats.size) * ENERGY_STORE_MULT;
  const maxHp = o.maxHp || MAX_HP;
  const energyFull = o.energy >= maxEnergy - 0.001;
  const lowHp = o.hp <= maxHp * HEAL_SEEK_FRACTION;

  // A full Otto only eats when it is low enough on HP for healing food to be
  // worth seeking. If it is eating for energy, the normal heal still applies.
  if (energyFull && !lowHp) return;

  const radius = eatRadiusFor(o.stats.size);
  for (const id in store) {
    const f = store[id];
    if (!f || typeof f.x !== 'number') continue;
    if (Math.hypot(f.x - o.pos.x, f.y - o.pos.y) > radius) continue;

    const needsEnergy = !energyFull;
    const needsHeal = lowHp;
    if (!needsEnergy && !needsHeal) return;

    if (needsEnergy) {
      o.energy = Math.min(
        maxEnergy,
        o.energy + (Number(f.amount) || FOOD_AMOUNT)
      );
    }
    if (o.hp < maxHp) healOtto(o);
    delete store[id];
    o.pop = 1;
    return;
  }
}

// --------------------------------------------------------------------- food

function ensureFieldFoodSchema() {
  if (!shared.food || typeof shared.food !== 'object') shared.food = {};
  if (!shared.foodSeeds || typeof shared.foodSeeds !== 'object') {
    shared.foodSeeds = {};
  }
  if (shared.foodVersion === 2) return;

  const keys = Object.keys(shared.food);
  const flat = keys.some(
    (key) => shared.food[key] && typeof shared.food[key].x === 'number'
  );
  if (flat) {
    const oldFood = shared.food;
    shared.food = { '0': oldFood };
    shared.foodSeeds = { '0': numberOr(shared.foodSeedDay, 0) };
  } else if (!keys.length) {
    shared.food = { '0': {} };
    shared.foodSeeds = { '0': numberOr(shared.foodSeedDay, 0) };
  }
  shared.foodVersion = 2;
}

function fieldIdsInPlay() {
  const ids = new Set();
  for (const o of ottos) {
    if (o && !o.dead) ids.add(o.fieldId | 0);
  }
  for (const r of remote.values()) {
    if (r && r.hp > 0) ids.add(r.fieldId | 0);
  }
  return ids;
}

function fieldColonyCount(fieldId) {
  const key = String(fieldId | 0);
  const clients = new Set();
  for (const o of ottos) {
    if (
      o &&
      !o.dead &&
      String(o.fieldId | 0) === key &&
      window.shareClientId
    ) {
      clients.add(window.shareClientId);
    }
  }
  for (const r of remote.values()) {
    if (r && r.hp > 0 && String(r.fieldId | 0) === key) {
      clients.add(r.client || r.id);
    }
  }
  if (
    window.shareClientId &&
    queuedPlacements.some((q) => String(q.fieldId | 0) === key)
  ) {
    clients.add(window.shareClientId);
  }
  if (Array.isArray(guests)) {
    for (const g of guests) {
      if (!g || !g.id || !g.queued) continue;
      if (numberOr(g.queued[key], 0) > 0) clients.add(g.id);
    }
  }
  return clients.size;
}

function currentFoodFor(fieldId) {
  const key = String(fieldId | 0);
  if (shareConnected) {
    if (!shared.food || typeof shared.food !== 'object') return null;
    const nested = shared.food[key];
    if (nested && typeof nested === 'object') return nested;
    // Migrate an old flat store on the fly.
    if (key === '0') {
      const keys = Object.keys(shared.food);
      if (
        keys.some(
          (k) => shared.food[k] && typeof shared.food[k].x === 'number'
        )
      ) {
        return shared.food;
      }
    }
    return null;
  }

  if (!localFood || typeof localFood !== 'object') return null;
  const store = localFood[key];
  if (store && typeof store === 'object') return store;
  if (
    key === '0' &&
    Object.values(localFood).some((f) => f && typeof f.x === 'number')
  ) {
    return localFood;
  }
  return null;
}

function currentFood() {
  return currentFoodFor(activeFieldId);
}

function currentFoodPerColony() {
  if (shareConnected && typeof shared.foodPerColony === 'number') {
    return Math.round(
      constrain(
        shared.foodPerColony,
        FOOD_PER_COLONY_MIN,
        FOOD_PER_COLONY_MAX
      )
    );
  }
  return FOOD_PER_COLONY;
}

function setFoodPerColony(value) {
  const next = Math.round(
    constrain(value, FOOD_PER_COLONY_MIN, FOOD_PER_COLONY_MAX)
  );
  FOOD_PER_COLONY = next;
  if (shareConnected) {
    shared.foodPerColony = next;
    // Reseed every field so the new amount is visible immediately.
    shared.foodSeeds = {};
  }
}

// Seed one field for the current day. Counts active colonies plus players who
// have an Otto queued for this field, so enough food is laid out when the
// START / NEXT DAY vote passes.
function seedFoodForField(fieldId) {
  ensureFieldFoodSchema();
  const st = ensureFieldState(fieldId);
  if (!st.started) return;
  const key = String(fieldId | 0);
  if (shared.foodSeeds[key] === st.day) return;
  const colonies = Math.max(1, fieldColonyCount(fieldId));
  const fresh = {};
  seedFood(fresh, currentFoodPerColony() * colonies);
  shared.food[key] = fresh;
  shared.foodSeeds[key] = st.day;
}

// Food is reset once per day per active field. There is no continuous
// timer-based topping up anymore.
function updateFood(dt) {
  if (!shareConnected) return;

  // Only the day leader seeds, so multiple phones cannot overwrite the
  // room's food layout.
  if (!isDayLeader()) return;

  const fields = fieldIdsInPlay();
  for (const fieldId of fields) seedFoodForField(fieldId);
}

function seedFood(store, howMany) {
  const half = Math.max(1, FIELD_HALF - FOOD_RADIUS - 0.8);
  for (let i = 0; i < howMany; i++) {
    store['f' + Math.floor(Math.random() * 1e9)] = {
      x: Math.round((Math.random() * 2 - 1) * half * 100) / 100,
      y: Math.round((Math.random() * 2 - 1) * half * 100) / 100,
      amount: FOOD_AMOUNT,
    };
  }
}

function castLocalYesForField(fieldId) {
  if (spectateMode) return;
  if (!shareConnected || !window.shareClientId) return;
  const st = ensureFieldState(fieldId);
  const p = st.pause;
  if (!p || !p.active || p.day !== st.day) return;
  if (!playerIdsForField(fieldId).includes(window.shareClientId)) return;

  const votes = Object.assign({}, p.votes || {});
  votes[window.shareClientId] = true;
  const next = { active: true, day: st.day, votes };
  if (p.resumeAt) next.resumeAt = p.resumeAt;
  if (p.forced) next.forced = true;
  if (p.initial) next.initial = true;
  st.pause = next;
  if (fieldId === activeFieldId) localReady = true;
}

function updateFieldPauses() {
  if (!shareConnected) {
    syncActiveFieldView();
    return;
  }

  for (let fieldId = 0; fieldId <= 9; fieldId++) {
    const st = ensureFieldState(fieldId);
    let p = st.pause;
    if (!p || !p.active || p.day !== st.day) continue;

    if (
      placementQueued &&
      hasQueuedPlacementForField(fieldId)
    ) {
      commitQueuedPlacement(fieldId);
    }

    const localInField = hasLivingOttoInField(ottos, fieldId);
    const introHere = fieldIntroActive(fieldId);
    const inactiveField = fieldId !== activeFieldId;
    const revealUntil = fieldBirthRevealUntil[String(fieldId | 0)] || 0;
    const revealDone = Date.now() >= revealUntil;
    const autoVoteThisField =
      inactiveField || (autoSkipDay && !p.initial);
    if (
      !spectateMode &&
      autoVoteThisField &&
      !p.forced &&
      localInField &&
      !introHere &&
      revealDone &&
      Date.now() >=
        (inactiveField ? 0 : placementRevealUntil) &&
      window.shareClientId &&
      !(p.votes && p.votes[window.shareClientId])
    ) {
      castLocalYesForField(fieldId);
    }

    if (introHere) continue;
    p = st.pause;
    if (!p || !p.active || p.day !== st.day) continue;

    const tally = pauseTally(p.votes, fieldId);
    if (tally.needed > 0 && tally.have >= tally.needed) {
      if (revealDone) finishPauseVoteForField(p, fieldId);
      continue;
    }

    if (tally.majority) {
      if (!p.resumeAt) {
        st.pause = {
          active: true,
          day: st.day,
          votes: Object.assign({}, p.votes || {}),
          resumeAt: Math.max(Date.now() + 10000, revealUntil),
          forced: !!p.forced,
          initial: !!p.initial,
        };
        p = st.pause;
      }
      if (p.resumeAt && Date.now() >= p.resumeAt) {
        finishPauseVoteForField(p, fieldId);
      }
    } else if (p.resumeAt) {
      st.pause = {
        active: true,
        day: st.day,
        votes: Object.assign({}, p.votes || {}),
        forced: !!p.forced,
        initial: !!p.initial,
      };
    }
  }

  syncActiveFieldView();
}



// --------------------------------------------------------------------- share

function syncMe() {
  if (!window.me) return;

  // p5-phone clones object values when they are assigned, so build the whole
  // colony as plain data and hand it over in one patch. Nested mutation of a
  // newly assigned object would be lost.
  const list = [];
  for (const o of ottos) {
    list.push({
      id: o.id,
      name: cleanOttoName(o.name),
      founder: ottoIsFounder(o),
      fieldId: o.fieldId | 0,
      x: Math.round(o.pos.x * 100) / 100,
      y: Math.round(o.pos.y * 100) / 100,
      size: Math.round(o.stats.size * 100) / 100,
      attack: o.stats.attack,
      speed: o.stats.speed,
      aggression: o.stats.aggression,
      sight: o.stats.sight,
      hp: Math.max(0, Math.round(o.hp * 100) / 100),
      maxHp: Math.max(1, Math.round(o.maxHp || MAX_HP)),
      assetIndex: o.assetIndex == null ? -1 : o.assetIndex,
      mode: o.mode,
      mutations: Array.isArray(o.mutations) ? o.mutations.slice() : [],
      burning: hasBurns(o),
      burnStacks: burnStackCount(o),
      burnFraction: Math.round(burnRemainingFraction(o) * 100) / 100,
      regenPulse: Math.round(regenPulseFor(o) * 100) / 100,
      targetId:
        o.target && o.target.foe ? o.target.foe.id : null,
      lastHitId:
        o.lastHitBy && o.lastHitBy.id ? o.lastHitBy.id : null,
      lastHitAt: numberOr(o.lastHitAt, 0),
    });
  }
  me.ottos = list;
  me.autoSkip = autoSkipDay;
  const queuedByField = {};
  for (const q of queuedPlacements) {
    const key = String(q.fieldId | 0);
    queuedByField[key] = (queuedByField[key] || 0) + 1;
  }
  me.queued = queuedByField;
}

function updateRemote(dt) {
  const seen = new Set();

  if (paused && placementQueued) commitQueuedPlacement(activeFieldId);

  if (shareConnected && Array.isArray(guests)) {
    for (let i = 0; i < guests.length; i++) {
      const g = guests[i];
      if (!g) continue;

      // Every phone broadcasts a colony. Older clients sent a single `otto`,
      // so accept that shape too and render it as a one-member group.
      const list = Array.isArray(g.ottos) ? g.ottos : g.otto ? [g.otto] : [];
      const base = g.id || 'guest-' + i;

      for (let j = 0; j < list.length; j++) {
        const data = list[j];
        if (!data || typeof data.x !== 'number') continue;

        const id = base + '#' + (data.id !== undefined ? data.id : j);
        seen.add(id);

        let r = remote.get(id);
        let isNewRemote = false;
        if (!r) {
          isNewRemote = true;
          r = {
            id,
            client: base,
            name: '',
            founder: false,
            fieldId: 0,
            x: data.x,
            y: data.y,
            tx: data.x,
            ty: data.y,
            size: 1,
            attack: 10,
            speed: BASE_SPEED,
            aggression: 10,
            sight: 8,
            hp: MAX_HP,
            maxHp: MAX_HP,
            assetIndex: null,
            mode: 'wander',
            mutations: [],
            burning: false,
            burnStacks: 0,
            burnFraction: 0,
            regenPulse: 0,
            targetId: null,
            lastHitId: null,
            lastHitAt: 0,
            credited: false,
            deadTime: 0,
            facing: 1,
            lock: 0,
          };
          remote.set(id, r);
        }

        const previousHp = isNewRemote
          ? null
          : numberOr(r.hp, MAX_HP);
        r.tx = data.x;
        r.ty = data.y;
        r.name = cleanOttoName(data.name);
        r.founder = data.founder === true;
        r.fieldId = constrain(numberOr(data.fieldId, 0) | 0, 0, 9);
        r.size = numberOr(data.size, 1);
        r.attack = numberOr(data.attack, 10);
        r.speed = numberOr(data.speed, BASE_SPEED);
        r.aggression = numberOr(data.aggression, 10);
        r.sight = numberOr(data.sight, 8);
        r.hp = numberOr(data.hp, MAX_HP);
        r.maxHp = numberOr(data.maxHp, MAX_HP);
        if (previousHp != null) {
          const hpDelta = r.hp - previousHp;
          if (hpDelta < -0.001) {
            noteHpNumberRemote(r, -hpDelta, 'damage');
          } else if (hpDelta > 0.001) {
            noteHpNumberRemote(r, hpDelta, 'healing');
          }
        }
        r.assetIndex =
          typeof data.assetIndex === 'number' && data.assetIndex >= 0
            ? data.assetIndex
            : null;
        r.mode = typeof data.mode === 'string' ? data.mode : 'wander';
        r.mutations = normalizeMutations(data.mutations);
        r.burning = data.burning === true;
        r.burnStacks = Math.max(0, Math.round(numberOr(data.burnStacks, 0)));
        r.burnFraction = constrain(numberOr(data.burnFraction, 0), 0, 1);
        r.regenPulse = constrain(numberOr(data.regenPulse, 0), 0, 1);
        r.targetId =
          typeof data.targetId === 'string' ? data.targetId : null;
        r.lastHitId =
          typeof data.lastHitId === 'string' ? data.lastHitId : null;
        r.lastHitAt = numberOr(data.lastHitAt, 0);

        // The loser's phone broadcasts hp 0 for a short death linger. The
        // nearby living Otto on this phone is the victor and claims the food.
        if (r.hp <= 0) {
          r.deadTime += dt;
          if (!r.credited) {
            r.credited = true;
            awardKill(r);
          }
        } else {
          r.deadTime = 0;
          r.credited = false;
        }

        if (Math.abs(r.tx - r.x) > 0.02) r.facing = r.tx >= r.x ? 1 : -1;
      }
    }
  }

  updateFieldPauses();

  for (const [id, r] of remote) {
    if (r.dev) {
      r.lock = 1;
      if (r.hp <= 0) {
        r.deadTime += dt;
        if (!r.credited) {
          r.credited = true;
          awardKill(r);
        }
        if (r.deadTime >= DEATH_LINGER) remote.delete(id);
      } else {
        r.deadTime = 0;
        r.credited = false;
      }
      continue;
    }

    if (!seen.has(id)) {
      r.lock -= dt * 3;
      if (r.lock <= 0) remote.delete(id);
      continue;
    }
    const k = 1 - Math.exp(-dt / 0.08);
    r.x = lerp(r.x, r.tx, k);
    r.y = lerp(r.y, r.ty, k);
    r.lock = lerp(r.lock, 1, 1 - Math.exp(-dt / 0.15));
  }
}

function awardKill(foe) {
  let victor = null;
  let best = Infinity;

  for (const o of ottos) {
    if (o.dead || o.hp <= 0) continue;
    if ((o.fieldId | 0) !== (foe.fieldId | 0)) continue;

    const hunting = o.target && o.target.foe && o.target.foe.id === foe.id;
    const d = Math.hypot(o.pos.x - foe.x, o.pos.y - foe.y);
    if (!hunting && d > CONTACT_RADIUS * 2.5) continue;

    const score = hunting ? d - 1000 : d;
    if (score < best) {
      best = score;
      victor = o;
    }
  }

  if (!victor) return;
  victor.energy += Math.max(0, numberOr(foe.size, 1)) * 100;
  healOtto(victor);
  victor.pop = 1;
  logDayEvent(
    victor.fieldId | 0,
    `${dayLogOttoName(victor)} killed ${dayLogOttoName(foe, false)}`,
    'good',
    'killed'
  );
}

function numberOr(v, fallback) {
  return typeof v === 'number' && isFinite(v) ? v : fallback;
}

// ------------------------------------------------------------- scoreboard
// Scores are an append-only event log in shared state. Every event has a
// unique key, so two phones never overwrite each other's points. The victim's
// phone is the only writer for a kill, which keeps credit authoritative.

function scoreEventStore() {
  if (
    typeof shared !== 'undefined' &&
    shared &&
    shared.scoreEvents &&
    typeof shared.scoreEvents === 'object'
  ) {
    return shared.scoreEvents;
  }
  return localScoreEvents;
}

function publishScoreEvent(key, event) {
  if (!key || !event) return;
  const store = scoreEventStore();
  store[key] = event;
  if (store !== localScoreEvents) localScoreEvents[key] = event;

  const keys = Object.keys(store);
  if (keys.length > 1200) {
    keys
      .sort((a, b) => numberOr(store[a].t, 0) - numberOr(store[b].t, 0))
      .slice(0, keys.length - 1000)
      .forEach((oldKey) => delete store[oldKey]);
  }
}

function clientNameFor(clientId) {
  if (!clientId) return 'PLAYER';
  if (window.shareClientId && clientId === window.shareClientId) {
    return playerName || 'PLAYER';
  }
  if (Array.isArray(guests)) {
    for (const g of guests) {
      if (!g || g.id !== clientId) continue;
      const name = cleanOttoName(g.name);
      if (name) return name;
    }
  }
  return '';
}

function scoreRowsForField(fieldId) {
  const fieldKey = fieldId | 0;
  const store = scoreEventStore();
  const totals = new Map();

  for (const key of Object.keys(store)) {
    const event = store[key];
    if (!event || (event.f | 0) !== fieldKey) continue;
    const client = event.c;
    if (!client) continue;
    const row = totals.get(client) || {
      client,
      name: '',
      fallback: '',
      score: 0,
    };
    row.score += numberOr(event.p, 0);
    if (event.n) row.fallback = cleanOttoName(event.n);
    totals.set(client, row);
  }

  const ensurePlayer = (client, list) => {
    if (!client) return;
    if (!hasLivingOttoInField(list, fieldKey) && !totals.has(client)) return;
    if (!totals.has(client)) {
      totals.set(client, { client, name: '', fallback: '', score: 0 });
    }
  };

  ensurePlayer(window.shareClientId, ottos);
  if (Array.isArray(guests)) {
    for (const g of guests) {
      if (!g || !g.id) continue;
      const list = Array.isArray(g.ottos) ? g.ottos : g.otto ? [g.otto] : [];
      ensurePlayer(g.id, list);
    }
  }

  const rows = [];
  for (const row of totals.values()) {
    const liveName = clientNameFor(row.client);
    rows.push({
      client: row.client,
      name: liveName || row.fallback || 'PLAYER',
      score: Math.max(0, Math.round(row.score)),
    });
  }
  rows.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  rows.forEach((row, i) => (row.rank = i + 1));
  return rows;
}

function awardKillScore(o) {
  if (!o || !shareConnected || !window.shareClientId) return;
  const hit = o.lastHitBy;
  if (!hit || !hit.client) return;
  if (hit.client === window.shareClientId) return;
  const key = `k|${lastLobbyResetId}|${window.shareClientId}|${o.id}|${hit.client}`;
  publishScoreEvent(key, {
    f: o.fieldId | 0,
    c: hit.client,
    p: 100,
    k: 'kill',
    n: clientNameFor(hit.client) || hit.name || 'PLAYER',
    t: Date.now(),
  });
}

function awardSurvivalScore(fieldId, endedDay) {
  if (!shareConnected || !window.shareClientId) return;
  if (!hasLivingOttoInField(ottos, fieldId)) return;
  const key = `d|${lastLobbyResetId}|${fieldId | 0}|${endedDay | 0}|${
    window.shareClientId
  }`;
  publishScoreEvent(key, {
    f: fieldId | 0,
    c: window.shareClientId,
    p: 20,
    k: 'day',
    n: playerName || 'PLAYER',
    t: Date.now(),
  });
}

function clearScoreboard() {
  localScoreEvents = {};
  scoreSeenEvents = new Set();
  scorePopups = [];
  scorePopupsPrimed = false;
  if (typeof shared !== 'undefined' && shared) shared.scoreEvents = {};
}

// ------------------------------------------------------- damage/heal numbers

function hpNumberState(key) {
  let state = hpNumberStates.get(key);
  if (!state) {
    state = {
      fieldId: 0,
      x: 0,
      y: 0,
      size: 1,
      lastSeen: 0,
      damageNumbers: [],
      healingNumbers: [],
    };
    hpNumberStates.set(key, state);
  }
  return state;
}

function applyHpNumber(state, amount, kind) {
  if (!(amount > 0.001)) return;
  if (kind === 'damage' && !damageNumbersOn) return;
  if (kind === 'healing' && !healingNumbersOn) return;
  const now = millis();
  const list =
    kind === 'damage' ? state.damageNumbers : state.healingNumbers;

  if (compoundNumbersOn) {
    const current = list.length ? list[list.length - 1] : null;
    if (current && now - current.lastAt <= HP_NUMBER_STACK_MS) {
      current.value += amount;
      current.at = now;
      current.lastAt = now;
    } else {
      list.length = 0;
      list.push({ value: amount, at: now, lastAt: now });
    }
  } else {
    list.push({ value: amount, at: now, lastAt: now });
    if (list.length > 8) list.splice(0, list.length - 8);
  }
  state.lastSeen = now;
}

function noteHpNumberLocal(o, amount, kind) {
  if (!o || !(amount > 0.001)) return;
  const state = hpNumberState('local:' + o.id);
  state.fieldId = o.fieldId | 0;
  state.x = o.pos ? o.pos.x : 0;
  state.y = o.pos ? o.pos.y : 0;
  state.size = o.stats ? o.stats.size : 1;
  applyHpNumber(state, amount, kind);
}

function noteHpNumberRemote(r, amount, kind) {
  if (!r || !(amount > 0.001)) return;
  const state = hpNumberState('remote:' + r.id);
  state.fieldId = r.fieldId | 0;
  state.x = numberOr(r.x, 0);
  state.y = numberOr(r.y, 0);
  state.size = numberOr(r.size, 1);
  applyHpNumber(state, amount, kind);
}

function drawHpNumberText(value, x, y, tone, age, px, alphaScale, kind) {
  const t = constrain(age / HP_NUMBER_LIFE_MS, 0, 1);
  const alpha = 255 * (1 - t) * alphaScale;
  if (alpha <= 1) return;
  const rise = t * px * 0.85;
  const popScale = age < 130 ? lerp(1.28, 1, age / 130) : 1;
  const label =
    kind === 'damage'
      ? String(Math.max(1, Math.round(value)))
      : `+${Math.max(1, Math.round(value))}`;

  push();
  translate(x, y - rise);
  scale(popScale);
  textAlign(CENTER, BOTTOM);
  textStyle(BOLD);
  textSize(px);
  stroke(4, 10, 16, alpha);
  strokeWeight(Math.max(2, px * 0.16));
  fill(tone[0], tone[1], tone[2], alpha);
  text(label, 0, 0);
  pop();
}

function drawHpNumbers() {
  if (!field.ok || fieldLock < 0.01) return;
  const now = millis();
  for (const [key, state] of hpNumberStates) {
    state.damageNumbers = state.damageNumbers.filter(
      (n) => now - n.at < HP_NUMBER_LIFE_MS
    );
    state.healingNumbers = state.healingNumbers.filter(
      (n) => now - n.at < HP_NUMBER_LIFE_MS
    );
    if (!state.damageNumbers.length && !state.healingNumbers.length) {
      if (now - state.lastSeen > 1600) hpNumberStates.delete(key);
      continue;
    }
    if ((state.fieldId | 0) !== (activeFieldId | 0)) continue;

    const p = fieldToScreen(state.x, state.y);
    const scale = fieldScreenScale(state.x, state.y).avg;
    const h = OTTO_UNITS_TALL * state.size * scale;
    const barH = Math.max(2, h * 0.03);
    const baseY = p.y - h - barH * 2.5 - 4;
    const px = constrain(h * 0.26, 12, 26);
    const alphaScale = fieldLock;

    let y = baseY;
    const damages = damageNumbersOn
      ? state.damageNumbers.slice(-6).reverse()
      : [];
    for (const number of damages) {
      drawHpNumberText(
        number.value,
        p.x,
        y,
        [255, 92, 92],
        now - number.at,
        px,
        alphaScale,
        'damage'
      );
      y -= px * 1.02;
    }

    const heals = healingNumbersOn
      ? state.healingNumbers.slice(-6).reverse()
      : [];
    for (const number of heals) {
      drawHpNumberText(
        number.value,
        p.x,
        y,
        [126, 255, 190],
        now - number.at,
        px,
        alphaScale,
        'healing'
      );
      y -= px * 1.02;
    }
  }
}

// ------------------------------------------------------------------ drawing

function drawDayIntro() {
  if (!dayIntroActive() || !dayIntroVisible) return;

  const intro = dayIntroVisible;
  const duration = numberOr(intro.duration, DAY_INTRO_MS);
  const progress = constrain(
    (millis() - dayIntroLocalStart) / duration,
    0,
    1
  );
  const fadeIn = constrain(progress / 0.12, 0, 1);
  const fadeOut = constrain((1 - progress) / 0.12, 0, 1);
  const alpha = Math.min(fadeIn, fadeOut);
  if (alpha <= 0.01) return;

  // Old day rolls up and fades out; new day rises from below.
  const roll = constrain((progress - 0.36) / 0.28, 0, 1);
  const eased =
    roll < 0.5 ? 2 * roll * roll : 1 - Math.pow(-2 * roll + 2, 2) / 2;

  const oldLabel = intro.from > 0 ? `DAY ${intro.from}` : 'LOBBY';
  const newLabel = `DAY ${intro.to}`;
  const unit = Math.min(width, height);
  const numberSize = constrain(unit * 0.14, 44, 104);
  const labelSize = constrain(unit * 0.04, 11, 20);
  const centerX = width / 2;
  const centerY = height / 2;
  const travel = numberSize * 0.85;
  const oldAlpha = alpha * (1 - eased);
  const newAlpha = alpha * eased;

  push();
  noStroke();
  fill(4, 10, 16, 198 * alpha);
  rect(0, 0, width, height);

  fill(126, 255, 190, 180 * alpha);
  rect(
    centerX - labelSize * 5,
    centerY - numberSize * 0.95,
    labelSize * 10,
    Math.max(1.5, labelSize * 0.09),
    2
  );

  textAlign(CENTER, CENTER);
  if (oldAlpha > 0.01) {
    fill(240, 252, 255, 235 * oldAlpha);
    textSize(numberSize);
    text(oldLabel, centerX, centerY - eased * travel);
  }
  if (newAlpha > 0.01) {
    fill(126, 255, 190, 240 * newAlpha);
    textSize(numberSize);
    text(newLabel, centerX, centerY + (1 - eased) * travel);
  }

  fill(170, 215, 235, 210 * alpha);
  textSize(labelSize);
  text(
    intro.startsGame ? 'THE COLONY AWAKENS' : 'A NEW DAY',
    centerX,
    centerY + numberSize * 0.85
  );
  pop();
}

function drawPauseOverlay() {
  if (
    spectateMode ||
    mainMenuOpen ||
    allocationActive ||
    storageOpen ||
    placementActive ||
    fieldIntroActive(activeFieldId) ||
    !paused
  ) {
    yesHit = null;
    return;
  }

  const s = constrain(width * 0.031, 10, 16);
  const activeState = activeFieldState();
  const lobby = !activeState.started;
  const log = activeFieldLog();
  const endedDay =
    log.snapshot && log.snapshot.day != null
      ? log.snapshot.day
      : Math.max(1, dayNumber - 1);
  const p = activeState.pause || {};
  const tally = pauseTally(p.votes, activeFieldId);
  const needed = tally.needed;
  const have = tally.have;
  const majority = tally.majority;
  const resumeAt = p.resumeAt || 0;
  const remaining = resumeAt ? Math.max(0, resumeAt - Date.now()) : 0;
  const secs = Math.ceil(remaining / 1000);
  const revealPending =
    Date.now() < (fieldBirthRevealUntil[String(activeFieldId)] || 0);

  const bannerW = Math.min(width - 32, Math.max(s * 18, width * 0.46));
  const bannerH = Math.max(70, s * 5.2);
  const bannerX = (width - bannerW) / 2;
  const bannerY = 28;
  voteBannerVisible = true;
  voteBannerBottom = bannerY + bannerH;

  push();
  noStroke();
  fill(4, 10, 16, 220);
  rect(bannerX, bannerY, bannerW, bannerH, 12);
  stroke(lobby ? color(126, 255, 190, 170) : color(255, 200, 110, 170));
  strokeWeight(1.2);
  noFill();
  rect(bannerX, bannerY, bannerW, bannerH, 12);
  noStroke();

  textAlign(LEFT, TOP);
  fill(240, 252, 255, 235);
  textSize(Math.max(11, s * 0.9));
  text(
    lobby
      ? `FIELD ${activeFieldId} · LOBBY`
      : `FIELD ${activeFieldId} · DAY ${endedDay} COMPLETE`,
    bannerX + 12,
    bannerY + 8
  );

  fill(180, 220, 240, 190);
  textSize(Math.max(9, s * 0.6));
  let status;
  if (needed === 0) status = 'WAITING FOR A COLONY';
  else if (revealPending) status = 'NEW OTTO · VIEWING FIELD';
  else if (majority)
    status = `${lobby ? 'STARTING' : 'RESUMING'} IN ${secs}s · ${have}/${needed}`;
  else status = `${lobby ? 'READY' : 'WAITING'}: ${have}/${needed}`;
  text(status, bannerX + 12, bannerY + 8 + s * 1.1);

  if (needed === 0) {
    yesHit = null;
  } else if (majority) {
    yesHit = null;
    const bw = bannerW - 24;
    const bh = s * 0.7;
    const bx = bannerX + 12;
    const by = bannerY + bannerH - bh - 8;
    const frac = constrain(remaining / 10000, 0, 1);
    fill(255, 255, 255, 34);
    rect(bx, by, bw, bh, bh / 2);
    fill(lobby ? color(126, 255, 190, 210) : color(255, 200, 110, 210));
    rect(bx, by, bw * frac, bh, bh / 2);
  } else {
    const bw = bannerW - 24;
    const bh = s * 2.0;
    const bx = bannerX + 12;
    const by = bannerY + bannerH - bh - 8;
    yesHit = { x: bx, y: by, w: bw, h: bh };

    noFill();
    stroke(localReady ? color(126, 255, 190, 190) : color(126, 255, 190, 120));
    strokeWeight(1.2);
    rect(bx, by, bw, bh, bh / 2);
    noStroke();
    fill(localReady ? color(126, 255, 190, 240) : color(126, 255, 190, 200));
    textAlign(CENTER, CENTER);
    textSize(Math.max(11, s * 0.85));
    const label = lobby
      ? localReady
        ? 'START GAME ✓'
        : 'START GAME'
      : localReady
      ? 'NEXT DAY ✓'
      : 'NEXT DAY';
    text(label, bx + bw / 2, by + bh / 2 + 1);
  }

  pop();
  drawTopActionButtons(s);
}

// --------------------------------------------------------------- day log ui

function dayLogVisible() {
  const log = activeFieldLog();
  return !!(
    log.snapshot &&
    (log.manualOpen || (paused && !log.dismissed)) &&
    !fieldIntroActive(activeFieldId) &&
    !allocationActive &&
    !storageOpen &&
    !placementActive &&
    !colonyLost
  );
}

function fitLogText(str, maxW) {
  if (textWidth(str) <= maxW) return str;
  let out = str;
  while (out.length > 3 && textWidth(out + '...') > maxW) {
    out = out.slice(0, -1);
  }
  return out + '...';
}

function drawDayLog() {
  dayLogHit = null;
  dayLogCloseHit = null;
  dayLogView = null;
  dayLogScrollMax = 0;
  if (spectateMode) return;
  if (!dayLogVisible()) return;

  const log = activeFieldLog();
  const snap = log.snapshot;
  const counts = snap.counts || {};
  const s = constrain(width * 0.031, 10, 16);
  const pad = Math.max(12, s * 1.2);

  const chips = [];
  if (counts.born) chips.push(`${counts.born} BORN`);
  if (counts.starved) chips.push(`${counts.starved} STARVED`);
  if (counts.killed) chips.push(`${counts.killed} KILLED`);
  if (counts.lost) chips.push(`${counts.lost} LOST`);
  if (counts.burns) chips.push(`${counts.burns} BURNED`);
  if (counts.mutations) chips.push(`${counts.mutations} MUTATED`);
  const summaryRows = [];
  for (let i = 0; i < chips.length; i += 3) {
    summaryRows.push(chips.slice(i, i + 3).join('  ·  '));
  }

  const entries = snap.entries;
  const lineH = s * 1.45;
  const entrySize = s * 0.8;
  const closeH = s * 1.6;
  const footerH = closeH + s * 0.8;
  const headerH = s * 1.55 + s * 0.55;
  const summaryH = summaryRows.length * s * 1.05 + s * 0.3;
  const dividerH = s * 0.9;
  const contentH = entries.length * lineH;

  // The log floats in the centre of the screen with generous side margins.
  // Its top edge starts below the vote banner.
  const marginX = Math.max(24, width * 0.08);
  const marginY = Math.max(18, height * 0.05);
  const bannerBottom = 28 + Math.max(70, s * 5.2);
  const availableTop = bannerBottom + 12;
  const cardW = Math.min(width - marginX * 2, 820);
  const maxCardH = Math.max(
    80,
    Math.min(560, height - availableTop - marginY)
  );
  const cardX = (width - cardW) / 2;
  const cardY =
    availableTop +
    Math.max(0, height - availableTop - marginY - maxCardH) / 2;
  const cardH = maxCardH;
  const contentTop = cardY + pad;

  push();
  noStroke();
  fill(4, 10, 16, 228);
  rect(cardX, cardY, cardW, cardH, 14);
  noFill();
  stroke(126, 255, 190, 80);
  strokeWeight(1);
  rect(cardX, cardY, cardW, cardH, 14);
  noStroke();

  const left = cardX + pad;
  const innerW = cardW - pad * 2;
  let y = contentTop;

  textAlign(LEFT, TOP);
  fill(240, 252, 255, 240);
  textSize(s * 1.25);
  text(`DAY ${snap.day} LOG`, left, y);
  y += headerH;

  fill(150, 205, 225, 205);
  textSize(s * 0.62);
  for (const row of summaryRows) {
    text(fitLogText(row, innerW), left, y);
    y += s * 1.05;
  }

  y += s * 0.3;
  stroke(140, 230, 255, 60);
  strokeWeight(1);
  line(left, y, left + innerW, y);
  noStroke();
  y += s * 0.6;

  const footerBottom = cardY + cardH - pad;
  const closeY = footerBottom - closeH;
  const footerLineY = closeY - s * 0.4;
  const viewY = y;
  const viewH = Math.max(lineH, footerLineY - s * 0.3 - viewY);

  const scrollable = contentH > viewH + 0.5;
  const scrollbarW = s * 0.35;
  const textW = innerW - (scrollable ? scrollbarW + s * 0.8 : 0);
  const maxScroll = Math.max(0, contentH - viewH);
  dayLogScrollMax = maxScroll;
  log.scroll = constrain(log.scroll, 0, maxScroll);
  dayLogView = { x: left, y: viewY, w: innerW, h: viewH };

  const tones = {
    good: [126, 255, 190],
    bad: [255, 132, 132],
    warn: [255, 185, 100],
    mut: [255, 145, 90],
    note: [205, 228, 242],
  };

  if (entries.length) {
    const ctx = drawingContext;
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, viewY, innerW, viewH);
    ctx.clip();
    textSize(entrySize);
    let ey = viewY - log.scroll;
    for (const entry of entries) {
      if (ey + lineH >= viewY && ey <= viewY + viewH) {
        const tone = tones[entry.tone] || tones.note;
        fill(tone[0], tone[1], tone[2], 225);
        text(fitLogText('- ' + entry.text, textW), left, ey);
      }
      ey += lineH;
    }
    ctx.restore();
  } else {
    fill(150, 195, 215, 150);
    textAlign(CENTER, CENTER);
    textSize(s * 0.8);
    text('A quiet day', left + innerW / 2, viewY + viewH / 2);
    textAlign(LEFT, TOP);
  }

  if (scrollable) {
    const sbX = left + innerW - scrollbarW;
    fill(255, 255, 255, 30);
    rect(sbX, viewY, scrollbarW, viewH, scrollbarW / 2);
    const thumbH = Math.max(s * 1.8, viewH * (viewH / contentH));
    const travel = viewH - thumbH;
    const thumbY =
      viewY + travel * (maxScroll > 0 ? log.scroll / maxScroll : 0);
    fill(126, 255, 190, 175);
    rect(sbX, thumbY, scrollbarW, thumbH, scrollbarW / 2);
  }

  stroke(140, 230, 255, 55);
  strokeWeight(1);
  line(left, footerLineY, left + innerW, footerLineY);
  noStroke();

  if (scrollable) {
    fill(150, 195, 215, 170);
    textAlign(LEFT, CENTER);
    textSize(s * 0.6);
    text('DRAG TO SCROLL', left, closeY + closeH / 2 + 1);
    textAlign(LEFT, TOP);
  }

  const bw = s * 4.2;
  const bh = closeH;
  const bx = left + innerW - bw;
  const by = closeY;
  dayLogCloseHit = { x: bx, y: by, w: bw, h: bh };

  noFill();
  stroke(140, 230, 255, 120);
  strokeWeight(1);
  rect(bx, by, bw, bh, bh / 2);
  noStroke();
  fill(190, 235, 250, 225);
  textAlign(CENTER, CENTER);
  textSize(s * 0.66);
  text('CLOSE', bx + bw / 2, by + bh / 2 + 1);
  textAlign(LEFT, TOP);

  dayLogHit = { x: cardX, y: cardY, w: cardW, h: cardH };
  pop();
  drawTopActionButtons(s);
}

function resetAllocation() {
  ottoPromptOpen = false;
  ottoPromptArmed = false;
  draftIsFounder = isDraftFounder();
  const appliedProfile = applyFounderProfileToAllocation();
  if (!appliedProfile) {
    allocationPoints = {
      attack: 0,
      speed: 0,
      size: 0,
      sight: 0,
      aggression: 0,
      hp: 0,
    };
    allocationRemaining = 10;
    teamColorIndex = randomAvailableColorIndex();
    pendingAssetIndex = randomAssetIndex();
  }
  draftOttoName =
    draftIsFounder && founderProfile && founderProfile.name
      ? founderProfile.name
      : randomOttoName();
  pendingName = draftOttoName;
  pendingFounder = draftIsFounder;
  pendingFieldId = activeFieldId;
  allocationActive = true;
  allocationHits = [];
  allocationConfirmHit = null;
  allocationRandomizeHit = null;
  founderNameHit = null;
  nameEditHit = null;
  colorHits = [];
  storageOpen = false;
  storageSelectedId = null;
  storageDiscardArmed = false;
  pendingStoredId = null;
  pendingStats = null;
  pendingMaxHp = MAX_HP;
  placementActive = false;
  placementQueued = false;
  queuedPlacements = [];
  placementCancelHit = null;
  placementMode = 'new';
  colonySpawned = false;
  colonyLost = false;
  examineClone = null;
  examineRef = null;
  examineSnapshot = null;
  examineT = 0;
  examineLeaving = false;
}

function storedOttoData(o) {
  return {
    id: o.id,
    name: cleanOttoName(o.name),
    founder: ottoIsFounder(o),
    fieldId: o.fieldId | 0,
    stats: o.stats,
    hp: o.hp,
    maxHp: o.maxHp,
    energy: o.energy,
    assetIndex: o.assetIndex,
    mutations: Array.isArray(o.mutations) ? o.mutations.slice() : [],
  };
}

function saveStoredOttos() {
  try {
    if (!storedOttos.length) {
      localStorage.removeItem(STORAGE_KEY);
      return;
    }
    const storedFounder = storedOttos.find((o) => ottoIsFounder(o));
    if (storedFounder) saveFounderProfile(storedFounder);
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        colorIndex: teamColorIndex,
        speedBase: BASE_SPEED,
        ottos: storedOttos.map(storedOttoData),
      })
    );
  } catch (e) {
    // Storage is optional; ignore unavailable/blocked localStorage.
  }
}

function createStoredOtto(s) {
  const o = createOtto(
    s.stats,
    0,
    0,
    s.maxHp || MAX_HP,
    s.assetIndex == null ? null : s.assetIndex
  );
  o.id = numberOr(s.id, o.id);
  o.name = cleanOttoName(s.name) || randomOttoName(o.id);
  o.founder = s.founder === true || ottoBirthNumber(o) === 1;
  o.fieldId = constrain(numberOr(s.fieldId, 0) | 0, 0, 9);
  o.hp = constrain(numberOr(s.hp, o.maxHp), 1, o.maxHp);
  o.energy = Math.max(0, numberOr(s.energy, 0));
  o.mutations = normalizeMutations(s.mutations);
  o.mode = 'stored';
  return o;
}

function migrateSavedSpeed(stats, fromBase) {
  const from = numberOr(fromBase, 1);
  const delta = BASE_SPEED - from;
  if (!stats || !delta) return false;
  const def = STAT_DEFS.speed;
  stats.speed = constrain(
    numberOr(stats.speed, from) + delta,
    def.min,
    def.max
  );
  return true;
}

function loadStoredOttos() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      const list = Array.isArray(data)
        ? data
        : Array.isArray(data && data.ottos)
        ? data.ottos
        : [];
      if (data && typeof data.colorIndex === 'number' && COLONY_COLORS[data.colorIndex]) {
        teamColorIndex = data.colorIndex;
      }
      const savedBase = Number(data && data.speedBase);
      const fromBase = Number.isFinite(savedBase) ? savedBase : 1;
      storedOttos = [];
      let migrated = false;
      for (const s of list) {
        if (!s || !s.stats) continue;
        if (!cleanOttoName(s.name)) migrated = true;
        if (migrateSavedSpeed(s.stats, fromBase)) migrated = true;
        const o = createStoredOtto(s);
        if (storedOttos.some((entry) => entry.id === o.id)) {
          o.id = nextOttoId++;
        }
        storedOttos.push(o);
        nextOttoId = Math.max(nextOttoId, o.id + 1);
      }
      syncFounderFromStored();
      if (migrated) saveStoredOttos();
      return;
    }

    // Migrate the old single-slot storage.
    const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!legacy) return;
    const s = JSON.parse(legacy);
    if (s && s.stats) {
      migrateSavedSpeed(s.stats, 1);
      if (typeof s.colorIndex === 'number' && COLONY_COLORS[s.colorIndex]) {
        teamColorIndex = s.colorIndex;
      }
      const o = createStoredOtto(s);
      storedOttos = [o];
      nextOttoId = Math.max(nextOttoId, o.id + 1);
      saveStoredOttos();
      syncFounderFromStored();
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    }
  } catch (e) {
    storedOttos = [];
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (e2) {}
  }
}

// ----------------------------------------------------------- founder profile

function syncFounderFromStored() {
  const stored = storedOttos.find((o) => ottoIsFounder(o));
  if (stored) saveFounderProfile(stored);
}

function normalizeFounderProfile(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const stats = {};
  for (const key of STAT_KEYS) {
    const def = STAT_DEFS[key];
    const value = raw.stats && Number(raw.stats[key]);
    stats[key] = Number.isFinite(value)
      ? constrain(value, def.min, def.max)
      : defaultStats()[key];
  }
  return {
    name: cleanOttoName(raw.name),
    stats,
    maxHp: Math.max(50, numberOr(raw.maxHp, MAX_HP)),
    assetIndex:
      typeof raw.assetIndex === 'number' && raw.assetIndex >= 0
        ? raw.assetIndex
        : null,
    colorIndex:
      typeof raw.colorIndex === 'number' && COLONY_COLORS[raw.colorIndex]
        ? raw.colorIndex
        : null,
  };
}

function loadFounderProfile() {
  try {
    const raw = localStorage.getItem(FOUNDER_STORAGE_KEY);
    if (!raw) return;
    const rawData = JSON.parse(raw);
    founderProfile = normalizeFounderProfile(rawData);
    if (founderProfile) {
      const savedBase = Number(rawData.speedBase);
      const fromBase = Number.isFinite(savedBase) ? savedBase : 1;
      if (migrateSavedSpeed(founderProfile.stats, fromBase)) {
        try {
          localStorage.setItem(
            FOUNDER_STORAGE_KEY,
            JSON.stringify({ ...founderProfile, speedBase: BASE_SPEED })
          );
        } catch (e) {
          // Storage is optional; keep the migrated profile in memory.
        }
      }
    }
    if (founderProfile && founderProfile.name) {
      draftOttoName = founderProfile.name;
    }
  } catch (e) {
    founderProfile = null;
  }
}

function saveFounderProfile(o) {
  if (!o) return;
  const data = {
    name: cleanOttoName(o.name) || randomOttoName(o.id),
    stats: { ...o.stats },
    maxHp: o.maxHp || MAX_HP,
    assetIndex: o.assetIndex == null ? null : o.assetIndex,
    colorIndex: teamColorIndex,
    speedBase: BASE_SPEED,
  };
  founderProfile = data;
  try {
    localStorage.setItem(FOUNDER_STORAGE_KEY, JSON.stringify(data));
  } catch (e) {
    // Storage is optional; ignore unavailable/blocked localStorage.
  }
}

function allocationPointsFromFounder(profile) {
  const base = defaultStats();
  const points = {};
  for (const key of STAT_KEYS) {
    const step = allocationStepFor(key);
    points[key] = Math.round((profile.stats[key] - base[key]) / step);
  }
  points.hp = Math.round((profile.maxHp - MAX_HP) / 10);
  return points;
}

function applyFounderProfileToAllocation() {
  if (!founderProfile) return false;
  allocationPoints = allocationPointsFromFounder(founderProfile);
  const sum = Object.values(allocationPoints).reduce((a, b) => a + b, 0);
  allocationRemaining = constrain(10 - sum, 0, 99);

  const used = activeColonyColorIndexes();
  if (
    founderProfile.colorIndex != null &&
    !used.has(founderProfile.colorIndex)
  ) {
    teamColorIndex = founderProfile.colorIndex;
  } else {
    teamColorIndex = randomAvailableColorIndex();
  }
  pendingAssetIndex =
    founderProfile.assetIndex != null &&
    founderProfile.assetIndex >= 0 &&
    founderProfile.assetIndex < ottoAssets.length
      ? founderProfile.assetIndex
      : randomAssetIndex();
  return true;
}

function isDraftFounder() {
  return nextOttoId === 1;
}

function randomizeOttoDraft() {
  allocationPoints = {
    attack: 0,
    speed: 0,
    size: 0,
    sight: 0,
    aggression: 0,
    hp: 0,
  };
  allocationRemaining = 10;
  const keys = ['attack', 'speed', 'size', 'sight', 'aggression', 'hp'];

  // Sometimes lower a few stats first. Reductions follow the same limits as
  // the manual minus buttons: at most five steps below base per stat and
  // fewer than ten reduction points in total.
  const reductions = Math.floor(Math.random() * 7);
  for (let i = 0; i < reductions; i++) {
    const canLower = keys.filter((key) => canReduceAllocation(key));
    if (!canLower.length) break;
    const key = canLower[Math.floor(Math.random() * canLower.length)];
    allocationPoints[key] -= 1;
    allocationRemaining += 1;
  }

  // Spend the remaining points (including any gained from reductions).
  let guard = 0;
  while (allocationRemaining > 0 && guard < 1000) {
    const key = keys[Math.floor(Math.random() * keys.length)];
    if (key === 'hp' || !allocationAtMax(key)) {
      allocationPoints[key] += 1;
      allocationRemaining -= 1;
    }
    guard += 1;
  }
  pendingAssetIndex = randomAssetIndex();
  teamColorIndex = randomAvailableColorIndex();

  // Reroll the name too, keeping the current name out of the pool when possible.
  const currentKey = nameKey(draftOttoName);
  let nextName = randomOttoName();
  for (let i = 0; i < 12 && nameKey(nextName) === currentKey; i++) {
    nextName = randomOttoName();
  }
  draftOttoName = nextName;
}

function editDraftOttoName() {
  const current = cleanOttoName(draftOttoName) || randomOttoName() || 'Otto';
  openNameEditor(
    'draft',
    current,
    draftIsFounder ? 'NAME THE FOUNDER' : 'NAME YOUR OTTO'
  );
}

// -------------------------------------------------------- camera / field view

function loadPlayerName() {
  try {
    playerName = cleanOttoName(localStorage.getItem(USERNAME_KEY) || '');
  } catch (e) {
    playerName = '';
  }
}

function savePlayerName(name) {
  playerName = cleanOttoName(name);
  try {
    localStorage.setItem(USERNAME_KEY, playerName);
  } catch (e) {
    // The name is still used for this session.
  }
  if (window.me) me.name = playerName;
}

function loadViewPreferences() {
  cameraOff = true;
  manualFieldId = 0;
  activeFieldId = 0;
  try {
    // Only an explicit AR opt-in restores the camera; everything else starts
    // in the board view.
    cameraOff = localStorage.getItem(CAMERA_MODE_KEY) !== 'on';
    damageNumbersOn = localStorage.getItem(DAMAGE_NUMBERS_KEY) !== 'off';
    healingNumbersOn = localStorage.getItem(HEALING_NUMBERS_KEY) !== 'off';
    compoundNumbersOn = localStorage.getItem(COMPOUND_NUMBERS_KEY) !== 'off';
    dayLogAutoShow = localStorage.getItem(DAILY_LOG_KEY) !== 'off';
    const saved = parseInt(localStorage.getItem(FIELD_ID_KEY), 10);
    if (Number.isFinite(saved) && saved >= 0 && saved <= 9) {
      manualFieldId = saved;
    }
    const scale = parseFloat(localStorage.getItem(CAMERA_SCALE_KEY));
    if (Number.isFinite(scale) && scale > 0) lastCameraFieldScale = scale;
  } catch (e) {
    // Preferences are optional.
  }
  activeFieldId = manualFieldId;
}

function saveHpNumberPreferences() {
  try {
    localStorage.setItem(DAMAGE_NUMBERS_KEY, damageNumbersOn ? 'on' : 'off');
    localStorage.setItem(HEALING_NUMBERS_KEY, healingNumbersOn ? 'on' : 'off');
    localStorage.setItem(COMPOUND_NUMBERS_KEY, compoundNumbersOn ? 'on' : 'off');
  } catch (e) {
    // Preferences are optional.
  }
}

function toggleDamageNumbers() {
  damageNumbersOn = !damageNumbersOn;
  if (!damageNumbersOn) {
    for (const state of hpNumberStates.values()) {
      state.damageNumbers = [];
    }
  }
  saveHpNumberPreferences();
}

function toggleHealingNumbers() {
  healingNumbersOn = !healingNumbersOn;
  if (!healingNumbersOn) {
    for (const state of hpNumberStates.values()) {
      state.healingNumbers = [];
    }
  }
  saveHpNumberPreferences();
}

function toggleCompoundNumbers() {
  compoundNumbersOn = !compoundNumbersOn;
  for (const state of hpNumberStates.values()) {
    state.damageNumbers = [];
    state.healingNumbers = [];
  }
  saveHpNumberPreferences();
}

function saveDailyLogPreference() {
  try {
    localStorage.setItem(DAILY_LOG_KEY, dayLogAutoShow ? 'on' : 'off');
  } catch (e) {
    // Preferences are optional.
  }
}

function toggleDayLogAutoShow() {
  dayLogAutoShow = !dayLogAutoShow;
  const log = activeFieldLog();
  if (!dayLogAutoShow) {
    log.dismissed = true;
    dayLogDrag = null;
  } else if (
    paused &&
    log.snapshot &&
    !fieldIntroActive(activeFieldId) &&
    !allocationActive &&
    !storageOpen &&
    !placementActive
  ) {
    log.dismissed = false;
  }
  saveDailyLogPreference();
}

function toggleDayLogPanel() {
  const log = activeFieldLog();
  if (!log.snapshot) return;
  if (dayLogVisible()) {
    log.dismissed = true;
    log.manualOpen = false;
    dayLogDrag = null;
    return;
  }
  if (
    !fieldIntroActive(activeFieldId) &&
    !allocationActive &&
    !storageOpen &&
    !placementActive &&
    !colonyLost
  ) {
    log.dismissed = false;
    log.manualOpen = true;
    dayLogDrag = null;
  }
}

function saveViewPreferences() {
  try {
    localStorage.setItem(CAMERA_MODE_KEY, cameraOff ? 'off' : 'on');
    localStorage.setItem(FIELD_ID_KEY, String(manualFieldId));
    if (lastCameraFieldScale > 0) {
      localStorage.setItem(CAMERA_SCALE_KEY, String(lastCameraFieldScale));
    }
  } catch (e) {
    // Preferences are optional.
  }
}

function setManualFieldId(value) {
  const next = Math.round(Number(value));
  if (!Number.isFinite(next) || next < 0 || next > 9) return false;
  manualFieldId = next;
  if (cameraOff) activeFieldId = next;
  saveViewPreferences();
  syncActiveFieldView();
  dayLogDrag = null;
  dayIntroVisible = null;
  maybeShowOttoPrompt();
  return true;
}

function editManualFieldId() {
  openFieldPicker();
}

function openFieldPicker(purpose = null) {
  fieldPickerOpen = true;
  fieldPickerPurpose = purpose;
  fieldPickerValue = constrain(
    cameraOff ? activeFieldId : manualFieldId,
    0,
    9
  );
  fieldPickerDragging = false;
  fieldPickerDragStartY = 0;
  fieldPickerDragStartValue = fieldPickerValue;
  fieldPickerWheelHit = null;
  fieldPickerCloseHit = null;
  fieldPickerConfirmHit = null;
  fieldPickerCardHit = null;
  ottoPromptOpen = false;
  dayLogDrag = null;
  panel.drag = null;
  fieldSliderDrag = false;
  boardSizeSliderDrag = false;
  noCamTouchGesture = null;
}

function closeFieldPicker(apply, value) {
  const purpose = fieldPickerPurpose;
  fieldPickerPurpose = null;
  if (apply) {
    if (purpose === 'spectate') {
      spectateMode = true;
      playActive = false;
      mainMenuOpen = false;
      ottoPromptArmed = false;
    } else if (purpose === 'play') {
      playActive = true;
      spectateMode = false;
      mainMenuOpen = false;
    }
    setManualFieldId(value == null ? Math.round(fieldPickerValue) : value);
  } else if (purpose === 'play' || purpose === 'spectate') {
    mainMenuOpen = true;
    playActive = false;
    spectateMode = false;
    ottoPromptOpen = false;
    ottoPromptArmed = false;
    if (spectateRestoreCameraOff != null) {
      cameraOff = spectateRestoreCameraOff;
      spectateRestoreCameraOff = null;
    }
  }
  fieldPickerOpen = false;
  fieldPickerDragging = false;
  fieldPickerWheelHit = null;
  fieldPickerCloseHit = null;
  fieldPickerConfirmHit = null;
  fieldPickerCardHit = null;
}

function livingLocalOtto() {
  const alive = (o) =>
    o && !o.dead && (typeof o.hp !== 'number' || o.hp > 0);
  return (
    ottos.find(
      (o) => alive(o) && (o.fieldId | 0) === (activeFieldId | 0)
    ) ||
    ottos.find(alive) ||
    null
  );
}

function openMainMenu() {
  mainMenuOpen = true;
  settingsOpen = false;
  infoOpen = false;
  ottoPromptOpen = false;
  ottoPromptArmed = false;
  colonyLost = false;
  examineClone = null;
  examineRef = null;
  examineSnapshot = null;
  dayLogDrag = null;
  if (spectateMode) {
    spectateMode = false;
    playActive = false;
    if (spectateRestoreCameraOff != null) {
      cameraOff = spectateRestoreCameraOff;
      spectateRestoreCameraOff = null;
    }
  }
}

function maybeShowOttoPrompt() {
  if (!ottoPromptArmed) return;
  if (!playActive || mainMenuOpen || spectateMode) return;
  if (!shareConnected) return;
  if (allocationActive || storageOpen || placementActive || placementQueued) {
    return;
  }
  if (hasLivingOttoInField(ottos, activeFieldId)) {
    ottoPromptOpen = false;
    return;
  }
  if (ottoPromptDismissedField === activeFieldId) return;
  ottoPromptField = activeFieldId;
  ottoPromptOpen = true;
}

function dismissOttoPrompt() {
  ottoPromptArmed = false;
  ottoPromptDismissedField = activeFieldId;
  ottoPromptOpen = false;
}

function startPlayFromMenu() {
  settingsOpen = false;
  infoOpen = false;
  examineClone = null;
  examineRef = null;
  examineSnapshot = null;
  ottoPromptArmed = false;
  colonyLost = false;
  const living = livingLocalOtto();
  if (living) {
    playActive = true;
    spectateMode = false;
    mainMenuOpen = false;
    ottoPromptOpen = false;
    setManualFieldId(living.fieldId | 0);
    if (!cameraOff) {
      field.ok = false;
      fieldLock = 0;
      marker.found = false;
      startCameraStream();
    } else {
      applyNoCamFieldTransform();
    }
    maybeShowOttoPrompt();
    return;
  }

  playActive = true;
  spectateMode = false;
  mainMenuOpen = false;
  ottoPromptOpen = false;
  ottoPromptDismissedField = null;
  ottoPromptArmed = true;
  if (!cameraOff) {
    field.ok = false;
    fieldLock = 0;
    marker.found = false;
    startCameraStream();
  } else {
    openFieldPicker('play');
  }
}

function startSpectateFromMenu() {
  settingsOpen = false;
  infoOpen = false;
  mainMenuOpen = false;
  playActive = false;
  spectateMode = true;
  ottoPromptOpen = false;
  ottoPromptArmed = false;
  allocationActive = false;
  storageOpen = false;
  placementActive = false;
  placementQueued = false;
  queuedPlacements = [];
  colonyLost = false;
  panel.open = false;
  examineClone = null;
  examineRef = null;
  examineSnapshot = null;
  dayLogDrag = null;
  spectateRestoreCameraOff = cameraOff;
  if (!cameraOff) {
    cameraOff = true;
    marker.found = false;
    stopCameraStream();
    fieldLock = 1;
    fieldEntered = true;
    applyNoCamFieldTransform();
  }
  openFieldPicker('spectate');
}

function fieldPickerStatus(fieldId) {
  const st = ensureFieldState(fieldId);
  if (!st.started) {
    return { label: 'LOBBY', tone: [150, 205, 230] };
  }
  if (playerIdsForField(fieldId).length === 0) {
    return { label: `EMPTY · DAY ${st.day | 0}`, tone: [140, 160, 175] };
  }
  if (st.pause && st.pause.active && st.pause.day === st.day) {
    return { label: `PAUSED · DAY ${st.day | 0}`, tone: [255, 200, 110] };
  }
  return { label: `RUNNING · DAY ${st.day | 0}`, tone: [126, 255, 190] };
}

function fieldPickerValueAtY(y) {
  if (!fieldPickerRowH) return fieldPickerValue;
  return fieldPickerValue + (fieldPickerCenterY - y) / fieldPickerRowH;
}

function drawFieldPicker() {
  if (!fieldPickerOpen) return;

  const s = constrain(width * 0.031, 10, 16);
  const cardW = Math.min(width - 28, Math.max(240, s * 22));
  const cardH = Math.min(height - 24, Math.max(260, s * 19));
  const cardX = (width - cardW) / 2;
  const cardY = (height - cardH) / 2;
  fieldPickerCardHit = { x: cardX, y: cardY, w: cardW, h: cardH };

  noStroke();
  fill(4, 10, 16, 210);
  rect(0, 0, width, height);

  fill(4, 10, 16, 245);
  rect(cardX, cardY, cardW, cardH, 14);
  noFill();
  stroke(126, 255, 190, 130);
  strokeWeight(1);
  rect(cardX, cardY, cardW, cardH, 14);
  noStroke();

  textAlign(CENTER, TOP);
  fill(240, 252, 255, 235);
  textSize(s * 0.9);
  text('SELECT FIELD', cardX + cardW / 2, cardY + 14);

  const selected = constrain(Math.round(fieldPickerValue), 0, 9);
  const status = fieldPickerStatus(selected);
  fill(status.tone[0], status.tone[1], status.tone[2], 230);
  textSize(s * 0.6);
  text(
    `FIELD ${selected} · ${status.label}`,
    cardX + cardW / 2,
    cardY + 14 + s * 1.25
  );

  const buttonH = s * 1.9;
  const buttonY = cardY + cardH - buttonH - 12;
  const hintY = buttonY - s * 0.9;
  const wheelX = cardX + 18;
  const wheelW = cardW - 36;
  const wheelTop = cardY + 78;
  const wheelBottom = hintY - s * 1.1;
  const wheelH = Math.max(80, wheelBottom - wheelTop);
  const rowH = Math.max(30, Math.min(54, wheelH / 4.2));
  const centerY = wheelTop + wheelH / 2;
  fieldPickerRowH = rowH;
  fieldPickerCenterY = centerY;
  fieldPickerWheelHit = {
    x: wheelX,
    y: wheelTop,
    w: wheelW,
    h: wheelH,
  };

  noStroke();
  fill(126, 255, 190, 16);
  rect(wheelX, centerY - rowH / 2, wheelW, rowH, 10);
  noFill();
  stroke(126, 255, 190, 90);
  strokeWeight(1);
  rect(wheelX, centerY - rowH / 2, wheelW, rowH, 10);
  noStroke();

  for (let n = 0; n <= 9; n++) {
    const y = centerY + (n - fieldPickerValue) * rowH;
    if (y < wheelTop || y > wheelBottom) continue;
    const dist = Math.abs(n - fieldPickerValue);
    const a = constrain(1 - dist / 3.2, 0.12, 1);
    const size = s * lerp(0.78, 1.85, constrain(1 - dist, 0, 1));
    fill(240, 252, 255, 235 * a);
    textAlign(CENTER, CENTER);
    textSize(size);
    text(String(n), cardX + cardW / 2, y);
  }

  fill(150, 205, 230, 175);
  textAlign(CENTER, CENTER);
  textSize(s * 0.52);
  text(
    'SCROLL TO CHOOSE · CONFIRM TO LOCK',
    cardX + cardW / 2,
    hintY
  );

  const buttonW = Math.max(88, (cardW - 36) / 2);
  const buttonGap = 10;
  const cancelX = cardX + cardW / 2 - buttonW - buttonGap / 2;
  const confirmX = cardX + cardW / 2 + buttonGap / 2;
  fieldPickerCloseHit = {
    x: cancelX,
    y: buttonY,
    w: buttonW,
    h: buttonH,
  };
  fieldPickerConfirmHit = {
    x: confirmX,
    y: buttonY,
    w: buttonW,
    h: buttonH,
  };

  noFill();
  stroke(255, 200, 110, 130);
  strokeWeight(1);
  rect(cancelX, buttonY, buttonW, buttonH, buttonH / 2);
  noStroke();
  fill(255, 220, 150, 220);
  textAlign(CENTER, CENTER);
  textSize(s * 0.58);
  text('CANCEL', cancelX + buttonW / 2, buttonY + buttonH / 2 + 1);

  noFill();
  stroke(126, 255, 190, 150);
  strokeWeight(1);
  rect(confirmX, buttonY, buttonW, buttonH, buttonH / 2);
  noStroke();
  fill(126, 255, 190, 230);
  textAlign(CENTER, CENTER);
  textSize(s * 0.58);
  text('CONFIRM', confirmX + buttonW / 2, buttonY + buttonH / 2 + 1);
  textAlign(LEFT, TOP);
}

function startCameraStream() {
  if (typeof createPhoneCamera !== 'function') return;
  if (cam && cam.videoElement) return;
  cam = createPhoneCamera('environment', false, 'cover');
  // p5-phone's camera request needs a gesture; the toggle itself is one.
  if (typeof window._requestCameraPermission === 'function') {
    try {
      const p = window._requestCameraPermission();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (e) {
      enableCameraTap('TAP TO START THE CAMERA');
    }
  } else {
    enableCameraTap('TAP TO START THE CAMERA');
  }
}

function stopCameraStream() {
  if (cam && typeof cam.remove === 'function') {
    try {
      const video = cam.videoElement;
      const stream = video && video.srcObject;
      if (stream && typeof stream.getTracks === 'function') {
        for (const track of stream.getTracks()) track.stop();
      }
    } catch (e) {
      // Ignore track cleanup errors.
    }
    try {
      cam.remove();
    } catch (e) {
      // Ignore cleanup errors; the flag still switches to the board view.
    }
  }
  cam = null;
  window.cameraEnabled = false;
}

function toggleCameraMode() {
  if (cameraOff) {
    cameraOff = false;
    saveViewPreferences();
    field.ok = false;
    fieldLock = 0;
    marker.found = false;
    startCameraStream();
  } else {
    cameraOff = true;
    manualFieldId = activeFieldId;
    saveViewPreferences();
    stopCameraStream();
    marker.found = false;
    fieldLock = 1;
    fieldEntered = true;

    const previousZoom = noCamView.zoom;
    noCamView.zoom = 1;
    applyNoCamFieldTransform();
    const naturalScale = fieldScreenScale(0, 0).avg;
    if (lastCameraFieldScale > 0 && naturalScale > 0) {
      noCamView.zoom = constrain(
        lastCameraFieldScale / naturalScale,
        0.5,
        3
      );
    } else {
      noCamView.zoom = previousZoom;
    }
    applyNoCamFieldTransform();
  }
  maybeShowOttoPrompt();
}

function applyNoCamFieldTransform() {
  const tilt = NO_CAM_TILT;
  const base =
    Math.min(width * 0.64, (height * 0.64) / tilt) * noCamView.zoom;
  const cx = width / 2 + noCamView.panX;
  const cy = height * 0.53 + noCamView.panY;
  const cosA = Math.cos(noCamView.angle);
  const sinA = Math.sin(noCamView.angle);
  const half = base / 2;
  const project = (x, y) => {
    const rx = x * cosA - y * sinA;
    const ry = x * sinA + y * cosA;
    return { x: cx + rx, y: cy + ry * tilt };
  };
  field.corners = [
    project(-half, -half),
    project(half, -half),
    project(half, half),
    project(-half, half),
  ];
  field.ok = true;
  updateFieldTransform();
  fieldLock = 1;
}

function noCamGesturesAllowed() {
  return (
    cameraOff &&
    !panel.open &&
    !storageOpen &&
    !allocationActive &&
    !placementActive &&
    !examineClone &&
    !fieldIntroActive(activeFieldId)
  );
}

function updateNoCamGesture() {
  if (noCamRightMouseDown) return;
  const list = Array.isArray(touches) ? touches : [];
  const lastX =
    noCamGestureLastX == null ? mouseX : noCamGestureLastX;
  const lastY =
    noCamGestureLastY == null ? mouseY : noCamGestureLastY;
  const dx = mouseX - lastX;
  const dy = mouseY - lastY;

  if (list.length >= 2) {
    const a = list[0];
    const b = list[1];
    const cx = (a.x + b.x) / 2;
    const cy = (a.y + b.y) / 2;
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    if (!noCamTouchGesture || noCamTouchGesture.mode !== 'two') {
      noCamTouchGesture = { mode: 'two', cx, cy, dist };
      noCamGestureLastX = mouseX;
      noCamGestureLastY = mouseY;
      return;
    }
    noCamView.panX += cx - noCamTouchGesture.cx;
    noCamView.panY += cy - noCamTouchGesture.cy;
    if (noCamTouchGesture.dist > 8 && dist > 8) {
      noCamView.zoom = constrain(
        noCamView.zoom * (dist / noCamTouchGesture.dist),
        0.35,
        3
      );
    }
    noCamTouchGesture.cx = cx;
    noCamTouchGesture.cy = cy;
    noCamTouchGesture.dist = dist;
    noCamGestureLastX = mouseX;
    noCamGestureLastY = mouseY;
    return;
  }

  if (list.length === 1) {
    noCamTouchGesture = { mode: 'one' };
    noCamView.angle -= dx * 0.01;
    noCamGestureLastX = mouseX;
    noCamGestureLastY = mouseY;
    return;
  }

  noCamTouchGesture = null;
  if (noCamRightMouseDown) {
    noCamView.angle += dx * 0.01;
  } else {
    noCamView.panX += dx;
    noCamView.panY += dy;
  }
  noCamGestureLastX = mouseX;
  noCamGestureLastY = mouseY;
}


function getStoredOtto(id) {
  return storedOttos.find((o) => o.id === id) || null;
}

function removeStoredOtto(id) {
  storedOttos = storedOttos.filter((o) => o.id !== id);
  if (storageSelectedId === id) storageSelectedId = null;
  saveStoredOttos();
}

function storeOtto(o) {
  if (!shareConnected || !paused || !o || o.dead) return;
  const index = ottos.indexOf(o);
  if (index < 0) return;

  ottos.splice(index, 1);
  o.pos.x = 0;
  o.pos.y = 0;
  o.mode = 'stored';
  o.moving = false;
  o.target = null;
  o.wander = null;
  o.think = 0;
  o.fightCd = 0;
  o.hurtUntil = 0;
  o.fleeThreat = null;
  o.fleeUntil = 0;
  o.chaseIgnoreId = null;
  o.chaseIgnoreUntil = 0;
  o.chaseStartDist = 0;
  o.chaseElapsed = 0;
  storedOttos.push(o);
  saveStoredOttos();
  dismissExamine();
  syncMe();
  if (ottos.length === 0) {
    storageOpen = true;
    storageDismissed = false;
    storageSelectedId = null;
    storagePage = 0;
    storageDiscardArmed = false;
    colonyLost = false;
  }
}

function placeStoredOtto(fx, fy) {
  ottoPromptArmed = false;
  const o = getStoredOtto(pendingStoredId);
  if (!o) return;
  o.name = cleanOttoName(o.name) || randomOttoName(o.id);
  o.founder = o.founder === true || ottoBirthNumber(o) === 1;
  o.fieldId = pendingFieldId | 0;
  pendingStoredId = null;
  const p = clampToField(
    fx,
    fy,
    Math.max(0.8, 1.5 * (o.stats.size || 1))
  );

  o.pos.x = p.x;
  o.pos.y = p.y;
  o.mode = 'wander';
  o.moving = false;
  o.target = null;
  o.wander = null;
  o.think = 0;
  o.fightCd = 0;
  o.hurtUntil = 0;
  o.fleeThreat = null;
  o.fleeUntil = 0;
  o.chaseIgnoreId = null;
  o.chaseIgnoreUntil = 0;
  o.chaseStartDist = 0;
  o.chaseElapsed = 0;
  o.spawn = paused || !activeFieldState().started ? 1 : 0;
  o.dead = false;
  o.death = 0;
  ottos.push(o);
  fieldEntered = true;

  removeStoredOtto(o.id);
  colonySpawned = true;
  placementActive = false;
  placementMode = 'new';
  storageOpen = false;
  storageDismissed = false;
  storageSelectedId = null;
  allocationActive = false;
  colonyLost = false;
  beginLobbyPause();
  placementRevealUntil = Date.now() + PLACEMENT_REVEAL_MS;
  if (window.me) me.colorIndex = teamColorIndex;
  syncMe();
}

function placeNewOttoAt(fx, fy) {
  ottoPromptArmed = false;
  if (!pendingStats) return;
  const margin = Math.max(0.8, 1.5 * (pendingStats.size || 1));
  const spot = clampToField(fx, fy, margin);
  const placed = createOtto(
    pendingStats,
    spot.x,
    spot.y,
    pendingMaxHp,
    pendingAssetIndex
  );
  placed.name = cleanOttoName(pendingName) || randomOttoName(placed.id);
  placed.founder = pendingFounder === true || placed.id === 1;
  placed.fieldId = pendingFieldId | 0;
  placed.spawn = paused || !activeFieldState().started ? 1 : 0;
  ottos.push(placed);
  if (placed.founder) saveFounderProfile(placed);
  colonySpawned = true;
  colonyLost = false;
  placementActive = false;
  placementMode = 'new';
  allocationActive = false;
  fieldEntered = true;
  beginLobbyPause();
  storageDismissed = false;
  placementRevealUntil = Date.now() + PLACEMENT_REVEAL_MS;
  if (window.me) me.colorIndex = teamColorIndex;
  syncMe();
}

function hasQueuedPlacementForField(fieldId) {
  const fieldKey = fieldId | 0;
  return queuedPlacements.some((q) => (q.fieldId | 0) === fieldKey);
}

function commitQueuedPlacement(fieldId) {
  if (!placementQueued || !queuedPlacements.length) return;
  const targetField = fieldId == null ? null : fieldId | 0;
  const ready =
    targetField == null
      ? queuedPlacements.slice()
      : queuedPlacements.filter((q) => (q.fieldId | 0) === targetField);
  if (!ready.length) return;

  queuedPlacements =
    targetField == null
      ? []
      : queuedPlacements.filter((q) => (q.fieldId | 0) !== targetField);
  placementQueued = queuedPlacements.length > 0;
  let lastField = activeFieldId;

  for (const q of ready) {
    pendingFieldId =
      q.fieldId == null ? activeFieldId : constrain(q.fieldId | 0, 0, 9);
    lastField = pendingFieldId;
    if (q.mode === 'stored') {
      if (!getStoredOtto(q.storedId)) continue;
      pendingStoredId = q.storedId;
      placeStoredOtto(q.x, q.y);
    } else {
      if (!q.stats) continue;
      pendingStats = { ...q.stats };
      pendingMaxHp = numberOr(q.maxHp, MAX_HP);
      pendingAssetIndex =
        q.assetIndex == null ? null : q.assetIndex;
      pendingName = cleanOttoName(q.name) || '';
      pendingFounder = q.founder === true;
      teamColorIndex = q.colorIndex == null ? 0 : q.colorIndex;
      placeNewOttoAt(q.x, q.y);
    }
  }

  if (cameraOff) {
    activeFieldId = lastField;
    manualFieldId = lastField;
    saveViewPreferences();
  }
  syncMe();
}

function cancelQueuedPlacement() {
  const wasActive = placementActive;
  const activeMode = placementMode;
  const activeStoredId = pendingStoredId;
  const queuedStored = queuedPlacements.filter(
    (q) => q.mode === 'stored'
  );
  const lastStoredId = queuedStored.length
    ? queuedStored[queuedStored.length - 1].storedId
    : null;

  placementActive = false;
  placementCancelHit = null;

  // Cancelling a drag only cancels that placement. Any already queued Ottos
  // stay queued and can still be committed at the next pause.
  if (wasActive) {
    if (activeMode === 'stored') {
      storageOpen = true;
      storageSelectedId = activeStoredId;
      storageDiscardArmed = false;
      allocationActive = false;
    } else {
      storageOpen = false;
      allocationActive = true;
      placementMode = 'new';
    }
    pendingStoredId = null;
    return;
  }

  const hadStored = queuedStored.length > 0;
  queuedPlacements = [];
  placementQueued = false;
  if (hadStored) {
    storageOpen = true;
    storageSelectedId = lastStoredId;
    storageDiscardArmed = false;
    allocationActive = false;
  } else {
    storageOpen = false;
    allocationActive = true;
    placementMode = 'new';
  }
  pendingStoredId = null;
  syncMe();
}

function startFromScratch() {
  if (ottos.length) return;
  storageOpen = false;
  storageSelectedId = null;
  colonySpawned = false;
  colonyLost = false;
  placementActive = false;
  resetAllocation();
}

function allocationAtMax(key) {
  if (key === 'hp') return false;
  const def = STAT_DEFS[key];
  if (!def) return false;
  const base = defaultStats()[key];
  return (
    base + allocationPoints[key] * allocationStepFor(key) >=
    def.max - 1e-6
  );
}

function allocationReductionPoints() {
  let total = 0;
  for (const key of Object.keys(allocationPoints)) {
    total += Math.max(0, -allocationPoints[key]);
  }
  return total;
}

function canReduceAllocation(key) {
  return (
    allocationPoints[key] > -5 &&
    allocationReductionPoints() < 10
  );
}

function adjustAllocation(key, dir) {
  if (dir < 0) {
    // Each stat can go five steps below base, but reductions can only grant
    // ten extra points in total.
    if (!canReduceAllocation(key)) return;
    allocationPoints[key] -= 1;
    allocationRemaining += 1;
  } else {
    if (allocationRemaining <= 0) return;
    if (allocationAtMax(key)) return;
    allocationPoints[key] += 1;
    allocationRemaining -= 1;
  }
}

function drawConnectionScreen() {
  if (shareConnected) return;

  push();
  noStroke();
  fill(4, 10, 16, 235);
  rect(0, 0, width, height);
  textAlign(CENTER, CENTER);
  fill(240, 252, 255, 235);
  textSize(constrain(width * 0.07, 20, 38));
  const connecting = shareStatus === 'connecting';
  text(connecting ? 'JOINING SHARED SPACE…' : 'SHARED SPACE DISCONNECTED', width / 2, height * 0.42);
  fill(180, 220, 240, 190);
  textSize(constrain(width * 0.035, 11, 16));
  text(
    connecting ? 'Keep the app open.' : 'Solo play is no longer available.',
    width / 2,
    height * 0.5
  );

  reconnectHit = null;
  if (!connecting) {
    const bw = Math.min(width - 60, 280);
    const bh = 54;
    const bx = width / 2 - bw / 2;
    const by = height * 0.58;
    reconnectHit = { x: bx, y: by, w: bw, h: bh };
    noFill();
    stroke(140, 230, 255, 120);
    strokeWeight(1);
    rect(bx, by, bw, bh, bh / 2);
    noStroke();
    fill(150, 235, 255, 220);
    textSize(15);
    text('RECONNECT', width / 2, by + bh / 2 + 1);
  } else {
    reconnectHit = null;
  }
  pop();
}

function drawAllocationScreen() {
  const s = constrain(width * 0.031, 10, 16);
  const panelW = Math.min(width - 16, 680);
  const panelH = Math.min(height - 20, 600);
  const panelX = (width - panelW) / 2;
  const panelY = (height - panelH) / 2;
  allocationHits = [];
  colorHits = [];
  allocationConfirmHit = null;
  allocationRandomizeHit = null;
  founderNameHit = null;
  fieldIdHit = null;
  cameraToggleHit = null;
  cameraStartHit = null;

  // Colours worn by living colonies are unavailable. If a colour became
  // occupied while the picker was open, move the selection to a free one.
  const usedColorIndexes = activeColonyColorIndexes();
  if (usedColorIndexes.has(teamColorIndex)) {
    const free = availableColorIndexes();
    if (free.length) teamColorIndex = free[0];
  }

  push();
  noStroke();
  fill(4, 10, 16, 240);
  rect(0, 0, width, height);
  fill(7, 14, 22, 245);
  rect(panelX, panelY, panelW, panelH, 16);
  stroke(140, 230, 255, 60);
  strokeWeight(1);
  noFill();
  rect(panelX, panelY, panelW, panelH, 16);
  noStroke();

  const pad = Math.max(12, s * 0.9);
  const headerH = Math.max(88, s * 5.6);
  const footerH = Math.max(58, s * 3.2);
  const contentY = panelY + headerH;
  const contentH = panelH - headerH - footerH;
  const leftW = Math.min(panelW * 0.42, 230);
  const rightX = panelX + leftW + pad;
  const rightW = panelW - leftW - pad * 2;

  fill(240, 252, 255, 240);
  textAlign(LEFT, TOP);
  textSize(Math.max(15, s * 1.1));
  text('CREATE YOUR OTTO', panelX + pad, panelY + 12);

  // Points-remaining box.
  const pointBoxW = Math.min(164, panelW * 0.36);
  const pointBoxH = Math.max(40, s * 2.5);
  const pointBoxX = panelX + panelW - pointBoxW - pad;
  const pointBoxY = panelY + 10;
  fill(255, 255, 255, 16);
  rect(pointBoxX, pointBoxY, pointBoxW, pointBoxH, 8);
  noFill();
  stroke(
    allocationRemaining === 0
      ? color(126, 255, 190, 180)
      : color(140, 230, 255, 110)
  );
  strokeWeight(1);
  rect(pointBoxX, pointBoxY, pointBoxW, pointBoxH, 8);
  noStroke();
  textAlign(CENTER, TOP);
  fill(150, 205, 230, 190);
  textSize(Math.max(8, s * 0.46));
  text(
    'POINTS REMAINING',
    pointBoxX + pointBoxW / 2,
    pointBoxY + 5
  );
  fill(
    allocationRemaining === 0
      ? color(126, 255, 190, 235)
      : color(240, 252, 255, 235)
  );
  textSize(Math.max(15, s * 1.35));
  text(
    String(allocationRemaining),
    pointBoxX + pointBoxW / 2,
    pointBoxY + pointBoxH * 0.36
  );

  // Founder/new name row under the title.
  const nameSize = Math.max(13, s * 0.9);
  const nameLabelSize = Math.max(10, s * 0.72);
  const nameCenterY = panelY + headerH - s * 1.4;

  textAlign(LEFT, CENTER);
  fill(150, 205, 230, 190);
  textSize(nameLabelSize);
  text('NAME:', panelX + pad, nameCenterY + 1);
  const nameX = panelX + pad + textWidth('NAME:') + s * 0.7;

  const editW = Math.max(40, s * 3.4);
  const editGap = s * 0.6;

  const controls = [
    {
      label: 'FIELD ' + activeFieldId,
      action: 'field',
      tone: [140, 230, 255],
    },
  ];

  textSize(s * 0.56);
  for (const control of controls) {
    control.w = textWidth(control.label) + 18;
  }
  const pillGap = s * 0.5;
  const totalControlsW =
    controls.reduce((sum, control) => sum + control.w, 0) +
    pillGap * Math.max(0, controls.length - 1);
  const controlX = panelX + panelW - pad - totalControlsW;
  const rightLimit = controlX;

  const nameMax = Math.max(
    s * 4,
    rightLimit - pillGap - nameX - editW - editGap
  );
  textSize(nameSize);
  fill(240, 252, 255, 235);
  const nameLabel = fitLogText(draftOttoName || 'Otto', nameMax);
  text(nameLabel, nameX, nameCenterY + 1);
  const editX = nameX + textWidth(nameLabel) + editGap;
  const editH = Math.max(18, s * 1.5);
  const editY = nameCenterY - editH / 2;

  noFill();
  stroke(140, 230, 255, 120);
  strokeWeight(1);
  rect(editX, editY, editW, editH, editH / 2);
  noStroke();
  fill(190, 235, 250, 220);
  textAlign(CENTER, CENTER);
  textSize(Math.max(9, s * 0.56));
  text('EDIT', editX + editW / 2, editY + editH / 2 + 1);

  let controlCursor = controlX;
  for (const control of controls) {
    const bx = controlCursor;
    const tone = control.tone;
    noFill();
    stroke(tone[0], tone[1], tone[2], 145);
    strokeWeight(1);
    rect(bx, editY, control.w, editH, editH / 2);
    noStroke();
    fill(tone[0], tone[1], tone[2], 220);
    textAlign(CENTER, CENTER);
    textSize(s * 0.56);
    text(control.label, bx + control.w / 2, editY + editH / 2 + 1);

    if (control.action === 'start') {
      cameraStartHit = { x: bx, y: editY, w: control.w, h: editH };
    } else if (control.action === 'toggle') {
      cameraToggleHit = { x: bx, y: editY, w: control.w, h: editH };
    } else {
      fieldIdHit = { x: bx, y: editY, w: control.w, h: editH };
    }
    controlCursor += control.w + pillGap;
  }
  textAlign(LEFT, TOP);

  founderNameHit = {
    x: panelX + pad,
    y: editY - 3,
    w: editX + editW - (panelX + pad),
    h: editH + 6,
  };

  // Left column: preview + colour picker, centred vertically beside the stats.
  const cols = 5;
  const swGap = leftW / cols;
  const swR = Math.min(9, swGap * 0.3);
  const swatchRows = Math.ceil(COLONY_COLORS.length / cols);
  const swatchH =
    Math.max(14, swR + 6) + (swatchRows - 1) * (swR * 2 + 8) + swR + 4;
  // Keep the preview inside the left column: width follows the sprite's aspect.
  const previewCap = Math.max(58, (leftW - 12) / 1.1);
  const previewH = Math.max(
    58,
    Math.min(
      150 + allocationPoints.size * 8,
      previewCap,
      Math.min(contentH * 0.58, 240) - 18
    )
  );
  const previewAreaH = previewH + 18;
  const leftGroupH = previewAreaH + 8 + swatchH;
  const leftOffset = Math.max(0, (contentH - leftGroupH) / 2);
  const previewBottom = contentY + leftOffset + previewAreaH;
  const previewCx = panelX + leftW / 2;

  // Founder/new tag sits above the preview sprite.
  const tagLabel = draftIsFounder ? 'FOUNDER' : 'NEW OTTO';
  const tagTone = [150, 220, 255];
  const tagH = Math.max(18, s * 1.5);
  textSize(s * 0.55);
  const tagW = textWidth(tagLabel) + 14;
  const tagX = previewCx - tagW / 2;
  const tagY = Math.max(
    contentY + 2,
    previewBottom - previewH - tagH - 8
  );
  if (draftIsFounder) {
    drawFounderPill(tagX, tagY, tagW, tagH, tagLabel, s * 0.55);
  } else {
    noStroke();
    fill(tagTone[0], tagTone[1], tagTone[2], 210);
    rect(tagX, tagY, tagW, tagH, tagH / 2);
    fill(6, 20, 26, 235);
    textAlign(CENTER, CENTER);
    textSize(s * 0.55);
    text(tagLabel, tagX + tagW / 2, tagY + tagH / 2 + 1);
  }

  fill(255, 255, 255, 16);
  ellipse(previewCx, previewBottom, previewH * 1.1, previewH * 0.3);
  drawOttoPreview(
    previewCx,
    previewBottom,
    previewH,
    COLONY_COLORS[teamColorIndex] || COLONY_COLORS[0],
    ottoAssets[pendingAssetIndex] || ottoAssetFor(nextOttoId)
  );

  const colorY = previewBottom + 8;
  fill(150, 200, 225, 180);
  textAlign(LEFT, CENTER);
  textSize(Math.max(9, s * 0.55));
  text('TEAM COLOUR', panelX + 6, colorY);

  const swCy0 = colorY + Math.max(14, swR + 6);
  for (let i = 0; i < COLONY_COLORS.length; i++) {
    const cx = panelX + swGap * ((i % cols) + 0.5);
    const cy = swCy0 + Math.floor(i / cols) * (swR * 2 + 8);
    const used = usedColorIndexes.has(i);

    if (used) {
      // Greyscale swatch with a slash: an active colony already wears it.
      noStroke();
      fill(96, 106, 120, 115);
      circle(cx, cy, swR * 2);
      stroke(168, 182, 196, 100);
      strokeWeight(1.2);
      line(
        cx - swR * 0.72,
        cy + swR * 0.72,
        cx + swR * 0.72,
        cy - swR * 0.72
      );
      noStroke();
      continue;
    }

    noStroke();
    fill(COLONY_COLORS[i][0], COLONY_COLORS[i][1], COLONY_COLORS[i][2], 230);
    circle(cx, cy, swR * 2);
    if (i === teamColorIndex) {
      noFill();
      stroke(255, 255, 255, 220);
      strokeWeight(2);
      circle(cx, cy, swR * 2 + 7);
      noStroke();
    }
    colorHits.push({
      x: cx - swR - 5,
      y: cy - swR - 5,
      w: swR * 2 + 10,
      h: swR * 2 + 10,
      index: i,
    });
  }

  // Right column: stat rows.
  const keys = ['attack', 'speed', 'size', 'sight', 'aggression', 'hp'];
  const labels = ['ATTACK', 'SPEED', 'SIZE', 'SIGHT', 'AGGRESSION', 'HP'];
  const stats = statsFromAllocation(allocationPoints);
  const rowH = Math.min(s * 4.6, (contentH - 20) / 6);
  const rowsY = contentY + (contentH - rowH * 6) / 2;

  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const points = allocationPoints[key];
    const y = rowsY + i * rowH;
    const cy = y + rowH / 2;
    let value;
    if (key === 'hp') value = String(maxHpFromAllocation(allocationPoints));
    else if (key === 'speed') value = stats.speed.toFixed(1);
    else if (key === 'size') value = stats.size.toFixed(2);
    else value = String(stats[key]);

    fill(170, 215, 235, 190);
    textAlign(LEFT, CENTER);
    textSize(Math.max(9, s * 0.6));
    const delta =
      points > 0 ? ` +${points}` : points < 0 ? ` ${points}` : '';
    text(labels[i] + delta, rightX, cy);

    fill(240, 252, 255, 230);
    textAlign(RIGHT, CENTER);
    textSize(Math.max(10, s * 0.66));
    text(value, rightX + rightW - s * 6.4, cy);

    const bw = s * 2.2;
    const bh = Math.min(s * 1.6, rowH * 0.7);
    const by = cy - bh / 2;
    const minusX = rightX + rightW - s * 5.6;
    const plusX = rightX + rightW - s * 3.1;

    for (const [bx, label, dir] of [
      [minusX, '−', -1],
      [plusX, '+', 1],
    ]) {
      const active =
        dir < 0
          ? canReduceAllocation(key)
          : allocationRemaining > 0 && !allocationAtMax(key);
      noFill();
      stroke(active ? color(140, 230, 255, 120) : color(80, 100, 115, 80));
      strokeWeight(1);
      rect(bx, by, bw, bh, bh / 2);
      noStroke();
      fill(active ? color(150, 235, 255, 220) : color(100, 120, 135, 120));
      textAlign(CENTER, CENTER);
      textSize(s * 0.78);
      text(label, bx + bw / 2, by + bh / 2 + 1);
      if (active) allocationHits.push({ x: bx, y: by, w: bw, h: bh, key, dir });
    }
  }

  // Footer: randomize and confirm buttons.
  const confirmH = Math.max(50, s * 2.6);
  const by = panelY + panelH - confirmH - 14;
  const totalW = panelW - pad * 2;
  const gap = Math.max(8, s * 0.7);
  const randomizeW = Math.min(190, totalW * 0.34);
  const randomizeX = panelX + pad;
  const confirmX = randomizeX + randomizeW + gap;
  const confirmW = totalW - randomizeW - gap;
  const ready = allocationRemaining === 0;
  const windowOpen = placementWindowOpen();
  const canConfirm = ready;

  allocationRandomizeHit = {
    x: randomizeX,
    y: by,
    w: randomizeW,
    h: confirmH,
  };
  allocationConfirmHit = {
    x: confirmX,
    y: by,
    w: confirmW,
    h: confirmH,
    enabled: canConfirm,
  };

  noFill();
  stroke(255, 205, 120, 150);
  strokeWeight(1);
  rect(randomizeX, by, randomizeW, confirmH, confirmH / 2);
  noStroke();
  fill(255, 220, 150, 225);
  textAlign(CENTER, CENTER);
  textSize(Math.max(10, s * 0.72));
  text('RANDOMIZE', randomizeX + randomizeW / 2, by + confirmH / 2 + 1);

  noFill();
  stroke(canConfirm ? color(126, 255, 190, 180) : color(80, 100, 115, 90));
  strokeWeight(1);
  rect(confirmX, by, confirmW, confirmH, confirmH / 2);
  noStroke();
  fill(canConfirm ? color(126, 255, 190, 230) : color(100, 120, 135, 150));
  textAlign(CENTER, CENTER);
  textSize(Math.max(11, s * 0.82));
  const confirmLabel = !ready
    ? `SPEND ${allocationRemaining} POINTS`
    : windowOpen
    ? 'CONFIRM & PLACE'
    : 'QUEUE PLACEMENT';
  text(confirmLabel, confirmX + confirmW / 2, by + confirmH / 2 + 1);

  pop();
}

function placementDragHome() {
  return { x: width / 2, y: height * 0.6 };
}

function placementDragGap() {
  return constrain(height * 0.02, 10, 24);
}

function placementPreviewHeight(info) {
  const base = Math.max(80, Math.min(width, height) * 0.22);
  return base * Math.max(0.4, info && info.size ? info.size : 1);
}

function placementGroundScaleAt(sx, sy) {
  let groundScale = Math.max(1, Math.min(width, height) * 0.07);
  if (field.ok) {
    const spot = screenToField(sx, sy);
    if (spot) {
      groundScale = constrain(fieldScreenScale(spot.x, spot.y).avg, 4, 200);
    }
  }
  return groundScale;
}

function placementGroundHeightAt(sx, sy, info) {
  const size = Math.max(0.4, info && info.size ? info.size : 1);
  return OTTO_UNITS_TALL * size * placementGroundScaleAt(sx, sy);
}

function placementCurrentHeightAt(sx, sy, info) {
  const homeH = placementPreviewHeight(info);
  const dragH = placementGroundHeightAt(sx, sy, info);
  return lerp(homeH, dragH, placementSizeT);
}

function resetPlacementDrag() {
  const home = placementDragHome();
  placementDragActive = false;
  placementDragReturning = false;
  placementDragX = home.x;
  placementDragY = home.y;
  placementDragVX = 0;
  placementDragTilt = 0;
  placementDragTiltVel = 0;
  placementDragFacing = 1;
  placementDragMoved = false;
  placementDragLastX = home.x;
  placementDragLastAt = millis();
  placementDragGrabDX = 0;
  placementDragGrabDY = 0;
  placementDragPointerX = home.x;
  placementDragPointerY = home.y;
  placementSizeT = 0;
  placementSizeTarget = 0;
}

function placementPreviewInfo() {
  if (placementMode === 'stored') {
    const o = getStoredOtto(pendingStoredId);
    if (!o) return null;
    return {
      size: o.stats.size || 1,
      color: COLONY_COLORS[teamColorIndex] || COLONY_COLORS[0],
      fire: hasMutation(o, 'fire'),
      regen: hasMutation(o, 'regen'),
      asset:
        o.assetIndex == null
          ? ottoAssetFor(o.id)
          : ottoAssets[o.assetIndex] || ottoAssetFor(o.id),
    };
  }
  if (!pendingStats) return null;
  return {
    size: pendingStats.size || 1,
    color: COLONY_COLORS[teamColorIndex] || COLONY_COLORS[0],
    fire: false,
    regen: false,
    asset: ottoAssets[pendingAssetIndex] || ottoAssetFor(nextOttoId),
  };
}

function placementDragMetrics() {
  const info = placementPreviewInfo();
  if (!info) return null;

  let x = placementDragX;
  let y = placementDragY;
  let groundScale = Math.max(1, Math.min(width, height) * 0.07);

  if (field.ok) {
    const spot = screenToField(x, y);
    if (spot) {
      const p = fieldToScreen(spot.x, spot.y);
      if (isFinite(p.x) && isFinite(p.y)) {
        x = p.x;
        y = p.y;
        groundScale = constrain(
          fieldScreenScale(spot.x, spot.y).avg,
          4,
          200
        );
      }
    }
  }

  const homeH = placementPreviewHeight(info);
  const dragH =
    OTTO_UNITS_TALL *
    Math.max(0.4, info && info.size ? info.size : 1) *
    groundScale;
  const h = lerp(homeH, dragH, placementSizeT);
  const w = h * (OTTO_CROP.w / OTTO_CROP.h);
  return { info, x, y, w, h, groundScale, homeH, dragH };
}

function placementDragHitRect() {
  const m = placementDragMetrics();
  if (!m) return null;
  return {
    x: m.x - m.w * 0.65,
    y: m.y - m.h * 1.2,
    w: m.w * 1.3,
    h: m.h * 1.35,
  };
}

function screenInsideField(sx, sy) {
  if (!field.ok || fieldLock < 0.05) return false;
  const f = screenToField(sx, sy);
  return !!f && Math.abs(f.x) <= FIELD_HALF && Math.abs(f.y) <= FIELD_HALF;
}

function attemptPlacementAtScreen(sx, sy) {
  if (!screenInsideField(sx, sy)) return false;

  const stored =
    placementMode === 'stored' ? getStoredOtto(pendingStoredId) : null;
  if (placementMode === 'stored' && !stored) {
    placementActive = false;
    resetPlacementDrag();
    return true;
  }
  if (placementMode !== 'stored' && !pendingStats) {
    placementActive = false;
    resetPlacementDrag();
    return true;
  }

  const f = screenToField(sx, sy);
  const margin = Math.max(
    0.8,
    1.5 *
      (stored
        ? stored.stats.size
        : pendingStats
        ? pendingStats.size
        : 1)
  );
  const spot = clampToField(f.x, f.y, margin);
  const targetField = activeFieldId | 0;

  if (!placementWindowOpen()) {
    if (placementMode === 'stored' && stored) {
      queuedPlacements = queuedPlacements.filter(
        (q) => q.mode !== 'stored' || q.storedId !== stored.id
      );
    }
    const founderAlreadyExists =
      ottos.some((o) => ottoIsFounder(o)) ||
      storedOttos.some((o) => ottoIsFounder(o)) ||
      queuedPlacements.some((q) => {
        if (q.mode === 'new') return q.founder === true;
        const queuedStored = getStoredOtto(q.storedId);
        return !!queuedStored && ottoIsFounder(queuedStored);
      });
    queuedPlacements.push({
      x: spot.x,
      y: spot.y,
      mode: placementMode,
      storedId: stored ? stored.id : null,
      fieldId: targetField,
      stats: stored ? null : pendingStats ? { ...pendingStats } : null,
      maxHp: stored ? null : pendingMaxHp,
      assetIndex: stored ? null : pendingAssetIndex,
      name: stored ? '' : pendingName,
      founder:
        stored || founderAlreadyExists ? false : pendingFounder === true,
      colorIndex: stored ? null : teamColorIndex,
    });
    placementQueued = true;
    placementActive = false;
    resetPlacementDrag();
    syncMe();
    return true;
  }

  pendingFieldId = targetField;
  if (placementMode === 'stored') {
    placeStoredOtto(spot.x, spot.y);
  } else {
    placeNewOttoAt(spot.x, spot.y);
  }
  return true;
}

function startPlacementDrag(sx, sy) {
  placementDragActive = true;
  placementDragReturning = false;
  placementDragMoved = false;
  placementDragStartX = sx;
  placementDragStartY = sy;
  placementDragLastX = sx;
  placementDragLastAt = millis();
  placementDragVX = 0;
  placementDragTiltVel = 0;
  placementDragGrabDX = constrain(placementDragX - sx, -20, 20);
  const info = placementPreviewInfo();
  placementDragGrabDY =
    placementCurrentHeightAt(sx, sy, info) + placementDragGap();
  placementDragX = sx + placementDragGrabDX;
  placementDragY = sy + placementDragGrabDY;
  placementDragPointerX = sx;
  placementDragPointerY = sy;
  placementSizeTarget = 1;
}

function updatePlacementDrag(dt) {
  if (!placementActive) {
    placementDragActive = false;
    placementDragReturning = false;
    placementSizeT = 0;
    placementSizeTarget = 0;
    return;
  }

  if (placementDragActive) placementSizeTarget = 1;
  else placementSizeTarget = 0;
  const sizeK = 1 - Math.exp(-dt / 0.12);
  placementSizeT += (placementSizeTarget - placementSizeT) * sizeK;
  if (Math.abs(placementSizeT - placementSizeTarget) < 0.002) {
    placementSizeT = placementSizeTarget;
  }

  const home = placementDragHome();
  if (placementDragActive) {
    placementDragVX *= Math.exp(-dt * 5);
    const target = -placementDragVX * 0.0018;
    placementDragTiltVel += (target - placementDragTilt) * 60 * dt;
    placementDragTiltVel *= Math.exp(-dt * 4.5);
    placementDragTilt += placementDragTiltVel * dt;
    if (placementDragVX < -12) placementDragFacing = -1;
    else if (placementDragVX > 12) placementDragFacing = 1;

    const info = placementPreviewInfo();
    placementDragX = placementDragPointerX + placementDragGrabDX;
    placementDragY =
      placementDragPointerY +
      placementCurrentHeightAt(
        placementDragPointerX,
        placementDragPointerY,
        info
      ) +
      placementDragGap();
  } else if (placementDragReturning) {
    const k = 1 - Math.exp(-dt / 0.14);
    placementDragX = lerp(placementDragX, home.x, k);
    placementDragY = lerp(placementDragY, home.y, k);
    placementDragTilt += (0 - placementDragTilt) * Math.min(1, dt * 10);
    placementDragTiltVel *= Math.exp(-dt * 12);
    if (Math.hypot(placementDragX - home.x, placementDragY - home.y) < 1.2) {
      placementDragReturning = false;
      placementDragX = home.x;
      placementDragY = home.y;
      placementDragTilt = 0;
      placementDragTiltVel = 0;
    }
  } else {
    placementDragX = home.x;
    placementDragY = home.y;
    placementDragTilt *= Math.exp(-dt * 10);
    placementDragTiltVel *= Math.exp(-dt * 10);
    placementDragVX *= Math.exp(-dt * 6);
  }
}

function placementDragPose() {
  const m = placementDragMetrics();
  if (!m) return null;

  // Swing around the finger's contact point, not the Otto's feet. At rest the
  // virtual hinge sits one gap above the top of the Otto.
  const usePointer = placementDragActive || placementDragReturning;
  const pivotX = usePointer ? placementDragPointerX : m.x;
  const pivotY = usePointer
    ? placementDragPointerY
    : m.y - m.h - placementDragGap();
  const dx = m.x - pivotX;
  const dy = m.y - pivotY;
  const cos = Math.cos(placementDragTilt);
  const sin = Math.sin(placementDragTilt);
  return {
    m,
    pivotX,
    pivotY,
    x: pivotX + dx * cos - dy * sin,
    y: pivotY + dx * sin + dy * cos,
  };
}

function drawPlacementDragOtto() {
  const pose = placementDragPose();
  if (!pose) return;
  const m = pose.m;
  const ctx = drawingContext;

  ctx.save();
  ctx.globalAlpha = 0.32;
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.beginPath();
  ctx.ellipse(
    pose.x,
    pose.y,
    Math.max(8, m.w * 0.36),
    Math.max(3, m.w * 0.36 * 0.3),
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();
  ctx.restore();

  if (screenInsideField(pose.x, pose.y)) {
    ctx.save();
    ctx.strokeStyle = 'rgba(126, 255, 190, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(
      pose.x,
      pose.y,
      Math.max(10, m.w * 0.48),
      Math.max(4, m.w * 0.48 * 0.3),
      0,
      0,
      Math.PI * 2
    );
    ctx.stroke();
    ctx.restore();
  }

  // The centre preview is large at rest. When grabbed it shrinks smoothly to
  // the field scale under the finger; the ground point rises with the size.
  const previewScale =
    m.h / (OTTO_UNITS_TALL * Math.max(0.001, m.info.size) * 1.012);
  drawOttoAt(
    pose.x,
    pose.y,
    m.info.size,
    0.96,
    placementDragFacing,
    0.12,
    1,
    m.info.color,
    m.info.asset,
    previewScale,
    placementDragTilt,
    m.info.fire,
    0,
    m.info.regen,
    0
  );
}

function drawPlacementPrompt() {
  if (!shareConnected || !placementActive || spectateMode) return;

  const s = constrain(width * 0.031, 10, 16);
  const windowOpen = placementWindowOpen();
  const fieldReady = field.ok && fieldLock > 0.05;

  push();
  noStroke();
  fill(4, 10, 16, 130);
  rect(0, 0, width, height);

  textAlign(CENTER, CENTER);
  fill(240, 252, 255, 235);
  textSize(constrain(width * 0.06, 18, 30));
  text('DRAG TO PLACE', width / 2, height * 0.16);

  fill(170, 215, 235, 210);
  textSize(constrain(width * 0.033, 10, 16));
  const sub = !cameraOff && !window.cameraEnabled
    ? 'TAP TO START THE CAMERA'
    : !fieldReady
    ? 'SHOW THE CENTER ARUCO MARKER'
    : !windowOpen
    ? 'RELEASE TO QUEUE FOR NEXT PAUSE'
    : 'RELEASE INSIDE THE FIELD';
  text(sub, width / 2, height * 0.16 + s * 2.2);

  drawPlacementDragOtto();
  drawPlacementCancel(s, height - 24);
  pop();
}

function drawPlacementCancel(s, messageTop) {
  textSize(s * 0.7);
  const cancelW = textWidth('CANCEL') + 28;
  const cancelH = s * 2.1;
  const cancelX = width / 2 - cancelW / 2;
  const cancelY = messageTop - cancelH - 8;
  placementCancelHit = {
    x: cancelX,
    y: cancelY,
    w: cancelW,
    h: cancelH,
  };

  noFill();
  stroke(255, 200, 110, 140);
  strokeWeight(1);
  rect(cancelX, cancelY, cancelW, cancelH, cancelH / 2);
  noStroke();
  fill(255, 220, 150, 230);
  textAlign(CENTER, CENTER);
  text('CANCEL', width / 2, cancelY + cancelH / 2 + 1);
}

function drawQueuedPlacementPrompt() {
  push();
  noStroke();
  const s = constrain(width * 0.031, 10, 16);
  const count = queuedPlacements.length;
  const fields = [
    ...new Set(queuedPlacements.map((q) => numberOr(q.fieldId, activeFieldId) | 0)),
  ];
  const fieldLabel =
    fields.length === 1 ? ` IN FIELD ${fields[0]}` : '';
  const countLabel = count === 1 ? '1 OTTO' : `${count} OTTO`;
  const msg = `${countLabel} QUEUED${fieldLabel} · NEXT PAUSE`;
  textAlign(CENTER, CENTER);
  textSize(s * 0.8);
  const w = textWidth(msg) + 36;
  const h = s * 2.6;
  const x = width / 2 - w / 2;
  const y = height - h - 28;

  fill(4, 10, 16, 205);
  rect(x, y, w, h, h / 2);
  fill(126, 255, 190, 230);
  text(msg, width / 2, y + h / 2 + 1);
  fill(140, 210, 230, 185);
  textSize(Math.max(8, s * 0.5));
  text('OPEN STORAGE TO QUEUE MORE', width / 2, y + h + s * 0.8);
  drawPlacementCancel(s, y);
  pop();
}

function drawColonyLostScreen() {
  push();
  noStroke();
  fill(4, 10, 16, 225);
  rect(0, 0, width, height);
  textAlign(CENTER, CENTER);
  fill(255, 150, 150, 235);
  textSize(constrain(width * 0.075, 24, 42));
  text('COLONY LOST', width / 2, height * 0.4);
  fill(180, 220, 240, 190);
  textSize(constrain(width * 0.035, 11, 16));
  text('All of your Ottos are gone.', width / 2, height * 0.48);

  const bw = Math.min(width - 60, 280);
  const bh = 54;
  const bx = width / 2 - bw / 2;
  const by = height * 0.56;
  failRetryHit = { x: bx, y: by, w: bw, h: bh };
  noFill();
  stroke(255, 200, 110, 160);
  strokeWeight(1);
  rect(bx, by, bw, bh, bh / 2);
  noStroke();
  fill(255, 220, 150, 230);
  textSize(15);
  text('RETRY WITH A NEW OTTO', width / 2, by + bh / 2 + 1);
  pop();
}

function storedAssetFor(o) {
  return o.assetIndex == null
    ? ottoAssetFor(o.id)
    : ottoAssets[o.assetIndex] || ottoAssetFor(o.id);
}

function openStorage() {
  ottoPromptOpen = false;
  ottoPromptArmed = false;
  storageOpen = true;
  storageDismissed = false;
  storageSelectedId = null;
  storagePage = 0;
  storageDiscardArmed = false;
  if (examineClone) dismissExamine();
}

function closeStorage() {
  storageOpen = false;
  storageDismissed = true;
  storageSelectedId = null;
  storageDiscardArmed = false;
}

function drawStoragePanel() {
  storageHits = [];
  storageCloseHit = null;
  storageNewHit = null;
  storageBackHit = null;
  storagePlaceHit = null;
  storageDiscardHit = null;
  storagePrevHit = null;
  storageNextHit = null;

  const s = constrain(width * 0.031, 10, 16);
  const pad = Math.max(12, s * 0.9);
  const panelW = Math.min(width - 20, 760);
  const panelH = Math.min(height - 40, 620);
  const panelX = (width - panelW) / 2;
  const panelY = (height - panelH) / 2;

  push();
  noStroke();
  fill(4, 10, 16, 155);
  rect(0, 0, width, height);
  fill(7, 14, 22, 220);
  rect(panelX, panelY, panelW, panelH, 16);
  stroke(140, 230, 255, 55);
  strokeWeight(1);
  noFill();
  rect(panelX, panelY, panelW, panelH, 16);
  noStroke();

  const headerH = Math.max(50, s * 3.2);
  const footerH = Math.max(58, s * 3.4);
  fill(240, 252, 255, 235);
  textAlign(LEFT, TOP);
  textSize(Math.max(15, s * 1.1));
  text('OTTO STORAGE', panelX + pad, panelY + 12);
  fill(126, 255, 190, 200);
  textSize(Math.max(10, s * 0.62));
  text(
    `${storedOttos.length} STORED${
      queuedPlacements.length ? ` · ${queuedPlacements.length} QUEUED` : ''
    }`,
    panelX + pad,
    panelY + 12 + s * 1.55
  );

  const closeSize = Math.max(34, s * 2.2);
  const closeX = panelX + panelW - closeSize - 8;
  const closeY = panelY + 8;
  storageCloseHit = { x: closeX, y: closeY, w: closeSize, h: closeSize };
  noFill();
  stroke(140, 230, 255, 110);
  strokeWeight(1);
  circle(closeX + closeSize / 2, closeY + closeSize / 2, closeSize);
  stroke(180, 240, 255, 220);
  strokeWeight(1.6);
  const cross = closeSize * 0.24;
  const ccx = closeX + closeSize / 2;
  const ccy = closeY + closeSize / 2;
  line(ccx - cross, ccy - cross, ccx + cross, ccy + cross);
  line(ccx + cross, ccy - cross, ccx - cross, ccy + cross);
  noStroke();

  const contentX = panelX + pad;
  const contentY = panelY + headerH;
  const contentW = panelW - pad * 2;
  const contentH = panelH - headerH - footerH;
  const footerY = panelY + panelH - footerH;

  if (storageSelectedId != null && !getStoredOtto(storageSelectedId)) {
    storageSelectedId = null;
    storageDiscardArmed = false;
  }
  const selected = getStoredOtto(storageSelectedId);
  if (selected) {
    drawStorageDetail(
      selected,
      contentX,
      contentY,
      contentW,
      contentH,
      footerY,
      footerH,
      s
    );
  } else {
    drawStorageGrid(
      contentX,
      contentY,
      contentW,
      contentH,
      footerY,
      footerH,
      s
    );
  }
  pop();
}

function drawStoragePill(bx, by, bw, bh, label, enabled, tone) {
  const c = enabled ? tone : [90, 105, 120];
  noFill();
  stroke(c[0], c[1], c[2], enabled ? 170 : 90);
  strokeWeight(1);
  rect(bx, by, bw, bh, bh / 2);
  noStroke();
  fill(c[0], c[1], c[2], enabled ? 230 : 140);
  textAlign(CENTER, CENTER);
  textSize(Math.max(10, bh * 0.32));
  text(label, bx + bw / 2, by + bh / 2 + 1);
}

function drawStorageGrid(
  contentX,
  contentY,
  contentW,
  contentH,
  footerY,
  footerH,
  s
) {
  if (!storedOttos.length) {
    fill(180, 220, 240, 170);
    textAlign(CENTER, CENTER);
    textSize(Math.max(12, s * 0.85));
    text('NO STORED OTTOS', width / 2, contentY + contentH * 0.42);
    textSize(Math.max(10, s * 0.62));
    text(
      'STORE AN OTTO DURING A PAUSE',
      width / 2,
      contentY + contentH * 0.42 + s * 1.4
    );
  }

  const gap = Math.max(8, s * 0.7);
  const cols = width > 620 ? 4 : 3;
  const rows = Math.max(
    1,
    Math.min(3, Math.floor((contentH + gap) / (120 + gap)))
  );
  const cardW = (contentW - gap * (cols - 1)) / cols;
  const cardH = (contentH - gap * (rows - 1)) / rows;
  const perPage = cols * rows;
  const pageCount = Math.max(1, Math.ceil(storedOttos.length / perPage));
  storagePage = constrain(storagePage, 0, pageCount - 1);
  const start = storagePage * perPage;
  const list = storedOttos.slice(start, start + perPage);
  const color = COLONY_COLORS[teamColorIndex] || COLONY_COLORS[0];

  for (let i = 0; i < list.length; i++) {
    const o = list[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const bx = contentX + col * (cardW + gap);
    const by = contentY + row * (cardH + gap);
    storageHits.push({ x: bx, y: by, w: cardW, h: cardH, id: o.id });

    fill(255, 255, 255, 14);
    rect(bx, by, cardW, cardH, 10);
    noFill();
    stroke(140, 230, 255, 55);
    strokeWeight(1);
    rect(bx, by, cardW, cardH, 10);
    noStroke();

    const previewH = Math.min(cardH * 0.5, 90);
    drawOttoPreview(
      bx + cardW / 2,
      by + cardH - 32,
      previewH,
      color,
      storedAssetFor(o),
      hasMutation(o, 'fire'),
      hasMutation(o, 'regen')
    );
    fill(240, 252, 255, 225);
    textAlign(CENTER, CENTER);
    textSize(Math.max(9, s * 0.55));
    text(
      fitLogText(ottoDisplayName(o), cardW - 10),
      bx + cardW / 2,
      by + cardH - 20
    );
    fill(126, 255, 190, 190);
    textSize(Math.max(9, s * 0.5));
    text(
      `HP ${Math.round(o.hp)}/${o.maxHp}`,
      bx + cardW / 2,
      by + cardH - 8
    );
  }

  const by = footerY + 8;
  const bh = footerH - 16;
  storageNewHit = null;
  if (!ottos.length) {
    const newW = Math.min(220, contentW * 0.55);
    storageNewHit = { x: contentX, y: by, w: newW, h: bh };
    drawStoragePill(
      contentX,
      by,
      newW,
      bh,
      'NEW OTTO',
      true,
      [255, 205, 120]
    );
  }

  if (pageCount > 1) {
    const arrowW = Math.max(34, s * 2.2);
    const nextX = contentX + contentW - arrowW;
    const prevX = nextX - arrowW - 8;
    storagePrevHit = { x: prevX, y: by, w: arrowW, h: bh };
    storageNextHit = { x: nextX, y: by, w: arrowW, h: bh };
    drawStoragePill(
      prevX,
      by,
      arrowW,
      bh,
      '<',
      storagePage > 0,
      [140, 230, 255]
    );
    drawStoragePill(
      nextX,
      by,
      arrowW,
      bh,
      '>',
      storagePage < pageCount - 1,
      [140, 230, 255]
    );
    fill(150, 200, 225, 180);
    textAlign(CENTER, CENTER);
    textSize(Math.max(9, s * 0.55));
    text(
      `${storagePage + 1}/${pageCount}`,
      prevX - 12,
      by + bh / 2 + 1
    );
  }
}

function drawStorageDetail(
  o,
  contentX,
  contentY,
  contentW,
  contentH,
  footerY,
  footerH,
  s
) {
  const wide = width > 600;
  const color = COLONY_COLORS[teamColorIndex] || COLONY_COLORS[0];
  const previewW = wide ? contentW * 0.4 : contentW;
  const previewHArea = wide ? contentH : contentH * 0.48;
  const previewH = Math.max(
    50,
    Math.min(wide ? 210 : 150, previewHArea - 28, previewW - 24)
  );
  const previewCx = contentX + previewW / 2;
  const groundY = contentY + previewHArea - 14;

  fill(240, 252, 255, 225);
  textAlign(CENTER, TOP);
  textSize(Math.max(12, s * 0.82));
  text(
    fitLogText(
      `${ottoDisplayName(o)}${ottoIsFounder(o) ? ' · FOUNDER' : ''}`,
      previewW
    ),
    previewCx,
    contentY + 2
  );
  drawOttoPreview(
    previewCx,
    groundY,
    previewH,
    color,
    storedAssetFor(o),
    hasMutation(o, 'fire'),
    hasMutation(o, 'regen')
  );

  const rows = [
    ['ATTACK', o.stats.attack],
    ['SPEED', o.stats.speed.toFixed(1)],
    ['SIZE', o.stats.size.toFixed(2)],
    ['SIGHT', o.stats.sight],
    ['AGGRESSION', o.stats.aggression],
    ['HP', `${Math.max(0, Math.round(o.hp))}/${o.maxHp || MAX_HP}`],
    ['ENERGY', Math.round(o.energy)],
    ['FIELD', o.fieldId | 0],
  ];

  let statsX;
  let statsY;
  let statsW;
  let rowH;
  if (wide) {
    statsX = contentX + previewW + 12;
    statsY = contentY + 6;
    statsW = contentW - previewW - 12;
    rowH = Math.min(s * 2.7, (contentH - 20) / rows.length);
  } else {
    statsX = contentX;
    statsY = contentY + previewHArea + 4;
    statsW = contentW;
    rowH = Math.min(
      s * 2.1,
      (contentH - previewHArea - 10) / rows.length
    );
  }

  for (let i = 0; i < rows.length; i++) {
    const cy = statsY + i * rowH + rowH / 2;
    fill(170, 215, 235, 185);
    textAlign(LEFT, CENTER);
    textSize(Math.max(9, s * 0.58));
    text(rows[i][0], statsX, cy);
    fill(240, 252, 255, 230);
    textAlign(RIGHT, CENTER);
    textSize(Math.max(10, s * 0.64));
    text(String(rows[i][1]), statsX + statsW, cy);
  }

  const by = footerY + 8;
  const bh = footerH - 16;
  const gap = 8;
  const bw = (contentW - gap * 2) / 3;

  storageBackHit = { x: contentX, y: by, w: bw, h: bh };
  drawStoragePill(contentX, by, bw, bh, 'BACK', true, [140, 230, 255]);

  const windowOpen = placementWindowOpen();
  const canPlace = true;
  const placeLabel = windowOpen ? 'PLACE OTTO' : 'QUEUE OTTO';
  storagePlaceHit = { x: contentX + bw + gap, y: by, w: bw, h: bh };
  drawStoragePill(
    contentX + bw + gap,
    by,
    bw,
    bh,
    placeLabel,
    canPlace,
    [126, 255, 190]
  );

  storageDiscardHit = {
    x: contentX + (bw + gap) * 2,
    y: by,
    w: bw,
    h: bh,
  };
  drawStoragePill(
    storageDiscardHit.x,
    by,
    bw,
    bh,
    storageDiscardArmed ? 'DISCARD?' : 'DISCARD',
    true,
    [255, 150, 120]
  );
}

function handleStoragePress() {
  if (hitRect(storageCloseHit, mouseX, mouseY)) {
    closeStorage();
    return;
  }

  const selected = getStoredOtto(storageSelectedId);
  if (selected) {
    if (hitRect(storageBackHit, mouseX, mouseY)) {
      storageSelectedId = null;
      storageDiscardArmed = false;
      return;
    }
    if (hitRect(storagePlaceHit, mouseX, mouseY)) {
      storageOpen = false;
      storageSelectedId = selected.id;
      storageDiscardArmed = false;
      pendingStoredId = selected.id;
      pendingFieldId = activeFieldId;
      allocationActive = false;
      placementActive = true;
      placementMode = 'stored';
      resetPlacementDrag();
      return;
    }
    if (hitRect(storageDiscardHit, mouseX, mouseY)) {
      if (!storageDiscardArmed) {
        storageDiscardArmed = true;
      } else {
        removeStoredOtto(selected.id);
        storageSelectedId = null;
        storageDiscardArmed = false;
      }
      return;
    }
    return;
  }

  if (hitRect(storageNewHit, mouseX, mouseY)) {
    closeStorage();
    startFromScratch();
    return;
  }
  if (hitRect(storagePrevHit, mouseX, mouseY)) {
    storagePage = Math.max(0, storagePage - 1);
    return;
  }
  if (hitRect(storageNextHit, mouseX, mouseY)) {
    storagePage += 1;
    return;
  }

  for (const hit of storageHits) {
    if (hitRect(hit, mouseX, mouseY)) {
      storageSelectedId = hit.id;
      storageDiscardArmed = false;
      return;
    }
  }
}

function drawLobbyOverlays() {
  placementCancelHit = null;
  if (!shareConnected) {
    drawConnectionScreen();
    return;
  }
  if (spectateMode) return;
  if (storageOpen) drawStoragePanel();
  else if (allocationActive) drawAllocationScreen();
  else if (placementQueued && !placementActive) drawQueuedPlacementPrompt();
  else if (colonyLost) drawColonyLostScreen();
}

function drawWaiting(now) {
  background(5, 8, 12);

  const titleY = height * 0.52;
  const logoSize = constrain(min(width, height) * 0.22, 80, 160);
  if (logoImg) {
    imageMode(CENTER);
    image(logoImg, width / 2, titleY - logoSize * 0.72, logoSize, logoSize);
    imageMode(CORNER);
  }

  noStroke();
  fill(235, 250, 255, 230);
  textAlign(CENTER, CENTER);
  textSize(constrain(width * 0.075, 22, 44));
  text('OTTO', width / 2, titleY);

  fill(130, 200, 225, 200);
  textSize(constrain(width * 0.034, 11, 16));
  text(
    window.cameraEnabled
      ? 'STARTING CAMERA...'
      : 'START CAMERA OR USE BOARD VIEW',
    width / 2,
    titleY + min(width, height) * 0.1
  );
}

// ------------------------------------------------------------- colony colours

function rgbColor(c) {
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

function colonyColorMap() {
  const ids = new Set();

  if (window.shareClientId) ids.add(window.shareClientId);
  if (typeof guests !== 'undefined' && Array.isArray(guests)) {
    for (const g of guests) if (g && g.id) ids.add(g.id);
  }
  for (const r of remote.values()) {
    if (r.client && !r.dev) ids.add(r.client);
  }

  const sorted = [...ids].sort();
  const map = new Map();
  for (let i = 0; i < sorted.length; i++) {
    map.set(sorted[i], COLONY_COLORS[i % COLONY_COLORS.length]);
  }
  return map;
}

function colonyColorFor(clientId) {
  if (!clientId) return COLONY_COLORS[teamColorIndex] || COLONY_COLORS[0];

  if (window.shareClientId && clientId === window.shareClientId) {
    return COLONY_COLORS[teamColorIndex] || COLONY_COLORS[0];
  }

  if (Array.isArray(guests)) {
    const g = guests.find((entry) => entry && entry.id === clientId);
    if (
      g &&
      typeof g.colorIndex === 'number' &&
      g.colorIndex >= 0 &&
      COLONY_COLORS[g.colorIndex]
    ) {
      return COLONY_COLORS[g.colorIndex];
    }
  }

  return colonyColorMap().get(clientId) || COLONY_COLORS[0];
}

// Colours already worn by a living colony. The create screen greys these out
// so two phones cannot pick the same swatch.
function activeColonyColorIndexes() {
  const used = new Set();
  const addIndex = (index) => {
    if (
      typeof index === 'number' &&
      index >= 0 &&
      index < COLONY_COLORS.length
    ) {
      used.add(index);
    }
  };

  // Prefer the synced value: teamColorIndex can already belong to the Otto
  // that is currently being created.
  if (hasLivingOtto(ottos)) {
    const syncedIndex = window.me ? window.me.colorIndex : -1;
    addIndex(
      typeof syncedIndex === 'number' && syncedIndex >= 0
        ? syncedIndex
        : teamColorIndex
    );
  }

  if (Array.isArray(guests)) {
    for (const g of guests) {
      if (!g || !g.id) continue;
      const list = Array.isArray(g.ottos) ? g.ottos : g.otto ? [g.otto] : [];
      if (!hasLivingOtto(list)) continue;
      if (
        typeof g.colorIndex === 'number' &&
        COLONY_COLORS[g.colorIndex]
      ) {
        addIndex(g.colorIndex);
      } else {
        // Older clients did not broadcast a colour; use the same fallback
        // their Otto is drawn with.
        addIndex(COLONY_COLORS.indexOf(colonyColorFor(g.id)));
      }
    }
  }

  return used;
}

function availableColorIndexes() {
  const used = activeColonyColorIndexes();
  const list = [];
  for (let i = 0; i < COLONY_COLORS.length; i++) {
    if (!used.has(i)) list.push(i);
  }
  return list;
}

function randomAvailableColorIndex() {
  const list = availableColorIndexes();
  if (!list.length) {
    return Math.floor(Math.random() * COLONY_COLORS.length);
  }
  return list[Math.floor(Math.random() * list.length)];
}

async function prepareOverlayFrames(src, label) {
  if (typeof GifReader === 'function') {
    try {
      const response = await fetch(src);
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const bytes = new Uint8Array(await response.arrayBuffer());
      const reader = new GifReader(bytes);
      const width = reader.width;
      const height = reader.height;
      const pixels = new Uint8ClampedArray(width * height * 4);
      const outW = 360;
      const outH = 360;
      const frames = [];
      const delays = [];

      for (let i = 0; i < reader.numFrames(); i++) {
        // Full-canvas frames use "restore to background" disposal; clear each
        // frame so the previous overlay cannot stay stuck underneath the next.
        pixels.fill(0);
        reader.decodeAndBlitFrameRGBA(i, pixels);
        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        const imageData = ctx.createImageData(outW, outH);
        for (let y = 0; y < outH; y++) {
          const sy = Math.min(
            height - 1,
            Math.floor(((y + 0.5) * height) / outH)
          );
          for (let x = 0; x < outW; x++) {
            const sx = Math.min(
              width - 1,
              Math.floor(((x + 0.5) * width) / outW)
            );
            const si = (sy * width + sx) * 4;
            const di = (y * outW + x) * 4;
            imageData.data[di] = pixels[si];
            imageData.data[di + 1] = pixels[si + 1];
            imageData.data[di + 2] = pixels[si + 2];
            imageData.data[di + 3] = pixels[si + 3];
          }
        }
        ctx.putImageData(imageData, 0, 0);
        frames.push(canvas);
        const info = reader.frameInfo(i);
        delays.push(Math.max(40, (info.delay || 10) * 10));
      }

      return { frames, delays };
    } catch (e) {
      console.warn('Could not decode ' + label + ' frames, using fallback', e);
    }
  }

  return prepareOverlayFramesFallback(src, label);
}

async function prepareOverlayFramesFallback(src, label) {
  try {
    const gif = await loadImage(src);
    const props = gif.gifProperties;
    if (!props || !Array.isArray(props.frames)) {
      return { frames: [], delays: [] };
    }

    const frames = [];
    const delays = [];
    for (const frame of props.frames) {
      const image = frame.image;
      if (!image || !image.data || !image.width || !image.height) continue;

      const outW = 360;
      const outH = 360;
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      const imageData = ctx.createImageData(outW, outH);
      for (let y = 0; y < outH; y++) {
        const sy = Math.min(
          image.height - 1,
          Math.floor(((y + 0.5) * image.height) / outH)
        );
        for (let x = 0; x < outW; x++) {
          const sx = Math.min(
            image.width - 1,
            Math.floor(((x + 0.5) * image.width) / outW)
          );
          const si = (sy * image.width + sx) * 4;
          const di = (y * outW + x) * 4;
          imageData.data[di] = image.data[si];
          imageData.data[di + 1] = image.data[si + 1];
          imageData.data[di + 2] = image.data[si + 2];
          imageData.data[di + 3] = image.data[si + 3];
        }
      }
      ctx.putImageData(imageData, 0, 0);
      frames.push(canvas);
      delays.push(Math.max(40, frame.delay || 100));
    }
    return { frames, delays };
  } catch (e) {
    console.warn('Could not load ' + label, e);
    return { frames: [], delays: [] };
  }
}

async function prepareFireFrames(src) {
  const data = await prepareOverlayFrames(src, 'OttoFire.gif');
  fireFrameDelays = data.delays;
  return data.frames;
}

async function prepareRegenFrames(src) {
  const data = await prepareOverlayFrames(src, 'OttoRegen.gif');
  regenFrameDelays = data.delays;
  return data.frames;
}

async function prepareBurnIcon(src) {
  const img = new Image();
  try {
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = src;
    });
  } catch (e) {
    console.warn('Could not load OttoBurnIcon.gif', e);
    return null;
  }

  const source = document.createElement('canvas');
  source.width = 360;
  source.height = 360;
  const sctx = source.getContext('2d');
  sctx.drawImage(img, 0, 0, 360, 360);

  const data = sctx.getImageData(0, 0, 360, 360).data;
  let minX = 360;
  let minY = 360;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < 360; y++) {
    for (let x = 0; x < 360; x++) {
      if (data[(y * 360 + x) * 4 + 3] <= 10) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < minX || maxY < minY) return null;

  const pad = 2;
  const canvas = document.createElement('canvas');
  canvas.width = maxX - minX + 1 + pad * 2;
  canvas.height = maxY - minY + 1 + pad * 2;
  canvas
    .getContext('2d')
    .drawImage(
      source,
      minX - pad,
      minY - pad,
      canvas.width,
      canvas.height,
      0,
      0,
      canvas.width,
      canvas.height
    );
  return canvas;
}

// The Otto sprites are line art: the body is transparent. Tinting with
// source-atop would only recolour the ink, so the enclosed area is filled
// separately with a soft colour and drawn behind the line work.
function prepareOttoAsset(gif) {
  const layer = createGraphics(OTTO_CROP.w, OTTO_CROP.h);
  layer.pixelDensity(1);
  const fills = [];

  const props = gif.gifProperties;
  if (props && Array.isArray(props.frames)) {
    for (const frame of props.frames) {
      fills.push(buildOttoFills(frame.image));
    }
  } else if (gif.canvas) {
    const c = document.createElement('canvas');
    c.width = gif.canvas.width;
    c.height = gif.canvas.height;
    const cx = c.getContext('2d');
    cx.drawImage(gif.canvas, 0, 0);
    fills.push(buildOttoFills(cx.getImageData(0, 0, c.width, c.height)));
  }

  return { gif, layer, fills };
}

function idHash(id) {
  const text = String(id);
  let h = 0;
  for (let i = 0; i < text.length; i++) {
    h = (h * 31 + text.charCodeAt(i)) >>> 0;
  }
  return h;
}

// Each Otto keeps one sprite asset for its whole life, chosen from its id.
// New Ottos are distributed across the available assets.
function ottoAssetIndexFor(id) {
  if (!ottoAssets.length) return 0;
  return idHash(id) % ottoAssets.length;
}

function ottoAssetFor(id) {
  return ottoAssets[ottoAssetIndexFor(id)] || ottoAssets[0];
}

function randomAssetIndex() {
  if (!ottoAssets.length) return 0;
  return Math.floor(Math.random() * ottoAssets.length);
}

// Build one coloured fill canvas per palette entry for a single GIF frame.
function buildOttoFills(src) {
  const W = OTTO_CROP.w;
  const H = OTTO_CROP.h;
  const solid = new Uint8Array(W * H);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const sx = x + OTTO_CROP.x;
      const sy = y + OTTO_CROP.y;
      if (sx < 0 || sy < 0 || sx >= src.width || sy >= src.height) continue;
      const a = src.data[(sy * src.width + sx) * 4 + 3];
      if (a > 24) solid[y * W + x] = 1;
    }
  }

  // Flood fill from the border to find the transparent area outside the
  // creature. Anything transparent and unreachable is body interior.
  const outside = new Uint8Array(W * H);
  const stack = [];
  const push = (x, y) => {
    const k = y * W + x;
    if (!solid[k] && !outside[k]) {
      outside[k] = 1;
      stack.push(k);
    }
  };

  for (let x = 0; x < W; x++) {
    push(x, 0);
    push(x, H - 1);
  }
  for (let y = 0; y < H; y++) {
    push(0, y);
    push(W - 1, y);
  }

  while (stack.length) {
    const k = stack.pop();
    const x = k % W;
    const y = (k - x) / W;
    if (x > 0) push(x - 1, y);
    if (x < W - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < H - 1) push(x, y + 1);
  }

  const inside = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    if (!solid[i] && !outside[i]) inside[i] = 1;
  }

  // Let the fill slip one pixel under the inked edge to avoid a pale seam.
  const expanded = inside.slice();
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const k = y * W + x;
      if (!inside[k]) continue;
      if (x > 0 && solid[k - 1]) expanded[k - 1] = 1;
      if (x < W - 1 && solid[k + 1]) expanded[k + 1] = 1;
      if (y > 0 && solid[k - W]) expanded[k - W] = 1;
      if (y < H - 1 && solid[k + W]) expanded[k + W] = 1;
    }
  }

  const mask = document.createElement('canvas');
  mask.width = W;
  mask.height = H;
  const mctx = mask.getContext('2d');
  const img = mctx.createImageData(W, H);
  for (let i = 0; i < W * H; i++) {
    if (!expanded[i]) continue;
    img.data[i * 4] = 255;
    img.data[i * 4 + 1] = 255;
    img.data[i * 4 + 2] = 255;
    img.data[i * 4 + 3] = 255;
  }
  mctx.putImageData(img, 0, 0);

  const fills = [];
  for (const col of COLONY_COLORS) {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const cx = c.getContext('2d');
    cx.drawImage(mask, 0, 0);
    cx.globalCompositeOperation = 'source-in';
    cx.fillStyle = rgbColor(col);
    cx.fillRect(0, 0, W, H);
    fills.push(c);
  }
  return fills;
}

function ottoFillFor(asset, frame, color) {
  const fills = asset && asset.fills;
  if (!fills || !fills.length) return null;
  const set = fills[frame % fills.length] || fills[0];
  const index = COLONY_COLORS.indexOf(color);
  return set[index] || set[0] || null;
}

function drawColonyRing(
  ctx,
  cx,
  groundY,
  w,
  h,
  alpha,
  color,
  aspect = 1,
  doubleRing = false,
  strength = 1
) {
  const rx = Math.max(8, w * 0.36);
  const ry = rx * aspect;
  const lineScale = strength < 1 ? 0.72 : 1;

  ctx.save();
  ctx.fillStyle = rgbColor(color);
  ctx.strokeStyle = rgbColor(color);

  ctx.globalAlpha = alpha * 0.16 * strength;
  ctx.beginPath();
  ctx.ellipse(cx, groundY, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  if (doubleRing) {
    ctx.globalAlpha = alpha * 0.58;
    ctx.lineWidth = Math.max(1.1, h * 0.017);
    ctx.beginPath();
    ctx.ellipse(cx, groundY, rx * 1.36, ry * 1.36, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.globalAlpha = alpha * 0.95 * strength;
  ctx.lineWidth = Math.max(1.2, h * 0.028 * lineScale);
  ctx.beginPath();
  ctx.ellipse(cx, groundY, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// Isometric board rings follow the field's ground axes instead of using a
// screen-axis ellipse, so they tilt and rotate with the floor.
function drawColonyRingGround(
  ctx,
  fx,
  fy,
  size,
  alpha,
  color,
  doubleRing = false,
  strength = 1
) {
  const g = fieldGroundBasis(fx, fy);
  const det = g.ax.x * g.ay.y - g.ax.y * g.ay.x;
  if (Math.abs(det) < 1e-6) return;

  const scale = fieldScreenScale(fx, fy).avg;
  const radius =
    OTTO_UNITS_TALL *
    0.36 *
    (OTTO_CROP.w / OTTO_CROP.h) *
    Math.max(0.35, size);
  const strokePx = Math.max(1.5, OTTO_UNITS_TALL * size * scale * 0.028);
  const lineScale = strength < 1 ? 0.72 : 1;

  ctx.save();
  ctx.transform(g.ax.x, g.ax.y, g.ay.x, g.ay.y, g.x, g.y);
  ctx.fillStyle = rgbColor(color);
  ctx.strokeStyle = rgbColor(color);

  ctx.globalAlpha = alpha * 0.16 * strength;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  if (doubleRing) {
    ctx.globalAlpha = alpha * 0.58;
    ctx.lineWidth =
      (strokePx * 0.58) / Math.max(0.001, scale);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.36, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.globalAlpha = alpha * 0.95 * strength;
  ctx.lineWidth =
    (strokePx * lineScale) / Math.max(0.001, scale);
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// Rings are drawn in their own pass so every ring sits underneath every Otto,
// rather than a nearer Otto's ring crossing an overlapping neighbour.
function drawColonyRings() {
  if (!field.ok || !ottoAssets.length || fieldLock < 0.01) return;
  if (examineT > 0.15) return;

  const ctx = drawingContext;
  const localColor = colonyColorFor(window.shareClientId);

  for (const o of ottos) {
    if ((o.fieldId | 0) !== activeFieldId) continue;
    const fade = o.dead ? Math.max(0, 1 - o.death / DEATH_LINGER) : 1;
    const alpha = fieldLock * o.spawn * fade;
    if (alpha < 0.01) continue;
    if (cameraOff) {
      drawColonyRingGround(
        ctx,
        o.pos.x,
        o.pos.y,
        o.stats.size,
        alpha,
        localColor,
        true,
        1
      );
      continue;
    }
    const p = fieldToScreen(o.pos.x, o.pos.y);
    const scale = fieldScreenScale(o.pos.x, o.pos.y);
    const h =
      OTTO_UNITS_TALL * o.stats.size * scale.avg * (1 + o.pop * 0.1);
    const w = h * (OTTO_CROP.w / OTTO_CROP.h);
    drawColonyRing(
      ctx,
      p.x,
      p.y,
      w,
      h,
      alpha,
      localColor,
      scale.y / scale.x,
      true,
      1
    );
  }

  for (const r of remote.values()) {
    if ((r.fieldId | 0) !== activeFieldId) continue;
    if (r.lock <= 0.01) continue;
    const fade =
      r.hp <= 0 ? Math.max(0, 1 - (r.deadTime || 0) / DEATH_LINGER) : 1;
    const alpha = r.lock * fade;
    if (alpha < 0.01) continue;
    const ringColor = r.dev ? r.color : colonyColorFor(r.client);
    if (cameraOff) {
      drawColonyRingGround(
        ctx,
        r.x,
        r.y,
        r.size,
        alpha,
        ringColor,
        false,
        0.42
      );
      continue;
    }
    const p = fieldToScreen(r.x, r.y);
    const scale = fieldScreenScale(r.x, r.y);
    const h = OTTO_UNITS_TALL * r.size * scale.avg;
    const w = h * (OTTO_CROP.w / OTTO_CROP.h);
    drawColonyRing(
      ctx,
      p.x,
      p.y,
      w,
      h,
      alpha,
      ringColor,
      scale.y / scale.x,
      false,
      0.42
    );
  }
}

function drawLocalOttos() {
  if (!ottoAssets.length || !field.ok || fieldLock < 0.01) return;
  const color = colonyColorFor(window.shareClientId);
  const sceneAlpha = 1 - examineT * 0.75;
  for (const o of ottos) {
    if ((o.fieldId | 0) !== activeFieldId) continue;
    if (o === examineRef) continue;
    const fade = o.dead ? Math.max(0, 1 - o.death / DEATH_LINGER) : 1;
    const alpha = fieldLock * o.spawn * fade * sceneAlpha;
    if (alpha < 0.01) continue;
    const p = fieldToScreen(o.pos.x, o.pos.y);
    drawOttoAt(
      p.x,
      p.y,
      o.stats.size,
      alpha,
      o.facing,
      o.pop,
      o.hp / (o.maxHp || MAX_HP),
      color,
      o.assetIndex == null ? ottoAssetFor(o.id) : ottoAssets[o.assetIndex] || ottoAssetFor(o.id),
      fieldScreenScale(o.pos.x, o.pos.y).avg,
      0,
      hasMutation(o, 'fire'),
      hasBurns(o) ? burnVisualPulse(burnStackCount(o)) : 0,
      hasMutation(o, 'regen'),
      regenPulseFor(o)
    );
  }
}

function drawRemoteOttos() {
  if (!field.ok || !ottoAssets.length) return;
  const sceneAlpha = 1 - examineT * 0.75;
  for (const r of remote.values()) {
    if ((r.fieldId | 0) !== activeFieldId) continue;
    if (r.lock <= 0.01) continue;
    if (r === examineRef) continue;
    const fade =
      r.hp <= 0 ? Math.max(0, 1 - (r.deadTime || 0) / DEATH_LINGER) : 1;
    const alpha = r.lock * fade * sceneAlpha;
    if (alpha < 0.01) continue;
    const p = fieldToScreen(r.x, r.y);
    drawOttoAt(
      p.x,
      p.y,
      r.size,
      alpha,
      r.facing,
      0,
      r.hp / (r.maxHp || MAX_HP),
      r.dev ? r.color : colonyColorFor(r.client),
      r.assetIndex == null ? ottoAssetFor(r.id) : ottoAssets[r.assetIndex] || ottoAssetFor(r.id),
      fieldScreenScale(r.x, r.y).avg,
      0,
      hasMutation(r, 'fire'),
      r.burning ? burnVisualPulse(Math.max(1, r.burnStacks || 0)) : 0,
      hasMutation(r, 'regen'),
      r.regenPulse || 0
    );
  }
}

function currentOverlayFrame(frames, delays) {
  if (!frames.length) return null;

  const hasDelays = delays.length === frames.length;
  let total = 0;
  for (let i = 0; i < frames.length; i++) {
    total += hasDelays ? delays[i] : 100;
  }
  if (total <= 0) return frames[0];

  let t = millis() % total;
  for (let i = 0; i < frames.length; i++) {
    const delay = hasDelays ? delays[i] : 100;
    if (t < delay) return frames[i];
    t -= delay;
  }
  return frames[frames.length - 1];
}

function currentFireFrame() {
  return currentOverlayFrame(fireFrames, fireFrameDelays);
}

function currentRegenFrame() {
  return currentOverlayFrame(regenFrames, regenFrameDelays);
}

function drawFireOverlay(ctx, x, y, w, h) {
  const frame = currentFireFrame();
  if (!frame) return;
  const sx = w / OTTO_CROP.w;
  const sy = h / OTTO_CROP.h;
  ctx.drawImage(
    frame,
    x - OTTO_CROP.x * sx,
    y - OTTO_CROP.y * sy,
    360 * sx,
    360 * sy
  );
}

function drawRegenOverlay(ctx, x, y, w, h) {
  const frame = currentRegenFrame();
  if (!frame) return;
  const sx = w / OTTO_CROP.w;
  const sy = h / OTTO_CROP.h;
  ctx.drawImage(
    frame,
    x - OTTO_CROP.x * sx,
    y - OTTO_CROP.y * sy,
    360 * sx,
    360 * sy
  );
}

function drawBurnIndicator(x, groundY, h, stacks, fraction) {
  if (!burnIcon || stacks <= 0) return;

  const pulse = burnPulse();
  const hpBarH = Math.max(2, h * 0.03);
  const healthTop = groundY - h - hpBarH * 2.5;
  const barH = Math.max(3, h * 0.024);
  const stackBoost = 1 + Math.min(0.24, Math.max(0, stacks - 1) * 0.06);
  const iconH =
    constrain(h * 0.28, 16, 34) * stackBoost * (1 + pulse * 0.05);
  const iconW = iconH * (burnIcon.width / burnIcon.height);
  const barW = Math.max(26, Math.min(80, iconW * 1.5));
  const barY = healthTop - barH - 7;
  const iconBottom = barY - 4;
  const iconTop = iconBottom - iconH;
  const stackSize = constrain(iconH * 0.62, 9, 15);
  const label = '×' + stacks;
  const ctx = drawingContext;

  textSize(stackSize);
  const labelW = textWidth(label);
  const pillW = Math.max(iconW, labelW) + 12;
  const pillTop = iconTop - stackSize - 5;
  const pillH = stackSize + iconH + 7;

  push();
  noStroke();
  fill(4, 10, 16, 150);
  rect(x - pillW / 2, pillTop, pillW, pillH, 7);
  pop();

  textAlign(CENTER, BOTTOM);
  textSize(stackSize);
  fill(0, 0, 0, 180);
  text(label, x + 1, iconTop - 2);
  fill(255, 235, 225, 245);
  text(label, x, iconTop - 3);

  ctx.drawImage(burnIcon, x - iconW / 2, iconTop, iconW, iconH);

  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
  ctx.fillRect(x - barW / 2 - 1, barY - 1, barW + 2, barH + 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.fillRect(x - barW / 2, barY, barW, barH);
  ctx.fillStyle = 'rgba(255, 110, 70, 0.95)';
  ctx.fillRect(
    x - barW / 2,
    barY,
    barW * constrain(fraction, 0, 1),
    barH
  );
  ctx.restore();
}

function drawBurnIndicators() {
  if (!field.ok || fieldLock < 0.01) return;

  for (const o of ottos) {
    if ((o.fieldId | 0) !== activeFieldId) continue;
    if (o === examineRef || o.dead || !hasBurns(o)) continue;
    const alpha = fieldLock * o.spawn;
    if (alpha < 0.01) continue;
    const p = fieldToScreen(o.pos.x, o.pos.y);
    const scale = fieldScreenScale(o.pos.x, o.pos.y);
    const h =
      OTTO_UNITS_TALL * o.stats.size * scale.avg * (1 + o.pop * 0.1);
    drawBurnIndicator(
      p.x,
      p.y,
      h,
      burnStackCount(o),
      burnRemainingFraction(o)
    );
  }

  for (const r of remote.values()) {
    if ((r.fieldId | 0) !== activeFieldId) continue;
    if (r === examineRef || r.lock <= 0.01) continue;
    if (!r.burning || r.hp <= 0) continue;
    const p = fieldToScreen(r.x, r.y);
    const scale = fieldScreenScale(r.x, r.y);
    const h = OTTO_UNITS_TALL * r.size * scale.avg;
    drawBurnIndicator(
      p.x,
      p.y,
      h,
      Math.max(1, r.burnStacks || 0),
      r.burnFraction == null ? 0 : r.burnFraction
    );
  }
}

function drawOttoPreview(
  cx,
  groundY,
  h,
  color,
  asset,
  fire = false,
  regen = false
) {
  const art = asset || ottoAssets[0];
  if (!art) return;
  const w = h * (OTTO_CROP.w / OTTO_CROP.h);
  const ctx = drawingContext;

  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.ellipse(cx, groundY, w * 0.4, w * 0.4 * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  art.layer.clear();
  art.layer.image(
    art.gif,
    0,
    0,
    OTTO_CROP.w,
    OTTO_CROP.h,
    OTTO_CROP.x,
    OTTO_CROP.y,
    OTTO_CROP.w,
    OTTO_CROP.h
  );

  const lc = art.layer.drawingContext;
  const frame = art.gif.gifProperties
    ? art.gif.gifProperties.displayIndex
    : 0;
  const fill = ottoFillFor(art, frame, color);

  lc.save();
  lc.globalCompositeOperation = 'source-atop';
  lc.globalAlpha = OTTO_TINT_ALPHA;
  lc.fillStyle = rgbColor(color);
  lc.fillRect(0, 0, OTTO_CROP.w, OTTO_CROP.h);
  lc.restore();

  if (fill) {
    lc.save();
    lc.globalCompositeOperation = 'destination-over';
    lc.globalAlpha = OTTO_FILL_ALPHA;
    lc.drawImage(fill, 0, 0);
    lc.restore();
  }

  if (fire) {
    drawFireOverlay(ctx, cx - w / 2, groundY - h, w, h);
  }
  ctx.drawImage(art.layer.canvas, cx - w / 2, groundY - h, w, h);
  if (regen) {
    drawRegenOverlay(ctx, cx - w / 2, groundY - h, w, h);
  }
}

function drawOttoAt(
  cx,
  groundY,
  size,
  alpha,
  facing,
  pop,
  hpFrac = 1,
  color = COLONY_COLORS[0],
  asset = null,
  groundScale = 1,
  tilt = 0,
  fire = false,
  burnPulse = 0,
  regen = false,
  regenPulse = 0
) {
  const art = asset || ottoAssets[0];
  if (!art) return;
  const h =
    OTTO_UNITS_TALL * size * Math.max(0.001, groundScale) * (1 + pop * 0.1);
  const w = h * (OTTO_CROP.w / OTTO_CROP.h);
  const ctx = drawingContext;

  // Draw the Otto into a small buffer so the body fill can sit behind the ink
  // while the ink itself is tinted towards the colony colour.
  art.layer.clear();
  art.layer.image(
    art.gif,
    0,
    0,
    OTTO_CROP.w,
    OTTO_CROP.h,
    OTTO_CROP.x,
    OTTO_CROP.y,
    OTTO_CROP.w,
    OTTO_CROP.h
  );

  const lc = art.layer.drawingContext;
  const frame = art.gif.gifProperties
    ? art.gif.gifProperties.displayIndex
    : 0;
  const fill = ottoFillFor(art, frame, color);

  lc.save();
  lc.globalCompositeOperation = 'source-atop';
  lc.globalAlpha = OTTO_TINT_ALPHA;
  lc.fillStyle = rgbColor(color);
  lc.fillRect(0, 0, OTTO_CROP.w, OTTO_CROP.h);
  lc.restore();

  if (fill) {
    lc.save();
    lc.globalCompositeOperation = 'destination-over';
    lc.globalAlpha = OTTO_FILL_ALPHA;
    lc.drawImage(fill, 0, 0);
    lc.restore();
  }

  if (burnPulse > 0.01) {
    lc.save();
    lc.globalCompositeOperation = 'source-atop';
    lc.globalAlpha = constrain(0.08 + 0.32 * burnPulse, 0, 0.56);
    lc.fillStyle = 'rgb(255, 86, 48)';
    lc.fillRect(0, 0, OTTO_CROP.w, OTTO_CROP.h);
    lc.restore();
  }

  if (regenPulse > 0.01) {
    lc.save();
    lc.globalCompositeOperation = 'source-atop';
    lc.globalAlpha = 0.08 + 0.22 * constrain(regenPulse, 0, 1);
    lc.fillStyle = 'rgb(126, 255, 190)';
    lc.fillRect(0, 0, OTTO_CROP.w, OTTO_CROP.h);
    lc.restore();
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, groundY);
  ctx.rotate(tilt);
  ctx.scale(facing, 1);
  if (fire) drawFireOverlay(ctx, -w / 2, -h, w, h);
  ctx.drawImage(art.layer.canvas, -w / 2, -h, w, h);
  if (regen) drawRegenOverlay(ctx, -w / 2, -h, w, h);

  // Small health bar above a damaged Otto.
  if (hpFrac < 0.999 && alpha > 0.03) {
    const hp = constrain(hpFrac, 0, 1);
    const bw = w * 0.7;
    const bh = Math.max(2, h * 0.03);
    const bx = -bw / 2;
    const by = -h - bh * 2.5;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
    ctx.fillStyle =
      hp > 0.5 ? '#7effbe' : hp > 0.25 ? '#ffd166' : '#ff6b6b';
    ctx.fillRect(bx, by, bw * hp, bh);
  }

  ctx.restore();
}

function drawFieldBoundary() {
  if (!field.ok || fieldLock < 0.01) return;
  const h = FIELD_HALF;
  const corners = [
    fieldToScreen(-h, -h),
    fieldToScreen(h, -h),
    fieldToScreen(h, h),
    fieldToScreen(-h, h),
  ];
  const ctx = drawingContext;

  ctx.save();
  ctx.globalAlpha = fieldLock * 0.24;
  ctx.strokeStyle = 'rgba(126, 255, 190, 0.9)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(corners[0].x, corners[0].y);
  for (let i = 1; i < 4; i++) {
    ctx.lineTo(corners[i].x, corners[i].y);
  }
  ctx.closePath();
  ctx.stroke();

  ctx.fillStyle = 'rgba(240, 255, 250, 0.9)';
  for (const p of corners) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawQueuedPlacementGhost() {
  if (!placementQueued || !queuedPlacements.length || !field.ok || fieldLock < 0.01) {
    return;
  }
  const pulse = 0.5 + 0.5 * Math.sin(millis() / 240);
  const ctx = drawingContext;

  ctx.save();
  ctx.globalAlpha = fieldLock;
  ctx.strokeStyle = 'rgba(126, 255, 190, 0.85)';
  ctx.lineWidth = 2;
  ctx.fillStyle = 'rgba(126, 255, 190, 0.5)';
  for (const q of queuedPlacements) {
    if ((q.fieldId | 0) !== (activeFieldId | 0)) continue;
    const p = fieldToScreen(q.x, q.y);
    const scale = fieldScreenScale(q.x, q.y).avg;
    const radius = Math.max(10, scale * 1.4) * (0.9 + pulse * 0.15);
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(2, radius * 0.16), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFood() {
  if (!field.ok) return;
  const store = currentFoodFor(activeFieldId);
  if (!store) return;

  const ctx = drawingContext;
  const sceneAlpha = 1 - examineT * 0.75;
  ctx.save();
  ctx.globalAlpha = sceneAlpha;
  for (const id in store) {
    const f = store[id];
    if (!f || typeof f.x !== 'number') continue;

    const g = fieldGroundBasis(f.x, f.y);
    const det = g.ax.x * g.ay.y - g.ax.y * g.ay.x;
    if (Math.abs(det) < 1e-3) continue;

    ctx.save();
    ctx.transform(g.ax.x, g.ax.y, g.ay.x, g.ay.y, g.x, g.y);
    ctx.fillStyle = 'rgba(255, 196, 92, 0.9)';
    ctx.beginPath();
    ctx.arc(0, 0, FOOD_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 238, 196, 0.7)';
    ctx.lineWidth = Math.max(0.12, FOOD_RADIUS * 0.22);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawFieldDebug() {
  if (!field.ok) return;

  const ctx = drawingContext;
  const lim = FIELD_HALF;

  ctx.save();
  ctx.strokeStyle = 'rgba(126, 255, 190, 0.14)';
  ctx.lineWidth = 1;
  for (let u = -lim; u <= lim; u += 3) {
    const a = fieldToScreen(u, -lim);
    const b = fieldToScreen(u, lim);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    const c = fieldToScreen(-lim, u);
    const d = fieldToScreen(lim, u);
    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    ctx.lineTo(d.x, d.y);
    ctx.stroke();
  }

  for (const o of ottos) {
    if ((o.fieldId | 0) !== activeFieldId) continue;
    const p = fieldToScreen(o.pos.x, o.pos.y);
    const scale = fieldScreenScale(o.pos.x, o.pos.y);
    const rx = o.stats.sight * scale.x;
    const ry = o.stats.sight * scale.y;
    ctx.strokeStyle = 'rgba(126, 255, 190, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(126, 255, 190, 0.2)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx * 0.5, ry * 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

// ------------------------------------------------------------- dev controls

function setTimeScale(scale) {
  const next = scale === 10 ? 10 : scale === 5 ? 5 : scale === 2 ? 2 : 1;
  timeScale = next;
  if (shareConnected) shared.timeScale = next;
}

function setBoardFieldSizeFromSlider(sx) {
  if (!cameraOff || !boardSizeSliderHit) return;
  const t = constrain(
    (sx - boardSizeSliderHit.trackX) / boardSizeSliderHit.trackW,
    0,
    1
  );
  noCamView.zoom =
    NO_CAM_ZOOM_MIN + t * (NO_CAM_ZOOM_MAX - NO_CAM_ZOOM_MIN);
  applyNoCamFieldTransform();
}

function forcedPauseActive() {
  if (shareConnected) {
    const p = activeFieldState().pause;
    return !!(p && p.active && p.forced);
  }
  return paused;
}

function toggleForcePauseAll() {
  if (!shareConnected) {
    paused = !paused;
    pauseDay = dayNumber;
    localReady = false;
    return;
  }

  let anyForced = false;
  for (let fieldId = 0; fieldId <= 9; fieldId++) {
    const st = ensureFieldState(fieldId);
    if (st.started && st.pause && st.pause.active && st.pause.forced) {
      anyForced = true;
      break;
    }
  }

  for (let fieldId = 0; fieldId <= 9; fieldId++) {
    const st = ensureFieldState(fieldId);
    if (!st.started) continue;
    if (anyForced) {
      st.pause = { active: false, day: st.day, votes: {} };
    } else {
      st.pause = {
        active: true,
        day: st.day,
        votes: {},
        forced: true,
      };
    }
  }
  syncActiveFieldView();
}

function updateSharedDevState() {
  if (!shareConnected) return;

  if (typeof shared.arucoFieldSpan === 'number') {
    ARUCO_FIELD_SPAN = Math.round(
      constrain(
        shared.arucoFieldSpan,
        ARUCO_FIELD_SPAN_MIN,
        ARUCO_FIELD_SPAN_MAX
      )
    );
  }

  if (typeof shared.foodPerColony === 'number') {
    FOOD_PER_COLONY = Math.round(
      constrain(
        shared.foodPerColony,
        FOOD_PER_COLONY_MIN,
        FOOD_PER_COLONY_MAX
      )
    );
  }

  const resetId =
    typeof shared.lobbyResetId === 'number' ? shared.lobbyResetId : 0;
  if (resetId > lastLobbyResetId) {
    lastLobbyResetId = resetId;
    applyLobbyReset();
  } else if (resetId < lastLobbyResetId) {
    lastLobbyResetId = resetId;
  }
}

function forceLobbyReset() {
  if (!shareConnected) {
    applyLobbyReset();
    return;
  }

  const nextId =
    (typeof shared.lobbyResetId === 'number' ? shared.lobbyResetId : 0) + 1;
  lastLobbyResetId = nextId;
  shared.lobbyResetId = nextId;
  applyLobbyReset();
}

function applyLobbyReset() {
  ottos = [];
  nextOttoId = 1;
  for (const o of storedOttos) {
    nextOttoId = Math.max(nextOttoId, numberOr(o.id, 0) + 1);
  }
  if (window.me) {
    me.ottos = [];
    me.colorIndex = -1;
  }
  remote.clear();
  localFood = {};
  localFoodDay = 0;

  dayNumber = 1;
  dayClock = 0;
  simClock = 0;
  lastSyncedElapsed = 0;
  lastElapsedAt = millis() / 1000;
  clockSyncTimer = 0;
  wasDayLeader = false;
  wasPausedForClock = false;
  paused = false;
  pauseDay = 0;
  localReady = false;
  resetAllFieldStates();
  dayLogScroll = 0;
  dayLogDrag = null;
  resetAllFieldLogs();
  seenFieldIntroTokens.clear();
  dayIntroVisible = null;
  dayIntroLocalStart = 0;
  seenDayIntroToken = null;
  fieldEntered = false;
  showField = false;
  placementRevealUntil = 0;
  resetLobbyArmedUntil = 0;
  fieldSliderDrag = false;
  boardSizeSliderDrag = false;

  mainMenuOpen = true;
  settingsOpen = false;
  infoOpen = false;
  spectateMode = false;
  spectateRestoreCameraOff = null;
  playActive = false;
  ottoPromptOpen = false;
  ottoPromptArmed = false;
  ottoPromptDismissedField = null;
  allocationActive = false;
  storageOpen = false;
  colonyLost = false;
  placementActive = false;
  placementQueued = false;
  queuedPlacements = [];
  examineClone = null;
  examineRef = null;
  examineSnapshot = null;
  closeNameEditor();
  deleteConfirmOpen = false;
  clearScoreboard();
  hpNumberStates.clear();

  syncMe();
}

function hamburgerVisible() {
  return (
    !mainMenuOpen &&
    !settingsOpen &&
    !infoOpen &&
    !allocationActive &&
    !storageOpen &&
    !placementActive &&
    !ottoPromptOpen &&
    (spectateMode || !dayLogVisible())
  );
}

function drawHamburgerButton() {
  if (!hamburgerVisible()) {
    hamburgerHit = null;
    return;
  }
  const s = constrain(width * 0.031, 10, 16);
  const size = s * 1.7;
  const x = 18;
  const y = 16;
  hamburgerHit = { x, y, w: size, h: size };

  noFill();
  stroke(140, 230, 255, 100);
  strokeWeight(1);
  rect(x, y, size, size, 6);
  noStroke();
  fill(190, 235, 255, 225);
  const pad = size * 0.24;
  const gap = size * 0.2;
  const lineH = Math.max(1.6, size * 0.1);
  rect(x + pad, y + size * 0.28, size - pad * 2, lineH);
  rect(x + pad, y + size * 0.28 + gap, size - pad * 2, lineH);
  rect(x + pad, y + size * 0.28 + gap * 2, size - pad * 2, lineH);
}

// ---------------------------------------------------------- scoreboard ui

function scoreRankTone(rank) {
  if (rank === 1) return [255, 206, 84];
  if (rank === 2) return [210, 224, 238];
  if (rank === 3) return [228, 160, 104];
  return [130, 185, 210];
}

function scoreboardShouldDraw() {
  return (
    !mainMenuOpen &&
    !nameEditorOpen &&
    !settingsOpen &&
    !infoOpen &&
    !allocationActive &&
    !storageOpen &&
    !placementActive &&
    !placementQueued &&
    !ottoPromptOpen &&
    !colonyLost &&
    !dayLogVisible() &&
    (playActive || spectateMode)
  );
}

function toggleScoreboard() {
  scoreboardManual = true;
  scoreboardCollapsed = !scoreboardCollapsed;
}

function updateScorePopups() {
  const store = scoreEventStore();
  const keys = Object.keys(store);

  if (!scorePopupsPrimed) {
    for (const key of keys) scoreSeenEvents.add(key);
    scorePopupsPrimed = true;
    return;
  }

  const now = Date.now();
  for (const key of keys) {
    if (scoreSeenEvents.has(key)) continue;
    scoreSeenEvents.add(key);
    const event = store[key];
    if (!event || (event.f | 0) !== (activeFieldId | 0)) continue;
    if (now - numberOr(event.t, 0) > 8000) continue;
    const name =
      clientNameFor(event.c) || cleanOttoName(event.n) || 'PLAYER';
    scorePopups.push({
      name,
      points: numberOr(event.p, 0),
      mine: !!window.shareClientId && event.c === window.shareClientId,
      at: millis(),
    });
  }

  scorePopups = scorePopups.filter((p) => millis() - p.at < 1600);
  if (scorePopups.length > 6) scorePopups.splice(0, scorePopups.length - 6);
}

function drawScoreboard() {
  scoreboardHit = null;
  scoreboardHeaderHit = null;
  scoreboardPanelHit = null;
  if (!scoreboardShouldDraw()) return;

  updateScorePopups();

  if (!scoreboardManual) scoreboardCollapsed = width < 760;

  const s = constrain(width * 0.031, 10, 16);
  const rows = scoreRowsForField(activeFieldId);
  const myRow = rows.find(
    (row) => window.shareClientId && row.client === window.shareClientId
  );
  const topRow = rows[0];
  const expanded = !scoreboardCollapsed;

  push();
  noStroke();

  if (!expanded) {
    const score = spectateMode ? (topRow ? topRow.score : 0) : (myRow ? myRow.score : 0);
    const rank = spectateMode ? (topRow ? topRow.rank : 0) : (myRow ? myRow.rank : 0);
    const label = `F${activeFieldId} · ${rank ? '#' + rank + ' · ' : ''}${score}`;
    textSize(Math.max(10, s * 0.62));
    const pillW = Math.min(width - 32, textWidth(label) + s * 3.1);
    const pillH = s * 2.05;
    const pillX = width - pillW - 16;
    const pillY = 16;
    scoreboardHit = { x: pillX, y: pillY, w: pillW, h: pillH };

    fill(6, 14, 22, 225);
    rect(pillX, pillY, pillW, pillH, pillH / 2);
    fill(126, 255, 190, 18);
    rect(pillX, pillY, pillW, pillH, pillH / 2);
    noFill();
    stroke(126, 255, 190, 120);
    strokeWeight(1);
    rect(pillX, pillY, pillW, pillH, pillH / 2);
    noStroke();

    fill(126, 255, 190, 235);
    circle(pillX + pillH * 0.5, pillY + pillH / 2, s * 0.5);

    textAlign(LEFT, CENTER);
    fill(240, 252, 255, 230);
    textSize(Math.max(10, s * 0.6));
    text(label, pillX + pillH * 0.78, pillY + pillH / 2 + 1);

    fill(140, 230, 255, 170);
    textAlign(RIGHT, CENTER);
    textSize(Math.max(10, s * 0.72));
    text('▾', pillX + pillW - s * 0.45, pillY + pillH / 2 + 1);
    pop();
    return;
  }

  const cardW = constrain(width * 0.29, 172, 244);
  const headerH = s * 1.95;
  const rowH = s * 1.72;
  const rowGap = s * 0.12;
  const maxRows = Math.max(
    1,
    Math.floor((height - 16 - headerH - 40) / (rowH + rowGap))
  );
  const shown = rows.slice(0, maxRows);
  const hiddenCount = Math.max(0, rows.length - shown.length);
  const extraH = hiddenCount ? rowH * 0.82 : 0;
  const emptyH = rows.length ? 0 : rowH * 1.1;
  const cardH =
    headerH + s * 0.35 + shown.length * (rowH + rowGap) + extraH + emptyH + s * 0.6;
  const cardX = width - cardW - 16;
  const cardY = 16;
  scoreboardPanelHit = { x: cardX, y: cardY, w: cardW, h: cardH };
  scoreboardHeaderHit = { x: cardX, y: cardY, w: cardW, h: headerH };
  scoreboardHit = scoreboardHeaderHit;

  fill(6, 14, 22, 225);
  rect(cardX, cardY, cardW, cardH, 12);
  noFill();
  stroke(140, 230, 255, 95);
  strokeWeight(1);
  rect(cardX, cardY, cardW, cardH, 12);
  noStroke();

  textAlign(LEFT, CENTER);
  fill(240, 252, 255, 235);
  textSize(Math.max(10, s * 0.68));
  text('SCORE', cardX + 12, cardY + headerH / 2 + 1);
  textAlign(RIGHT, CENTER);
  fill(140, 230, 255, 185);
  textSize(Math.max(9, s * 0.56));
  text(
    `FIELD ${activeFieldId}  ▸`,
    cardX + cardW - 12,
    cardY + headerH / 2 + 1
  );

  if (!rows.length) {
    textAlign(CENTER, CENTER);
    fill(130, 170, 195, 150);
    textSize(Math.max(9, s * 0.55));
    text('NO SCORES YET', cardX + cardW / 2, cardY + headerH + emptyH * 0.65);
  }

  let rowY = cardY + headerH + s * 0.35;
  for (const row of shown) {
    const mine =
      !!window.shareClientId && row.client === window.shareClientId;
    const tone = scoreRankTone(row.rank);

    if (mine) {
      fill(126, 255, 190, 16);
      rect(cardX + 3, rowY, cardW - 6, rowH, 6);
      fill(126, 255, 190, 210);
      rect(cardX + 3, rowY + rowH * 0.18, 2, rowH * 0.64, 1);
    }

    const badgeD = s * 1.18;
    const badgeX = cardX + 11 + badgeD / 2;
    const badgeY = rowY + rowH / 2;
    fill(tone[0], tone[1], tone[2], row.rank <= 3 ? 230 : 45);
    circle(badgeX, badgeY, badgeD);
    if (row.rank > 3) {
      noFill();
      stroke(tone[0], tone[1], tone[2], 130);
      strokeWeight(1);
      circle(badgeX, badgeY, badgeD);
      noStroke();
    }
    fill(
      row.rank <= 3 ? color(20, 30, 24, 240) : color(tone[0], tone[1], tone[2], 220)
    );
    textAlign(CENTER, CENTER);
    textSize(Math.max(9, s * 0.52));
    text(String(row.rank), badgeX, badgeY + 1);

    const nameX = badgeX + badgeD / 2 + 7;
    const scoreW = Math.max(s * 2.4, textWidth(String(row.score)) + 4);
    textAlign(LEFT, CENTER);
    fill(
      mine
        ? color(200, 255, 230, 245)
        : color(218, 240, 252, row.rank <= 3 ? 235 : 205)
    );
    textSize(Math.max(10, s * 0.6));
    text(
      fitLogText(row.name, cardW - (nameX - cardX) - scoreW - 14),
      nameX,
      rowY + rowH / 2 + 1
    );

    textAlign(RIGHT, CENTER);
    fill(
      mine ? color(126, 255, 190, 245) : color(240, 250, 255, 225)
    );
    textSize(Math.max(10, s * 0.64));
    text(String(row.score), cardX + cardW - 11, rowY + rowH / 2 + 1);

    rowY += rowH + rowGap;
  }

  if (hiddenCount) {
    textAlign(CENTER, CENTER);
    fill(130, 170, 195, 150);
    textSize(Math.max(9, s * 0.52));
    text(
      `+${hiddenCount} MORE`,
      cardX + cardW / 2,
      rowY + extraH * 0.45
    );
  }

  // Score popups float up beside the card.
  let popupY = cardY + headerH + s * 0.8;
  for (const popup of scorePopups) {
    const age = millis() - popup.at;
    const t = constrain(age / 1600, 0, 1);
    const alpha = 235 * (1 - t);
    const label = popup.mine
      ? `+${popup.points}`
      : `${popup.name} +${popup.points}`;
    textSize(Math.max(9, s * 0.55));
    const labelW = textWidth(label) + s * 0.9;
    const px = cardX - 8;
    const py = popupY - t * s * 1.2;
    fill(4, 10, 16, alpha * 0.8);
    rect(px - labelW, py - s * 0.55, labelW, s * 1.1, s * 0.4);
    textAlign(RIGHT, CENTER);
    fill(
      popup.mine
        ? color(126, 255, 190, alpha)
        : color(200, 240, 255, alpha)
    );
    text(label, px - s * 0.4, py + 1);
    popupY += s * 1.35;
  }

  pop();
}

function drawMenuButton(hit, label, subtitle, enabled, tone) {
  const s = constrain(width * 0.031, 10, 16);
  noFill();
  stroke(
    enabled ? color(tone[0], tone[1], tone[2], 150) : color(100, 120, 135, 70)
  );
  strokeWeight(1.2);
  rect(hit.x, hit.y, hit.w, hit.h, 10);
  noStroke();
  fill(
    enabled
      ? color(tone[0], tone[1], tone[2], 18)
      : color(80, 100, 115, 12)
  );
  rect(hit.x, hit.y, hit.w, hit.h, 10);
  textAlign(CENTER, CENTER);
  fill(enabled ? color(240, 252, 255, 235) : color(140, 160, 175, 150));
  textSize(s * 0.95);
  text(label, hit.x + hit.w / 2, hit.y + hit.h * 0.38);
  fill(
    enabled ? color(tone[0], tone[1], tone[2], 200) : color(120, 140, 155, 120)
  );
  textSize(s * 0.55);
  text(subtitle, hit.x + hit.w / 2, hit.y + hit.h * 0.72);
}

function drawFounderPill(x, y, w, h, label, textPx) {
  push();
  noStroke();
  fill(255, 196, 44, 235);
  rect(x, y, w, h, h / 2);
  fill(255, 241, 170, 155);
  rect(x + 2, y + 1.5, w - 4, h * 0.42, h * 0.2);
  noFill();
  stroke(255, 240, 170, 230);
  strokeWeight(1);
  rect(x, y, w, h, h / 2);
  noStroke();
  fill(58, 38, 4, 245);
  textAlign(CENTER, CENTER);
  textSize(textPx);
  text(label, x + w / 2, y + h / 2 + 1);
  pop();
}

function openNameEditor(mode, value, title, required) {
  nameEditorOpen = true;
  nameEditorMode = mode;
  nameEditorValue = cleanOttoName(value) || '';
  nameEditorTitle = title;
  nameEditorRequired = !!required;
  nameEditorHits = [];
  nameEditorCardHit = null;
  dayLogDrag = null;
  panel.drag = null;
  fieldSliderDrag = false;
  boardSizeSliderDrag = false;
  noCamTouchGesture = null;
}

function closeNameEditor() {
  nameEditorOpen = false;
  nameEditorMode = null;
  nameEditorRequired = false;
  nameEditorHits = [];
  nameEditorCardHit = null;
}

function appendNameEditorChar(ch) {
  if (!ch) return;
  if (nameEditorValue.length >= OTTO_NAME_MAX) return;
  if (ch === ' ') {
    if (!nameEditorValue || nameEditorValue.endsWith(' ')) return;
    nameEditorValue += ' ';
    return;
  }
  if (ch === '-' || ch === "'") {
    if (!nameEditorValue || nameEditorValue.endsWith(' ')) return;
    nameEditorValue += ch;
    return;
  }
  if (/^[0-9]$/.test(ch)) {
    nameEditorValue += ch;
    return;
  }
  if (!/^[a-zA-Z]$/.test(ch)) return;
  const upper =
    !nameEditorValue || /[\s\-']$/.test(nameEditorValue);
  nameEditorValue += upper ? ch.toUpperCase() : ch.toLowerCase();
}

function saveNameEditor() {
  const name = cleanOttoName(nameEditorValue);
  if (!name) return;

  if (nameEditorMode === 'draft') {
    draftOttoName = name;
    pendingName = name;
  } else if (nameEditorMode === 'examine') {
    const o = examineRef;
    if (o && examineKind === 'local') {
      o.name = name;
      if (examineSnapshot) examineSnapshot.name = name;
      if (examineClone) examineClone.name = name;
      if (ottoIsFounder(o)) saveFounderProfile(o);
      syncMe();
    }
  } else if (nameEditorMode === 'username') {
    savePlayerName(name);
  }
  closeNameEditor();
}

function handleNameEditorPress() {
  if (!nameEditorCardHit) return;
  for (const hit of nameEditorHits) {
    if (!hitRect(hit, mouseX, mouseY)) continue;
    if (hit.char) {
      appendNameEditorChar(hit.char);
    } else if (hit.action === 'del') {
      nameEditorValue = nameEditorValue.slice(0, -1);
    } else if (hit.action === 'clear') {
      nameEditorValue = '';
    } else if (hit.action === 'space') {
      appendNameEditorChar(' ');
    } else if (hit.action === 'cancel') {
      if (!nameEditorRequired) closeNameEditor();
    } else if (hit.action === 'save') {
      saveNameEditor();
    }
    return;
  }
  if (!hitRect(nameEditorCardHit, mouseX, mouseY) && !nameEditorRequired) {
    closeNameEditor();
  }
}

function handleNameEditorKey() {
  if (keyCode === ENTER) {
    saveNameEditor();
    return;
  }
  if (keyCode === ESCAPE) {
    if (!nameEditorRequired) closeNameEditor();
    return;
  }
  if (keyCode === BACKSPACE) {
    nameEditorValue = nameEditorValue.slice(0, -1);
    return;
  }
  if (key && key.length === 1 && /[a-zA-Z0-9 '\-]/.test(key)) {
    appendNameEditorChar(key);
  }
}

function drawNameKey(x, y, w, h, label, action, s) {
  nameEditorHits.push({
    x,
    y,
    w,
    h,
    char: action ? null : label,
    action: action || null,
  });
  noFill();
  stroke(140, 230, 255, 95);
  strokeWeight(1);
  rect(x, y, w, h, 6);
  noStroke();
  fill(140, 230, 255, 14);
  rect(x, y, w, h, 6);
  fill(220, 245, 255, 230);
  textAlign(CENTER, CENTER);
  textSize(Math.max(10, s * 0.72));
  text(label, x + w / 2, y + h / 2 + 1);
}

function drawNameAction(x, y, w, h, label, action, s, enabled, tone) {
  nameEditorHits.push({ x, y, w, h, action });
  const c =
    tone === 'green'
      ? [126, 255, 190]
      : tone === 'amber'
      ? [255, 200, 110]
      : [150, 220, 255];
  noFill();
  stroke(
    enabled ? color(c[0], c[1], c[2], 150) : color(100, 120, 135, 70)
  );
  strokeWeight(1);
  rect(x, y, w, h, h / 2);
  noStroke();
  fill(
    enabled ? color(c[0], c[1], c[2], 18) : color(80, 100, 115, 10)
  );
  rect(x, y, w, h, h / 2);
  fill(enabled ? color(240, 252, 255, 235) : color(140, 160, 175, 140));
  textAlign(CENTER, CENTER);
  textSize(Math.max(10, s * 0.62));
  text(label, x + w / 2, y + h / 2 + 1);
}

function drawNameEditor() {
  if (!nameEditorOpen) return;

  const s = constrain(width * 0.031, 10, 16);
  const cardW = Math.min(width - 20, 620);
  const pad = Math.max(12, s * 1.0);
  const titleH = Math.max(24, s * 1.8);
  const displayH = Math.max(34, s * 2.4);
  const keyGap = Math.max(3, s * 0.22);
  const keyH = Math.max(26, s * 1.7);
  const actionH = Math.max(28, s * 1.8);
  const gap = Math.max(6, s * 0.5);
  const cardH =
    pad * 2 +
    titleH +
    displayH +
    gap +
    4 * keyH +
    3 * keyGap +
    gap +
    actionH;
  const cardX = (width - cardW) / 2;
  const cardY = (height - cardH) / 2;
  nameEditorCardHit = { x: cardX, y: cardY, w: cardW, h: cardH };
  nameEditorHits = [];

  noStroke();
  fill(4, 10, 16, 225);
  rect(0, 0, width, height);
  fill(6, 14, 22, 248);
  rect(cardX, cardY, cardW, cardH, 16);
  noFill();
  stroke(126, 255, 190, 130);
  strokeWeight(1);
  rect(cardX, cardY, cardW, cardH, 16);
  noStroke();

  textAlign(CENTER, TOP);
  fill(240, 252, 255, 235);
  textSize(Math.max(13, s * 1.0));
  text(nameEditorTitle, cardX + cardW / 2, cardY + pad);

  const displayX = cardX + pad;
  const displayY = cardY + pad + titleH;
  const displayW = cardW - pad * 2;
  noStroke();
  fill(4, 10, 16, 220);
  rect(displayX, displayY, displayW, displayH, 9);
  noFill();
  stroke(140, 230, 255, 90);
  strokeWeight(1);
  rect(displayX, displayY, displayW, displayH, 9);
  noStroke();

  const textSizePx = Math.max(14, s * 1.1);
  const textX = displayX + 10;
  const textY = displayY + displayH / 2;
  const countW = 40;
  const nameAreaW = displayW - 20 - countW;
  const shownName = nameEditorValue || 'TYPE A NAME';
  textAlign(LEFT, CENTER);
  textSize(textSizePx);
  fill(
    nameEditorValue
      ? color(240, 252, 255, 235)
      : color(130, 160, 180, 145)
  );
  text(fitLogText(shownName, nameAreaW), textX, textY + 1);

  const nameW = Math.min(textWidth(nameEditorValue), nameAreaW);
  if (millis() % 1000 < 520) {
    stroke(126, 255, 190, 220);
    strokeWeight(2);
    line(
      textX + nameW + 2,
      displayY + displayH * 0.24,
      textX + nameW + 2,
      displayY + displayH * 0.76
    );
    noStroke();
  }
  textAlign(RIGHT, CENTER);
  fill(130, 160, 180, 140);
  textSize(Math.max(9, s * 0.5));
  text(
    `${nameEditorValue.length}/${OTTO_NAME_MAX}`,
    displayX + displayW - 8,
    textY + 1
  );

  const rows = ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
  let keyY = displayY + displayH + gap;
  for (let r = 0; r < rows.length; r++) {
    const items = rows[r].split('');
    if (r === rows.length - 1) items.push('-', "'", 'DEL');
    const n = items.length;
    const maxKeyW = s * 3.2;
    const keyW = Math.min(
      maxKeyW,
      (displayW - keyGap * (n - 1)) / n
    );
    const rowW = keyW * n + keyGap * (n - 1);
    let keyX = cardX + (cardW - rowW) / 2;
    for (const item of items) {
      drawNameKey(
        keyX,
        keyY,
        keyW,
        keyH,
        item,
        item === 'DEL' ? 'del' : null,
        s
      );
      keyX += keyW + keyGap;
    }
    keyY += keyH + keyGap;
  }

  const actionY = keyY - keyGap;
  const actionGap = keyGap;
  const spaceW = displayW * 0.36;
  const clearW = displayW * 0.18;
  const remaining = displayW - spaceW - clearW - actionGap * 3;
  const cancelW = remaining / 2;
  const saveW = remaining / 2;
  let actionX = cardX + pad;

  drawNameAction(
    actionX,
    actionY,
    spaceW,
    actionH,
    'SPACE',
    'space',
    s,
    true,
    'blue'
  );
  actionX += spaceW + actionGap;
  drawNameAction(
    actionX,
    actionY,
    clearW,
    actionH,
    'CLEAR',
    'clear',
    s,
    nameEditorValue.length > 0,
    'blue'
  );
  actionX += clearW + actionGap;
  drawNameAction(
    actionX,
    actionY,
    cancelW,
    actionH,
    'CANCEL',
    'cancel',
    s,
    !nameEditorRequired,
    'amber'
  );
  actionX += cancelW + actionGap;
  drawNameAction(
    actionX,
    actionY,
    saveW,
    actionH,
    'SAVE',
    'save',
    s,
    !!cleanOttoName(nameEditorValue),
    'green'
  );
  textAlign(LEFT, TOP);
}

function drawMainMenu() {
  if (!mainMenuOpen) return;
  if (settingsOpen) {
    drawSettingsScreen();
    return;
  }
  if (infoOpen) {
    drawInfoScreen();
    return;
  }

  const s = constrain(width * 0.031, 10, 16);
  const cardW = Math.min(width - 28, 380);
  const cardH = Math.min(height - 24, Math.max(320, s * 25));
  const cardX = (width - cardW) / 2;
  const cardY = (height - cardH) / 2;

  noStroke();
  fill(4, 10, 16, 215);
  rect(0, 0, width, height);

  fill(6, 14, 22, 245);
  rect(cardX, cardY, cardW, cardH, 18);
  noFill();
  stroke(126, 255, 190, 120);
  strokeWeight(1);
  rect(cardX, cardY, cardW, cardH, 18);
  noStroke();

  textAlign(CENTER, TOP);
  fill(240, 252, 255, 235);
  textSize(s * 1.6);
  text('OTTO', cardX + cardW / 2, cardY + 14);
  fill(150, 205, 230, 190);
  textSize(s * 0.6);
  text('SHARED COLONY', cardX + cardW / 2, cardY + 14 + s * 1.9);

  const online = shareConnected
    ? (Array.isArray(guests) ? guests.length : 0) + 1
    : 0;
  const status = shareConnected
    ? `ROOM ${SHARE_ROOM} · ${online} ONLINE · ${storedOttos.length} STORED`
    : shareStatus === 'connecting'
    ? 'JOINING SHARED SPACE…'
    : 'SHARED SPACE DISCONNECTED';
  fill(
    shareConnected
      ? color(126, 255, 190, 200)
      : color(255, 205, 120, 200)
  );
  textSize(s * 0.55);
  text(status, cardX + cardW / 2, cardY + 14 + s * 3.0);
  fill(150, 205, 230, 150);
  textSize(s * 0.5);
  text(
    `PLAYER · ${playerName || 'SET NAME IN SETTINGS'}`,
    cardX + cardW / 2,
    cardY + 14 + s * 3.65
  );

  const living = livingLocalOtto();
  const btnW = cardW - 32;
  const btnH = s * 2.6;
  const gap = s * 0.7;
  const stackH = 4 * btnH + 3 * gap;
  const buttonsTop = cardY + s * 4.4;
  const buttonsBottom = cardY + cardH - 14;
  let y =
    buttonsTop +
    Math.max(0, (buttonsBottom - buttonsTop - stackH) / 2);

  menuPlayHit = { x: cardX + 16, y, w: btnW, h: btnH };
  const playSubtitle = living
    ? `RESUME FIELD ${living.fieldId | 0}`
    : storedOttos.length
    ? 'USE A STORED OR NEW OTTO'
    : 'START A NEW COLONY';
  drawMenuButton(
    menuPlayHit,
    'PLAY',
    playSubtitle,
    shareConnected,
    [126, 255, 190]
  );
  y += btnH + gap;

  menuSpectateHit = { x: cardX + 16, y, w: btnW, h: btnH };
  menuRetryHit = null;
  if (shareConnected) {
    drawMenuButton(
      menuSpectateHit,
      'SPECTATE',
      'WATCH WITHOUT PLAYING',
      true,
      [140, 230, 255]
    );
  } else {
    menuSpectateHit = null;
    menuRetryHit = { x: cardX + 16, y, w: btnW, h: btnH };
    drawMenuButton(
      menuRetryHit,
      'RETRY CONNECTION',
      shareStatus === 'connecting' ? 'JOINING SHARED SPACE…' : 'TRY AGAIN',
      shareStatus !== 'connecting',
      [255, 205, 120]
    );
  }
  y += btnH + gap;

  menuInfoHit = { x: cardX + 16, y, w: btnW, h: btnH };
  drawMenuButton(
    menuInfoHit,
    'INFO',
    'STATS · MUTATIONS · HOW TO PLAY',
    true,
    [255, 205, 120]
  );
  y += btnH + gap;

  menuSettingsHit = { x: cardX + 16, y, w: btnW, h: btnH };
  drawMenuButton(
    menuSettingsHit,
    'SETTINGS',
    'PLAYER NAME · NUMBERS · LOG · AR · AUTO SKIP · FULLSCREEN · DEV',
    true,
    [180, 200, 255]
  );
}

function drawSettingsDescriptions(rows, cardX, cardW, s) {
  if (!rows || !rows.length) return;
  let hovered = null;
  for (const row of rows) {
    if (hitRect(row, mouseX, mouseY)) {
      hovered = row;
      break;
    }
  }
  if (!hovered || !hovered.description) return;

  const panelX = cardX + cardW + 16;
  const available = width - panelX - 16;
  if (available < 140) return;
  const panelW = Math.min(244, available);
  const pad = s * 0.9;
  const titleSize = Math.max(10, s * 0.72);
  const descSize = Math.max(9, s * 0.62);
  const lines = wrapInfoText(hovered.description, descSize, panelW - pad * 2);
  const titleH = titleSize * 1.35;
  const panelH =
    pad * 2 + titleH + s * 0.35 + lines.length * descSize * 1.45;
  const panelY = constrain(hovered.y, 16, Math.max(16, height - panelH - 16));

  noStroke();
  fill(4, 10, 16, 170);
  rect(panelX + 4, panelY + 4, panelW, panelH, 12);
  fill(6, 14, 22, 242);
  rect(panelX, panelY, panelW, panelH, 12);
  noFill();
  stroke(140, 230, 255, 90);
  strokeWeight(1);
  rect(panelX, panelY, panelW, panelH, 12);
  stroke(140, 230, 255, 55);
  line(cardX + cardW + 4, hovered.y + hovered.h / 2, panelX, hovered.y + hovered.h / 2);
  noStroke();

  textAlign(LEFT, TOP);
  textStyle(NORMAL);
  fill(240, 252, 255, 235);
  textSize(titleSize);
  text(hovered.label, panelX + pad, panelY + pad);
  fill(160, 205, 228, 205);
  textSize(descSize);
  let textY = panelY + pad + titleH + s * 0.35;
  for (const line of lines) {
    text(line, panelX + pad, textY);
    textY += descSize * 1.45;
  }
}

function drawSettingsScreen() {
  const s = constrain(width * 0.031, 10, 16);
  const cardW = Math.min(width - 28, 380);
  const cardH = Math.min(height - 24, Math.max(350, s * 28));
  const cardX = (width - cardW) / 2;
  const cardY = (height - cardH) / 2;

  noStroke();
  fill(4, 10, 16, 215);
  rect(0, 0, width, height);
  fill(6, 14, 22, 245);
  rect(cardX, cardY, cardW, cardH, 18);
  noFill();
  stroke(126, 255, 190, 120);
  strokeWeight(1);
  rect(cardX, cardY, cardW, cardH, 18);
  noStroke();

  textAlign(LEFT, TOP);
  fill(240, 252, 255, 235);
  textSize(s * 1.35);
  text('SETTINGS', cardX + 18, cardY + 14);

  const backW = Math.max(60, s * 4.6);
  const backH = s * 1.9;
  settingsBackHit = {
    x: cardX + cardW - backW - 14,
    y: cardY + 12,
    w: backW,
    h: backH,
  };
  noFill();
  stroke(140, 230, 255, 110);
  strokeWeight(1);
  rect(
    settingsBackHit.x,
    settingsBackHit.y,
    settingsBackHit.w,
    settingsBackHit.h,
    backH / 2
  );
  noStroke();
  fill(190, 235, 250, 220);
  textAlign(CENTER, CENTER);
  textSize(s * 0.6);
  text(
    'BACK',
    settingsBackHit.x + settingsBackHit.w / 2,
    settingsBackHit.y + settingsBackHit.h / 2 + 1
  );

  const rowW = cardW - 32;
  const gap = s * 0.42;
  const listTop = cardY + s * 3.2;
  const listBottom = cardY + cardH - s * 0.8;
  const rowCount = 9;
  const rowH = Math.max(
    24,
    Math.min(
      s * 2.8,
      (listBottom - listTop - gap * (rowCount - 1)) / rowCount
    )
  );
  settingsViewTop = listTop;
  settingsViewBottom = listBottom;
  settingsViewLeft = cardX + 16;
  settingsViewRight = cardX + cardW - 16;
  const totalRowsH = rowCount * rowH + (rowCount - 1) * gap;
  settingsScrollMax = Math.max(0, totalRowsH - (listBottom - listTop));
  settingsScroll = constrain(settingsScroll, 0, settingsScrollMax);

  const settingsRows = [];
  let y = listTop - settingsScroll;

  const ctx = drawingContext;
  ctx.save();
  ctx.beginPath();
  ctx.rect(settingsViewLeft - 2, listTop, rowW + 4, listBottom - listTop);
  ctx.clip();

  const row = (label, value, tone, enabled, description) => {
    const hit = { x: cardX + 16, y, w: rowW, h: rowH };
    hit.label = label;
    hit.description = description || '';
    noFill();
    stroke(
      enabled
        ? color(tone[0], tone[1], tone[2], 130)
        : color(100, 120, 135, 70)
    );
    strokeWeight(1);
    rect(hit.x, hit.y, hit.w, hit.h, 9);
    noStroke();
    fill(
      enabled ? color(tone[0], tone[1], tone[2], 16) : color(80, 100, 115, 10)
    );
    rect(hit.x, hit.y, hit.w, hit.h, 9);
    textAlign(LEFT, CENTER);
    fill(enabled ? color(240, 252, 255, 230) : color(140, 160, 175, 150));
    textSize(s * 0.8);
    text(label, hit.x + 12, hit.y + hit.h / 2 + 1);
    textAlign(RIGHT, CENTER);
    fill(
      enabled ? color(tone[0], tone[1], tone[2], 230) : color(120, 140, 155, 130)
    );
    textSize(s * 0.72);
    text(value, hit.x + hit.w - 12, hit.y + hit.h / 2 + 1);
    y += hit.h + gap;
    if (hit.y + hit.h > listTop && hit.y < listBottom) {
      settingsRows.push(hit);
    }
    return hit;
  };

  settingsNameHit = row(
    'PLAYER NAME',
    playerName || 'SET NAME',
    [255, 230, 150],
    true,
    'Change the name other players see. Stored on this device.'
  );
  settingsDamageHit = row(
    'DAMAGE NUMBERS',
    damageNumbersOn ? 'ON' : 'OFF',
    [255, 120, 110],
    true,
    'Show red damage totals floating above the affected HP bar.'
  );
  settingsHealingHit = row(
    'HEALING NUMBERS',
    healingNumbersOn ? 'ON' : 'OFF',
    [126, 255, 190],
    true,
    'Show green healing totals floating above the affected HP bar.'
  );
  settingsCompoundHit = row(
    'COMPOUND NUMBERS',
    compoundNumbersOn ? 'ON' : 'OFF',
    [200, 220, 255],
    true,
    'ON merges hits within 0.75s into one total. OFF shows each hit separately.'
  );
  settingsLogHit = row(
    'DAILY LOG',
    dayLogAutoShow ? 'ON' : 'OFF',
    [255, 215, 140],
    true,
    'Show the daily log automatically when a day ends. DAY LOG reopens it.'
  );
  settingsArHit = row(
    'AR CAMERA',
    cameraOff ? 'ENABLE' : 'DISABLE',
    [126, 255, 190],
    true,
    'Use the rear camera and an ArUco marker instead of the board view.'
  );
  settingsAutoHit = row(
    'AUTO SKIP',
    autoSkipDay ? 'ON' : 'OFF',
    [140, 230, 255],
    true,
    'Automatically vote to start the next day when the game pauses.'
  );
  settingsFullHit = row(
    'FULLSCREEN',
    isPageFullscreen() ? 'EXIT' : 'ENTER',
    [255, 205, 120],
    true,
    'Enter or leave fullscreen on this device.'
  );
  settingsDevHit = row(
    'DEV TOOLS',
    devMode ? 'ON' : 'OFF',
    [255, 180, 140],
    true,
    'Open the PIN-protected tuning tools for speed, food and resets.'
  );

  ctx.restore();

  if (settingsScrollMax > 0) {
    const trackH = listBottom - listTop;
    const thumbH = Math.max(24, trackH * (trackH / totalRowsH));
    const thumbY =
      listTop +
      (trackH - thumbH) * (settingsScroll / Math.max(1, settingsScrollMax));
    noStroke();
    fill(255, 255, 255, 24);
    rect(cardX + cardW - 11, listTop, 3, trackH, 1.5);
    fill(126, 255, 190, 150);
    rect(cardX + cardW - 11, thumbY, 3, thumbH, 1.5);
  }

  drawSettingsDescriptions(settingsRows, cardX, cardW, s);
}

function wrapInfoText(text, size, maxW) {
  textSize(size);
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (!line || textWidth(test) <= maxW) {
      line = test;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawInfoScreen() {
  const s = constrain(width * 0.031, 10, 16);
  const cardW = Math.min(width - 28, 520);
  const cardH = Math.min(height - 24, 560);
  const cardX = (width - cardW) / 2;
  const cardY = (height - cardH) / 2;

  noStroke();
  fill(4, 10, 16, 215);
  rect(0, 0, width, height);
  fill(6, 14, 22, 245);
  rect(cardX, cardY, cardW, cardH, 18);
  noFill();
  stroke(126, 255, 190, 120);
  strokeWeight(1);
  rect(cardX, cardY, cardW, cardH, 18);
  noStroke();

  textAlign(LEFT, TOP);
  fill(240, 252, 255, 235);
  textSize(s * 1.35);
  text('INFO', cardX + 18, cardY + 14);

  const backW = Math.max(60, s * 4.6);
  const backH = s * 1.9;
  infoBackHit = {
    x: cardX + cardW - backW - 14,
    y: cardY + 12,
    w: backW,
    h: backH,
  };
  noFill();
  stroke(140, 230, 255, 110);
  strokeWeight(1);
  rect(infoBackHit.x, infoBackHit.y, infoBackHit.w, infoBackHit.h, backH / 2);
  noStroke();
  fill(190, 235, 250, 220);
  textAlign(CENTER, CENTER);
  textSize(s * 0.6);
  text(
    'BACK',
    infoBackHit.x + infoBackHit.w / 2,
    infoBackHit.y + infoBackHit.h / 2 + 1
  );

  const contentX = cardX + 18;
  const contentY = cardY + 58;
  const contentW = cardW - 36;
  const contentH = cardH - 98;
  infoView = { x: contentX, y: contentY, w: contentW, h: contentH };

  const blocks = [
    {
      title: 'HOW TO PLAY',
      body:
        'Choose PLAY from the main menu. Pick a field, then use a stored Otto or create a new one. Drag your Otto into the field to place it. When a day ends the field pauses; vote YES to start the next day. The hamburger opens this menu at any time. Your Ottos keep running while the menu is open.',
    },
    {
      title: 'STATS',
      body:
        'ATTACK is damage in a fight. SPEED is movement in field units per second. SIZE scales the sprite and makes the Otto more threatening. SIGHT is how far food and rivals are noticed. AGGRESSION below a rival Size x 10 means flee; at or above it means hunt. HP is health, and ENERGY/DAY is the food needed each day. Hungry Ottos starve at day end.',
    },
    {
      title: 'MUTATIONS',
      body:
        'Newborns have a 10% chance of FIRE and a 10% chance of REGEN. A child of a parent with a mutation has a 20% chance of inheriting it. FIRE burns for 10% of hit damage per second for 3 ticks; different Fire Ottos add separate stacks. REGEN heals 5% max HP per second and flashes green.',
    },
    {
      title: 'FIELD VIEW',
      body:
        'Board View: one-finger drag rotates, two-finger drag pans, pinch zooms. Desktop: drag pans, right-drag rotates, wheel zooms. FIELD switches fields. SPECTATE watches without voting, placing, storing, examining, or using dev tools; your Ottos keep running.',
    },
  ];

  const lines = [];
  for (const block of blocks) {
    lines.push({
      text: block.title,
      size: Math.max(12, s * 0.85),
      tone: [126, 255, 190],
      gap: s * 1.0,
      title: true,
    });
    const bodySize = Math.max(11, s * 0.68);
    for (const lineText of wrapInfoText(block.body, bodySize, contentW)) {
      lines.push({
        text: lineText,
        size: bodySize,
        tone: [200, 220, 235],
        gap: s * 0.2,
        title: false,
      });
    }
  }

  let totalH = 0;
  for (const line of lines) totalH += line.gap + line.size * 1.35;
  infoScrollMax = Math.max(0, totalH - contentH);
  infoScroll = constrain(infoScroll, 0, infoScrollMax);

  const ctx = drawingContext;
  ctx.save();
  ctx.beginPath();
  ctx.rect(contentX, contentY, contentW, contentH);
  ctx.clip();
  let y = contentY - infoScroll;
  for (const line of lines) {
    y += line.gap;
    textAlign(LEFT, TOP);
    fill(line.tone[0], line.tone[1], line.tone[2], line.title ? 230 : 200);
    textSize(line.size);
    text(line.text, contentX, y);
    y += line.size * 1.35;
  }
  ctx.restore();

  if (infoScrollMax > 0) {
    const trackH = contentH;
    const thumbH = Math.max(24, trackH * (contentH / totalH));
    const thumbY =
      contentY +
      (trackH - thumbH) * (infoScroll / Math.max(1, infoScrollMax));
    noStroke();
    fill(255, 255, 255, 24);
    rect(cardX + cardW - 12, contentY, 3, trackH, 1.5);
    fill(126, 255, 190, 150);
    rect(cardX + cardW - 12, thumbY, 3, thumbH, 1.5);
  }

  fill(150, 205, 230, 150);
  textAlign(CENTER, BOTTOM);
  textSize(s * 0.5);
  text(
    infoScrollMax > 0 ? 'DRAG TO SCROLL' : '',
    cardX + cardW / 2,
    cardY + cardH - 10
  );
}

function drawOttoPrompt() {
  if (!ottoPromptOpen || mainMenuOpen || spectateMode) return;

  const s = constrain(width * 0.031, 10, 16);
  const sheetW = Math.min(width - 20, 460);
  const btnH = s * 2.4;
  const gap = s * 0.7;
  const hasStored = storedOttos.length > 0;
  const contentH =
    s * 2.2 +
    s * 1.2 +
    (hasStored ? btnH + gap : 0) +
    btnH +
    s * 3.0;
  const sheetH = Math.min(height * 0.6, Math.max(s * 8, contentH));
  const sheetX = (width - sheetW) / 2;
  const sheetY = height - sheetH - 10;

  noStroke();
  fill(4, 10, 16, 90);
  rect(0, 0, width, height);
  fill(6, 14, 22, 245);
  rect(sheetX, sheetY, sheetW, sheetH, 16);
  noFill();
  stroke(126, 255, 190, 120);
  strokeWeight(1);
  rect(sheetX, sheetY, sheetW, sheetH, 16);
  noStroke();

  textAlign(CENTER, TOP);
  fill(240, 252, 255, 235);
  textSize(s * 0.9);
  text(
    `FIELD ${activeFieldId} · CHOOSE AN OTTO`,
    sheetX + sheetW / 2,
    sheetY + 12
  );

  const btnW = sheetW - 28;
  let y = sheetY + s * 2.2;

  ottoPromptStoredHit = null;
  if (storedOttos.length) {
    ottoPromptStoredHit = { x: sheetX + 14, y, w: btnW, h: btnH };
    drawMenuButton(
      ottoPromptStoredHit,
      'USE STORED OTTO',
      `${storedOttos.length} READY TO PLACE`,
      true,
      [126, 255, 190]
    );
    y += btnH + gap;
  } else {
    fill(150, 185, 210, 160);
    textAlign(CENTER, CENTER);
    textSize(s * 0.55);
    text('NO STORED OTTOS', sheetX + sheetW / 2, y + s * 0.5);
    y += s * 1.2;
  }

  ottoPromptCreateHit = { x: sheetX + 14, y, w: btnW, h: btnH };
  drawMenuButton(
    ottoPromptCreateHit,
    'CREATE NEW OTTO',
    'OPEN THE CREATION SCREEN',
    true,
    [255, 205, 120]
  );

  ottoPromptBackHit = {
    x: sheetX + sheetW / 2 - s * 3.5,
    y: sheetY + sheetH - s * 2.0,
    w: s * 7,
    h: s * 1.6,
  };
  drawMenuButton(
    ottoPromptBackHit,
    'BACK TO MENU',
    '',
    true,
    [150, 205, 230]
  );
}

// ----------------------------------------------------------------------- hud

function drawTopActionButtons(s) {
  const chipH = s * 1.9;
  const chipY = 16 + s * 4.85;
  storageHit = null;
  dayLogToggleHit = null;

  if (!spectateMode && !panel.open && !placementActive && !storageOpen) {
    let x = 18;
    const count = storedOttos.length;
    const storageLabel = count ? `STORAGE · ${count}` : 'STORAGE';
    textSize(s * 0.58);
    const sw = textWidth(storageLabel) + 22;
    storageHit = { x, y: chipY, w: sw, h: chipH };

    noFill();
    stroke(count ? color(126, 255, 190, 170) : color(140, 230, 255, 85));
    strokeWeight(1);
    rect(x, chipY, sw, chipH, chipH / 2);
    noStroke();
    fill(count ? color(126, 255, 190, 230) : color(150, 235, 255, 200));
    textAlign(CENTER, CENTER);
    text(storageLabel, x + sw / 2, chipY + chipH / 2 + 1);

    x += sw + 8;
    const log = activeFieldLog();
    if (
      !allocationActive &&
      !colonyLost &&
      !fieldIntroActive(activeFieldId) &&
      log.snapshot
    ) {
      const logLabel = dayLogVisible() ? 'HIDE LOG' : 'DAY LOG';
      textSize(s * 0.58);
      const lw = textWidth(logLabel) + 22;
      dayLogToggleHit = { x, y: chipY, w: lw, h: chipH };

      noFill();
      stroke(255, 205, 120, 145);
      strokeWeight(1);
      rect(x, chipY, lw, chipH, chipH / 2);
      noStroke();
      fill(255, 215, 140, 220);
      textAlign(CENTER, CENTER);
      text(logLabel, x + lw / 2, chipY + chipH / 2 + 1);
    }
  }
}


function drawDayCount() {
  if (!dayCountVisible()) return;
  const st = activeFieldState();
  const day = st && st.started ? Math.max(1, st.day | 0) : 0;
  const s = constrain(width * 0.031, 10, 16);

  push();
  textStyle(NORMAL);
  textAlign(CENTER, TOP);
  textSize(Math.max(13, s * 1.15));
  fill(235, 250, 255, 115);
  text(`DAY ${day}`, width / 2, 15);
  pop();
}

function dayCountVisible() {
  return (
    !mainMenuOpen &&
    !settingsOpen &&
    !infoOpen &&
    !nameEditorOpen &&
    !allocationActive &&
    !storageOpen &&
    !placementActive &&
    (playActive || spectateMode)
  );
}

function drawHud() {
  const s = constrain(width * 0.031, 10, 16);
  const found = marker.found;
  const online = shareConnected
    ? (Array.isArray(guests) ? guests.length : 0) + 1
    : 0;

  push();
  noStroke();

  // Title.
  textAlign(LEFT, TOP);
  drawHamburgerButton();
  const titleX = hamburgerHit ? hamburgerHit.x + hamburgerHit.w + 8 : 18;
  fill(240, 252, 255, 235);
  textSize(s * 1.15);
  text('OTTO', titleX, 16);
  if (logoImg) {
    const logoW = textWidth('OTTO');
    image(logoImg, titleX + logoW + 8, 15, s * 1.15, s * 1.15);
  }
  // Room state.
  let roomText = 'CONNECTING TO SHARED SPACE...';
  let roomTone = [150, 200, 220];
  if (shareConnected) {
    roomText = `ROOM ${SHARE_ROOM} · ${online} ONLINE`;
    roomTone = [126, 255, 190];
  } else if (shareStatus === 'connecting') {
    roomText = 'JOINING SHARED SPACE...';
    roomTone = [255, 205, 120];
  } else if (shareStatus === 'unsupported') {
    roomText = 'SHARED SPACE UNSUPPORTED';
    roomTone = [255, 150, 150];
  } else if (shareStatus === 'error' || shareError) {
    roomText = 'SHARED SPACE ERROR';
    roomTone = [255, 150, 150];
  }
  fill(roomTone[0], roomTone[1], roomTone[2], 190);
  textSize(s * 0.66);
  text(roomText, 18, 16 + s * 2.95);

  // The colour of this phone's colony, so "YOU" is easy to find on the table.
  const myColor = colonyColorFor(window.shareClientId);
  const roomW = textWidth(roomText);
  const swX = 18 + roomW + s * 0.9;
  const swY = 16 + s * 2.95 + s * 0.33;
  fill(myColor[0], myColor[1], myColor[2], 235);
  circle(swX, swY, s * 0.6);
  fill(myColor[0], myColor[1], myColor[2], 210);
  textSize(s * 0.55);
  text('YOU', swX + s * 0.55, 16 + s * 2.95 + 1);

  // Day progress timer for the active field.
  const activeHudState = activeFieldState();
  const dayStarted = activeHudState.started;
  const dayProgress = !dayStarted
    ? 0
    : paused
    ? 1
    : constrain(dayClock / DAY_SECONDS, 0, 1);
  const barW = Math.min(width * 0.42, s * 18);
  const barH = s * 0.42;
  const barX = 18;
  const barY = 16 + s * 3.95;
  noStroke();
  fill(255, 255, 255, 34);
  rect(barX, barY, barW, barH, barH / 2);
  fill(
    !dayStarted
      ? color(140, 230, 255, 160)
      : paused
      ? color(255, 200, 110, 200)
      : color(126, 255, 190, 200)
  );
  rect(barX, barY, barW * dayProgress, barH, barH / 2);
  fill(180, 220, 240, 170);
  textSize(s * 0.55);
  textAlign(LEFT, CENTER);
  text(
    !dayStarted
      ? 'LOBBY'
      : paused
      ? 'PAUSED'
      : `${Math.max(0, Math.ceil(DAY_SECONDS - dayClock))}s`,
    barX + barW + 8,
    barY + barH / 2 + 1
  );

  // HUD controls.
  autoHit = null;
  cameraToggleHit = null;
  cameraStartHit = null;
  speedHits = [];
  boardSizeSliderHit = null;
  boardSizeSliderDrag = false;
  devHit = null;
  spawnHit = null;
  storageHit = null;
  foodMinusHit = null;
  foodPlusHit = null;
  fieldSliderHit = null;
  pauseAllHit = null;
  resetLobbyHit = null;
  const rowH = s * 1.9;
  const rowY = 16 + s * 4.85;

  const chipH = rowH;
  const chipY = rowY;

  if (spectateMode) {
    fill(140, 230, 255, 220);
    textAlign(LEFT, CENTER);
    textSize(s * 0.62);
    text('SPECTATING', 18, chipY - s * 0.7);
  }

  const speedRowY = chipY + chipH + 8;
  if (!spectateMode && !panel.open && devMode) {
    const shownScale =
      shareConnected && typeof shared.timeScale === 'number'
        ? shared.timeScale
        : timeScale;
    let tx = 18;
    for (const scale of [1, 2, 5, 10]) {
      const label = `${scale}×`;
      textSize(s * 0.58);
      const tw = Math.max(28, textWidth(label) + 18);
      const active = shownScale === scale;
      speedHits.push({ x: tx, y: speedRowY, w: tw, h: chipH, scale });

      noFill();
      stroke(
        active ? color(255, 200, 110, 180) : color(140, 230, 255, 85)
      );
      strokeWeight(1);
      rect(tx, speedRowY, tw, chipH, chipH / 2);
      noStroke();
      fill(
        active ? color(255, 200, 110, 235) : color(150, 235, 255, 200)
      );
      textAlign(CENTER, CENTER);
      text(label, tx + tw / 2, speedRowY + chipH / 2 + 1);
      tx += tw + 6;
    }
  }

  // Dev-only shared settings: food, field size, pause and lobby reset.
  const devRowY = chipY + (chipH + 8) * 2;
  if (!spectateMode && !panel.open && devMode) {
    // Daily food per active colony.
    let y = devRowY;
    textAlign(LEFT, CENTER);
    textSize(s * 0.55);
    fill(170, 215, 235, 190);
    text('FOOD/COLONY', 18, y + chipH / 2);
    const foodLabelW = textWidth('FOOD/COLONY');
    let fx = 18 + foodLabelW + 10;
    const foodValue = String(currentFoodPerColony());
    textSize(s * 0.62);
    const foodValueW = Math.max(30, textWidth(foodValue) + 14);

    foodMinusHit = { x: fx, y, w: chipH, h: chipH };
    noFill();
    stroke(140, 230, 255, 100);
    strokeWeight(1);
    rect(fx, y, chipH, chipH, chipH / 2);
    noStroke();
    fill(200, 235, 250, 220);
    textAlign(CENTER, CENTER);
    textSize(s * 0.72);
    text('−', fx + chipH / 2, y + chipH / 2 + 1);
    fx += chipH + 6;

    noFill();
    stroke(140, 230, 255, 90);
    strokeWeight(1);
    rect(fx, y, foodValueW, chipH, 6);
    noStroke();
    fill(240, 252, 255, 235);
    textSize(s * 0.62);
    text(foodValue, fx + foodValueW / 2, y + chipH / 2 + 1);
    fx += foodValueW + 6;

    foodPlusHit = { x: fx, y, w: chipH, h: chipH };
    noFill();
    stroke(140, 230, 255, 100);
    strokeWeight(1);
    rect(fx, y, chipH, chipH, chipH / 2);
    noStroke();
    fill(200, 235, 250, 220);
    textAlign(CENTER, CENTER);
    textSize(s * 0.72);
    text('+', fx + chipH / 2, y + chipH / 2 + 1);

    // Marker-span slider: how many marker widths the play area spans.
    y += chipH + 8;
    textAlign(LEFT, CENTER);
    textSize(s * 0.55);
    fill(170, 215, 235, 190);
    const markerSuffix =
      marker.found && marker.id != null
        ? ` · ID ${marker.id}`
        : cameraOff
        ? ` · FIELD ${activeFieldId}`
        : '';
    const fieldLabel = `MARKER SPAN ${ARUCO_FIELD_SPAN}${markerSuffix}`;
    text(fieldLabel, 18, y + chipH / 2);
    textSize(s * 0.55);
    const fieldLabelW = textWidth(fieldLabel);
    const trackX = 18 + fieldLabelW + 12;
    const trackW = Math.max(60, Math.min(180, width - trackX - 20));
    const trackY = y + chipH / 2;
    fieldSliderHit = {
      x: trackX - 8,
      y,
      w: trackW + 16,
      h: chipH,
      trackX,
      trackW,
    };

    noStroke();
    fill(255, 255, 255, 28);
    rect(trackX, trackY - 2, trackW, 4, 2);
    const t = constrain(
      (ARUCO_FIELD_SPAN - ARUCO_FIELD_SPAN_MIN) /
        (ARUCO_FIELD_SPAN_MAX - ARUCO_FIELD_SPAN_MIN),
      0,
      1
    );
    fill(255, 200, 110, 190);
    rect(trackX, trackY - 2, trackW * t, 4, 2);
    fill(255, 200, 110, 230);
    circle(trackX + trackW * t, trackY, 12);

    // Board-view field size. Only meaningful without the AR camera; the slider
    // adjusts the same zoom that pinching/wheeling normally controls.
    if (cameraOff) {
      y += chipH + 8;
      textAlign(LEFT, CENTER);
      textSize(s * 0.55);
      fill(170, 215, 235, 190);
      const sizeLabel = `BOARD FIELD ${Math.round(noCamView.zoom * 100)}%`;
      text(sizeLabel, 18, y + chipH / 2);
      const sizeLabelW = textWidth(sizeLabel);
      const sizeTrackX = 18 + sizeLabelW + 12;
      const sizeTrackW = Math.max(
        80,
        Math.min(200, width - sizeTrackX - 20)
      );
      const sizeTrackY = y + chipH / 2;
      boardSizeSliderHit = {
        x: sizeTrackX - 8,
        y,
        w: sizeTrackW + 16,
        h: chipH,
        trackX: sizeTrackX,
        trackW: sizeTrackW,
      };

      noStroke();
      fill(255, 255, 255, 28);
      rect(sizeTrackX, sizeTrackY - 2, sizeTrackW, 4, 2);
      const zt = constrain(
        (noCamView.zoom - NO_CAM_ZOOM_MIN) /
          (NO_CAM_ZOOM_MAX - NO_CAM_ZOOM_MIN),
        0,
        1
      );
      fill(255, 200, 110, 190);
      rect(sizeTrackX, sizeTrackY - 2, sizeTrackW * zt, 4, 2);
      fill(255, 200, 110, 230);
      circle(sizeTrackX + sizeTrackW * zt, sizeTrackY, 12);
    }

    // Pause-all and lobby-reset buttons.
    y += chipH + 8;
    const pausedByDev = forcedPauseActive();
    const pauseLabel = pausedByDev ? 'RESUME ALL' : 'PAUSE ALL';
    textSize(s * 0.58);
    const pauseW = textWidth(pauseLabel) + 22;
    pauseAllHit = { x: 18, y, w: pauseW, h: chipH };
    noFill();
    stroke(
      pausedByDev ? color(126, 255, 190, 170) : color(255, 200, 110, 130)
    );
    strokeWeight(1);
    rect(18, y, pauseW, chipH, chipH / 2);
    noStroke();
    fill(
      pausedByDev ? color(126, 255, 190, 230) : color(255, 200, 110, 220)
    );
    textAlign(CENTER, CENTER);
    text(pauseLabel, 18 + pauseW / 2, y + chipH / 2 + 1);

    const armed = millis() < resetLobbyArmedUntil;
    const resetLabel = armed ? 'CONFIRM RESET' : 'RESET LOBBY';
    textSize(s * 0.58);
    const resetW = textWidth(resetLabel) + 22;
    const resetX = 18 + pauseW + 10;
    resetLobbyHit = { x: resetX, y, w: resetW, h: chipH };
    noFill();
    stroke(armed ? color(255, 120, 110, 200) : color(255, 150, 140, 110));
    strokeWeight(1);
    rect(resetX, y, resetW, chipH, chipH / 2);
    noStroke();
    fill(armed ? color(255, 120, 110, 235) : color(255, 150, 140, 190));
    textAlign(CENTER, CENTER);
    text(resetLabel, resetX + resetW / 2, y + chipH / 2 + 1);
  }

  // Top action buttons stay above the full-screen daily log as well.
  drawTopActionButtons(s);

  // Hint while searching for the marker, unless a placement prompt is already
  // telling the player what to do.
  if (
    !cameraOff &&
    !found &&
    !placementActive &&
    !placementQueued &&
    !allocationActive &&
    !storageOpen
  ) {
    textAlign(CENTER, BOTTOM);
    fill(205, 232, 245, 180);
    textSize(s * 0.8);
    text('POINT AT THE CENTER ARUCO MARKER', width / 2, height - 20);
  }

  pop();

  drawScoreboard();
  drawDayCount();
}

function setDevMode(on) {
  devMode = !!on;
  if (!devMode) {
    setTimeScale(1);
    if (shareConnected && forcedPauseActive()) {
      toggleForcePauseAll();
    }
    resetLobbyArmedUntil = 0;
    fieldSliderDrag = false;
  }
}

function openDevPin() {
  devPinOpen = true;
  devPinEntry = '';
  devPinErrorUntil = 0;
}

function closeDevPin() {
  devPinOpen = false;
  devPinEntry = '';
  devPinErrorUntil = 0;
}

function addDevPinDigit(digit) {
  if (devPinEntry.length >= 4) return;
  devPinEntry += digit;
  if (devPinEntry.length === 4) {
    if (devPinEntry === DEV_PIN) {
      setDevMode(true);
      closeDevPin();
    } else {
      devPinEntry = '';
      devPinErrorUntil = millis() + 1400;
    }
  }
}

function handleDevPinPress() {
  if (hitRect(devPinCloseHit, mouseX, mouseY)) {
    closeDevPin();
    return;
  }
  for (const hit of devPinHits) {
    if (!hitRect(hit, mouseX, mouseY)) continue;
    if (hit.action === 'digit') addDevPinDigit(hit.value);
    else if (hit.action === 'clear') devPinEntry = '';
    else if (hit.action === 'back') {
      devPinEntry = devPinEntry.slice(0, -1);
    }
    return;
  }
}

function drawCameraEscapeButton() {
  if (allocationActive && !storageOpen) return;
  cameraToggleHit = null;
  cameraStartHit = null;
  fieldIdHit = null;
  if (storageOpen) return;
  if (cameraOff) return;

  const s = constrain(width * 0.031, 10, 16);
  const h = s * 1.9;
  const y = hamburgerVisible() ? 16 + s * 1.7 + 8 : 16;
  let x = 18;

  textSize(s * 0.58);
  const startLabel = 'START CAMERA';
  const startW = textWidth(startLabel) + 22;
  cameraStartHit = { x, y, w: startW, h };
  noFill();
  stroke(126, 255, 190, 140);
  strokeWeight(1);
  rect(x, y, startW, h, h / 2);
  noStroke();
  fill(126, 255, 190, 220);
  textAlign(CENTER, CENTER);
  text(startLabel, x + startW / 2, y + h / 2 + 1);
  x += startW + 8;

  const boardLabel = 'BOARD VIEW';
  const boardW = textWidth(boardLabel) + 22;
  cameraToggleHit = { x, y, w: boardW, h };
  noFill();
  stroke(255, 200, 110, 170);
  strokeWeight(1);
  rect(x, y, boardW, h, h / 2);
  noStroke();
  fill(255, 220, 150, 225);
  textAlign(CENTER, CENTER);
  text(boardLabel, x + boardW / 2, y + h / 2 + 1);

  fill(150, 205, 230, 190);
  textAlign(LEFT, CENTER);
  textSize(s * 0.52);
  text('START THE AR CAMERA OR USE THE BOARD VIEW', 18, y + h + s * 0.9);
}

function drawNoCamControls() {
  fieldIdHit = null;
  noCamZoomInHit = null;
  noCamZoomOutHit = null;
  noCamRotateLeftHit = null;
  noCamRotateRightHit = null;
  if (!cameraOff) return;
  if (
    panel.open ||
    storageOpen ||
    placementActive ||
    allocationActive ||
    colonyLost ||
    (!spectateMode && dayLogVisible())
  ) {
    return;
  }

  const s = constrain(width * 0.031, 10, 16);
  const h = s * 1.9;
  const y = height - h - 16;
  const x = 18;

  textSize(s * 0.58);
  const fieldW = textWidth('FIELD ' + activeFieldId) + 18;
  fieldIdHit = { x, y, w: fieldW, h };
  drawStoragePill(
    x,
    y,
    fieldW,
    h,
    'FIELD ' + activeFieldId,
    true,
    [126, 255, 190]
  );

  fill(150, 205, 230, 160);
  textAlign(LEFT, CENTER);
  textSize(s * 0.52);
  const hint = window.isMobile
    ? '1-FINGER ROTATE · 2-FINGER PAN · PINCH ZOOM'
    : 'DRAG PAN · RIGHT-DRAG ROTATE · WHEEL ZOOM';
  text(hint, 18, y - s * 1.1);
  textAlign(LEFT, TOP);
}

function drawNoCamGround() {
  if (!cameraOff || !field.ok || !field.corners || field.corners.length !== 4) {
    return;
  }
  const ctx = drawingContext;
  const c = field.corners;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(c[0].x, c[0].y);
  for (let i = 1; i < 4; i++) ctx.lineTo(c[i].x, c[i].y);
  ctx.closePath();
  ctx.fillStyle = 'rgba(8, 22, 28, 0.94)';
  ctx.fill();

  ctx.strokeStyle = 'rgba(126, 255, 190, 0.10)';
  ctx.lineWidth = 1;
  for (let u = -FIELD_HALF + 4; u < FIELD_HALF; u += 4) {
    const a = fieldToScreen(u, -FIELD_HALF);
    const b = fieldToScreen(u, FIELD_HALF);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    const c1 = fieldToScreen(-FIELD_HALF, u);
    const d1 = fieldToScreen(FIELD_HALF, u);
    ctx.beginPath();
    ctx.moveTo(c1.x, c1.y);
    ctx.lineTo(d1.x, d1.y);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(126, 255, 190, 0.38)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(c[0].x, c[0].y);
  for (let i = 1; i < 4; i++) ctx.lineTo(c[i].x, c[i].y);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}


function drawDevPinOverlay() {
  if (!devPinOpen) return;
  devPinHits = [];
  devPinCloseHit = null;

  const s = constrain(width * 0.031, 10, 16);
  const panelW = Math.min(width - 40, 330);
  const panelH = Math.min(height - 60, 470);
  const panelX = (width - panelW) / 2;
  const panelY = (height - panelH) / 2;

  push();
  noStroke();
  fill(4, 10, 16, 220);
  rect(0, 0, width, height);
  fill(7, 14, 22, 245);
  rect(panelX, panelY, panelW, panelH, 14);
  stroke(140, 230, 255, 70);
  strokeWeight(1);
  noFill();
  rect(panelX, panelY, panelW, panelH, 14);
  noStroke();

  fill(240, 252, 255, 235);
  textAlign(CENTER, TOP);
  textSize(Math.max(15, s * 1.05));
  text('DEV ACCESS', width / 2, panelY + 14);
  fill(150, 205, 230, 190);
  textSize(Math.max(9, s * 0.55));
  text('ENTER 4-DIGIT PIN', width / 2, panelY + 14 + s * 1.45);

  const closeSize = Math.max(32, s * 2);
  const closeX = panelX + panelW - closeSize - 8;
  const closeY = panelY + 8;
  devPinCloseHit = { x: closeX, y: closeY, w: closeSize, h: closeSize };
  noFill();
  stroke(140, 230, 255, 100);
  strokeWeight(1);
  circle(closeX + closeSize / 2, closeY + closeSize / 2, closeSize);
  stroke(180, 240, 255, 220);
  strokeWeight(1.5);
  const cross = closeSize * 0.24;
  const ccx = closeX + closeSize / 2;
  const ccy = closeY + closeSize / 2;
  line(ccx - cross, ccy - cross, ccx + cross, ccy + cross);
  line(ccx + cross, ccy - cross, ccx - cross, ccy + cross);
  noStroke();

  const pinW = panelW - 60;
  const pinH = Math.max(44, s * 3.1);
  const pinX = panelX + 30;
  const pinY = panelY + 66;
  fill(255, 255, 255, 14);
  rect(pinX, pinY, pinW, pinH, 8);
  noFill();
  stroke(
    millis() < devPinErrorUntil
      ? color(255, 130, 120, 170)
      : color(140, 230, 255, 90)
  );
  strokeWeight(1);
  rect(pinX, pinY, pinW, pinH, 8);
  noStroke();
  fill(240, 252, 255, 235);
  textAlign(CENTER, CENTER);
  textSize(Math.max(18, s * 1.6));
  text(
    devPinEntry.padEnd(4, '_').split('').join(' '),
    pinX + pinW / 2,
    pinY + pinH / 2 + 1
  );

  const errorY = pinY + pinH + 8;
  if (millis() < devPinErrorUntil) {
    fill(255, 130, 120, 220);
    textAlign(CENTER, TOP);
    textSize(Math.max(10, s * 0.6));
    text('WRONG PIN', width / 2, errorY);
  }

  const gap = 8;
  const keyTop = errorY + Math.max(16, s * 0.9);
  const keyW = (panelW - 40 - gap * 2) / 3;
  const available = panelY + panelH - 20 - keyTop;
  const keyH = Math.min(54, (available - gap * 3) / 4);
  const rows = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
    ['CLR', '0', 'DEL'],
  ];

  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < 3; c++) {
      const label = rows[r][c];
      const bx = panelX + 20 + c * (keyW + gap);
      const by = keyTop + r * (keyH + gap);
      const action =
        label === 'CLR' ? 'clear' : label === 'DEL' ? 'back' : 'digit';
      devPinHits.push({
        x: bx,
        y: by,
        w: keyW,
        h: keyH,
        action,
        value: label,
      });
      noFill();
      stroke(140, 230, 255, 90);
      strokeWeight(1);
      rect(bx, by, keyW, keyH, 8);
      noStroke();
      fill(200, 235, 250, 225);
      textAlign(CENTER, CENTER);
      textSize(Math.max(12, s * 0.82));
      text(label, bx + keyW / 2, by + keyH / 2 + 1);
    }
  }
  pop();
}

// --------------------------------------------------------------------- panel

function layoutPanel() {
  const w = Math.min(width - 24, 380);
  const rowH = Math.max(30, Math.min(42, height * 0.048));
  const headH = rowH * 1.15;
  const footH = rowH * 1.7;
  const h = headH + STAT_ROWS.length * rowH + footH + 10;
  const x = (width - w) / 2;
  const y = height - h - 12;

  panel.x = x;
  panel.y = y;
  panel.w = w;
  panel.h = h;
  panel.rowH = rowH;
  panel.headH = headH;
  panel.footH = footH;

  const trackX = x + 98;
  const trackW = w - 98 - 56;
  panel.rows = STAT_ROWS.map((row, i) => ({
    ...row,
    y: y + headH + i * rowH,
    trackX,
    trackW,
  }));
}

function drawPanel() {
  layoutPanel();

  const s = constrain(width * 0.031, 10, 16);
  const lead = ottos[0];
  if (!lead) return;
  const st = lead.stats;
  const need = energyRequirementFor(st.size);
  const secsLeft = Math.max(0, Math.ceil(DAY_SECONDS - dayClock));

  push();
  noStroke();
  fill(4, 10, 16, 234);
  rect(panel.x, panel.y, panel.w, panel.h, 14);

  textAlign(LEFT, CENTER);
  fill(150, 225, 250, 220);
  textSize(s * 0.8);
  text('STATS', panel.x + 14, panel.y + panel.headH / 2);

  for (const row of panel.rows) {
    const cy = row.y + panel.rowH / 2;
    const t = constrain(
      (st[row.key] - row.min) / (row.max - row.min),
      0,
      1
    );

    fill(175, 210, 230, 190);
    textAlign(LEFT, CENTER);
    textSize(s * 0.6);
    text(row.label, panel.x + 14, cy);

    stroke(52, 74, 92, 220);
    strokeWeight(3);
    line(row.trackX, cy, row.trackX + row.trackW, cy);

    stroke(126, 255, 190, 220);
    line(row.trackX, cy, row.trackX + row.trackW * t, cy);

    noStroke();
    fill(240, 255, 250, 240);
    circle(row.trackX + row.trackW * t, cy, s * 0.9);

    fill(210, 240, 255, 220);
    textAlign(RIGHT, CENTER);
    text(formatStat(row.key, st[row.key]), panel.x + panel.w - 14, cy);
  }

  // The daily cost is not a slider: it comes from Size alone.
  fill(140, 190, 215, 170);
  textAlign(LEFT, CENTER);
  textSize(s * 0.55);
  const footY = panel.y + panel.h - panel.footH;
  text(
    `ENERGY/DAY ${need} = SIZE × ${ENERGY_PER_SIZE}`,
    panel.x + 14,
    footY + panel.footH * 0.32
  );
  text(
    `DAY ${dayNumber} · ${secsLeft}s LEFT · ${ENERGY_STORE_MULT}× NEED = REPRODUCE`,
    panel.x + 14,
    footY + panel.footH * 0.72
  );

  pop();
}

function formatStat(key, value) {
  if (key === 'speed') return value.toFixed(1);
  if (key === 'size') return value.toFixed(2);
  return String(Math.round(value));
}

function panelContains(x, y) {
  return (
    panel.open &&
    x >= panel.x &&
    x <= panel.x + panel.w &&
    y >= panel.y &&
    y <= panel.y + panel.h
  );
}

function panelRowAt(x, y) {
  if (!panel.open) return null;
  if (x < panel.x || x > panel.x + panel.w) return null;
  for (const row of panel.rows) {
    if (y >= row.y && y <= row.y + panel.rowH) return row;
  }
  return null;
}

function setStatFromX(row, x) {
  const lead = ottos[0];
  if (!lead) return;
  const t = constrain((x - row.trackX) / row.trackW, 0, 1);
  let v = row.min + t * (row.max - row.min);
  v = Math.round(v / row.step) * row.step;
  v = Math.round(v * 1000) / 1000;
  lead.stats[row.key] = constrain(v, row.min, row.max);
}

// --------------------------------------------------------------------- input

function hitRect(r, x, y) {
  return !!r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

function castLocalYes() {
  if (spectateMode) return;
  if (!shareConnected) return;
  const st = activeFieldState();
  if (!st.pause || !st.pause.active) return;
  if (fieldIntroActive(activeFieldId)) return;
  castLocalYesForField(activeFieldId);
  syncActiveFieldView();
}

function settingsRowAt(x, y) {
  const rows = [
    settingsNameHit,
    settingsDamageHit,
    settingsHealingHit,
    settingsCompoundHit,
    settingsLogHit,
    settingsArHit,
    settingsAutoHit,
    settingsFullHit,
    settingsDevHit,
  ];
  for (const row of rows) {
    if (!row) continue;
    if (
      hitRect(row, x, y) &&
      y >= settingsViewTop &&
      y <= settingsViewBottom &&
      x >= settingsViewLeft &&
      x <= settingsViewRight
    ) {
      return row;
    }
  }
  return null;
}

function activateSettingsRow(hit) {
  if (!hit) return;
  switch (hit.label) {
    case 'PLAYER NAME':
      openNameEditor(
        'username',
        playerName,
        playerName ? 'CHANGE PLAYER NAME' : 'CHOOSE A PLAYER NAME',
        !playerName
      );
      break;
    case 'DAMAGE NUMBERS':
      toggleDamageNumbers();
      break;
    case 'HEALING NUMBERS':
      toggleHealingNumbers();
      break;
    case 'COMPOUND NUMBERS':
      toggleCompoundNumbers();
      break;
    case 'DAILY LOG':
      toggleDayLogAutoShow();
      break;
    case 'AR CAMERA':
      toggleCameraMode();
      break;
    case 'AUTO SKIP':
      autoSkipDay = !autoSkipDay;
      syncMe();
      if (autoSkipDay && paused && !spectateMode) castLocalYes();
      break;
    case 'FULLSCREEN':
      togglePageFullscreen();
      break;
    case 'DEV TOOLS':
      if (devMode) setDevMode(false);
      else openDevPin();
      break;
  }
}

function handleMainMenuPress() {
  if (settingsOpen) {
    if (hitRect(settingsBackHit, mouseX, mouseY)) {
      settingsOpen = false;
      settingsDrag = null;
      return;
    }
    const row = settingsRowAt(mouseX, mouseY);
    if (row) {
      settingsDrag = {
        startY: mouseY,
        startScroll: settingsScroll,
        hit: row,
        moved: false,
      };
      return;
    }
    if (
      mouseX >= settingsViewLeft &&
      mouseX <= settingsViewRight &&
      mouseY >= settingsViewTop &&
      mouseY <= settingsViewBottom
    ) {
      settingsDrag = {
        startY: mouseY,
        startScroll: settingsScroll,
        hit: null,
        moved: false,
      };
    }
    return;
  }

  if (infoOpen) {
    if (hitRect(infoBackHit, mouseX, mouseY)) {
      infoOpen = false;
      infoDrag = null;
      return;
    }
    if (hitRect(infoView, mouseX, mouseY)) {
      infoDrag = { startY: mouseY, startScroll: infoScroll };
      return;
    }
    return;
  }

  if (shareConnected) {
    if (hitRect(menuPlayHit, mouseX, mouseY)) {
      startPlayFromMenu();
      return;
    }
    if (hitRect(menuSpectateHit, mouseX, mouseY)) {
      startSpectateFromMenu();
      return;
    }
  }
  if (hitRect(menuInfoHit, mouseX, mouseY)) {
    infoOpen = true;
    infoScroll = 0;
    infoDrag = null;
    return;
  }
  if (hitRect(menuSettingsHit, mouseX, mouseY)) {
    settingsOpen = true;
    settingsScroll = 0;
    settingsDrag = null;
    return;
  }
  if (hitRect(menuRetryHit, mouseX, mouseY)) {
    if (shareStatus !== 'connecting') shareConnect();
  }
}

function handleMainMenuDrag() {
  if (settingsOpen) {
    if (!settingsDrag) return;
    if (Math.abs(mouseY - settingsDrag.startY) > 4) {
      settingsDrag.moved = true;
    }
    if (settingsDrag.moved) {
      settingsScroll = constrain(
        settingsDrag.startScroll - (mouseY - settingsDrag.startY),
        0,
        settingsScrollMax
      );
    }
    return;
  }
  if (!infoOpen || !infoDrag) return;
  infoScroll = constrain(
    infoDrag.startScroll - (mouseY - infoDrag.startY),
    0,
    infoScrollMax
  );
}

function handleMainMenuRelease() {
  infoDrag = null;
  if (settingsDrag) {
    const drag = settingsDrag;
    settingsDrag = null;
    if (!drag.moved) activateSettingsRow(drag.hit);
  }
}

function handleMainMenuWheel(event) {
  if (settingsOpen) {
    settingsScroll = constrain(
      settingsScroll + event.deltaY,
      0,
      settingsScrollMax
    );
    return;
  }
  if (!infoOpen) return;
  infoScroll = constrain(infoScroll + event.deltaY, 0, infoScrollMax);
}

function handleOttoPromptPress() {
  ottoPromptArmed = false;
  if (hitRect(ottoPromptStoredHit, mouseX, mouseY)) {
    ottoPromptOpen = false;
    openStorage();
    return;
  }
  if (hitRect(ottoPromptCreateHit, mouseX, mouseY)) {
    ottoPromptOpen = false;
    resetAllocation();
    return;
  }
  if (hitRect(ottoPromptBackHit, mouseX, mouseY)) {
    dismissOttoPrompt();
    playActive = false;
    mainMenuOpen = true;
  }
}

function mousePressed() {
  if (deleteConfirmOpen) {
    if (noCamRightMouseDown) return false;
    handleDeleteConfirmPress();
    return false;
  }

  if (nameEditorOpen) {
    if (noCamRightMouseDown) return false;
    handleNameEditorPress();
    return false;
  }

  if (devPinOpen) {
    handleDevPinPress();
    return false;
  }

  if (mainMenuOpen) {
    if (noCamRightMouseDown) return false;
    handleMainMenuPress();
    return false;
  }

  if (fieldPickerOpen) {
    if (noCamRightMouseDown) return false;
    if (!fieldPickerCardHit) return false;
    if (hitRect(fieldPickerCloseHit, mouseX, mouseY)) {
      closeFieldPicker(false);
      return false;
    }
    if (hitRect(fieldPickerConfirmHit, mouseX, mouseY)) {
      closeFieldPicker(
        true,
        constrain(Math.round(fieldPickerValue), 0, 9)
      );
      return false;
    }
    if (hitRect(fieldPickerWheelHit, mouseX, mouseY)) {
      const tapped = fieldPickerValueAtY(mouseY);
      fieldPickerValue = constrain(Math.round(tapped), 0, 9);
      fieldPickerDragging = true;
      fieldPickerDragStartY = mouseY;
      fieldPickerDragStartValue = fieldPickerValue;
      return false;
    }
    if (!hitRect(fieldPickerCardHit, mouseX, mouseY)) {
      closeFieldPicker(false);
    }
    return false;
  }

  if (ottoPromptOpen) {
    if (noCamRightMouseDown) return false;
    handleOttoPromptPress();
    return false;
  }

  if (hitRect(hamburgerHit, mouseX, mouseY)) {
    if (noCamRightMouseDown) return false;
    openMainMenu();
    return false;
  }

  if (hitRect(scoreboardHit, mouseX, mouseY)) {
    if (noCamRightMouseDown) return false;
    scoreboardPressBlocked = true;
    toggleScoreboard();
    return false;
  }

  if (hitRect(scoreboardPanelHit, mouseX, mouseY)) {
    if (noCamRightMouseDown) return false;
    scoreboardPressBlocked = true;
    return false;
  }

  if (cameraOff && noCamRightMouseDown) {
    return false;
  }

  if (cameraOff) {
    noCamGestureLastX = mouseX;
    noCamGestureLastY = mouseY;
    noCamTouchGesture = null;
  }

  if (hitRect(fullscreenHit, mouseX, mouseY)) {
    togglePageFullscreen();
    return false;
  }

  if (hitRect(placementCancelHit, mouseX, mouseY)) {
    cancelQueuedPlacement();
    return false;
  }

  if (hitRect(cameraStartHit, mouseX, mouseY)) {
    if (!cameraOff) startCameraStream();
    return false;
  }

  if (hitRect(cameraToggleHit, mouseX, mouseY)) {
    toggleCameraMode();
    return false;
  }

  if (cameraOff) {
    if (hitRect(fieldIdHit, mouseX, mouseY)) {
      editManualFieldId();
      return false;
    }
  }

  if (!shareConnected) {
    if (hitRect(reconnectHit, mouseX, mouseY) && shareStatus !== 'connecting') {
      shareConnect();
    }
    return false;
  }

  if (storageOpen) {
    handleStoragePress();
    return false;
  }

  // These buttons sit above the full-screen day log, so check them first.
  if (hitRect(dayLogToggleHit, mouseX, mouseY)) {
    toggleDayLogPanel();
    return false;
  }
  if (hitRect(storageHit, mouseX, mouseY)) {
    openStorage();
    return false;
  }

  if (dayLogVisible()) {
    if (hitRect(dayLogCloseHit, mouseX, mouseY)) {
      activeFieldLog().dismissed = true;
      activeFieldLog().manualOpen = false;
      dayLogDrag = null;
      return false;
    }
    if (hitRect(dayLogView, mouseX, mouseY)) {
      dayLogDrag = {
        startY: mouseY,
        startScroll: activeFieldLog().scroll,
      };
      return false;
    }
    if (hitRect(dayLogHit, mouseX, mouseY)) return false;
  }

  // The pause vote stays available even over the lobby/fail screens.
  if (paused && hitRect(yesHit, mouseX, mouseY)) {
    castLocalYes();
    return false;
  }

  if (allocationActive) {
    if (founderNameHit && hitRect(founderNameHit, mouseX, mouseY)) {
      editDraftOttoName();
      return false;
    }
    if (
      allocationRandomizeHit &&
      hitRect(allocationRandomizeHit, mouseX, mouseY)
    ) {
      randomizeOttoDraft();
      return false;
    }
    for (const h of colorHits) {
      if (hitRect(h, mouseX, mouseY)) {
        teamColorIndex = h.index;
        return false;
      }
    }
    for (const h of allocationHits) {
      if (hitRect(h, mouseX, mouseY)) {
        adjustAllocation(h.key, h.dir);
        return false;
      }
    }
    if (
      allocationConfirmHit &&
      allocationConfirmHit.enabled &&
      hitRect(allocationConfirmHit, mouseX, mouseY)
    ) {
      pendingStats = statsFromAllocation(allocationPoints);
      pendingMaxHp = maxHpFromAllocation(allocationPoints);
      pendingName = cleanOttoName(draftOttoName) || randomOttoName();
      pendingFounder = draftIsFounder;
      pendingFieldId = activeFieldId;
      allocationActive = false;
      placementActive = true;
      placementMode = 'new';
      resetPlacementDrag();
    }
    return false;
  }

  if (placementActive) {
    const dragHit = placementDragHitRect();
    if (dragHit && hitRect(dragHit, mouseX, mouseY)) {
      startPlacementDrag(mouseX, mouseY);
      return false;
    }
    attemptPlacementAtScreen(mouseX, mouseY);
    return false;
  }

  if (colonyLost) {
    if (hitRect(failRetryHit, mouseX, mouseY)) resetAllocation();
    return false;
  }

  if (hitRect(storageHit, mouseX, mouseY)) {
    openStorage();
    return false;
  }

  // While examining, the store button benches the Otto; any other click closes.
  if (examineClone) {
    if (deleteOttoHit && hitRect(deleteOttoHit, mouseX, mouseY)) {
      openDeleteConfirm();
      return false;
    }
    if (nameEditHit && hitRect(nameEditHit, mouseX, mouseY)) {
      renameExaminedOtto();
      return false;
    }
    if (storeHit && hitRect(storeHit, mouseX, mouseY)) {
      if (examineKind === 'local') storeOtto(examineRef);
      return false;
    }
    if (devMode) {
      for (const h of mutationHits) {
        if (hitRect(h, mouseX, mouseY)) {
          toggleExaminedMutation(h.key);
          return false;
        }
      }
    }
    if (devMode && !shareConnected) {
      for (const h of devHits) {
        if (hitRect(h, mouseX, mouseY)) {
          adjustDevStat(h.key, h.dir);
          return false;
        }
      }
    }
    dismissExamine();
    return false;
  }

  if (panel.open) {
    const row = panelRowAt(mouseX, mouseY);
    if (row) {
      panel.drag = row;
      setStatFromX(row, mouseX);
      return false;
    }
    if (panelContains(mouseX, mouseY)) {
      return false;
    }
  }

  if (devMode) {
    for (const h of speedHits) {
      if (hitRect(h, mouseX, mouseY)) {
        setTimeScale(h.scale);
        return false;
      }
    }

    if (hitRect(foodMinusHit, mouseX, mouseY)) {
      setFoodPerColony(currentFoodPerColony() - FOOD_PER_COLONY_STEP);
      return false;
    }
    if (hitRect(foodPlusHit, mouseX, mouseY)) {
      setFoodPerColony(currentFoodPerColony() + FOOD_PER_COLONY_STEP);
      return false;
    }

    if (hitRect(fieldSliderHit, mouseX, mouseY)) {
      fieldSliderDrag = true;
      setArucoFieldSpanFromSlider(mouseX);
      return false;
    }

    if (hitRect(boardSizeSliderHit, mouseX, mouseY)) {
      boardSizeSliderDrag = true;
      setBoardFieldSizeFromSlider(mouseX);
      return false;
    }

    if (hitRect(pauseAllHit, mouseX, mouseY)) {
      toggleForcePauseAll();
      return false;
    }

    if (hitRect(resetLobbyHit, mouseX, mouseY)) {
      if (millis() < resetLobbyArmedUntil) {
        resetLobbyArmedUntil = 0;
        forceLobbyReset();
      } else {
        resetLobbyArmedUntil = millis() + 3000;
      }
      return false;
    }
  }

  if (hitRect(devHit, mouseX, mouseY)) {
    if (devMode) setDevMode(false);
    else openDevPin();
    return false;
  }

  if (devMode && !shareConnected && hitRect(spawnHit, mouseX, mouseY)) {
    spawnDevEnemy();
    return false;
  }

  if (hitRect(autoHit, mouseX, mouseY)) {
    autoSkipDay = !autoSkipDay;
    syncMe();
    if (autoSkipDay && paused) castLocalYes();
    return false;
  }

  if (hitRect(yesHit, mouseX, mouseY)) {
    castLocalYes();
    return false;
  }

  // Clicking an Otto opens the examine copy and stats card.
  if (!spectateMode && field.ok && fieldLock > 0.05) {
    for (const o of ottos) {
      if (o.dead) continue;
      if ((o.fieldId | 0) !== activeFieldId) continue;
      if (ottoHit(o, mouseX, mouseY)) {
        startExamine(o);
        return false;
      }
    }

    if (devMode && !shareConnected) {
      for (const r of remote.values()) {
        if (!r.dev || r.hp <= 0) continue;
        if ((r.fieldId | 0) !== activeFieldId) continue;
        if (devOttoHit(r, mouseX, mouseY)) {
          startExamine(r, 'dev');
          return false;
        }
      }
    }
  }

  return false;
}

function mouseDragged() {
  if (deleteConfirmOpen) return false;
  if (scoreboardPressBlocked) return false;
  if (nameEditorOpen) return false;
  if (devPinOpen) return false;
  if (mainMenuOpen) {
    handleMainMenuDrag();
    return false;
  }
  if (fieldPickerOpen) {
    if (fieldPickerDragging) {
      const delta = (fieldPickerDragStartY - mouseY) / fieldPickerRowH;
      fieldPickerValue = constrain(
        fieldPickerDragStartValue + delta,
        0,
        9
      );
    }
    return false;
  }
  if (ottoPromptOpen) return false;

  if (dayLogDrag && dayLogVisible()) {
    activeFieldLog().scroll = constrain(
      dayLogDrag.startScroll - (mouseY - dayLogDrag.startY),
      0,
      dayLogScrollMax
    );
    return false;
  }

  if (placementActive && placementDragActive) {
    const now = millis();
    const dtMs = Math.max(8, now - placementDragLastAt);
    const dx = mouseX - placementDragLastX;
    placementDragVX = lerp(
      placementDragVX,
      (dx / dtMs) * 1000,
      0.45
    );
    placementDragPointerX = mouseX;
    placementDragPointerY = mouseY;
    if (
      Math.hypot(
        mouseX - placementDragStartX,
        mouseY - placementDragStartY
      ) > 4
    ) {
      placementDragMoved = true;
    }
    placementDragLastX = mouseX;
    placementDragLastAt = now;
    placementDragReturning = false;
    return false;
  }

  if (devMode && fieldSliderDrag) {
    setArucoFieldSpanFromSlider(mouseX);
    return false;
  }
  if (devMode && boardSizeSliderDrag) {
    setBoardFieldSizeFromSlider(mouseX);
    return false;
  }
  if (panel.open && panel.drag) setStatFromX(panel.drag, mouseX);

  if (noCamGesturesAllowed()) {
    updateNoCamGesture();
  } else {
    noCamTouchGesture = null;
  }
  return false;
}

function mouseReleased() {
  scoreboardPressBlocked = false;
  if (deleteConfirmOpen) return false;
  if (nameEditorOpen) return false;
  if (devPinOpen) return false;
  if (mainMenuOpen) {
    handleMainMenuRelease();
    return false;
  }
  if (fieldPickerOpen) {
    if (fieldPickerDragging) {
      fieldPickerDragging = false;
      fieldPickerValue = constrain(
        Math.round(fieldPickerValue),
        0,
        9
      );
    }
    return false;
  }
  if (ottoPromptOpen) return false;

  noCamTouchGesture = null;
  noCamRightMouseDown = false;
  noCamGestureLastX = null;
  noCamGestureLastY = null;
  if (dayLogDrag) {
    dayLogDrag = null;
    return false;
  }

  if (placementActive && placementDragActive) {
    const pose = placementDragPose();
    placementDragActive = false;
    if (
      placementDragMoved &&
      pose &&
      attemptPlacementAtScreen(pose.x, pose.y)
    ) {
      return false;
    }
    placementDragReturning = true;
    return false;
  }

  panel.drag = null;
  fieldSliderDrag = false;
  boardSizeSliderDrag = false;
  return false;
}

function mouseWheel(event) {
  if (deleteConfirmOpen) return false;
  if (nameEditorOpen) return false;
  if (devPinOpen) return false;
  if (mainMenuOpen) {
    handleMainMenuWheel(event);
    return false;
  }
  if (fieldPickerOpen) {
    fieldPickerValue = constrain(
      fieldPickerValue + (event.deltaY > 0 ? 1 : -1),
      0,
      9
    );
    return false;
  }
  if (ottoPromptOpen) return false;

  if (
    dayLogVisible() &&
    dayLogView &&
    hitRect(dayLogView, mouseX, mouseY) &&
    dayLogScrollMax > 0
  ) {
    activeFieldLog().scroll = constrain(
      activeFieldLog().scroll + event.deltaY,
      0,
      dayLogScrollMax
    );
    return false;
  }

  if (
    cameraOff &&
    !panel.open &&
    !storageOpen &&
    !allocationActive &&
    !placementActive &&
    !dayLogVisible()
  ) {
    noCamView.zoom = constrain(
      noCamView.zoom * (1 - event.deltaY * 0.0015),
      0.35,
      3
    );
    return false;
  }
  return true;
}

function keyPressed() {
  if (deleteConfirmOpen) {
    if (keyCode === ESCAPE) closeDeleteConfirm();
    return false;
  }

  if (nameEditorOpen) {
    handleNameEditorKey();
    return false;
  }

  if (devPinOpen) {
    if (key && /^[0-9]$/.test(key)) {
      addDevPinDigit(key);
    } else if (keyCode === BACKSPACE) {
      devPinEntry = devPinEntry.slice(0, -1);
    } else if (keyCode === ESCAPE) {
      closeDevPin();
    }
    return false;
  }

  if (mainMenuOpen) {
    if (settingsOpen && keyCode === ESCAPE) {
      settingsOpen = false;
    } else if (infoOpen && keyCode === ESCAPE) {
      infoOpen = false;
      infoDrag = null;
    }
    return false;
  }

  if (fieldPickerOpen) {
    if (keyCode === UP_ARROW) {
      fieldPickerValue = constrain(fieldPickerValue + 1, 0, 9);
    } else if (keyCode === DOWN_ARROW) {
      fieldPickerValue = constrain(fieldPickerValue - 1, 0, 9);
    } else if (keyCode === ENTER) {
      closeFieldPicker(true);
    } else if (keyCode === ESCAPE) {
      closeFieldPicker(false);
    }
    return false;
  }

  if (ottoPromptOpen && keyCode === ESCAPE) {
    dismissOttoPrompt();
    return false;
  }
  return;
}

function viewportSize() {
  const vv = window.visualViewport;
  return {
    w: Math.round(vv && vv.width ? vv.width : windowWidth),
    h: Math.round(vv && vv.height ? vv.height : windowHeight),
  };
}

function fitCanvasToViewport() {
  const v = viewportSize();
  if (v.w !== width || v.h !== height) resizeCanvas(v.w, v.h);
}

function resetUiHits() {
  joinHit = null;
  fullscreenHit = null;
  placementCancelHit = null;
  yesHit = null;
  autoHit = null;
  speedHits = [];
  boardSizeSliderHit = null;
  boardSizeSliderDrag = false;
  foodMinusHit = null;
  foodPlusHit = null;
  fieldSliderHit = null;
  fieldSliderDrag = false;
  boardSizeSliderDrag = false;
  pauseAllHit = null;
  resetLobbyHit = null;
  fieldPickerWheelHit = null;
  fieldPickerCloseHit = null;
  fieldPickerConfirmHit = null;
  fieldPickerCardHit = null;
  nameEditorHits = [];
  nameEditorCardHit = null;
  settingsNameHit = null;
  settingsDamageHit = null;
  settingsHealingHit = null;
  settingsCompoundHit = null;
  settingsLogHit = null;
  settingsDrag = null;
  dayLogToggleHit = null;
  deleteOttoHit = null;
  deleteConfirmYesHit = null;
  deleteConfirmNoHit = null;
  deleteConfirmCardHit = null;
  scoreboardHit = null;
  scoreboardHeaderHit = null;
  scoreboardPanelHit = null;
  scoreboardPressBlocked = false;
}

function windowResized() {
  fitCanvasToViewport();
  resetUiHits();
}

function fullscreenRequest() {
  const root = document.documentElement;
  return (
    root.requestFullscreen ||
    root.webkitRequestFullscreen ||
    root.mozRequestFullScreen ||
    root.msRequestFullscreen
  );
}

function isPageFullscreen() {
  return !!(
    document.fullscreenElement ||
    document.webkitFullscreenElement ||
    document.mozFullScreenElement ||
    document.msFullscreenElement
  );
}

function fullscreenAvailable() {
  const enabled =
    document.fullscreenEnabled !== undefined
      ? document.fullscreenEnabled
      : document.webkitFullscreenEnabled;
  return !!fullscreenRequest() && enabled !== false;
}

function fullscreenChanged() {
  resetUiHits();
  fitCanvasToViewport();
}

function togglePageFullscreen() {
  const exit =
    document.exitFullscreen ||
    document.webkitExitFullscreen ||
    document.mozCancelFullScreen ||
    document.msExitFullscreen;

  if (isPageFullscreen()) {
    if (!exit) return;
    try {
      const result = exit.call(document);
      if (result && typeof result.catch === 'function') result.catch(() => {});
    } catch (e) {}
    return;
  }

  const request = fullscreenRequest();
  if (!request) return;
  try {
    const result = request.call(document.documentElement, {
      navigationUI: 'hide',
    });
    if (result && typeof result.catch === 'function') result.catch(() => {});
  } catch (e) {}
}

function drawFullscreenButton() {
  fullscreenHit = null;
  if (
    storageOpen ||
    placementActive ||
    placementQueued ||
    devPinOpen ||
    panel.open ||
    dayLogVisible() ||
    !fullscreenAvailable()
  ) {
    return;
  }

  const s = constrain(width * 0.031, 10, 16);
  const size = Math.max(44, s * 2.6);
  const x = width - size - 16;
  const y = height - size - 16;

  // During creation, only show the button when it fits below the panel.
  if (allocationActive) {
    const panelBottom = (height + Math.min(height - 20, 600)) / 2;
    if (height - panelBottom < size + 24) return;
  }
  fullscreenHit = { x, y, w: size, h: size };
  const cx = x + size / 2;
  const cy = y + size / 2;

  push();
  noStroke();
  fill(4, 10, 16, 190);
  circle(cx, cy, size);
  noFill();
  stroke(140, 230, 255, 85);
  strokeWeight(1);
  circle(cx, cy, size);

  const inset = size * 0.3;
  const arm = size * 0.16;
  stroke(180, 240, 255, 235);
  strokeWeight(1.7);
  const corner = (px, py, sx, sy) => {
    line(px, py, px + sx * arm, py);
    line(px, py, px, py + sy * arm);
  };

  if (!isPageFullscreen()) {
    corner(x + inset, y + inset, 1, 1);
    corner(x + size - inset, y + inset, -1, 1);
    corner(x + size - inset, y + size - inset, -1, -1);
    corner(x + inset, y + size - inset, 1, -1);
  } else {
    corner(x + inset + arm, y + inset + arm, -1, -1);
    corner(x + size - inset - arm, y + inset + arm, 1, -1);
    corner(x + size - inset - arm, y + size - inset - arm, 1, 1);
    corner(x + inset + arm, y + size - inset - arm, -1, 1);
  }
  pop();
}

// Phones keep browser chrome (address bar, tab strip) unless the page is opened
// as an installed app. Ask for real fullscreen on the first tap where the
// browser supports it; iOS home-screen mode uses the manifest instead.
function enableMobileFullscreen() {
  if (!window.isMobile) return;

  const standalone =
    (window.matchMedia &&
      (window.matchMedia('(display-mode: standalone)').matches ||
        window.matchMedia('(display-mode: fullscreen)').matches)) ||
    window.navigator.standalone === true;
  if (standalone) return;

  const root = document.documentElement;
  const request =
    root.requestFullscreen ||
    root.webkitRequestFullscreen ||
    root.mozRequestFullScreen ||
    root.msRequestFullscreen;
  const supported =
    document.fullscreenEnabled !== undefined
      ? document.fullscreenEnabled
      : document.webkitFullscreenEnabled;
  if (!request || !supported) return;

  let asked = false;
  const enter = () => {
    if (asked || document.fullscreenElement || document.webkitFullscreenElement) {
      return;
    }
    asked = true;
    try {
      const result = request.call(root, { navigationUI: 'hide' });
      if (result && typeof result.catch === 'function') {
        result.catch(() => {
          asked = false;
        });
      }
    } catch (e) {
      asked = false;
    }
  };

  const opts = { once: true, passive: true, capture: true };
  window.addEventListener('pointerup', enter, opts);
  window.addEventListener('touchend', enter, opts);
}
