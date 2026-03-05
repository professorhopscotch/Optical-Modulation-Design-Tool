const paletteList = document.getElementById("palette-list");
const canvas = document.getElementById("canvas");
const canvasContainer = document.getElementById("canvas-container");
const scene = document.getElementById("scene");
const connectionsSvg = document.getElementById("connections");
const plotsLayer = document.getElementById("plots");
const plotOverlay = document.getElementById("plot-overlay");
const selectionBox = document.getElementById("selection-box");
const propertiesContent = document.getElementById("properties-content");

if (connectionsSvg) {
  connectionsSvg.setAttribute("overflow", "visible");
}

let nodes = [];
let connections = [];
let selectedNodeIds = new Set();
let plots = new Map();
let portIndex = new Map();
let nodeElements = new Map();
let portElements = new Map();
let connectionIdCounter = 1;
let nodeIdCounter = 1;
let zoom = 1;
let panX = 0;
let panY = 0;
let isSpacePressed = false;
let selectedConnectionId = null;
let biasDisplayMode = "pi";
let noiseEnabled = true;
let autosaveTimer = null;
let lastManualSaveAt = 0;
let lastManualSaveName = "photonic-diagram.json";
let autosaveTimerDisplay = null;

const AUTOSAVE_KEY = "photonic-diagram-autosave-v3";
const MANUAL_SAVE_META_KEY = "photonic-diagram-manual-meta-v1";
const AUTOSAVE_CLEANUP_MARKER_KEY = "photonic-diagram-autosave-cleanup-v3";
const LEGACY_AUTOSAVE_KEYS = ["photonic-diagram-autosave-v1", "photonic-diagram-autosave-v2", "photonic-diagram-autosave-v3"];
const touchPointers = new Map();
let touchPanState = null;
let touchPinchState = null;
let gestureState = null;
let wheelPinchState = null;

const DEFAULT_HARMONIC_ORDER = 3;
const ZOOM_MIN = 0.4;
const ZOOM_MAX = 2.5;
const WHEEL_PINCH_GESTURE_GAP_MS = 140;
const WHEEL_PINCH_SENSITIVITY = 0.0025;
const NODE_WIDTH_PX = 170;
const NODE_HEIGHT_PX = 96;
const SLIDER_TARGET_STEPS = 200;
const MIN_SLIDER_STEP = 1e-4;
const DEFAULT_RIN_DB = -150;
const DEFAULT_LINEWIDTH = 0;
const DEFAULT_CULL_THRESHOLD_DB = -60;
const TONE_EPS = 1e-9;
const ELEMENTARY_CHARGE = 1.602176634e-19;
const BOLTZMANN = 1.380649e-23;
const BESSEL_CACHE_RESOLUTION = 1e-4;
const BESSEL_CACHE_LIMIT = 8192;
const besselCache = new Map();
const PROPRIETARY_NOTICE =
  "Impossible Machines Proprietary - Confidential. No license granted for external use, distribution, or modification.";

const NODE_DEFS = {
  opticalSource: {
    label: "Optical Source",
    ports: [
      { name: "optOut", label: "Out", kind: "optical", direction: "out", x: 100, y: 50 },
    ],
    defaults: {
      frequency: 0,
      scaleMode: "amplitude",
      amplitude: 1,
      opticalPower: 1,
      phase: 0,
      rinDb: DEFAULT_RIN_DB,
      linewidth: DEFAULT_LINEWIDTH,
    },
  },
  opticalCombSource: {
    label: "Ideal Comb Source",
    ports: [
      { name: "optOut", label: "Out", kind: "optical", direction: "out", x: 100, y: 50 },
    ],
    defaults: {
      centerFrequency: 0,
      spacing: 1,
      linePairs: 3,
      amplitude: 0.3,
      phase: 0,
      rinDb: DEFAULT_RIN_DB,
      linewidth: DEFAULT_LINEWIDTH,
    },
  },
  directionalCoupler: {
    label: "Directional Coupler",
    ports: [
      { name: "inA", label: "In A", kind: "optical", direction: "in", x: 0, y: 30 },
      { name: "inB", label: "In B", kind: "optical", direction: "in", x: 0, y: 70 },
      { name: "outA", label: "Out A", kind: "optical", direction: "out", x: 100, y: 30 },
      { name: "outB", label: "Out B", kind: "optical", direction: "out", x: 100, y: 70 },
    ],
    defaults: {
      coupling: 0.5,
    },
  },
  opticalFilter: {
    label: "Optical Filter",
    ports: [
      { name: "optIn", label: "Opt In", kind: "optical", direction: "in", x: 0, y: 50 },
      { name: "optOut", label: "Opt Out", kind: "optical", direction: "out", x: 100, y: 50 },
    ],
    defaults: {
      centerFrequency: 0,
      bandwidth: 2,
      stopAttenDb: 40,
      phaseShift: 0,
      groupDelay: 0,
    },
  },
  opticalAttenuator: {
    label: "Optical Attenuator",
    ports: [
      { name: "optIn", label: "Opt In", kind: "optical", direction: "in", x: 0, y: 50 },
      { name: "optOut", label: "Opt Out", kind: "optical", direction: "out", x: 100, y: 50 },
    ],
    defaults: {
      attenuationDb: 3,
    },
  },
  phaseShifter: {
    label: "Optical Phase Shifter",
    ports: [
      { name: "optIn", label: "Opt In", kind: "optical", direction: "in", x: 0, y: 50 },
      { name: "optOut", label: "Opt Out", kind: "optical", direction: "out", x: 100, y: 50 },
      { name: "rfIn", label: "RF In", kind: "rf", direction: "in", x: 50, y: 100 },
    ],
    defaults: {
      bias: 0,
      scaleMode: "index",
      impedance: 50,
      vpi: 3.5,
      harmonicOrder: DEFAULT_HARMONIC_ORDER,
      truncationMode: "order",
      cullThresholdDb: DEFAULT_CULL_THRESHOLD_DB,
    },
  },
  mzm: {
    label: "MZM",
    ports: [
      { name: "optIn", label: "Opt In", kind: "optical", direction: "in", x: 0, y: 50 },
      { name: "optOut", label: "Opt Out", kind: "optical", direction: "out", x: 100, y: 50 },
      { name: "rfIn", label: "RF In", kind: "rf", direction: "in", x: 50, y: 100 },
    ],
    defaults: {
      bias: 0,
      scaleMode: "index",
      impedance: 50,
      vpi: 3.5,
      harmonicOrder: DEFAULT_HARMONIC_ORDER,
      truncationMode: "order",
      cullThresholdDb: DEFAULT_CULL_THRESHOLD_DB,
    },
  },
  balancedMzm: {
    label: "Balanced MZM",
    ports: [
      { name: "optIn", label: "Opt In", kind: "optical", direction: "in", x: 0, y: 50 },
      { name: "optOut", label: "Opt Out", kind: "optical", direction: "out", x: 100, y: 50 },
      { name: "rfIn", label: "RF In", kind: "rf", direction: "in", x: 50, y: 100 },
    ],
    defaults: {
      bias: 0,
      scaleMode: "index",
      impedance: 50,
      vpi: 3.5,
      harmonicOrder: DEFAULT_HARMONIC_ORDER,
      truncationMode: "order",
      cullThresholdDb: DEFAULT_CULL_THRESHOLD_DB,
    },
  },
  rfSource: {
    label: "RF Source",
    ports: [
      { name: "rfOut", label: "RF Out", kind: "rf", direction: "out", x: 100, y: 50 },
    ],
    defaults: {
      frequency: 1,
      scaleMode: "amplitude",
      amplitude: 1,
      rfPower: 0.01,
      impedance: 50,
      phase: 0,
    },
  },
  rfSplitter: {
    label: "RF Splitter",
    ports: [
      { name: "rfIn", label: "RF In", kind: "rf", direction: "in", x: 0, y: 50 },
      { name: "rfOutA", label: "Out A", kind: "rf", direction: "out", x: 100, y: 30 },
      { name: "rfOutB", label: "Out B", kind: "rf", direction: "out", x: 100, y: 70 },
    ],
    defaults: {
      splitRatio: 0.5,
      phaseShift: 90,
    },
  },
  rfLowpassFilter: {
    label: "Electrical LPF",
    ports: [
      { name: "rfIn", label: "RF In", kind: "rf", direction: "in", x: 0, y: 50 },
      { name: "rfOut", label: "RF Out", kind: "rf", direction: "out", x: 100, y: 50 },
    ],
    defaults: {
      cutoffFrequency: 2,
      stopAttenDb: 60,
      groupDelay: 0,
    },
  },
  photodetector: {
    label: "Photodetector",
    ports: [
      { name: "optIn", label: "Opt In", kind: "optical", direction: "in", x: 0, y: 50 },
      { name: "rfOut", label: "RF Out", kind: "rf", direction: "out", x: 100, y: 50 },
    ],
    defaults: {
      gain: 1,
      responsivity: 1,
      darkCurrent: 0,
      loadResistance: 50,
      temperature: 300,
    },
  },
  balancedPd: {
    label: "Balanced PD",
    ports: [
      { name: "optInA", label: "Opt In A", kind: "optical", direction: "in", x: 0, y: 30 },
      { name: "optInB", label: "Opt In B", kind: "optical", direction: "in", x: 0, y: 70 },
      { name: "rfOut", label: "RF Out", kind: "rf", direction: "out", x: 100, y: 50 },
    ],
    defaults: {
      gain: 1,
      responsivity: 1,
      darkCurrent: 0,
      loadResistance: 50,
      temperature: 300,
    },
  },
  coherentRx: {
    label: "Coherent RX",
    ports: [
      { name: "optIn", label: "Signal", kind: "optical", direction: "in", x: 0, y: 35 },
      { name: "loIn", label: "LO", kind: "optical", direction: "in", x: 0, y: 70 },
      { name: "rfOutI", label: "I Out", kind: "rf", direction: "out", x: 100, y: 35 },
      { name: "rfOutQ", label: "Q Out", kind: "rf", direction: "out", x: 100, y: 70 },
    ],
    defaults: {
      gain: 1,
      responsivity: 1,
      darkCurrent: 0,
      loadResistance: 50,
      temperature: 300,
    },
  },
  dpmzm: {
    label: "DPMZM",
    ports: [
      { name: "optIn", label: "Opt In", kind: "optical", direction: "in", x: 0, y: 50 },
      { name: "optOut", label: "Opt Out", kind: "optical", direction: "out", x: 100, y: 50 },
      { name: "rfIn", label: "RF In", kind: "rf", direction: "in", x: 50, y: 100 },
    ],
    defaults: {
      parentSplit: 0.5,
      parentPhase: 0,
      bias: 0,
      rfSplit: 0.5,
      rfPhaseBias: 0,
      scaleMode: "index",
      impedance: 50,
      vpi: 3.5,
      harmonicOrder: DEFAULT_HARMONIC_ORDER,
      truncationMode: "order",
      cullThresholdDb: DEFAULT_CULL_THRESHOLD_DB,
    },
  },
};

const PROPERTIES = {
  opticalSource: [
    { key: "frequency", label: "Optical Frequency", type: "number", step: "0.1", range: { min: -5, max: 5 } },
    { key: "scaleMode", label: "Output Parameter", type: "select", options: [
      { value: "amplitude", label: "Amplitude" },
      { value: "power", label: "Power" },
    ] },
    { key: "amplitude", label: "Amplitude", type: "number", step: "0.05", range: { min: 0, max: 2 }, visibleWhen: { key: "scaleMode", value: "amplitude" } },
    { key: "opticalPower", label: "Optical Power (arb)", type: "number", step: "0.01", range: { min: 0, max: 4 }, visibleWhen: { key: "scaleMode", value: "power" } },
    { key: "phase", label: "Phase (deg)", type: "number", step: "1", range: { min: -180, max: 180 } },
    { key: "rinDb", label: "RIN (dB/Hz)", type: "number", step: "1", range: { min: -180, max: -110 } },
    { key: "linewidth", label: "Linewidth", type: "number", step: "0.05", range: { min: 0, max: 5 } },
  ],
  opticalCombSource: [
    { key: "centerFrequency", label: "Center Frequency", type: "number", step: "0.1", range: { min: -10, max: 10 } },
    { key: "spacing", label: "Line Spacing", type: "number", step: "0.1", range: { min: 0.1, max: 10 } },
    { key: "linePairs", label: "Line Pairs (+/-N)", type: "number", step: "1", min: 0, slider: false },
    { key: "amplitude", label: "Per-Line Amplitude", type: "number", step: "0.01", range: { min: 0, max: 2 } },
    { key: "phase", label: "Phase (deg)", type: "number", step: "1", range: { min: -180, max: 180 } },
    { key: "rinDb", label: "RIN (dB/Hz)", type: "number", step: "1", range: { min: -180, max: -110 } },
    { key: "linewidth", label: "Linewidth", type: "number", step: "0.05", range: { min: 0, max: 5 } },
  ],
  directionalCoupler: [
    { key: "coupling", label: "Power Coupling", type: "number", step: "0.02", min: 0, max: 1, range: { min: 0, max: 1 } },
  ],
  opticalFilter: [
    { key: "centerFrequency", label: "Center Frequency", type: "number", step: "0.1", range: { min: -5, max: 5 } },
    { key: "bandwidth", label: "Bandwidth", type: "number", step: "0.1", range: { min: 0.1, max: 10 } },
    { key: "stopAttenDb", label: "Stop Atten (dB)", type: "number", step: "1", range: { min: 0, max: 100 } },
    { key: "phaseShift", label: "Phase Shift (deg)", type: "number", step: "1", range: { min: -180, max: 180 } },
    { key: "groupDelay", label: "Group Delay", type: "number", step: "0.05", range: { min: -5, max: 5 } },
  ],
  opticalAttenuator: [
    { key: "attenuationDb", label: "Attenuation (dB)", type: "number", step: "0.1", range: { min: 0, max: 120 } },
  ],
  phaseShifter: [
    { key: "bias", labelPi: "Bias (π rad)", labelRad: "Bias (rad)", unit: "pi", type: "number", step: "0.05", range: { min: -2, max: 2 } },
    { key: "scaleMode", label: "RF Scaling", type: "select", options: [
      { value: "index", label: "Modulation Index" },
      { value: "electrical", label: "Voltage + Vpi" },
    ] },
    { key: "impedance", label: "Impedance (Ohm)", type: "number", step: "1", visibleWhen: { key: "scaleMode", value: "electrical" } },
    { key: "vpi", label: "Vpi (V)", type: "number", step: "0.1", visibleWhen: { key: "scaleMode", value: "electrical" } },
    { key: "truncationMode", label: "Expansion Control", type: "select", options: [
      { value: "order", label: "Harmonic Order" },
      { value: "cull", label: "Cull Intensities" },
    ] },
    { key: "harmonicOrder", label: "Harmonic Order (+/-N)", type: "number", step: "1", min: 1, slider: false, visibleWhen: { key: "truncationMode", value: "order" } },
    { key: "cullThresholdDb", label: "Cull Threshold (dBc)", type: "number", step: "1", range: { min: -140, max: -10 }, visibleWhen: { key: "truncationMode", value: "cull" } },
  ],
  mzm: [
    { key: "bias", labelPi: "Bias (π rad)", labelRad: "Bias (rad)", unit: "pi", type: "number", step: "0.05", range: { min: -2, max: 2 } },
    { key: "scaleMode", label: "RF Scaling", type: "select", options: [
      { value: "index", label: "Modulation Index" },
      { value: "electrical", label: "Voltage + Vpi" },
    ] },
    { key: "impedance", label: "Impedance (Ohm)", type: "number", step: "1", visibleWhen: { key: "scaleMode", value: "electrical" } },
    { key: "vpi", label: "Vpi (V)", type: "number", step: "0.1", visibleWhen: { key: "scaleMode", value: "electrical" } },
    { key: "truncationMode", label: "Expansion Control", type: "select", options: [
      { value: "order", label: "Harmonic Order" },
      { value: "cull", label: "Cull Intensities" },
    ] },
    { key: "harmonicOrder", label: "Harmonic Order (+/-N)", type: "number", step: "1", min: 1, slider: false, visibleWhen: { key: "truncationMode", value: "order" } },
    { key: "cullThresholdDb", label: "Cull Threshold (dBc)", type: "number", step: "1", range: { min: -140, max: -10 }, visibleWhen: { key: "truncationMode", value: "cull" } },
  ],
  balancedMzm: [
    { key: "bias", labelPi: "Bias (π rad)", labelRad: "Bias (rad)", unit: "pi", type: "number", step: "0.05", range: { min: -2, max: 2 } },
    { key: "scaleMode", label: "RF Scaling", type: "select", options: [
      { value: "index", label: "Modulation Index" },
      { value: "electrical", label: "Voltage + Vpi" },
    ] },
    { key: "impedance", label: "Impedance (Ohm)", type: "number", step: "1", visibleWhen: { key: "scaleMode", value: "electrical" } },
    { key: "vpi", label: "Vpi (V)", type: "number", step: "0.1", visibleWhen: { key: "scaleMode", value: "electrical" } },
    { key: "truncationMode", label: "Expansion Control", type: "select", options: [
      { value: "order", label: "Harmonic Order" },
      { value: "cull", label: "Cull Intensities" },
    ] },
    { key: "harmonicOrder", label: "Harmonic Order (+/-N)", type: "number", step: "1", min: 1, slider: false, visibleWhen: { key: "truncationMode", value: "order" } },
    { key: "cullThresholdDb", label: "Cull Threshold (dBc)", type: "number", step: "1", range: { min: -140, max: -10 }, visibleWhen: { key: "truncationMode", value: "cull" } },
  ],
  rfSource: [
    { key: "frequency", label: "RF Frequency", type: "number", step: "0.1", range: { min: 0, max: 10 } },
    { key: "scaleMode", label: "RF Output", type: "select", options: [
      { value: "amplitude", label: "Amplitude" },
      { value: "power", label: "Power" },
    ] },
    { key: "amplitude", label: "Amplitude", type: "number", step: "0.05", range: { min: 0, max: 2 }, visibleWhen: { key: "scaleMode", value: "amplitude" } },
    { key: "rfPower", label: "RF Power (W)", type: "number", step: "0.001", range: { min: 0, max: 2 }, visibleWhen: { key: "scaleMode", value: "power" } },
    { key: "impedance", label: "Impedance (Ohm)", type: "number", step: "1", range: { min: 1, max: 200 }, visibleWhen: { key: "scaleMode", value: "power" } },
    { key: "phase", label: "Phase (deg)", type: "number", step: "1", range: { min: -180, max: 180 } },
  ],
  rfSplitter: [
    { key: "splitRatio", label: "Split Ratio (Out A)", type: "number", step: "0.01", min: 0, max: 1, range: { min: 0, max: 1 } },
    { key: "phaseShift", label: "Phase Shift (deg)", type: "number", step: "1", range: { min: -180, max: 180 } },
  ],
  rfLowpassFilter: [
    { key: "cutoffFrequency", label: "Cutoff Frequency", type: "number", step: "0.1", range: { min: 0, max: 20 } },
    { key: "stopAttenDb", label: "Stop Atten (dB)", type: "number", step: "1", range: { min: 0, max: 120 } },
    { key: "groupDelay", label: "Group Delay", type: "number", step: "0.05", range: { min: -5, max: 5 } },
  ],
  photodetector: [
    { key: "gain", label: "Gain", type: "number", step: "0.1", range: { min: 0, max: 5 } },
    { key: "responsivity", label: "Responsivity (A/W)", type: "number", step: "0.05", range: { min: 0.1, max: 2 } },
    { key: "darkCurrent", label: "Dark Current (A)", type: "number", step: "0.0001", range: { min: 0, max: 0.01 } },
    { key: "loadResistance", label: "Load (Ohm)", type: "number", step: "1", range: { min: 1, max: 1000 } },
    { key: "temperature", label: "Temperature (K)", type: "number", step: "1", range: { min: 200, max: 400 } },
  ],
  balancedPd: [
    { key: "gain", label: "Gain", type: "number", step: "0.1", range: { min: 0, max: 5 } },
    { key: "responsivity", label: "Responsivity (A/W)", type: "number", step: "0.05", range: { min: 0.1, max: 2 } },
    { key: "darkCurrent", label: "Dark Current (A)", type: "number", step: "0.0001", range: { min: 0, max: 0.01 } },
    { key: "loadResistance", label: "Load (Ohm)", type: "number", step: "1", range: { min: 1, max: 1000 } },
    { key: "temperature", label: "Temperature (K)", type: "number", step: "1", range: { min: 200, max: 400 } },
  ],
  coherentRx: [
    { key: "gain", label: "Gain", type: "number", step: "0.1", range: { min: 0, max: 5 } },
    { key: "responsivity", label: "Responsivity (A/W)", type: "number", step: "0.05", range: { min: 0.1, max: 2 } },
    { key: "darkCurrent", label: "Dark Current (A)", type: "number", step: "0.0001", range: { min: 0, max: 0.01 } },
    { key: "loadResistance", label: "Load (Ohm)", type: "number", step: "1", range: { min: 1, max: 1000 } },
    { key: "temperature", label: "Temperature (K)", type: "number", step: "1", range: { min: 200, max: 400 } },
  ],
  dpmzm: [
    { key: "parentSplit", label: "Parent Split (Out A)", type: "number", step: "0.01", min: 0, max: 1, range: { min: 0, max: 1 } },
    { key: "parentPhase", labelPi: "Parent Phase Trim (π rad)", labelRad: "Parent Phase Trim (rad)", unit: "pi", type: "number", step: "0.05", range: { min: -2, max: 2 } },
    { key: "bias", labelPi: "Child Bias (π rad)", labelRad: "Child Bias (rad)", unit: "pi", type: "number", step: "0.05", range: { min: -2, max: 2 } },
    { key: "rfSplit", label: "RF Split (Child A)", type: "number", step: "0.01", min: 0, max: 1, range: { min: 0, max: 1 } },
    { key: "rfPhaseBias", label: "RF Phase Bias (deg)", type: "number", step: "1", range: { min: -180, max: 180 } },
    { key: "scaleMode", label: "RF Scaling", type: "select", options: [
      { value: "index", label: "Modulation Index" },
      { value: "electrical", label: "Voltage + Vpi" },
    ] },
    { key: "impedance", label: "Impedance (Ohm)", type: "number", step: "1", visibleWhen: { key: "scaleMode", value: "electrical" } },
    { key: "vpi", label: "Vpi (V)", type: "number", step: "0.1", visibleWhen: { key: "scaleMode", value: "electrical" } },
    { key: "truncationMode", label: "Expansion Control", type: "select", options: [
      { value: "order", label: "Harmonic Order" },
      { value: "cull", label: "Cull Intensities" },
    ] },
    { key: "harmonicOrder", label: "Harmonic Order (+/-N)", type: "number", step: "1", min: 1, slider: false, visibleWhen: { key: "truncationMode", value: "order" } },
    { key: "cullThresholdDb", label: "Cull Threshold (dBc)", type: "number", step: "1", range: { min: -140, max: -10 }, visibleWhen: { key: "truncationMode", value: "cull" } },
  ],
};

const PALETTE_ORDER = [
  "opticalSource",
  "opticalCombSource",
  "directionalCoupler",
  "opticalFilter",
  "opticalAttenuator",
  "phaseShifter",
  "mzm",
  "balancedMzm",
  "dpmzm",
  "photodetector",
  "balancedPd",
  "coherentRx",
  "rfSource",
  "rfSplitter",
  "rfLowpassFilter",
];

function initPalette() {
  PALETTE_ORDER.forEach((type) => {
    const item = document.createElement("div");
    item.className = "palette-item";
    item.textContent = NODE_DEFS[type].label;
    item.draggable = true;
    item.dataset.nodeType = type;
    item.addEventListener("dragstart", (event) => {
      event.dataTransfer.setData("text/plain", type);
    });
    paletteList.appendChild(item);
  });
}

function getPreferredPlotPortId(node) {
  const def = NODE_DEFS[node.type];
  if (!def || !Array.isArray(def.ports)) {
    return null;
  }

  const priorities = [
    (portDef) => portDef.direction === "out" && portDef.kind === "optical",
    (portDef) => portDef.direction === "out" && portDef.kind === "rf",
    (portDef) => portDef.direction === "in" && portDef.kind === "optical",
    (portDef) => portDef.direction === "in" && portDef.kind === "rf",
  ];

  for (const matcher of priorities) {
    const match = def.ports.find(matcher);
    if (!match) {
      continue;
    }
    const portId = `${node.id}:${match.name}`;
    if (portIndex.has(portId)) {
      return portId;
    }
  }
  return null;
}

function createNode(type, x, y, options = {}) {
  const def = NODE_DEFS[type];
  const id = options.id || `node-${nodeIdCounter++}`;
  const node = {
    id,
    type,
    x,
    y,
    params: { ...def.defaults, ...(options.params || {}) },
    ranges: options.ranges ? { ...options.ranges } : {},
  };
  nodes.push(node);

  const idMatch = /node-(\d+)/.exec(id);
  if (idMatch) {
    const numericId = Number(idMatch[1]);
    if (Number.isFinite(numericId)) {
      nodeIdCounter = Math.max(nodeIdCounter, numericId + 1);
    }
  }

  const nodeEl = document.createElement("div");
  nodeEl.className = "node";
  nodeEl.dataset.nodeId = id;
  nodeEl.style.left = `${x}px`;
  nodeEl.style.top = `${y}px`;
  nodeEl.innerHTML = `
    <div class="node-title">${def.label}</div>
    <div class="node-body" data-node-body></div>
  `;

  nodeEl.addEventListener("pointerdown", (event) => {
    if (event.target.classList.contains("port")) {
      return;
    }
    if (event.button !== 0) {
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    const add = event.shiftKey;
    if (add) {
      toggleNodeSelection(id);
      if (!selectedNodeIds.has(id)) {
        return;
      }
    } else {
      if (!selectedNodeIds.has(id) || selectedNodeIds.size > 1) {
        setSelection([id]);
      }
    }
    startNodeDrag(event, node, nodeEl);
  });

  nodeEl.addEventListener("dblclick", (event) => {
    if (event.target.closest(".port")) {
      return;
    }
    event.stopPropagation();
    const preferredPortId = getPreferredPlotPortId(node);
    if (preferredPortId) {
      togglePlot(preferredPortId);
    }
  });

  canvas.appendChild(nodeEl);
  nodeElements.set(id, nodeEl);

  createPorts(node, nodeEl);
  renderNodeBody(node);
  updateConnections();
  recomputeAndRedraw();
}

function createPorts(node, nodeEl) {
  const def = NODE_DEFS[node.type];
  def.ports.forEach((portDef) => {
    const portId = `${node.id}:${portDef.name}`;
    portIndex.set(portId, { ...portDef, nodeId: node.id, id: portId });

    const portEl = document.createElement("div");
    portEl.className = `port ${portDef.kind}`;
    portEl.dataset.portId = portId;
    portEl.style.left = `calc(${portDef.x}% - var(--port-size) / 2)`;
    portEl.style.top = `calc(${portDef.y}% - var(--port-size) / 2)`;

    const label = document.createElement("div");
    label.className = "port-label";
    label.textContent = portDef.label;

    const labelOffsetX = portDef.x === 0 ? -70 : 14;
    const labelOffsetY = portDef.y < 50 ? -18 : 6;
    label.style.left = `calc(${portDef.x}% + ${labelOffsetX}px)`;
    label.style.top = `calc(${portDef.y}% + ${labelOffsetY}px)`;

    portEl.addEventListener("pointerdown", (event) => {
      event.stopPropagation();
      startPortDrag(event, portId);
    });

    nodeEl.appendChild(portEl);
    nodeEl.appendChild(label);
    portElements.set(portId, portEl);
  });
}

function startNodeDrag(event, node, nodeEl) {
  const startX = event.clientX;
  const startY = event.clientY;
  document.body.classList.add("dragging-node");

  const dragNodes = Array.from(selectedNodeIds).map((id) => {
    const dragNode = nodes.find((n) => n.id === id);
    const el = nodeElements.get(id);
    return dragNode && el
      ? { node: dragNode, el, originX: dragNode.x, originY: dragNode.y }
      : null;
  }).filter(Boolean);

  nodeEl.setPointerCapture(event.pointerId);

  function onMove(moveEvent) {
    const dx = (moveEvent.clientX - startX) / zoom;
    const dy = (moveEvent.clientY - startY) / zoom;
    dragNodes.forEach(({ node: dragNode, el, originX, originY }) => {
      dragNode.x = originX + dx;
      dragNode.y = originY + dy;
      el.style.left = `${dragNode.x}px`;
      el.style.top = `${dragNode.y}px`;
    });
    updateConnections();
    updatePlotsPosition();
  }

  function onUp(upEvent) {
    nodeEl.releasePointerCapture(upEvent.pointerId);
    nodeEl.removeEventListener("pointermove", onMove);
    nodeEl.removeEventListener("pointerup", onUp);
    nodeEl.removeEventListener("pointercancel", onUp);
    document.body.classList.remove("dragging-node");
    scheduleAutosave();
  }

  nodeEl.addEventListener("pointermove", onMove);
  nodeEl.addEventListener("pointerup", onUp);
  nodeEl.addEventListener("pointercancel", onUp);
}

function startPortDrag(event, portId) {
  const startX = event.clientX;
  const startY = event.clientY;
  let dragging = false;
  let tempPath = null;

  const portEl = portElements.get(portId);
  portEl.setPointerCapture(event.pointerId);

  function onMove(moveEvent) {
    const dx = moveEvent.clientX - startX;
    const dy = moveEvent.clientY - startY;
    if (!dragging && Math.hypot(dx, dy) > 6) {
      dragging = true;
      tempPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
      tempPath.setAttribute("class", "connection-path");
      tempPath.setAttribute("stroke-dasharray", "4 4");
      connectionsSvg.appendChild(tempPath);
    }
    if (dragging) {
      const fromPoint = getPortCenterScene(portId);
      const toPoint = toScenePoint(moveEvent.clientX, moveEvent.clientY);
      updatePath(tempPath, fromPoint, toPoint);
    }
  }

  function onUp(upEvent) {
    portEl.releasePointerCapture(upEvent.pointerId);
    portEl.removeEventListener("pointermove", onMove);
    portEl.removeEventListener("pointerup", onUp);
    portEl.removeEventListener("pointercancel", onUp);

    if (tempPath) {
      tempPath.remove();
    }

    if (!dragging) {
      togglePlot(portId);
      return;
    }

    const target = document.elementFromPoint(upEvent.clientX, upEvent.clientY);
    if (target && target.classList.contains("port")) {
      const targetPortId = target.dataset.portId;
      if (targetPortId && targetPortId !== portId) {
        connectPorts(portId, targetPortId);
      }
    }
  }

  portEl.addEventListener("pointermove", onMove);
  portEl.addEventListener("pointerup", onUp);
  portEl.addEventListener("pointercancel", onUp);
}

function connectPorts(portA, portB) {
  const a = portIndex.get(portA);
  const b = portIndex.get(portB);
  if (!a || !b) {
    return;
  }

  let from = a;
  let to = b;
  if (from.direction === "in" && to.direction === "out") {
    [from, to] = [to, from];
  }

  if (from.direction !== "out" || to.direction !== "in") {
    return;
  }

  if (from.kind !== to.kind) {
    return;
  }

  connections = connections.filter((conn) => conn.to !== to.id);

  connections.push({
    id: `conn-${connectionIdCounter++}`,
    from: from.id,
    to: to.id,
    kind: from.kind,
  });

  updateConnections();
  recomputeAndRedraw();
}

function setSelection(ids) {
  selectedNodeIds = new Set(ids);
  if (selectedNodeIds.size > 0) {
    selectedConnectionId = null;
  }
  nodeElements.forEach((el, nodeId) => {
    el.classList.toggle("selected", selectedNodeIds.has(nodeId));
  });
  renderProperties();
}

function toggleNodeSelection(id) {
  if (selectedNodeIds.has(id)) {
    selectedNodeIds.delete(id);
  } else {
    selectedNodeIds.add(id);
  }
  if (selectedNodeIds.size > 0) {
    selectedConnectionId = null;
  }
  nodeElements.forEach((el, nodeId) => {
    el.classList.toggle("selected", selectedNodeIds.has(nodeId));
  });
  renderProperties();
}

function renderNodeBody(node) {
  const el = nodeElements.get(node.id);
  if (!el) return;
  const body = el.querySelector("[data-node-body]");
  if (!body) return;

  const lines = [];
  switch (node.type) {
    case "opticalSource":
      if (node.params.scaleMode === "power") {
        lines.push(
          `f=${node.params.frequency}`,
          `P=${node.params.opticalPower}`,
          `ϕ=${node.params.phase}°`,
          `RIN=${node.params.rinDb} dB/Hz`,
          `LW=${node.params.linewidth}`
        );
      } else {
        lines.push(
          `f=${node.params.frequency}`,
          `A=${node.params.amplitude}`,
          `ϕ=${node.params.phase}°`,
          `RIN=${node.params.rinDb} dB/Hz`,
          `LW=${node.params.linewidth}`
        );
      }
      break;
    case "opticalCombSource":
      lines.push(
        `f0=${node.params.centerFrequency}`,
        `Δf=${node.params.spacing}`,
        `N=${node.params.linePairs}`,
        `A=${node.params.amplitude}`
      );
      break;
    case "directionalCoupler":
      lines.push(`k=${node.params.coupling}`);
      break;
    case "opticalFilter":
      lines.push(
        `f0=${node.params.centerFrequency}`,
        `BW=${node.params.bandwidth}`,
        `Attn=${node.params.stopAttenDb} dB`
      );
      break;
    case "opticalAttenuator":
      lines.push(`Loss=${node.params.attenuationDb} dB`);
      break;
    case "phaseShifter":
      lines.push(
        formatPi(node.params.bias),
        node.params.truncationMode === "cull"
          ? `Cull=${node.params.cullThresholdDb} dBc`
          : `N=${node.params.harmonicOrder}`
      );
      break;
    case "mzm":
    case "balancedMzm":
      lines.push(
        formatPi(node.params.bias),
        node.params.truncationMode === "cull"
          ? `Cull=${node.params.cullThresholdDb} dBc`
          : `N=${node.params.harmonicOrder}`
      );
      break;
    case "dpmzm":
      lines.push(
        formatPi(node.params.bias),
        formatPi(node.params.parentPhase, "trim"),
        `k=${node.params.parentSplit}`,
        node.params.truncationMode === "cull"
          ? `Cull=${node.params.cullThresholdDb} dBc`
          : `N=${node.params.harmonicOrder}`
      );
      break;
    case "rfSource":
      if (node.params.scaleMode === "power") {
        lines.push(`f=${node.params.frequency}`, `P=${node.params.rfPower} W`, `ϕ=${node.params.phase}°`);
      } else {
        lines.push(`f=${node.params.frequency}`, `A=${node.params.amplitude}`, `ϕ=${node.params.phase}°`);
      }
      break;
    case "rfSplitter":
      lines.push(`k=${node.params.splitRatio}`, `Δϕ=${node.params.phaseShift}°`);
      break;
    case "rfLowpassFilter":
      lines.push(`fc=${node.params.cutoffFrequency}`, `Attn=${node.params.stopAttenDb} dB`);
      break;
    case "photodetector":
      lines.push(`gain=${node.params.gain}`, `R=${node.params.responsivity} A/W`);
      break;
    case "balancedPd":
      lines.push(`gain=${node.params.gain}`, `R=${node.params.responsivity} A/W`);
      break;
    case "coherentRx":
      lines.push(`gain=${node.params.gain}`, `R=${node.params.responsivity} A/W`);
      break;
    default:
      break;
  }

  body.innerHTML = lines.map((line) => `<div>${line}</div>`).join("");
}

function renderProperties() {
  if (selectedNodeIds.size === 0) {
    if (selectedConnectionId) {
      const connection = connections.find((c) => c.id === selectedConnectionId);
      if (connection) {
        propertiesContent.innerHTML = `
          <div class="property-group">
            <label>Connection</label>
            <div>${connection.kind.toUpperCase()}</div>
          </div>
          <div class="property-group">
            <label>From</label>
            <div>${connection.from}</div>
          </div>
          <div class="property-group">
            <label>To</label>
            <div>${connection.to}</div>
          </div>
          <div class="property-group">
            <button id="delete-connection">Delete Connection</button>
          </div>
        `;
        const deleteBtn = document.getElementById("delete-connection");
        if (deleteBtn) {
          deleteBtn.addEventListener("click", () => {
            deleteConnection(selectedConnectionId);
          });
        }
        return;
      }
    }
    propertiesContent.innerHTML = '<div class="hint">Select a block to edit its parameters.</div>';
    return;
  }

  if (selectedNodeIds.size > 1) {
    propertiesContent.innerHTML = `<div class="hint">${selectedNodeIds.size} blocks selected.</div>`;
    return;
  }

  const [onlyId] = Array.from(selectedNodeIds);
  const node = nodes.find((n) => n.id === onlyId);
  if (!node) return;

  const def = NODE_DEFS[node.type];
  const props = PROPERTIES[node.type] || [];
  propertiesContent.innerHTML = "";

  const header = document.createElement("div");
  header.className = "property-group";
  header.innerHTML = `
    <label>Block</label>
    <div>${def.label}</div>
  `;
  propertiesContent.appendChild(header);

  props.forEach((prop) => {
    if (prop.visibleWhen) {
      const current = node.params[prop.visibleWhen.key];
      if (current !== prop.visibleWhen.value) {
        return;
      }
    }
    const group = document.createElement("div");
    group.className = "property-group";

    const label = document.createElement("label");
    if (prop.unit === "pi") {
      label.textContent = getPiLabel(prop);
    } else {
      label.textContent = prop.label;
    }
    group.appendChild(label);

    if (prop.type === "select") {
      const select = document.createElement("select");
      prop.options.forEach((option) => {
        const opt = document.createElement("option");
        opt.value = option.value;
        opt.textContent = option.label;
        if (node.params[prop.key] === option.value) {
          opt.selected = true;
        }
        select.appendChild(opt);
      });
      select.addEventListener("change", () => {
        node.params[prop.key] = select.value;
        renderProperties();
        renderNodeBody(node);
        recomputeAndRedraw();
      });
      group.appendChild(select);
    } else {
      const isPiUnit = prop.unit === "pi";
      const input = document.createElement("input");
      input.type = "number";
      const initialValue = node.params[prop.key];
      const displayValue = isPiUnit ? piToDisplay(initialValue) : initialValue;
      input.value = displayValue;
      const stepValue = isPiUnit ? (prop.step || 0.1) * (biasDisplayMode === "rad" ? Math.PI : 1) : prop.step;
      if (stepValue) input.step = stepValue;
      if (prop.min !== undefined) {
        const minValue = isPiUnit ? piToDisplay(prop.min) : prop.min;
        input.min = minValue;
      }
      if (prop.max !== undefined) {
        const maxValue = isPiUnit ? piToDisplay(prop.max) : prop.max;
        input.max = maxValue;
      }
      input.addEventListener("input", () => {
        const value = Number(input.value);
        const storedValue = Number.isNaN(value) ? 0 : value;
        node.params[prop.key] = isPiUnit ? displayToPi(storedValue) : storedValue;
        renderNodeBody(node);
        recomputeAndRedraw();
      });
      group.appendChild(input);

      if (prop.slider !== false) {
        const internalFallback = isPiUnit ? displayToPi(Number(input.value)) : Number(input.value);
        const internalRange = getRangeForProperty(node, prop, internalFallback);
        const range = isPiUnit ? mapPiRangeToDisplay(internalRange) : internalRange;
        const sliderStep = getSliderStep(range, prop);
        const inputStep = Number(input.step);
        if (!Number.isNaN(sliderStep) && sliderStep > 0) {
          if (!input.step || Number.isNaN(inputStep) || inputStep <= 0 || sliderStep < inputStep) {
            input.step = sliderStep;
          }
        }
        const slider = document.createElement("input");
        slider.type = "range";
        slider.min = range.min;
        slider.max = range.max;
        slider.step = sliderStep;
        slider.value = isPiUnit ? piToDisplay(node.params[prop.key]) : node.params[prop.key];
        slider.addEventListener("input", () => {
          const value = Number(slider.value);
          const storedValue = Number.isNaN(value) ? 0 : value;
          node.params[prop.key] = isPiUnit ? displayToPi(storedValue) : storedValue;
          input.value = slider.value;
          renderNodeBody(node);
          recomputeAndRedraw();
        });

        const rangeRow = document.createElement("div");
        rangeRow.className = "slider-range";

        const minInput = document.createElement("input");
        minInput.type = "number";
        minInput.value = range.min;
        minInput.step = prop.step || "0.1";

        const maxInput = document.createElement("input");
        maxInput.type = "number";
        maxInput.value = range.max;
        maxInput.step = prop.step || "0.1";

        minInput.addEventListener("change", () => {
          const minValue = Number(minInput.value);
          const maxValue = Number(maxInput.value);
          const internalMin = isPiUnit ? displayToPi(minValue) : minValue;
          const internalMax = isPiUnit ? displayToPi(maxValue) : maxValue;
          updatePropertyRange(node, prop, internalMin, internalMax);
          const updatedInternal = getRangeForProperty(node, prop, internalFallback);
          const updated = isPiUnit ? mapPiRangeToDisplay(updatedInternal) : updatedInternal;
          slider.min = updated.min;
          slider.max = updated.max;
          const updatedStep = getSliderStep(updated, prop);
          slider.step = updatedStep;
          const updatedInputStep = Number(input.step);
          if (!Number.isNaN(updatedStep) && updatedStep > 0) {
            if (!input.step || Number.isNaN(updatedInputStep) || updatedInputStep <= 0 || updatedStep < updatedInputStep) {
              input.step = updatedStep;
            }
          }
          const displayValue = isPiUnit ? piToDisplay(node.params[prop.key]) : node.params[prop.key];
          slider.value = clampValue(displayValue, updated.min, updated.max);
          input.value = slider.value;
        });

        maxInput.addEventListener("change", () => {
          const minValue = Number(minInput.value);
          const maxValue = Number(maxInput.value);
          const internalMin = isPiUnit ? displayToPi(minValue) : minValue;
          const internalMax = isPiUnit ? displayToPi(maxValue) : maxValue;
          updatePropertyRange(node, prop, internalMin, internalMax);
          const updatedInternal = getRangeForProperty(node, prop, internalFallback);
          const updated = isPiUnit ? mapPiRangeToDisplay(updatedInternal) : updatedInternal;
          slider.min = updated.min;
          slider.max = updated.max;
          const updatedStep = getSliderStep(updated, prop);
          slider.step = updatedStep;
          const updatedInputStep = Number(input.step);
          if (!Number.isNaN(updatedStep) && updatedStep > 0) {
            if (!input.step || Number.isNaN(updatedInputStep) || updatedInputStep <= 0 || updatedStep < updatedInputStep) {
              input.step = updatedStep;
            }
          }
          const displayValue = isPiUnit ? piToDisplay(node.params[prop.key]) : node.params[prop.key];
          slider.value = clampValue(displayValue, updated.min, updated.max);
          input.value = slider.value;
        });

        rangeRow.appendChild(minInput);
        rangeRow.appendChild(maxInput);
        group.appendChild(slider);
        group.appendChild(rangeRow);
      }
    }

    propertiesContent.appendChild(group);
  });

  const deleteGroup = document.createElement("div");
  deleteGroup.className = "property-group";
  const deleteButton = document.createElement("button");
  deleteButton.textContent = "Delete Block";
  deleteButton.addEventListener("click", () => {
    deleteNode(node.id);
  });
  deleteGroup.appendChild(deleteButton);
  propertiesContent.appendChild(deleteGroup);
}

function updateConnections() {
  connectionsSvg.innerHTML = "";

  connections.forEach((conn) => {
    const fromPoint = getPortCenterScene(conn.from);
    const toPoint = getPortCenterScene(conn.to);
    if (!fromPoint || !toPoint) return;

    const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
    group.classList.add("connection-group");
    const hitPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
    hitPath.setAttribute("class", "connection-hit");
    updatePath(hitPath, fromPoint, toPoint);
    hitPath.addEventListener("pointerdown", (event) => {
      event.stopPropagation();
      if (event.button === 2) {
        deleteConnection(conn.id);
        return;
      }
      selectedConnectionId = conn.id;
      setSelection([]);
      updateConnections();
      renderProperties();
    });

    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    const selectedClass = conn.id === selectedConnectionId ? "selected" : "";
    path.setAttribute("class", `connection-path ${conn.kind} ${selectedClass}`);
    updatePath(path, fromPoint, toPoint);
    group.appendChild(hitPath);
    group.appendChild(path);
    connectionsSvg.appendChild(group);
  });
}

function updatePath(path, fromPoint, toPoint) {
  const dx = clamp(Math.abs(toPoint.x - fromPoint.x) * 0.5, 40, 220);
  const dy = 0;
  const c1x = fromPoint.x + dx;
  const c1y = fromPoint.y + dy;
  const c2x = toPoint.x - dx;
  const c2y = toPoint.y - dy;
  const d = `M ${fromPoint.x} ${fromPoint.y} C ${c1x} ${c1y} ${c2x} ${c2y} ${toPoint.x} ${toPoint.y}`;
  path.setAttribute("d", d);
}

function getPortCenterScreen(portId) {
  const portEl = portElements.get(portId);
  if (!portEl) return null;
  const portRect = portEl.getBoundingClientRect();
  const containerRect = canvasContainer.getBoundingClientRect();
  return {
    x: portRect.left - containerRect.left + portRect.width / 2,
    y: portRect.top - containerRect.top + portRect.height / 2,
  };
}

function getPortCenterScene(portId) {
  const point = getPortCenterScreen(portId);
  if (!point) return null;
  return {
    x: (point.x - panX) / zoom,
    y: (point.y - panY) / zoom,
  };
}

function toScenePoint(clientX, clientY) {
  const containerRect = canvasContainer.getBoundingClientRect();
  return {
    x: (clientX - containerRect.left - panX) / zoom,
    y: (clientY - containerRect.top - panY) / zoom,
  };
}

function togglePlot(portId) {
  const port = portIndex.get(portId);
  if (!port) {
    return;
  }

  if (plots.has(portId)) {
    const plot = plots.get(portId);
    plot.el.remove();
    plots.delete(portId);
    updateOverlayState();
    return;
  }

  const plotEl = document.createElement("div");
  plotEl.className = "plot-window";
  plotEl.dataset.portId = portId;
  plotEl.dataset.zIndex = "3";

  const plotHeader = document.createElement("div");
  plotHeader.className = "plot-header";
  plotHeader.innerHTML = `
    <div class="plot-title-wrap">
      <span>${port.kind.toUpperCase()} Spectrum @ ${port.label}</span>
      <span class="plot-proprietary-mark">Impossible Machines Proprietary</span>
    </div>
    <div class="plot-actions">
      <button class="plot-expand" type="button" aria-label="Expand plot">Expand</button>
      <button class="plot-close" type="button" aria-label="Close plot">×</button>
    </div>
  `;

  const plotBody = document.createElement("div");
  plotBody.className = "plot-body";

  const canvasEl = document.createElement("canvas");
  canvasEl.width = 220;
  canvasEl.height = 130;

  const controls = document.createElement("div");
  controls.className = "plot-controls";
  const controlsToggle = document.createElement("button");
  controlsToggle.type = "button";
  controlsToggle.className = "plot-controls-toggle";
  controls.appendChild(controlsToggle);

  const controlsBody = document.createElement("div");
  controlsBody.className = "plot-controls-body";

  const select = document.createElement("select");
  [
    { value: "real", label: "Real" },
    { value: "imag", label: "Imag" },
    { value: "both", label: "Real + Imag" },
    { value: "intensity", label: "Intensity" },
    { value: "intensityDb", label: "Intensity (dB)" },
    { value: "time", label: "Time" },
  ].forEach((option) => {
    const opt = document.createElement("option");
    opt.value = option.value;
    opt.textContent = option.label;
    select.appendChild(opt);
  });
  controlsBody.appendChild(select);

  const noiseSelect = document.createElement("select");
  [
    { value: "off", label: "Noise: Off" },
    { value: "total", label: "Noise: Total" },
    { value: "stack", label: "Noise: Stack" },
  ].forEach((option) => {
    const opt = document.createElement("option");
    opt.value = option.value;
    opt.textContent = option.label;
    noiseSelect.appendChild(opt);
  });
  noiseSelect.disabled = port.kind !== "rf" || !noiseEnabled;
  controlsBody.appendChild(noiseSelect);

  const toggles = document.createElement("div");
  toggles.className = "plot-toggles";

  const gridLabel = document.createElement("label");
  const gridInput = document.createElement("input");
  gridInput.type = "checkbox";
  gridInput.checked = false;
  gridLabel.appendChild(gridInput);
  gridLabel.appendChild(document.createTextNode("Grid"));

  const axesLabel = document.createElement("label");
  const axesInput = document.createElement("input");
  axesInput.type = "checkbox";
  axesInput.checked = true;
  axesLabel.appendChild(axesInput);
  axesLabel.appendChild(document.createTextNode("Axes"));

  toggles.appendChild(gridLabel);
  toggles.appendChild(axesLabel);
  controlsBody.appendChild(toggles);

  const scaleControls = document.createElement("div");
  scaleControls.className = "plot-scale-controls";

  const autoScaleLabel = document.createElement("label");
  autoScaleLabel.className = "plot-scale-auto";
  const autoScaleInput = document.createElement("input");
  autoScaleInput.type = "checkbox";
  autoScaleInput.checked = true;
  autoScaleLabel.appendChild(autoScaleInput);
  autoScaleLabel.appendChild(document.createTextNode("Auto Scale"));
  scaleControls.appendChild(autoScaleLabel);

  const rangeGrid = document.createElement("div");
  rangeGrid.className = "plot-range-grid";

  const xMinInput = document.createElement("input");
  xMinInput.type = "number";
  xMinInput.step = "0.1";
  xMinInput.placeholder = "X min";
  xMinInput.disabled = true;

  const xMaxInput = document.createElement("input");
  xMaxInput.type = "number";
  xMaxInput.step = "0.1";
  xMaxInput.placeholder = "X max";
  xMaxInput.disabled = true;

  const yMinInput = document.createElement("input");
  yMinInput.type = "number";
  yMinInput.step = "0.1";
  yMinInput.placeholder = "Y min";
  yMinInput.disabled = true;

  const yMaxInput = document.createElement("input");
  yMaxInput.type = "number";
  yMaxInput.step = "0.1";
  yMaxInput.placeholder = "Y max";
  yMaxInput.disabled = true;

  rangeGrid.appendChild(xMinInput);
  rangeGrid.appendChild(xMaxInput);
  rangeGrid.appendChild(yMinInput);
  rangeGrid.appendChild(yMaxInput);
  scaleControls.appendChild(rangeGrid);
  controlsBody.appendChild(scaleControls);
  controls.appendChild(controlsBody);

  plotBody.appendChild(canvasEl);
  plotBody.appendChild(controls);
  plotEl.appendChild(plotHeader);
  plotEl.appendChild(plotBody);

  plotsLayer.appendChild(plotEl);

  plotEl.addEventListener("pointerdown", () => {
    bringPlotToFront(plotEl);
  });

  const plot = {
    el: plotEl,
    canvas: canvasEl,
    ctx: canvasEl.getContext("2d"),
    mode: "real",
    kind: port.kind,
    showGrid: false,
    showAxes: true,
    noiseMode: "off",
    expanded: false,
    portId,
    noiseSelect,
    controls,
    controlsToggle,
    controlsBody,
    settingsCollapsed: false,
    axisRange: {
      auto: true,
      xMin: null,
      xMax: null,
      yMin: null,
      yMax: null,
    },
  };

  const closeButton = plotHeader.querySelector(".plot-close");
  const expandButton = plotHeader.querySelector(".plot-expand");
  if (closeButton) {
    closeButton.addEventListener("click", (event) => {
      event.stopPropagation();
      plot.el.remove();
      plots.delete(portId);
      updateOverlayState();
    });
  }
  if (expandButton) {
    expandButton.addEventListener("click", (event) => {
      event.stopPropagation();
      togglePlotExpanded(plot);
    });
  }

  select.addEventListener("change", () => {
    plot.mode = select.value;
    recomputeAndRedraw();
  });

  noiseSelect.addEventListener("change", () => {
    plot.noiseMode = noiseSelect.value;
    if (plot.noiseMode !== "off" && !["intensity", "intensityDb"].includes(plot.mode)) {
      plot.mode = "intensityDb";
      select.value = "intensityDb";
    }
    recomputeAndRedraw();
  });

  gridInput.addEventListener("change", () => {
    plot.showGrid = gridInput.checked;
    recomputeAndRedraw();
  });

  axesInput.addEventListener("change", () => {
    plot.showAxes = axesInput.checked;
    recomputeAndRedraw();
  });

  function setSettingsCollapsed(collapsed) {
    plot.settingsCollapsed = collapsed;
    plot.controls.classList.toggle("collapsed", collapsed);
    plot.controlsBody.hidden = collapsed;
    plot.controlsBody.style.display = collapsed ? "none" : "flex";
    plot.controlsToggle.setAttribute("aria-expanded", String(!collapsed));
    plot.controlsToggle.textContent = collapsed ? "Settings ▸" : "Settings ▾";
    resizePlotCanvas(plot);
    recomputeAndRedraw();
  }

  function updateScaleInputsEnabled() {
    const disabled = plot.axisRange.auto;
    xMinInput.disabled = disabled;
    xMaxInput.disabled = disabled;
    yMinInput.disabled = disabled;
    yMaxInput.disabled = disabled;
  }

  function applyManualRanges() {
    const xMin = Number(xMinInput.value);
    const xMax = Number(xMaxInput.value);
    const yMin = Number(yMinInput.value);
    const yMax = Number(yMaxInput.value);
    plot.axisRange.xMin = Number.isFinite(xMin) ? xMin : null;
    plot.axisRange.xMax = Number.isFinite(xMax) ? xMax : null;
    plot.axisRange.yMin = Number.isFinite(yMin) ? yMin : null;
    plot.axisRange.yMax = Number.isFinite(yMax) ? yMax : null;
    recomputeAndRedraw();
  }

  autoScaleInput.addEventListener("change", () => {
    plot.axisRange.auto = autoScaleInput.checked;
    updateScaleInputsEnabled();
    recomputeAndRedraw();
  });

  [xMinInput, xMaxInput, yMinInput, yMaxInput].forEach((input) => {
    input.addEventListener("change", applyManualRanges);
  });

  controlsToggle.addEventListener("click", () => {
    setSettingsCollapsed(!plot.settingsCollapsed);
  });

  setSettingsCollapsed(false);
  updateScaleInputsEnabled();


  plots.set(portId, plot);
  if (port.kind === "rf") {
    const node = nodes.find((n) => n.id === port.nodeId);
    if (node && ["photodetector", "balancedPd", "coherentRx"].includes(node.type)) {
      plot.noiseMode = "total";
      noiseSelect.value = "total";
      if (!["intensity", "intensityDb"].includes(plot.mode)) {
        plot.mode = "intensityDb";
        select.value = "intensityDb";
      }
    }
  }
  updateExpandButtonLabel(plot);
  positionPlot(portId);
  makePlotDraggable(plotEl, plotHeader);
  attachPlotResize(plotEl, plot);
  resizePlotCanvas(plot);
  recomputeAndRedraw();
}

function positionPlot(portId) {
  const plot = plots.get(portId);
  if (!plot) return;
  const portCenter = getPortCenterScreen(portId);
  if (!portCenter) return;

  const position = computePlotPosition(portCenter, plot.el);
  plot.el.style.left = `${position.left}px`;
  plot.el.style.top = `${position.top}px`;
}

function updatePlotsPosition() {
  plots.forEach((plot, portId) => {
    if (plot.el.dataset.dragged === "true") return;
    if (plot.expanded) return;
    positionPlot(portId);
  });
}

function computePlotPosition(portCenter, plotEl) {
  const containerWidth = canvasContainer.clientWidth;
  const containerHeight = canvasContainer.clientHeight;
  const plotWidth = plotEl.offsetWidth || 240;
  const plotHeight = plotEl.offsetHeight || 180;
  const margin = 12;

  const candidates = [
    { x: portCenter.x + 18, y: portCenter.y + 18 },
    { x: portCenter.x - plotWidth - 18, y: portCenter.y + 18 },
    { x: portCenter.x + 18, y: portCenter.y - plotHeight - 18 },
    { x: portCenter.x - plotWidth - 18, y: portCenter.y - plotHeight - 18 },
    { x: portCenter.x + 18, y: portCenter.y - plotHeight / 2 },
    { x: portCenter.x - plotWidth - 18, y: portCenter.y - plotHeight / 2 },
    { x: portCenter.x - plotWidth / 2, y: portCenter.y + 18 },
    { x: portCenter.x - plotWidth / 2, y: portCenter.y - plotHeight - 18 },
  ];

  const nodeRects = getNodeRectsScreen();
  for (const candidate of candidates) {
    const left = clamp(candidate.x, margin, containerWidth - plotWidth - margin);
    const top = clamp(candidate.y, margin, containerHeight - plotHeight - margin);
    const rect = {
      left,
      top,
      right: left + plotWidth,
      bottom: top + plotHeight,
    };
    if (!rectOverlapsAny(rect, nodeRects)) {
      return { left, top };
    }
  }

  const fallbackLeft = clamp(portCenter.x + 18, margin, containerWidth - plotWidth - margin);
  const fallbackTop = clamp(portCenter.y + 18, margin, containerHeight - plotHeight - margin);
  return { left: fallbackLeft, top: fallbackTop };
}

function getNodeRectsScreen() {
  const rects = [];
  const containerRect = canvasContainer.getBoundingClientRect();
  nodeElements.forEach((el) => {
    const rect = el.getBoundingClientRect();
    rects.push({
      left: rect.left - containerRect.left - 8,
      top: rect.top - containerRect.top - 8,
      right: rect.right - containerRect.left + 8,
      bottom: rect.bottom - containerRect.top + 8,
    });
  });
  return rects;
}

function rectOverlapsAny(rect, rects) {
  return rects.some((other) => {
    return (
      rect.left < other.right &&
      rect.right > other.left &&
      rect.top < other.bottom &&
      rect.bottom > other.top
    );
  });
}

function makePlotDraggable(plotEl, handle) {
  handle.addEventListener("pointerdown", (event) => {
    if (plotEl.classList.contains("expanded")) {
      return;
    }
    if (event.target.closest(".plot-actions")) {
      return;
    }
    bringPlotToFront(plotEl);
    const startX = event.clientX;
    const startY = event.clientY;
    const originLeft = parseFloat(plotEl.style.left) || 0;
    const originTop = parseFloat(plotEl.style.top) || 0;

    plotEl.setPointerCapture(event.pointerId);
    plotEl.dataset.dragged = "true";

    function onMove(moveEvent) {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      plotEl.style.left = `${originLeft + dx}px`;
      plotEl.style.top = `${originTop + dy}px`;
    }

    function onUp(upEvent) {
      plotEl.releasePointerCapture(upEvent.pointerId);
      plotEl.removeEventListener("pointermove", onMove);
      plotEl.removeEventListener("pointerup", onUp);
      plotEl.removeEventListener("pointercancel", onUp);
    }

    plotEl.addEventListener("pointermove", onMove);
    plotEl.addEventListener("pointerup", onUp);
    plotEl.addEventListener("pointercancel", onUp);
  });
}

function attachPlotResize(plotEl, plot) {
  const handle = document.createElement("div");
  handle.className = "plot-resize";
  plotEl.appendChild(handle);

  handle.addEventListener("pointerdown", (event) => {
    event.stopPropagation();
    const startX = event.clientX;
    const startY = event.clientY;
    const startWidth = plotEl.offsetWidth;
    const startHeight = plotEl.offsetHeight;
    const minWidth = 200;
    const minHeight = 160;
    const maxWidth = canvasContainer.clientWidth - 40;
    const maxHeight = canvasContainer.clientHeight - 40;

    plotEl.setPointerCapture(event.pointerId);

    function onMove(moveEvent) {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      const nextWidth = clamp(startWidth + dx, minWidth, maxWidth);
      const nextHeight = clamp(startHeight + dy, minHeight, maxHeight);
      plotEl.style.width = `${nextWidth}px`;
      plotEl.style.height = `${nextHeight}px`;
      resizePlotCanvas(plot);
      recomputeAndRedraw();
    }

    function onUp(upEvent) {
      plotEl.releasePointerCapture(upEvent.pointerId);
      plotEl.removeEventListener("pointermove", onMove);
      plotEl.removeEventListener("pointerup", onUp);
      plotEl.removeEventListener("pointercancel", onUp);
    }

    plotEl.addEventListener("pointermove", onMove);
    plotEl.addEventListener("pointerup", onUp);
    plotEl.addEventListener("pointercancel", onUp);
  });
}

function resizePlotCanvas(plot) {
  const rect = plot.canvas.getBoundingClientRect();
  plot.canvas.width = Math.max(10, Math.round(rect.width));
  plot.canvas.height = Math.max(10, Math.round(rect.height));
}
function getToneAmplitude(signal, freq, mode) {
  if (!Number.isFinite(freq)) return 0;
  const key = Number(freq.toFixed(6));
  const tone = signal.get(key);
  if (!tone) return 0;
  const magnitude = Math.hypot(tone.re, tone.im);
  if (mode === "intensity") {
    return magnitude * magnitude;
  }
  if (mode === "intensityDb") {
    return 10 * Math.log10(magnitude * magnitude + 1e-12);
  }
  if (mode === "imag") {
    return tone.im;
  }
  if (mode === "real") {
    return tone.re;
  }
  return magnitude;
}

function bringPlotToFront(plotEl) {
  const current = Number(plotEl.style.zIndex || plotEl.dataset.zIndex || 3);
  let maxZ = current;
  plots.forEach((plot) => {
    const z = Number(plot.el.style.zIndex || plot.el.dataset.zIndex || 3);
    if (z > maxZ) {
      maxZ = z;
    }
  });
  const next = maxZ + 1;
  plotEl.style.zIndex = next;
  plotEl.dataset.zIndex = String(next);
}

function updateOverlayState() {
  const anyExpanded = Array.from(plots.values()).some((plot) => plot.expanded);
  if (anyExpanded) {
    plotOverlay.classList.add("active");
  } else {
    plotOverlay.classList.remove("active");
  }
}

function togglePlotExpanded(plot) {
  if (plot.expanded) {
    collapsePlot(plot);
  } else {
    expandPlot(plot);
  }
}

function updateExpandButtonLabel(plot) {
  const button = plot.el.querySelector(".plot-expand");
  if (button) {
    button.textContent = plot.expanded ? "Collapse" : "Expand";
  }
}

function expandPlot(plot) {
  if (plot.expanded) return;
  plot.preExpand = {
    parent: plot.el.parentElement,
    nextSibling: plot.el.nextSibling,
    left: plot.el.style.left,
    top: plot.el.style.top,
    width: plot.el.style.width,
    height: plot.el.style.height,
    zIndex: plot.el.style.zIndex,
    dragged: plot.el.dataset.dragged,
  };
  plot.expanded = true;
  plot.el.classList.add("expanded");
  plot.el.dataset.dragged = "true";
  plotOverlay.appendChild(plot.el);
  plot.el.style.left = "0px";
  plot.el.style.top = "0px";
  const containerRect = canvasContainer.getBoundingClientRect();
  const targetWidth = Math.min(820, containerRect.width * 0.92);
  const targetHeight = Math.min(640, containerRect.height * 0.85);
  plot.el.style.width = `${targetWidth}px`;
  plot.el.style.height = `${targetHeight}px`;
  plot.el.style.zIndex = "6";
  updateOverlayState();
  updateExpandButtonLabel(plot);
  resizePlotCanvas(plot);
  recomputeAndRedraw();
}

function collapsePlot(plot) {
  if (!plot.expanded) return;
  const state = plot.preExpand || {};
  const parent = state.parent || plotsLayer;
  parent.insertBefore(plot.el, state.nextSibling || null);
  plot.el.classList.remove("expanded");
  plot.expanded = false;
  plot.el.style.left = state.left || plot.el.style.left;
  plot.el.style.top = state.top || plot.el.style.top;
  plot.el.style.width = state.width || "";
  plot.el.style.height = state.height || "";
  plot.el.style.zIndex = state.zIndex || plot.el.style.zIndex;
  if (state.dragged) {
    plot.el.dataset.dragged = state.dragged;
  } else {
    delete plot.el.dataset.dragged;
  }
  updateOverlayState();
  updateExpandButtonLabel(plot);
  resizePlotCanvas(plot);
  updatePlotsPosition();
  recomputeAndRedraw();
}

function recomputeAndRedraw() {
  const result = computeSignals();
  drawPlots(result.optical, result.rf);
  scheduleAutosave();
}

function computeSignals() {
  let optOut = new Map();
  let rfOut = new Map();

  const maxIterations = Math.max(6, nodes.length + 2);
  for (let iter = 0; iter < maxIterations; iter++) {
    const optIn = new Map();
    const rfIn = new Map();

    connections.forEach((conn) => {
      const fromPort = portIndex.get(conn.from);
      const toPort = portIndex.get(conn.to);
      if (!fromPort || !toPort) return;
      if (fromPort.kind === "optical") {
        const signal = optOut.get(conn.from);
        if (signal) {
          const existing = optIn.get(conn.to);
          optIn.set(conn.to, mergeSignals(existing, signal));
        }
      } else {
        const signal = rfOut.get(conn.from);
        if (signal) {
          const existing = rfIn.get(conn.to);
          rfIn.set(conn.to, mergeSignals(existing, signal));
        }
      }
    });

    const newOptOut = new Map();
    const newRfOut = new Map();

    nodes.forEach((node) => {
      switch (node.type) {
        case "opticalSource": {
          const outId = `${node.id}:optOut`;
          let amp = node.params.amplitude;
          if (node.params.scaleMode === "power") {
            amp = Math.sqrt(Math.max(0, Number(node.params.opticalPower) || 0));
          }
          const phase = degToRad(node.params.phase);
          const tone = createOpticalSourceTone(node, amp, phase);
          const signal = new Map([[node.params.frequency, tone]]);
          newOptOut.set(outId, signal);
          break;
        }
        case "opticalCombSource": {
          const outId = `${node.id}:optOut`;
          const centerFrequency = Number(node.params.centerFrequency) || 0;
          const spacing = Math.max(1e-9, Number(node.params.spacing) || 0);
          const linePairs = Math.max(0, Math.round(Number(node.params.linePairs) || 0));
          const amp = Math.max(0, Number(node.params.amplitude) || 0);
          const phase = degToRad(node.params.phase || 0);
          const signal = new Map();
          for (let n = -linePairs; n <= linePairs; n++) {
            const freq = centerFrequency + n * spacing;
            addTone(signal, freq, createOpticalSourceTone(node, amp, phase));
          }
          newOptOut.set(outId, signal);
          break;
        }
        case "directionalCoupler": {
          const inA = optIn.get(`${node.id}:inA`);
          const inB = optIn.get(`${node.id}:inB`);
          const kappa = clamp(node.params.coupling, 0, 1);
          const t = Math.sqrt(1 - kappa);
          const k = Math.sqrt(kappa);
          const j = complex(0, 1);
          const outA = mergeSignals(scaleSignal(inA, t), scaleSignal(inB, k, j));
          const outB = mergeSignals(scaleSignal(inA, k, j), scaleSignal(inB, t));
          newOptOut.set(`${node.id}:outA`, outA);
          newOptOut.set(`${node.id}:outB`, outB);
          break;
        }
        case "opticalFilter": {
          const optInSignal = optIn.get(`${node.id}:optIn`);
          const output = applyOpticalFilter(optInSignal, node.params);
          newOptOut.set(`${node.id}:optOut`, output);
          break;
        }
        case "opticalAttenuator": {
          const optInSignal = optIn.get(`${node.id}:optIn`);
          const output = applyOpticalAttenuator(optInSignal, node.params);
          newOptOut.set(`${node.id}:optOut`, output);
          break;
        }
        case "phaseShifter": {
          const optInSignal = optIn.get(`${node.id}:optIn`);
          const rfSignal = rfIn.get(`${node.id}:rfIn`);
          const output = phaseModulate(optInSignal, rfSignal, node.params);
          newOptOut.set(`${node.id}:optOut`, output);
          break;
        }
        case "mzm": {
          const optInSignal = optIn.get(`${node.id}:optIn`);
          const rfSignal = rfIn.get(`${node.id}:rfIn`);
          const output = mzmModulate(optInSignal, rfSignal, node.params);
          newOptOut.set(`${node.id}:optOut`, output);
          break;
        }
        case "balancedMzm": {
          const optInSignal = optIn.get(`${node.id}:optIn`);
          const rfSignal = rfIn.get(`${node.id}:rfIn`);
          const output = mzmModulate(optInSignal, rfSignal, node.params);
          newOptOut.set(`${node.id}:optOut`, output);
          break;
        }
        case "dpmzm": {
          const optInSignal = optIn.get(`${node.id}:optIn`);
          const rfSignal = rfIn.get(`${node.id}:rfIn`);
          if (!optInSignal || optInSignal.size === 0) {
            newOptOut.set(`${node.id}:optOut`, new Map());
            break;
          }

          const parentRatio = clamp(node.params.parentSplit ?? 0.5, 0, 1);
          const tParent = Math.sqrt(1 - parentRatio);
          const kParent = Math.sqrt(parentRatio);
          const j = complex(0, 1);
          const armA = scaleSignal(optInSignal, tParent);
          let armB = scaleSignal(optInSignal, kParent, j);
          const trimPhase = complexExp((node.params.parentPhase || 0) * Math.PI);
          armB = scaleSignal(armB, 1, trimPhase);

          const rfRatio = clamp(node.params.rfSplit ?? 0.5, 0, 1);
          const rfA = rfSignal ? scaleSignal(rfSignal, Math.sqrt(rfRatio)) : rfSignal;
          const rfPhaseBias = complexExp(degToRad(node.params.rfPhaseBias || 0));
          const rfB = rfSignal ? scaleSignal(rfSignal, Math.sqrt(1 - rfRatio), rfPhaseBias) : rfSignal;

          const armOutA = mzmModulate(armA, rfA, node.params);
          const armOutB = mzmModulate(armB, rfB, node.params);

          const tOut = Math.SQRT1_2;
          const kOut = Math.SQRT1_2;
          const out = mergeSignals(
            scaleSignal(armOutA, tOut),
            scaleSignal(armOutB, kOut, j)
          );

          newOptOut.set(`${node.id}:optOut`, out);
          break;
        }
        case "rfSource": {
          const outId = `${node.id}:rfOut`;
          const phase = degToRad(node.params.phase);
          let amplitude = node.params.amplitude;
          if (node.params.scaleMode === "power") {
            const power = Math.max(0, node.params.rfPower || 0);
            const impedance = Math.max(1e-6, node.params.impedance || 50);
            const vRms = Math.sqrt(power * impedance);
            amplitude = vRms * Math.sqrt(2);
          }
          const tone = complex(amplitude * Math.cos(phase), amplitude * Math.sin(phase));
          newRfOut.set(outId, new Map([[node.params.frequency, tone]]));
          break;
        }
        case "rfSplitter": {
          const input = rfIn.get(`${node.id}:rfIn`);
          if (input) {
            const phaseShift = complexExp(degToRad(node.params.phaseShift));
            const ratio = clamp(node.params.splitRatio ?? 0.5, 0, 1);
            const ampA = Math.sqrt(ratio);
            const ampB = Math.sqrt(1 - ratio);
            newRfOut.set(`${node.id}:rfOutA`, scaleSignal(input, ampA));
            newRfOut.set(`${node.id}:rfOutB`, scaleSignal(input, ampB, phaseShift));
          }
          break;
        }
        case "rfLowpassFilter": {
          const input = rfIn.get(`${node.id}:rfIn`);
          const output = applyRfLowpassFilter(input, node.params);
          newRfOut.set(`${node.id}:rfOut`, output);
          break;
        }
        case "photodetector": {
          const optInSignal = optIn.get(`${node.id}:optIn`);
          const gain = node.params.gain ?? 1;
          const responsivity = node.params.responsivity ?? 1;
          const out = toOneSidedRealSpectrum(photodetectSpectrum(optInSignal, gain * responsivity));
          newRfOut.set(`${node.id}:rfOut`, out);
          break;
        }
        case "balancedPd": {
          const inA = optIn.get(`${node.id}:optInA`);
          const inB = optIn.get(`${node.id}:optInB`);
          const gain = node.params.gain ?? 1;
          const responsivity = node.params.responsivity ?? 1;
          const out = toOneSidedRealSpectrum(differenceSpectra(
            photodetectSpectrum(inA, gain * responsivity),
            photodetectSpectrum(inB, gain * responsivity)
          ));
          newRfOut.set(`${node.id}:rfOut`, out);
          break;
        }
        case "coherentRx": {
          const sig = optIn.get(`${node.id}:optIn`);
          const lo = optIn.get(`${node.id}:loIn`);
          const gain = node.params.gain ?? 1;
          const responsivity = node.params.responsivity ?? 1;
          const { iOut, qOut } = coherentDetect(sig, lo, gain * responsivity);
          newRfOut.set(`${node.id}:rfOutI`, toOneSidedRealSpectrum(iOut));
          newRfOut.set(`${node.id}:rfOutQ`, toOneSidedRealSpectrum(qOut));
          break;
        }
        default:
          break;
      }
    });

    optOut = newOptOut;
    rfOut = newRfOut;
  }

  const finalOptIn = new Map();
  const finalRfIn = new Map();
  connections.forEach((conn) => {
    const fromPort = portIndex.get(conn.from);
    const toPort = portIndex.get(conn.to);
    if (!fromPort || !toPort) return;
    if (fromPort.kind === "optical") {
      const signal = optOut.get(conn.from);
      if (signal) {
        const existing = finalOptIn.get(conn.to);
        finalOptIn.set(conn.to, mergeSignals(existing, signal));
      }
    } else {
      const signal = rfOut.get(conn.from);
      if (signal) {
        const existing = finalRfIn.get(conn.to);
        finalRfIn.set(conn.to, mergeSignals(existing, signal));
      }
    }
  });

  const opticalPortSignals = new Map();
  const rfPortSignals = new Map();
  portIndex.forEach((port) => {
    if (port.kind === "optical") {
      if (port.direction === "in") {
        opticalPortSignals.set(port.id, finalOptIn.get(port.id) || new Map());
      } else {
        opticalPortSignals.set(port.id, optOut.get(port.id) || new Map());
      }
    } else {
      if (port.direction === "in") {
        rfPortSignals.set(port.id, finalRfIn.get(port.id) || new Map());
      } else {
        rfPortSignals.set(port.id, rfOut.get(port.id) || new Map());
      }
    }
  });

  return { optical: opticalPortSignals, rf: rfPortSignals };
}

function phaseModulate(signal, rfSignal, params) {
  if (!signal || signal.size === 0) return new Map();
  const primary = getPrimaryRfTone(rfSignal);
  const rf = primary || { frequency: 0, amplitude: 0, phase: 0 };
  const m = computeModulationIndex(rf, params);
  const bias = (params.bias || 0) * Math.PI;
  const orders = getModulationOrders(m, params);

  const output = new Map();
  signal.forEach((amp, freq) => {
    for (const n of orders) {
      const jn = besselJ(n, m);
      if (Math.abs(jn) < 1e-6) continue;
      const factor = complexMul(
        complexExp(bias),
        complexMul(iPow(n), complexExp(n * rf.phase))
      );
      const totalFactor = complexScale(factor, jn);
      const outFreq = freq + n * rf.frequency;
      const contrib = scaleTone(amp, totalFactor);
      addTone(output, outFreq, contrib);
    }
  });

  return params.truncationMode === "cull"
    ? cullSignalByIntensity(output, params.cullThresholdDb)
    : output;
}

function mzmModulate(signal, rfSignal, params) {
  if (!signal || signal.size === 0) return new Map();
  const primary = getPrimaryRfTone(rfSignal);
  const rf = primary || { frequency: 0, amplitude: 0, phase: 0 };
  const m = computeModulationIndex(rf, params);
  const bias = (params.bias || 0) * Math.PI;
  const orders = getModulationOrders(m / 2, params);

  const output = new Map();
  const halfBias = bias / 2;
  const expPos = complexExp(halfBias);
  const expNeg = complexExp(-halfBias);

  signal.forEach((amp, freq) => {
    for (const n of orders) {
      const jn = besselJ(n, m / 2);
      if (Math.abs(jn) < 1e-6) continue;
      const parity = n % 2 === 0 ? 1 : -1;
      const sum = complexAdd(expPos, complexScale(expNeg, parity));
      const factor = complexMul(
        complexMul(iPow(n), complexExp(n * rf.phase)),
        sum
      );
      const totalFactor = complexScale(factor, 0.5 * jn);
      const outFreq = freq + n * rf.frequency;
      const contrib = scaleTone(amp, totalFactor);
      addTone(output, outFreq, contrib);
    }
  });

  return params.truncationMode === "cull"
    ? cullSignalByIntensity(output, params.cullThresholdDb)
    : output;
}

function applyOpticalFilter(signal, params) {
  if (!signal || signal.size === 0) return new Map();
  const center = Number(params.centerFrequency) || 0;
  const bandwidth = Math.max(1e-6, Number(params.bandwidth) || 0);
  const halfBand = bandwidth / 2;
  const stopAttenDb = Math.max(0, Number(params.stopAttenDb) || 0);
  const stopAmp = Math.pow(10, -stopAttenDb / 20);
  const phaseShift = degToRad(Number(params.phaseShift) || 0);
  const groupDelay = Number(params.groupDelay) || 0;

  const result = new Map();
  signal.forEach((tone, freq) => {
    const df = freq - center;
    const inBand = Math.abs(df) <= halfBand;
    const ampScale = inBand ? 1 : stopAmp;
    const phase = phaseShift + 2 * Math.PI * df * groupDelay;
    const factor = complexScale(complexExp(phase), ampScale);
    result.set(freq, scaleTone(tone, factor));
  });
  return result;
}

function applyOpticalAttenuator(signal, params) {
  if (!signal || signal.size === 0) return new Map();
  const attenuationDb = Math.max(0, Number(params.attenuationDb) || 0);
  const ampScale = Math.pow(10, -attenuationDb / 20);
  return scaleSignal(signal, ampScale);
}

function applyRfLowpassFilter(signal, params) {
  if (!signal || signal.size === 0) return new Map();
  const cutoff = Math.max(0, Number(params.cutoffFrequency) || 0);
  const stopAttenDb = Math.max(0, Number(params.stopAttenDb) || 0);
  const stopAmp = Math.pow(10, -stopAttenDb / 20);
  const groupDelay = Number(params.groupDelay) || 0;

  const result = new Map();
  signal.forEach((tone, freq) => {
    const inBand = Math.abs(freq) <= cutoff + TONE_EPS;
    const ampScale = inBand ? 1 : stopAmp;
    const phaseShift = -2 * Math.PI * freq * groupDelay;
    const factor = complexScale(complexExp(phaseShift), ampScale);
    result.set(freq, scaleTone(tone, factor));
  });
  return result;
}

function computeModulationIndex(rf, params) {
  if (params.scaleMode === "electrical") {
    const vpi = Math.max(1e-6, params.vpi || 1);
    // RF tones are propagated as voltage phasors (peak amplitude), so in
    // electrical mode we map directly to modulation index via Vpi.
    const vPeak = Math.max(0, rf.amplitude || 0);
    return (Math.PI * vPeak) / vpi;
  }
  return rf.amplitude || 0;
}

function mergeSignals(base, addition) {
  const result = new Map();
  if (base) {
    base.forEach((value, key) => {
      result.set(key, cloneTone(value));
    });
  }
  if (addition) {
    addition.forEach((value, key) => {
      addTone(result, key, value);
    });
  }
  return result;
}

function scaleSignal(signal, scale, scaleComplex) {
  if (!signal) return new Map();
  const result = new Map();
  const base = complex(scale, 0);
  const factor = scaleComplex ? complexMul(base, scaleComplex) : base;
  signal.forEach((value, key) => {
    result.set(key, scaleTone(value, factor));
  });
  return result;
}

function getPrimaryRfTone(rfMap) {
  if (!rfMap || rfMap.size === 0) return null;
  let best = null;
  let bestMag = -Infinity;
  rfMap.forEach((tone, freq) => {
    const mag = Math.hypot(tone.re, tone.im);
    if (mag > bestMag) {
      bestMag = mag;
      best = { frequency: Number(freq), amplitude: mag, phase: Math.atan2(tone.im, tone.re) };
    }
  });
  return best;
}

function getModulationOrders(modulationIndex, params) {
  const truncationMode = params.truncationMode || "order";
  const harmonicOrder = Math.max(1, Math.round(params.harmonicOrder || DEFAULT_HARMONIC_ORDER));
  const absIndex = Math.abs(Number(modulationIndex) || 0);
  const dynamicOrder = Math.max(harmonicOrder, Math.min(40, Math.ceil(absIndex + 8)));

  if (truncationMode !== "cull") {
    const orders = [];
    for (let n = -harmonicOrder; n <= harmonicOrder; n++) {
      orders.push(n);
    }
    return orders;
  }

  const cullThresholdDb = Math.max(-220, Math.min(-1, Number(params.cullThresholdDb ?? DEFAULT_CULL_THRESHOLD_DB)));
  const thresholdRatio = Math.pow(10, cullThresholdDb / 20);
  const magnitudes = [];
  let maxMag = 0;
  for (let n = -dynamicOrder; n <= dynamicOrder; n++) {
    const mag = Math.abs(besselJ(n, modulationIndex));
    maxMag = Math.max(maxMag, mag);
    magnitudes.push({ n, mag });
  }

  if (maxMag < TONE_EPS) {
    return [0];
  }

  const minMag = maxMag * thresholdRatio;
  const kept = magnitudes
    .filter((entry) => entry.mag >= minMag && Number.isFinite(entry.mag))
    .map((entry) => entry.n)
    .sort((a, b) => a - b);

  if (kept.length === 0) {
    return [0];
  }
  return kept;
}

function cullSignalByIntensity(signal, thresholdDb = DEFAULT_CULL_THRESHOLD_DB) {
  if (!signal || signal.size === 0) return new Map();
  const clampedThreshold = Math.max(-220, Math.min(-1, Number(thresholdDb ?? DEFAULT_CULL_THRESHOLD_DB)));
  let maxIntensity = 0;
  signal.forEach((tone) => {
    const intensity = tone.re * tone.re + tone.im * tone.im;
    if (Number.isFinite(intensity)) {
      maxIntensity = Math.max(maxIntensity, intensity);
    }
  });
  if (maxIntensity <= 0) {
    return new Map(signal);
  }
  const minIntensity = maxIntensity * Math.pow(10, clampedThreshold / 10);
  const result = new Map();
  signal.forEach((tone, freq) => {
    const intensity = tone.re * tone.re + tone.im * tone.im;
    if (intensity >= minIntensity) {
      result.set(freq, cloneTone(tone));
    }
  });
  return result;
}

function photodetectSpectrum(optSignal, gain = 1) {
  if (!optSignal || optSignal.size === 0) return new Map();
  const tones = Array.from(optSignal.entries());
  const output = new Map();

  for (let i = 0; i < tones.length; i++) {
    const [f1, a1] = tones[i];
    for (let j = 0; j < tones.length; j++) {
      const [f2, a2] = tones[j];
      const diff = f1 - f2;
      const prod = complexMul(a1, complexConj(a2));
      addTone(output, diff, complexScale(prod, gain));
    }
  }

  return output;
}

function toOneSidedRealSpectrum(signal) {
  if (!signal || signal.size === 0) return new Map();
  const folded = new Map();
  signal.forEach((tone, freq) => {
    const numericFreq = Number(freq);
    if (!Number.isFinite(numericFreq)) {
      return;
    }
    if (Math.abs(numericFreq) < TONE_EPS) {
      addTone(folded, 0, tone);
      return;
    }
    if (numericFreq > 0) {
      addTone(folded, numericFreq, tone);
      return;
    }
    addTone(folded, -numericFreq, complexConj(tone));
  });
  return folded;
}

function differenceSpectra(a, b) {
  const result = new Map();
  if (a) {
    a.forEach((tone, freq) => {
      result.set(freq, { re: tone.re, im: tone.im });
    });
  }
  if (b) {
    b.forEach((tone, freq) => {
      addTone(result, freq, complexScale(tone, -1));
    });
  }
  return result;
}

function coherentDetect(sig, lo, gain = 1) {
  const invSqrt2 = 1 / Math.sqrt(2);
  const eSig = scaleSignal(sig, invSqrt2);
  const eLo = scaleSignal(lo, invSqrt2);

  const e1 = mergeSignals(eSig, eLo);
  const e2 = mergeSignals(eSig, scaleSignal(eLo, -1));
  const e3 = mergeSignals(eSig, scaleSignal(eLo, 1, complex(0, 1)));
  const e4 = mergeSignals(eSig, scaleSignal(eLo, 1, complex(0, -1)));

  const iOut = differenceSpectra(
    photodetectSpectrum(e1, gain),
    photodetectSpectrum(e2, gain)
  );
  const qOut = differenceSpectra(
    photodetectSpectrum(e3, gain),
    photodetectSpectrum(e4, gain)
  );

  return { iOut, qOut };
}

function computeNoiseForPort(portId, opticalSignals) {
  const port = portIndex.get(portId);
  if (!port) return null;
  const node = nodes.find((n) => n.id === port.nodeId);
  if (!node) return null;

  if (node.type === "photodetector" && port.name === "rfOut") {
    const optSignal = opticalSignals.get(`${node.id}:optIn`) || new Map();
    return computePdNoise(optSignal, node.params, 1);
  }
  if (node.type === "balancedPd" && port.name === "rfOut") {
    const inA = opticalSignals.get(`${node.id}:optInA`) || new Map();
    const inB = opticalSignals.get(`${node.id}:optInB`) || new Map();
    return computeBalancedNoise(inA, inB, node.params, 2);
  }
  if (node.type === "coherentRx") {
    const sig = opticalSignals.get(`${node.id}:optIn`) || new Map();
    const lo = opticalSignals.get(`${node.id}:loIn`) || new Map();
    const { iNoise, qNoise } = computeCoherentNoise(sig, lo, node.params);
    if (port.name === "rfOutI") return iNoise;
    if (port.name === "rfOutQ") return qNoise;
  }
  return null;
}

function computePdNoise(optSignal, params, pdCount = 1) {
  const powerBySource = computePowerBySource(optSignal);
  const totalPower = computeTotalPower(powerBySource);
  const responsivity = Math.max(0, Number(params.responsivity) || 0);
  const gain = Number(params.gain) || 1;
  const darkCurrent = Math.max(0, Number(params.darkCurrent) || 0);
  const load = Math.max(1e-6, Number(params.loadResistance) || 50);
  const temperature = Math.max(1, Number(params.temperature) || 300);

  let rinVariance = 0;
  powerBySource.forEach((entry) => {
    const rin = Number.isFinite(entry.rinLin) ? entry.rinLin : Math.pow(10, DEFAULT_RIN_DB / 10);
    rinVariance += rin * entry.power * entry.power;
  });

  const scale = gain * responsivity;
  const rinOut = scale * scale * rinVariance;
  const shotOut = gain * gain * (2 * ELEMENTARY_CHARGE * responsivity * totalPower);
  const darkOut = gain * gain * (2 * ELEMENTARY_CHARGE * darkCurrent * pdCount);
  const thermalOut = gain * gain * (4 * BOLTZMANN * temperature / load) * pdCount;

  const totalVariance = rinOut + shotOut + darkOut + thermalOut;
  return {
    totalVariance,
    contributions: {
      rin: rinOut,
      shot: shotOut,
      dark: darkOut,
      thermal: thermalOut,
    },
  };
}

function computeBalancedNoise(optSignalA, optSignalB, params, pdCount = 2) {
  const powerA = computePowerBySource(optSignalA);
  const powerB = computePowerBySource(optSignalB);
  const responsivity = Math.max(0, Number(params.responsivity) || 0);
  const gain = Number(params.gain) || 1;
  const darkCurrent = Math.max(0, Number(params.darkCurrent) || 0);
  const load = Math.max(1e-6, Number(params.loadResistance) || 50);
  const temperature = Math.max(1, Number(params.temperature) || 300);

  const totalPowerA = computeTotalPower(powerA);
  const totalPowerB = computeTotalPower(powerB);

  const sources = new Set([...powerA.keys(), ...powerB.keys()]);
  let rinVariance = 0;
  sources.forEach((id) => {
    const entryA = powerA.get(id);
    const entryB = powerB.get(id);
    const powerDiff = (entryA ? entryA.power : 0) - (entryB ? entryB.power : 0);
    const rin = Number.isFinite(entryA && entryA.rinLin)
      ? entryA.rinLin
      : Number.isFinite(entryB && entryB.rinLin)
      ? entryB.rinLin
      : Math.pow(10, DEFAULT_RIN_DB / 10);
    rinVariance += rin * powerDiff * powerDiff;
  });

  const scale = gain * responsivity;
  const rinOut = scale * scale * rinVariance;
  const shotOut = gain * gain * (2 * ELEMENTARY_CHARGE * responsivity * (totalPowerA + totalPowerB));
  const darkOut = gain * gain * (2 * ELEMENTARY_CHARGE * darkCurrent * pdCount);
  const thermalOut = gain * gain * (4 * BOLTZMANN * temperature / load) * pdCount;
  const totalVariance = rinOut + shotOut + darkOut + thermalOut;
  return {
    totalVariance,
    contributions: {
      rin: rinOut,
      shot: shotOut,
      dark: darkOut,
      thermal: thermalOut,
    },
  };
}

function computeCoherentNoise(sig, lo, params) {
  const invSqrt2 = 1 / Math.sqrt(2);
  const eSig = scaleSignal(sig, invSqrt2);
  const eLo = scaleSignal(lo, invSqrt2);

  const e1 = mergeSignals(eSig, eLo);
  const e2 = mergeSignals(eSig, scaleSignal(eLo, -1));
  const e3 = mergeSignals(eSig, scaleSignal(eLo, 1, complex(0, 1)));
  const e4 = mergeSignals(eSig, scaleSignal(eLo, 1, complex(0, -1)));

  const iNoise = computeBalancedNoise(e1, e2, params, 2);
  const qNoise = computeBalancedNoise(e3, e4, params, 2);
  return { iNoise, qNoise };
}

function computePowerBySource(signal) {
  const powerMap = new Map();
  if (!signal) return powerMap;
  signal.forEach((tone) => {
    const sources = tone.meta && tone.meta.sources
      ? tone.meta.sources
      : new Map([[
        "source",
        { re: tone.re, im: tone.im, rinLin: Math.pow(10, DEFAULT_RIN_DB / 10), linewidth: DEFAULT_LINEWIDTH },
      ]]);
    sources.forEach((source, id) => {
      const power = source.re * source.re + source.im * source.im;
      const entry = powerMap.get(id) || { power: 0, rinLin: source.rinLin, linewidth: source.linewidth };
      entry.power += power;
      if (!Number.isFinite(entry.rinLin)) entry.rinLin = source.rinLin;
      powerMap.set(id, entry);
    });
  });
  return powerMap;
}

function computeTotalPower(powerMap) {
  let total = 0;
  powerMap.forEach((entry) => {
    total += entry.power;
  });
  return total;
}

function addTone(map, freq, tone) {
  if (!tone) return;
  const key = Number(freq.toFixed(6));
  const existing = map.get(key);
  if (existing) {
    existing.re += tone.re;
    existing.im += tone.im;
    const mergedSources = mergeToneSources(existing.meta && existing.meta.sources, tone.meta && tone.meta.sources);
    if (mergedSources) {
      existing.meta = { sources: mergedSources };
    }
  } else {
    map.set(key, cloneTone(tone));
  }
}

function drawPlots(opticalSignals, rfSignals) {
  plots.forEach((plot, portId) => {
    const signals = plot.kind === "rf" ? rfSignals : opticalSignals;
    const signal = signals.get(portId) || new Map();
  const noise =
      noiseEnabled && plot.kind === "rf" && plot.noiseMode !== "off"
        ? computeNoiseForPort(portId, opticalSignals)
        : null;
    drawSpectrum(
      plot.ctx,
      signal,
      plot.mode,
      plot.canvas.width,
      plot.canvas.height,
      {
        showGrid: plot.showGrid,
        showAxes: plot.showAxes,
        kind: plot.kind,
        noise,
        noiseMode: plot.noiseMode,
        axisRange: plot.axisRange,
      }
    );
  });
}

function drawSpectrum(ctx, signal, mode, width, height, options = {}) {
  if (mode === "time") {
    drawTimeSeries(ctx, signal, width, height, options);
    return;
  }
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#0c0c0c";
  ctx.fillRect(0, 0, width, height);

  const entries = Array.from(signal.entries()).sort((a, b) => a[0] - b[0]);
  if (entries.length === 0) {
    ctx.fillStyle = "#777";
    ctx.font = "11px Avenir Next";
    ctx.fillText("No signal", 10, height / 2);
    return;
  }

  const axisRange = options.axisRange || { auto: true };
  const useManualRange = axisRange.auto === false;

  const freqs = entries.map((entry) => entry[0]);
  let autoMinF = Math.min(...freqs);
  let autoMaxF = Math.max(...freqs);
  if (!(autoMaxF > autoMinF + TONE_EPS)) {
    const pad = Math.max(0.5, Math.abs(autoMaxF) * 0.2 + 0.5);
    autoMinF -= pad;
    autoMaxF += pad;
  }

  let minF = useManualRange && Number.isFinite(axisRange.xMin) ? axisRange.xMin : autoMinF;
  let maxF = useManualRange && Number.isFinite(axisRange.xMax) ? axisRange.xMax : autoMaxF;
  if (!(maxF > minF + TONE_EPS)) {
    maxF = minF + 1;
  }

  const entriesInView = entries.filter(([freq]) => freq >= minF - TONE_EPS && freq <= maxF + TONE_EPS);
  const values = entriesInView.map((entry) => {
    const amp = entry[1];
    switch (mode) {
      case "imag":
        return [amp.im];
      case "both":
        return [amp.re, amp.im];
      case "intensity":
        return [amp.re * amp.re + amp.im * amp.im];
      case "intensityDb": {
        const intensity = amp.re * amp.re + amp.im * amp.im + 1e-12;
        return [10 * Math.log10(intensity)];
      }
      case "real":
      default:
        return [amp.re];
    }
  });

  const allValues = values.flat();
  const maxAbs = Math.max(...allValues.map((v) => Math.abs(v)), 1e-6);
  let autoYMin;
  let autoYMax;
  if (mode === "intensityDb") {
    autoYMax = Math.max(...allValues, -20);
    autoYMin = Math.min(...allValues, autoYMax - 60);
    if (!(autoYMax > autoYMin + TONE_EPS)) {
      autoYMax = autoYMin + 1;
    }
  } else if (mode === "intensity") {
    autoYMin = 0;
    autoYMax = Math.max(...allValues, 1e-6);
  } else {
    autoYMin = -maxAbs;
    autoYMax = maxAbs;
  }

  let noiseValues = null;
  if (options.noise) {
    noiseValues = computeNoiseValues(options.noise, mode);
    if (noiseValues && noiseValues.total !== null) {
      if (mode === "intensityDb") {
        autoYMax = Math.max(autoYMax, noiseValues.total);
        autoYMin = Math.min(autoYMin, noiseValues.total);
      } else if (mode === "intensity") {
        autoYMax = Math.max(autoYMax, noiseValues.total);
      } else {
        const absNoise = Math.abs(noiseValues.total);
        autoYMin = Math.min(autoYMin, -absNoise);
        autoYMax = Math.max(autoYMax, absNoise);
      }
    }
  }

  let yMin = useManualRange && Number.isFinite(axisRange.yMin) ? axisRange.yMin : autoYMin;
  let yMax = useManualRange && Number.isFinite(axisRange.yMax) ? axisRange.yMax : autoYMax;
  if (!(yMax > yMin + TONE_EPS)) {
    yMax = yMin + 1;
  }

  const plotLeft = options.showAxes ? 32 : 12;
  const plotRight = width - 12;
  const plotTop = 12;
  const plotBottom = height - 20;
  const xSpan = maxF - minF || 1;
  const ySpan = yMax - yMin || 1;
  const toX = (freq) => plotLeft + ((freq - minF) / xSpan) * (plotRight - plotLeft);
  const toY = (value) => plotBottom - ((value - yMin) / ySpan) * (plotBottom - plotTop);
  const baselineValue =
    mode === "intensity" || mode === "intensityDb"
      ? clamp(0, yMin, yMax)
      : clamp(0, yMin, yMax);
  const baselineY = toY(baselineValue);

  if (options.showGrid) {
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1;
    const vLines = 5;
    const hLines = 4;
    for (let i = 0; i <= vLines; i++) {
      const x = plotLeft + (i / vLines) * (plotRight - plotLeft);
      ctx.beginPath();
      ctx.moveTo(x, plotTop);
      ctx.lineTo(x, plotBottom);
      ctx.stroke();
    }
    for (let i = 0; i <= hLines; i++) {
      const y = plotTop + (i / hLines) * (plotBottom - plotTop);
      ctx.beginPath();
      ctx.moveTo(plotLeft, y);
      ctx.lineTo(plotRight, y);
      ctx.stroke();
    }
  }

  if (options.showAxes) {
    ctx.strokeStyle = "#333";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(plotLeft, plotTop);
    ctx.lineTo(plotLeft, plotBottom);
    ctx.stroke();

    const xAxisValue =
      mode === "intensity" || mode === "intensityDb"
        ? clamp(0, yMin, yMax)
        : clamp(0, yMin, yMax);
    const yAxisValue = clamp(0, minF, maxF);

    ctx.beginPath();
    ctx.moveTo(plotLeft, toY(xAxisValue));
    ctx.lineTo(plotRight, toY(xAxisValue));
    ctx.stroke();

    if (minF <= 0 && maxF >= 0) {
      const xZero = toX(yAxisValue);
      ctx.beginPath();
      ctx.moveTo(xZero, plotTop);
      ctx.lineTo(xZero, plotBottom);
      ctx.stroke();
    }

    const ticks = 4;
    ctx.fillStyle = "#888";
    ctx.font = "9px Avenir Next";
    for (let i = 0; i <= ticks; i++) {
      const y = plotTop + (i / ticks) * (plotBottom - plotTop);
      const value = yMax - (i / ticks) * (yMax - yMin);
      ctx.strokeStyle = "#444";
      ctx.beginPath();
      ctx.moveTo(plotLeft - 4, y);
      ctx.lineTo(plotLeft, y);
      ctx.stroke();
      ctx.fillText(formatAxisValue(value), 2, y + 3);
    }

    const label = getYAxisLabel(mode);
    if (label) {
      ctx.save();
      ctx.fillStyle = "#999";
      ctx.font = "10px Avenir Next";
      ctx.translate(10, (plotTop + plotBottom) / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }
  }

  if (noiseValues) {
    drawNoiseOverlay(
      ctx,
      noiseValues,
      mode,
      plotLeft,
      plotRight,
      plotTop,
      plotBottom,
      yMin,
      yMax,
      options.noiseMode
    );
  }

  if (entriesInView.length === 0) {
    ctx.fillStyle = "#777";
    ctx.font = "11px Avenir Next";
    ctx.fillText("No signal in range", plotLeft + 8, plotTop + 16);
    return;
  }

  const showFreqLabels = entriesInView.length <= 24;
  entriesInView.forEach((entry, idx) => {
    const freq = entry[0];
    const x = toX(freq);
    const comps = values[idx];

    if (mode === "both") {
      const [real, imag] = comps;
      if (options.kind === "optical") {
        drawLinewidthBand(ctx, entry[1], x, plotTop, plotBottom, minF, maxF, plotRight - plotLeft);
      }
      drawStem(ctx, x, baselineY, toY(real), "#4fd1c5", plotTop, plotBottom);
      drawStem(ctx, x + 3, baselineY, toY(imag), "#f6ad55", plotTop, plotBottom);
    } else {
      const value = comps[0];
      const color =
        mode === "imag"
          ? "#f6ad55"
          : mode === "intensity"
          ? "#90cdf4"
          : mode === "intensityDb"
          ? "#b794f4"
          : "#4fd1c5";
      if (options.kind === "optical") {
        drawLinewidthBand(ctx, entry[1], x, plotTop, plotBottom, minF, maxF, plotRight - plotLeft);
      }
      drawStem(ctx, x, baselineY, toY(value), color, plotTop, plotBottom);
    }

    if (showFreqLabels) {
      ctx.fillStyle = "#666";
      ctx.font = "9px Avenir Next";
      ctx.fillText(freq.toFixed(1), x - 6, height - 6);
    }
  });
}

function formatAxisValue(value) {
  const abs = Math.abs(value);
  if (abs >= 100) return value.toFixed(0);
  if (abs >= 10) return value.toFixed(1);
  if (abs >= 1) return value.toFixed(2);
  if (abs >= 0.1) return value.toFixed(2);
  return value.toExponential(1);
}

function getYAxisLabel(mode) {
  switch (mode) {
    case "intensity":
      return "Intensity (arb)";
    case "intensityDb":
      return "Intensity (dB)";
    case "time":
      return "Amplitude (arb)";
    case "imag":
      return "Imag (arb)";
    case "both":
      return "Real / Imag (arb)";
    case "real":
    default:
      return "Real (arb)";
  }
}

function drawStem(ctx, x, baselineY, valueY, color, plotTop, plotBottom) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  const y = clamp(valueY, plotTop, plotBottom);
  const baseY = clamp(baselineY, plotTop, plotBottom);
  ctx.beginPath();
  ctx.moveTo(x, baseY);
  ctx.lineTo(x, y);
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, Math.PI * 2);
  ctx.fill();
}

function createOpticalSourceTone(node, amplitude, phase) {
  const re = amplitude * Math.cos(phase);
  const im = amplitude * Math.sin(phase);
  const rinDb = Number.isFinite(node.params.rinDb) ? node.params.rinDb : DEFAULT_RIN_DB;
  const rinLin = Math.pow(10, rinDb / 10);
  const linewidth = Number.isFinite(node.params.linewidth) ? node.params.linewidth : DEFAULT_LINEWIDTH;
  const sources = new Map();
  sources.set(node.id, { re, im, rinLin, linewidth });
  return { re, im, meta: { sources } };
}

function cloneTone(tone) {
  if (!tone) return { re: 0, im: 0 };
  const clone = { re: tone.re, im: tone.im };
  if (tone.meta && tone.meta.sources) {
    const sources = new Map();
    tone.meta.sources.forEach((source, id) => {
      sources.set(id, {
        re: source.re,
        im: source.im,
        rinLin: source.rinLin,
        linewidth: source.linewidth,
      });
    });
    clone.meta = { sources };
  }
  return clone;
}

function mergeToneSources(aSources, bSources) {
  if (!aSources && !bSources) return null;
  const result = new Map();
  if (aSources) {
    aSources.forEach((source, id) => {
      result.set(id, {
        re: source.re,
        im: source.im,
        rinLin: source.rinLin,
        linewidth: source.linewidth,
      });
    });
  }
  if (bSources) {
    bSources.forEach((source, id) => {
      const existing = result.get(id);
      if (existing) {
        existing.re += source.re;
        existing.im += source.im;
      } else {
        result.set(id, {
          re: source.re,
          im: source.im,
          rinLin: source.rinLin,
          linewidth: source.linewidth,
        });
      }
    });
  }
  return result;
}

function scaleTone(tone, factor) {
  if (!tone) return { re: 0, im: 0 };
  const scaled = complexMul(tone, factor);
  const result = { re: scaled.re, im: scaled.im };
  if (tone.meta && tone.meta.sources) {
    const sources = new Map();
    tone.meta.sources.forEach((source, id) => {
      const scaledSource = complexMul(source, factor);
      sources.set(id, {
        re: scaledSource.re,
        im: scaledSource.im,
        rinLin: source.rinLin,
        linewidth: source.linewidth,
      });
    });
    result.meta = { sources };
  }
  return result;
}

function drawTimeSeries(ctx, signal, width, height, options = {}) {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#0c0c0c";
  ctx.fillRect(0, 0, width, height);

  const entries = Array.from(signal.entries()).sort((a, b) => a[0] - b[0]);
  if (entries.length === 0) {
    ctx.fillStyle = "#777";
    ctx.font = "11px Avenir Next";
    ctx.fillText("No signal", 10, height / 2);
    return;
  }

  const axisRange = options.axisRange || { auto: true };
  const useManualRange = axisRange.auto === false;

  const freqs = entries.map((entry) => Math.abs(entry[0]));
  const maxFreq = Math.max(...freqs, 1);
  const period = maxFreq > 0 ? 1 / maxFreq : 1;
  let tMin = useManualRange && Number.isFinite(axisRange.xMin) ? axisRange.xMin : 0;
  let tMax = useManualRange && Number.isFinite(axisRange.xMax) ? axisRange.xMax : period;
  if (!(tMax > tMin + TONE_EPS)) {
    tMax = tMin + Math.max(period, 1);
  }

  const samples = Math.max(120, Math.round(width));
  const values = [];

  for (let i = 0; i < samples; i++) {
    const t = tMin + (i / (samples - 1)) * (tMax - tMin);
    let sum = 0;
    entries.forEach(([freq, amp]) => {
      const angle = 2 * Math.PI * freq * t;
      sum += amp.re * Math.cos(angle) - amp.im * Math.sin(angle);
    });
    values.push(sum);
  }

  const maxVal = Math.max(...values.map((v) => Math.abs(v)), 1e-6);
  const autoYMin = -maxVal;
  const autoYMax = maxVal;
  let yMin = useManualRange && Number.isFinite(axisRange.yMin) ? axisRange.yMin : autoYMin;
  let yMax = useManualRange && Number.isFinite(axisRange.yMax) ? axisRange.yMax : autoYMax;
  if (!(yMax > yMin + TONE_EPS)) {
    yMax = yMin + 1;
  }

  const plotLeft = options.showAxes ? 32 : 12;
  const plotRight = width - 12;
  const plotTop = 12;
  const plotBottom = height - 20;
  const toY = (value) => plotBottom - ((value - yMin) / (yMax - yMin || 1)) * (plotBottom - plotTop);
  const zeroY = toY(clamp(0, yMin, yMax));

  if (options.showGrid) {
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1;
    const vLines = 5;
    const hLines = 4;
    for (let i = 0; i <= vLines; i++) {
      const x = plotLeft + (i / vLines) * (plotRight - plotLeft);
      ctx.beginPath();
      ctx.moveTo(x, plotTop);
      ctx.lineTo(x, plotBottom);
      ctx.stroke();
    }
    for (let i = 0; i <= hLines; i++) {
      const y = plotTop + (i / hLines) * (plotBottom - plotTop);
      ctx.beginPath();
      ctx.moveTo(plotLeft, y);
      ctx.lineTo(plotRight, y);
      ctx.stroke();
    }
  }

  if (options.showAxes) {
    ctx.strokeStyle = "#333";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(plotLeft, zeroY);
    ctx.lineTo(plotRight, zeroY);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(plotLeft, plotTop);
    ctx.lineTo(plotLeft, plotBottom);
    ctx.stroke();

    const ticks = 4;
    ctx.fillStyle = "#888";
    ctx.font = "9px Avenir Next";
    for (let i = 0; i <= ticks; i++) {
      const y = plotTop + (i / ticks) * (plotBottom - plotTop);
      const value = yMax - (i / ticks) * (yMax - yMin);
      ctx.strokeStyle = "#444";
      ctx.beginPath();
      ctx.moveTo(plotLeft - 4, y);
      ctx.lineTo(plotLeft, y);
      ctx.stroke();
      ctx.fillText(formatAxisValue(value), 2, y + 3);
    }

    ctx.save();
    ctx.fillStyle = "#999";
    ctx.font = "10px Avenir Next";
    ctx.translate(10, (plotTop + plotBottom) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText("Amplitude (arb)", 0, 0);
    ctx.restore();
  }

  ctx.strokeStyle = "#4fd1c5";
  ctx.lineWidth = 2;
  ctx.beginPath();
  values.forEach((value, idx) => {
    const x = plotLeft + (idx / (samples - 1)) * (plotRight - plotLeft);
    const y = toY(value);
    if (idx === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  });
  ctx.stroke();
}

function noiseVarianceToModeValue(variance, mode) {
  const amp = Math.sqrt(Math.max(variance || 0, 0));
  if (mode === "intensity") return amp * amp;
  if (mode === "intensityDb") return 10 * Math.log10(amp * amp + 1e-12);
  return amp;
}

function computeNoiseValues(noise, mode) {
  if (!noise) return null;
  const contributions = {};
  Object.keys(noise.contributions).forEach((key) => {
    contributions[key] = noiseVarianceToModeValue(noise.contributions[key], mode);
  });
  return {
    total: noiseVarianceToModeValue(noise.totalVariance, mode),
    contributions,
    variances: { ...noise.contributions },
    totalVariance: noise.totalVariance,
  };
}

function drawNoiseOverlay(ctx, noiseValues, mode, plotLeft, plotRight, plotTop, plotBottom, yMin, yMax, noiseMode) {
  const toY = (value) =>
    plotBottom - ((value - yMin) / (yMax - yMin || 1)) * (plotBottom - plotTop);
  const clippedY = (value) => clamp(toY(value), plotTop, plotBottom);

  const colors = {
    rin: "rgba(79, 209, 197, 0.5)",
    shot: "rgba(246, 173, 85, 0.5)",
    dark: "rgba(183, 148, 244, 0.5)",
    thermal: "rgba(144, 205, 244, 0.5)",
  };

  if (noiseMode === "stack") {
    let cumulative = 0;
    const order = ["rin", "shot", "dark", "thermal"];
    order.forEach((key) => {
      const variance = noiseValues.variances[key] || 0;
      if (variance <= 0) return;
      cumulative += variance;
      const currentValue = noiseVarianceToModeValue(cumulative, mode);
      const previousValue = noiseVarianceToModeValue(cumulative - variance, mode);
      const yTop = clippedY(currentValue);
      const yBottom = clippedY(previousValue);
      ctx.fillStyle = colors[key];
      ctx.fillRect(plotLeft, Math.min(yTop, yBottom), plotRight - plotLeft, Math.abs(yBottom - yTop));
    });
    return;
  }

  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.7)";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 4]);
  const y = clippedY(noiseValues.total);
  ctx.beginPath();
  ctx.moveTo(plotLeft, y);
  ctx.lineTo(plotRight, y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.font = "9px Avenir Next";
  ctx.fillText("Noise", plotRight - 34, Math.max(plotTop + 10, y - 4));
  ctx.restore();
}

function computeToneLinewidth(tone) {
  if (!tone || !tone.meta || !tone.meta.sources) return 0;
  let weighted = 0;
  let total = 0;
  tone.meta.sources.forEach((source) => {
    const power = source.re * source.re + source.im * source.im;
    total += power;
    weighted += power * (source.linewidth || 0);
  });
  if (total <= 0) return 0;
  return weighted / total;
}

function drawLinewidthBand(ctx, tone, x, plotTop, plotBottom, minF, maxF, plotWidth) {
  const linewidth = computeToneLinewidth(tone);
  if (!linewidth || linewidth <= 0) return;
  const span = maxF - minF || 1;
  const bandWidth = clamp((linewidth / span) * plotWidth, 2, plotWidth);
  ctx.strokeStyle = "rgba(79, 209, 197, 0.2)";
  ctx.lineWidth = bandWidth;
  ctx.beginPath();
  ctx.moveTo(x, plotBottom);
  ctx.lineTo(x, plotTop);
  ctx.stroke();
  ctx.lineWidth = 1;
}

function complex(re, im) {
  return { re, im };
}

function complexAdd(a, b) {
  return { re: a.re + b.re, im: a.im + b.im };
}

function complexMul(a, b) {
  return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re };
}

function complexScale(a, scalar) {
  return { re: a.re * scalar, im: a.im * scalar };
}

function complexConj(a) {
  return { re: a.re, im: -a.im };
}

function complexExp(angle) {
  return { re: Math.cos(angle), im: Math.sin(angle) };
}

function iPow(n) {
  const mod = ((n % 4) + 4) % 4;
  if (mod === 0) return { re: 1, im: 0 };
  if (mod === 1) return { re: 0, im: 1 };
  if (mod === 2) return { re: -1, im: 0 };
  return { re: 0, im: -1 };
}

function besselJ(n, x) {
  if (!Number.isFinite(x) || !Number.isFinite(n)) {
    return 0;
  }
  const order = Math.trunc(n);
  if (Math.abs(order - n) > 1e-9) return 0;
  if (x === 0) {
    return order === 0 ? 1 : 0;
  }
  if (order < 0) {
    const absOrder = -order;
    return (absOrder % 2 === 0 ? 1 : -1) * besselJ(absOrder, x);
  }

  const absX = Math.abs(x);
  const xSign = x < 0 && order % 2 === 1 ? -1 : 1;
  const quantized = Math.round(absX / BESSEL_CACHE_RESOLUTION);
  const cacheKey = `${order}:${quantized}`;
  const cached = besselCache.get(cacheKey);
  if (cached !== undefined) {
    return xSign * cached;
  }

  let value;
  if (absX < 14) {
    value = besselJSeries(order, absX);
  } else {
    value = besselJIntegral(order, absX);
  }

  if (!Number.isFinite(value)) {
    value = 0;
  }

  if (besselCache.size >= BESSEL_CACHE_LIMIT) {
    const oldest = besselCache.keys().next().value;
    if (oldest !== undefined) {
      besselCache.delete(oldest);
    }
  }
  besselCache.set(cacheKey, value);
  return xSign * value;
}

function besselJSeries(order, x) {
  if (order === 0) return besselJ0(x);
  if (order === 1) return besselJ1(x);
  if (x === 0) return 0;

  let term = 1;
  for (let i = 1; i <= order; i++) {
    term *= x / (2 * i);
    if (!Number.isFinite(term)) {
      return besselJIntegral(order, x);
    }
  }
  let sum = term;
  const x2Over4 = (x * x) / 4;
  for (let k = 1; k < 140; k++) {
    term *= -x2Over4 / (k * (k + order));
    if (!Number.isFinite(term)) {
      return besselJIntegral(order, x);
    }
    sum += term;
    if (Math.abs(term) < 1e-14 * (Math.abs(sum) + 1)) {
      break;
    }
  }
  return sum;
}

function besselJIntegral(order, x) {
  const n = Math.max(0, Math.round(order));
  const absX = Math.abs(x);
  let steps = Math.ceil((n + absX + 1) * 24);
  steps = Math.max(240, Math.min(4000, steps));
  if (steps % 2 === 1) {
    steps += 1;
  }
  const h = Math.PI / steps;
  const integrand = (t) => Math.cos(n * t - absX * Math.sin(t));
  let sum = integrand(0) + integrand(Math.PI);
  for (let i = 1; i < steps; i++) {
    const coeff = i % 2 === 0 ? 2 : 4;
    sum += coeff * integrand(i * h);
  }
  return (h * sum) / (3 * Math.PI);
}

function besselJ0(x) {
  const x2 = (x / 2) * (x / 2);
  let sum = 1;
  let term = 1;
  for (let k = 1; k < 20; k++) {
    term *= -x2 / (k * k);
    if (!Number.isFinite(term)) {
      break;
    }
    sum += term;
  }
  return sum;
}

function besselJ1(x) {
  const x2 = (x / 2) * (x / 2);
  let sum = x / 2;
  let term = x / 2;
  for (let k = 1; k < 20; k++) {
    term *= -x2 / (k * (k + 1));
    if (!Number.isFinite(term)) {
      break;
    }
    sum += term;
  }
  return sum;
}

function degToRad(deg) {
  return (deg * Math.PI) / 180;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function clampValue(value, min, max) {
  const num = Number(value);
  if (Number.isNaN(num)) return min;
  return clamp(num, min, max);
}

function formatPi(value, prefix = "bias") {
  const num = Number(value);
  if (!Number.isFinite(num)) return biasDisplayMode === "rad" ? `${prefix}=0 rad` : `${prefix}=0π`;
  if (biasDisplayMode === "rad") {
    const rad = num * Math.PI;
    const rounded = Math.abs(rad) < 1e-3 ? 0 : Number(rad.toFixed(2));
    return `${prefix}=${rounded} rad`;
  }
  const rounded = Math.abs(num) < 1e-3 ? 0 : Number(num.toFixed(2));
  return `${prefix}=${rounded}π`;
}

function piToDisplay(value) {
  if (biasDisplayMode === "rad") {
    return value * Math.PI;
  }
  return value;
}

function displayToPi(value) {
  if (biasDisplayMode === "rad") {
    return value / Math.PI;
  }
  return value;
}

function mapPiRangeToDisplay(range) {
  return {
    min: piToDisplay(range.min),
    max: piToDisplay(range.max),
  };
}

function getPiLabel(prop) {
  if (biasDisplayMode === "rad") {
    return prop.labelRad || prop.label || "Bias (rad)";
  }
  return prop.labelPi || prop.label || "Bias (π rad)";
}

function getRangeForProperty(node, prop, fallbackValue) {
  if (node.ranges && node.ranges[prop.key]) {
    return node.ranges[prop.key];
  }
  if (prop.range) {
    return { ...prop.range };
  }
  const base = Number.isFinite(fallbackValue) ? Math.abs(fallbackValue) : 1;
  const span = base === 0 ? 1 : base;
  return { min: fallbackValue - span, max: fallbackValue + span };
}

function getSliderStep(range, prop) {
  const span = Math.abs(range.max - range.min);
  if (!Number.isFinite(span) || span === 0) {
    return prop.step || MIN_SLIDER_STEP;
  }
  const raw = span / SLIDER_TARGET_STEPS;
  let step = Math.max(raw, MIN_SLIDER_STEP);
  const propStep = prop.step ? Number(prop.step) : null;
  if (Number.isFinite(propStep) && propStep > 0) {
    step = Math.min(step, propStep);
  }
  return step;
}

function updatePropertyRange(node, prop, minValue, maxValue) {
  let min = Number.isFinite(minValue) ? minValue : 0;
  let max = Number.isFinite(maxValue) ? maxValue : min + 1;
  if (min === max) {
    max = min + 1;
  }
  if (min > max) {
    [min, max] = [max, min];
  }
  node.ranges[prop.key] = { min, max };
  node.params[prop.key] = clampValue(node.params[prop.key], min, max);
}

function applyTransform() {
  scene.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
  canvasContainer.style.setProperty("--grid-size", `${36 * zoom}px`);
}

function setView(zoomValue, panXValue, panYValue) {
  zoom = clamp(zoomValue, ZOOM_MIN, ZOOM_MAX);
  panX = panXValue;
  panY = panYValue;
  applyTransform();
  updateZoomLabel();
  updateConnections();
  updatePlotsPosition();
}

function setZoom(value, anchor) {
  const nextZoom = clamp(value, ZOOM_MIN, ZOOM_MAX);
  if (anchor) {
    const sx = (anchor.x - panX) / zoom;
    const sy = (anchor.y - panY) / zoom;
    panX = anchor.x - sx * nextZoom;
    panY = anchor.y - sy * nextZoom;
  }
  zoom = nextZoom;
  applyTransform();
  updateZoomLabel();
  updateConnections();
  updatePlotsPosition();
}

function fitViewToDiagram() {
  if (nodes.length === 0) {
    setView(1, 0, 0);
    return;
  }

  const minX = Math.min(...nodes.map((node) => node.x));
  const minY = Math.min(...nodes.map((node) => node.y));
  const maxX = Math.max(...nodes.map((node) => node.x + NODE_WIDTH_PX));
  const maxY = Math.max(...nodes.map((node) => node.y + NODE_HEIGHT_PX));

  const diagramWidth = Math.max(1, maxX - minX);
  const diagramHeight = Math.max(1, maxY - minY);
  const padding = 48;
  const availableWidth = Math.max(1, canvasContainer.clientWidth - padding * 2);
  const availableHeight = Math.max(1, canvasContainer.clientHeight - padding * 2);
  const zoomX = availableWidth / diagramWidth;
  const zoomY = availableHeight / diagramHeight;
  const fitZoom = clamp(Math.min(zoomX, zoomY), ZOOM_MIN, ZOOM_MAX);

  const centeredPanX = (canvasContainer.clientWidth - diagramWidth * fitZoom) * 0.5 - minX * fitZoom;
  const centeredPanY = (canvasContainer.clientHeight - diagramHeight * fitZoom) * 0.5 - minY * fitZoom;
  setView(fitZoom, centeredPanX, centeredPanY);
}

function isLikelyTrackpadWheel(event) {
  if (event.deltaMode !== 0) {
    return false;
  }
  if (Math.abs(event.deltaX) > 0.5) {
    return true;
  }
  return Math.abs(event.deltaY) < 24;
}

function applyWheelPan(deltaX, deltaY) {
  panX -= deltaX;
  panY -= deltaY;
  applyTransform();
  updateConnections();
  updatePlotsPosition();
}

function readEventClientPoint(event) {
  if (Number.isFinite(event.clientX) && Number.isFinite(event.clientY)) {
    return { x: event.clientX, y: event.clientY };
  }
  if (Number.isFinite(event.pageX) && Number.isFinite(event.pageY)) {
    return { x: event.pageX - window.scrollX, y: event.pageY - window.scrollY };
  }
  if (Number.isFinite(event.x) && Number.isFinite(event.y)) {
    return { x: event.x, y: event.y };
  }
  return null;
}

function getContainerPoint(event, fallbackToCenter = true) {
  const rect = canvasContainer.getBoundingClientRect();
  const clientPoint = readEventClientPoint(event);
  if (!clientPoint && !fallbackToCenter) {
    return null;
  }
  const clientX = clientPoint ? clientPoint.x : rect.left + rect.width / 2;
  const clientY = clientPoint ? clientPoint.y : rect.top + rect.height / 2;
  return {
    x: clientX - rect.left,
    y: clientY - rect.top,
  };
}

function isCanvasGestureEvent(event) {
  const target = event.target;
  if (target && target.nodeType === Node.ELEMENT_NODE && canvasContainer.contains(target)) {
    return true;
  }
  const point = getContainerPoint(event, false);
  if (!point) {
    return false;
  }
  return (
    point.x >= 0 &&
    point.y >= 0 &&
    point.x <= canvasContainer.clientWidth &&
    point.y <= canvasContainer.clientHeight
  );
}

function applyWheelPinch(event, anchor) {
  const now = typeof event.timeStamp === "number" ? event.timeStamp : performance.now();
  if (!wheelPinchState || now - wheelPinchState.lastTs > WHEEL_PINCH_GESTURE_GAP_MS) {
    wheelPinchState = {
      startZoom: zoom,
      startPanX: panX,
      startPanY: panY,
      startMid: anchor,
      cumulativeDeltaY: 0,
      lastTs: now,
    };
  }

  wheelPinchState.cumulativeDeltaY += event.deltaY;
  const scale = Math.exp(-wheelPinchState.cumulativeDeltaY * WHEEL_PINCH_SENSITIVITY);
  applyPinchAndPanFromStart(wheelPinchState, anchor, scale);
  wheelPinchState.lastTs = now;
}

function resetWheelPinchState() {
  wheelPinchState = null;
}

function applyPinchAndPanFromStart(state, currentMid, scale) {
  if (!state || !currentMid) {
    return;
  }
  const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1;
  const nextZoom = clamp(state.startZoom * safeScale, ZOOM_MIN, ZOOM_MAX);
  const anchorSceneX = (state.startMid.x - state.startPanX) / state.startZoom;
  const anchorSceneY = (state.startMid.y - state.startPanY) / state.startZoom;
  const nextPanX = currentMid.x - anchorSceneX * nextZoom;
  const nextPanY = currentMid.y - anchorSceneY * nextZoom;
  setView(nextZoom, nextPanX, nextPanY);
}

function updateZoomLabel() {
  const label = document.getElementById("zoom-label");
  if (label) {
    label.textContent = `${Math.round(zoom * 100)}%`;
  }
}

function updateBiasToggleLabel() {
  const button = document.getElementById("bias-toggle");
  if (button) {
    button.textContent = biasDisplayMode === "rad" ? "Bias: rad" : "Bias: π";
  }
}

function updateNoiseToggleLabel() {
  const button = document.getElementById("noise-toggle");
  if (button) {
    button.textContent = noiseEnabled ? "Noise: On" : "Noise: Off";
  }
}

function startPan(event) {
  const startX = event.clientX;
  const startY = event.clientY;
  const originPanX = panX;
  const originPanY = panY;

  canvasContainer.classList.add("panning");
  canvasContainer.setPointerCapture(event.pointerId);

  function onMove(moveEvent) {
    panX = originPanX + (moveEvent.clientX - startX);
    panY = originPanY + (moveEvent.clientY - startY);
    applyTransform();
    updateConnections();
    updatePlotsPosition();
  }

  function onUp(upEvent) {
    canvasContainer.classList.remove("panning");
    canvasContainer.releasePointerCapture(upEvent.pointerId);
    canvasContainer.removeEventListener("pointermove", onMove);
    canvasContainer.removeEventListener("pointerup", onUp);
    canvasContainer.removeEventListener("pointercancel", onUp);
  }

  canvasContainer.addEventListener("pointermove", onMove);
  canvasContainer.addEventListener("pointerup", onUp);
  canvasContainer.addEventListener("pointercancel", onUp);
}

function startSelection(event) {
  const rect = canvasContainer.getBoundingClientRect();
  const startScreen = {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top,
  };
  const startScene = toScenePoint(event.clientX, event.clientY);
  const additive = event.shiftKey;
  let dragging = false;

  canvasContainer.setPointerCapture(event.pointerId);

  function onMove(moveEvent) {
    const currentScreen = {
      x: moveEvent.clientX - rect.left,
      y: moveEvent.clientY - rect.top,
    };
    if (!dragging && Math.hypot(currentScreen.x - startScreen.x, currentScreen.y - startScreen.y) > 4) {
      dragging = true;
      selectionBox.style.display = "block";
    }
    if (!dragging) return;
    const left = Math.min(startScreen.x, currentScreen.x);
    const top = Math.min(startScreen.y, currentScreen.y);
    const width = Math.abs(currentScreen.x - startScreen.x);
    const height = Math.abs(currentScreen.y - startScreen.y);
    selectionBox.style.left = `${left}px`;
    selectionBox.style.top = `${top}px`;
    selectionBox.style.width = `${width}px`;
    selectionBox.style.height = `${height}px`;
  }

  function onUp(upEvent) {
    canvasContainer.releasePointerCapture(upEvent.pointerId);
    canvasContainer.removeEventListener("pointermove", onMove);
    canvasContainer.removeEventListener("pointerup", onUp);
    canvasContainer.removeEventListener("pointercancel", onUp);
    selectionBox.style.display = "none";

    if (!dragging) {
      if (!additive) {
        setSelection([]);
        selectedConnectionId = null;
        renderProperties();
      }
      return;
    }

    const endScene = toScenePoint(upEvent.clientX, upEvent.clientY);
    const minX = Math.min(startScene.x, endScene.x);
    const maxX = Math.max(startScene.x, endScene.x);
    const minY = Math.min(startScene.y, endScene.y);
    const maxY = Math.max(startScene.y, endScene.y);

    const newlySelected = [];
    nodes.forEach((node) => {
      const el = nodeElements.get(node.id);
      if (!el) return;
      const width = el.offsetWidth;
      const height = el.offsetHeight;
      const nodeMinX = node.x;
      const nodeMaxX = node.x + width;
      const nodeMinY = node.y;
      const nodeMaxY = node.y + height;
      const intersects =
        nodeMaxX >= minX &&
        nodeMinX <= maxX &&
        nodeMaxY >= minY &&
        nodeMinY <= maxY;
      if (intersects) {
        newlySelected.push(node.id);
      }
    });

    if (additive) {
      const combined = new Set(selectedNodeIds);
      newlySelected.forEach((id) => combined.add(id));
      setSelection(Array.from(combined));
    } else {
      setSelection(newlySelected);
    }
  }

  canvasContainer.addEventListener("pointermove", onMove);
  canvasContainer.addEventListener("pointerup", onUp);
  canvasContainer.addEventListener("pointercancel", onUp);
}

function handleTouchPointerDown(event) {
  resetWheelPinchState();
  touchPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  canvasContainer.setPointerCapture(event.pointerId);

  if (touchPointers.size === 1) {
    touchPanState = {
      startX: event.clientX,
      startY: event.clientY,
      originPanX: panX,
      originPanY: panY,
    };
    touchPinchState = null;
  } else if (touchPointers.size === 2) {
    const points = Array.from(touchPointers.values());
    const mid = {
      x: (points[0].x + points[1].x) / 2,
      y: (points[0].y + points[1].y) / 2,
    };
    const dist = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
    const rect = canvasContainer.getBoundingClientRect();
    touchPinchState = {
      startDist: dist,
      startZoom: zoom,
      startPanX: panX,
      startPanY: panY,
      startMid: {
        x: mid.x - rect.left,
        y: mid.y - rect.top,
      },
    };
    touchPanState = null;
  }
}

function handleTouchPointerMove(event) {
  if (!touchPointers.has(event.pointerId)) return;
  touchPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

  if (touchPointers.size === 1 && touchPanState) {
    const dx = event.clientX - touchPanState.startX;
    const dy = event.clientY - touchPanState.startY;
    panX = touchPanState.originPanX + dx;
    panY = touchPanState.originPanY + dy;
    applyTransform();
    updateConnections();
    updatePlotsPosition();
    return;
  }

  if (touchPointers.size === 2) {
    const points = Array.from(touchPointers.values());
    const mid = {
      x: (points[0].x + points[1].x) / 2,
      y: (points[0].y + points[1].y) / 2,
    };
    const dist = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
    const rect = canvasContainer.getBoundingClientRect();
    const currentMid = {
      x: mid.x - rect.left,
      y: mid.y - rect.top,
    };
    const scale = touchPinchState ? dist / touchPinchState.startDist : 1;
    applyPinchAndPanFromStart(touchPinchState, currentMid, scale);
  }
}

function handleTouchPointerUp(event) {
  touchPointers.delete(event.pointerId);
  canvasContainer.releasePointerCapture(event.pointerId);

  if (touchPointers.size === 1) {
    const remaining = Array.from(touchPointers.values())[0];
    touchPanState = {
      startX: remaining.x,
      startY: remaining.y,
      originPanX: panX,
      originPanY: panY,
    };
    touchPinchState = null;
  } else if (touchPointers.size === 0) {
    touchPanState = null;
    touchPinchState = null;
  }
}

function deleteNode(nodeId) {
  const node = nodes.find((n) => n.id === nodeId);
  if (!node) return;

  const portIds = [];
  portIndex.forEach((port, portId) => {
    if (port.nodeId === nodeId) {
      portIds.push(portId);
    }
  });

  portIds.forEach((portId) => {
    portIndex.delete(portId);
    portElements.delete(portId);
    const plot = plots.get(portId);
    if (plot) {
      plot.el.remove();
      plots.delete(portId);
    }
  });
  updateOverlayState();

  connections = connections.filter(
    (conn) => !conn.from.startsWith(`${nodeId}:`) && !conn.to.startsWith(`${nodeId}:`)
  );

  const nodeEl = nodeElements.get(nodeId);
  if (nodeEl) {
    nodeEl.remove();
  }
  nodeElements.delete(nodeId);

  nodes = nodes.filter((n) => n.id !== nodeId);

  selectedNodeIds.delete(nodeId);

  updateConnections();
  renderProperties();
  recomputeAndRedraw();
}

function deleteConnection(connectionId) {
  connections = connections.filter((c) => c.id !== connectionId);
  if (selectedConnectionId === connectionId) {
    selectedConnectionId = null;
  }
  updateConnections();
  renderProperties();
  recomputeAndRedraw();
}

function serializeDiagram() {
  const thumbnail = generateThumbnail();
  return {
    schema: "photonic-diagram",
    version: 1,
    savedAt: new Date().toISOString(),
    savedBy: "manual",
    proprietary: {
      owner: "Impossible Machines",
      notice: PROPRIETARY_NOTICE,
    },
    thumbnail,
    view: {
      zoom,
      panX,
      panY,
      biasDisplayMode,
      noiseEnabled,
    },
    nodes: nodes.map((node) => ({
      id: node.id,
      type: node.type,
      x: node.x,
      y: node.y,
      params: { ...node.params },
      ranges: { ...node.ranges },
    })),
    connections: connections.map((conn) => ({ ...conn })),
  };
}

function generateThumbnail() {
  if (nodes.length === 0) return null;
  const width = 320;
  const height = 200;
  const canvasEl = document.createElement("canvas");
  canvasEl.width = width;
  canvasEl.height = height;
  const ctx = canvasEl.getContext("2d");

  const nodeRects = [];
  nodeElements.forEach((el, nodeId) => {
    const node = nodes.find((n) => n.id === nodeId);
    if (!node) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    nodeRects.push({ nodeId, x: node.x, y: node.y, w, h });
  });

  if (nodeRects.length === 0) return null;

  const minX = Math.min(...nodeRects.map((r) => r.x));
  const minY = Math.min(...nodeRects.map((r) => r.y));
  const maxX = Math.max(...nodeRects.map((r) => r.x + r.w));
  const maxY = Math.max(...nodeRects.map((r) => r.y + r.h));
  const padding = 20;
  const spanX = maxX - minX + padding * 2;
  const spanY = maxY - minY + padding * 2;
  const scale = Math.min(width / spanX, height / spanY);

  ctx.fillStyle = "#f4efe7";
  ctx.fillRect(0, 0, width, height);

  const mapPoint = (x, y) => ({
    x: (x - minX + padding) * scale,
    y: (y - minY + padding) * scale,
  });

  ctx.strokeStyle = "rgba(21,109,106,0.7)";
  ctx.lineWidth = 2;
  connections.forEach((conn) => {
    const fromPort = portIndex.get(conn.from);
    const toPort = portIndex.get(conn.to);
    if (!fromPort || !toPort) return;
    const fromNode = nodeRects.find((r) => r.nodeId === fromPort.nodeId);
    const toNode = nodeRects.find((r) => r.nodeId === toPort.nodeId);
    if (!fromNode || !toNode) return;
    const from = mapPoint(
      fromNode.x + (fromPort.x / 100) * fromNode.w,
      fromNode.y + (fromPort.y / 100) * fromNode.h
    );
    const to = mapPoint(
      toNode.x + (toPort.x / 100) * toNode.w,
      toNode.y + (toPort.y / 100) * toNode.h
    );
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  });

  nodeRects.forEach((rect) => {
    const topLeft = mapPoint(rect.x, rect.y);
    const w = rect.w * scale;
    const h = rect.h * scale;
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "rgba(0,0,0,0.1)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    const radius = 6;
    ctx.moveTo(topLeft.x + radius, topLeft.y);
    ctx.lineTo(topLeft.x + w - radius, topLeft.y);
    ctx.quadraticCurveTo(topLeft.x + w, topLeft.y, topLeft.x + w, topLeft.y + radius);
    ctx.lineTo(topLeft.x + w, topLeft.y + h - radius);
    ctx.quadraticCurveTo(topLeft.x + w, topLeft.y + h, topLeft.x + w - radius, topLeft.y + h);
    ctx.lineTo(topLeft.x + radius, topLeft.y + h);
    ctx.quadraticCurveTo(topLeft.x, topLeft.y + h, topLeft.x, topLeft.y + h - radius);
    ctx.lineTo(topLeft.x, topLeft.y + radius);
    ctx.quadraticCurveTo(topLeft.x, topLeft.y, topLeft.x + radius, topLeft.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

  ctx.save();
  ctx.fillStyle = "rgba(120,80,60,0.35)";
  ctx.font = "bold 12px Avenir Next";
  ctx.textAlign = "right";
  ctx.fillText("IMPOSSIBLE MACHINES PROPRIETARY", width - 8, height - 8);
  ctx.restore();

  return canvasEl.toDataURL("image/png");
}

function scheduleAutosave() {
  if (autosaveTimer) {
    clearTimeout(autosaveTimer);
  }
  autosaveTimer = setTimeout(() => {
    const data = serializeDiagram();
    data.savedBy = "autosave";
    data.savedAt = new Date().toISOString();
    try {
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(data));
      showAutosaveIndicator("Autosaved");
    } catch (err) {
      console.warn("Autosave failed", err);
    }
  }, 800);
}

function showAutosaveIndicator(text) {
  const indicator = document.getElementById("autosave-indicator");
  if (!indicator) return;
  indicator.textContent = text;
  indicator.style.opacity = "1";
  if (autosaveTimerDisplay) {
    clearTimeout(autosaveTimerDisplay);
  }
  autosaveTimerDisplay = setTimeout(() => {
    indicator.style.opacity = "0.6";
  }, 1500);
}

function runAutosaveCleanup() {
  try {
    if (autosaveTimer) {
      clearTimeout(autosaveTimer);
      autosaveTimer = null;
    }
    const alreadyCleaned = localStorage.getItem(AUTOSAVE_CLEANUP_MARKER_KEY) === "done";
    if (alreadyCleaned) {
      return;
    }
    LEGACY_AUTOSAVE_KEYS.forEach((key) => localStorage.removeItem(key));
    localStorage.removeItem(AUTOSAVE_KEY);
    localStorage.setItem(AUTOSAVE_CLEANUP_MARKER_KEY, "done");
  } catch (err) {
    console.warn("Failed to clean autosave keys", err);
  }
}

function loadDiagram(data) {
  if (!data || !data.nodes || !Array.isArray(data.nodes)) {
    alert("Invalid diagram file.");
    return;
  }
  resetCanvas();

  const normalized = normalizeLoadedNodes(data.nodes);
  normalized.nodes.forEach((node) => {
    if (!NODE_DEFS[node.type]) return;
    createNode(node.type, node.x, node.y, {
      id: node.id,
      params: node.params,
      ranges: node.ranges,
    });
  });

  const rawConnections = Array.isArray(data.connections) ? data.connections.map((conn) => ({ ...conn })) : [];
  connections = resolveLoadedConnections(rawConnections, normalized.idAliases);
  const maxConnId = connections.reduce((maxId, conn) => {
    const match = /conn-(\d+)/.exec(conn.id || "");
    if (match) {
      return Math.max(maxId, Number(match[1]));
    }
    return maxId;
  }, 0);
  connectionIdCounter = Math.max(connectionIdCounter, maxConnId + 1);

  if (data.view) {
    biasDisplayMode = data.view.biasDisplayMode || biasDisplayMode;
    updateBiasToggleLabel();
    if (typeof data.view.noiseEnabled === "boolean") {
      noiseEnabled = data.view.noiseEnabled;
      updateNoiseToggleLabel();
      plots.forEach((plot) => {
        if (plot.noiseSelect) {
          plot.noiseSelect.disabled = plot.kind !== "rf" || !noiseEnabled;
        }
      });
    }
    nodes.forEach((node) => renderNodeBody(node));
    panX = Number.isFinite(data.view.panX) ? data.view.panX : panX;
    panY = Number.isFinite(data.view.panY) ? data.view.panY : panY;
    const loadedZoom = Number.isFinite(data.view.zoom) ? data.view.zoom : zoom;
    setView(loadedZoom, panX, panY);
  } else {
    applyTransform();
  }

  updateConnections();
  renderProperties();
  recomputeAndRedraw();
}

function normalizeLoadedNodes(inputNodes) {
  if (!Array.isArray(inputNodes)) return { nodes: [], idAliases: new Map() };

  let nextNodeNumericId = inputNodes.reduce((maxValue, node) => {
    const match = /node-(\d+)/.exec((node && node.id) || "");
    if (!match) return maxValue;
    const numeric = Number(match[1]);
    return Number.isFinite(numeric) ? Math.max(maxValue, numeric) : maxValue;
  }, 0) + 1;

  const usedIds = new Set();
  const idAliases = new Map();
  const normalized = [];
  inputNodes.forEach((node) => {
    const safeNode = node && typeof node === "object" ? node : {};
    const candidateId = safeNode && typeof safeNode.id === "string" ? safeNode.id.trim() : "";

    // Duplicate IDs are a known corruption mode from older builds.
    // Keep the first occurrence as canonical and drop later duplicates.
    if (candidateId) {
      if (idAliases.has(candidateId)) {
        return;
      }
      let canonicalId = candidateId;
      if (usedIds.has(canonicalId)) {
        do {
          canonicalId = `node-${nextNodeNumericId++}`;
        } while (usedIds.has(canonicalId));
      }
      usedIds.add(canonicalId);
      idAliases.set(candidateId, canonicalId);
      normalized.push({
        ...safeNode,
        id: canonicalId,
      });
      return;
    }

    let generatedId = "";
    do {
      generatedId = `node-${nextNodeNumericId++}`;
    } while (usedIds.has(generatedId));
    usedIds.add(generatedId);
    normalized.push({
      ...safeNode,
      id: generatedId,
    });
  });
  return { nodes: normalized, idAliases };
}

function parsePortRef(endpoint) {
  if (typeof endpoint !== "string") return null;
  const separator = endpoint.indexOf(":");
  if (separator <= 0 || separator >= endpoint.length - 1) return null;
  return {
    nodeId: endpoint.slice(0, separator),
    portName: endpoint.slice(separator + 1),
  };
}

function getCandidatePortRefs(endpoint, idAliases) {
  const parsed = parsePortRef(endpoint);
  if (!parsed) return [];
  const canonicalNodeId = idAliases.get(parsed.nodeId);
  if (canonicalNodeId) {
    return [`${canonicalNodeId}:${parsed.portName}`];
  }
  return [endpoint];
}

function resolveLoadedConnections(rawConnections, idAliases) {
  if (!Array.isArray(rawConnections)) return [];
  const resolved = [];

  rawConnections.forEach((conn, index) => {
    if (!conn || typeof conn.from !== "string" || typeof conn.to !== "string") return;
    const fromCandidates = getCandidatePortRefs(conn.from, idAliases);
    const toCandidates = getCandidatePortRefs(conn.to, idAliases);
    if (fromCandidates.length === 0 || toCandidates.length === 0) return;

    let fromRef = fromCandidates[0];
    let toRef = toCandidates[0];
    let fromPort = portIndex.get(fromRef);
    let toPort = portIndex.get(toRef);
    if (!fromPort || !toPort) return;

    if (fromPort.direction === "in" && toPort.direction === "out") {
      [fromPort, toPort] = [toPort, fromPort];
      [fromRef, toRef] = [toRef, fromRef];
    }
    if (fromPort.direction !== "out" || toPort.direction !== "in") return;
    if (fromPort.kind !== toPort.kind) return;

    const filtered = resolved.filter((existing) => existing.to !== toRef);
    resolved.splice(0, resolved.length, ...filtered);
    resolved.push({
      id: typeof conn.id === "string" ? conn.id : `conn-${index + 1}`,
      from: fromRef,
      to: toRef,
      kind: fromPort.kind,
    });
  });

  return resolved;
}

function resetCanvas() {
  nodes = [];
  connections = [];
  // Defensive cleanup: removes any orphaned DOM nodes from prior bad ID collisions.
  canvas.querySelectorAll(".node").forEach((el) => el.remove());
  plotsLayer.querySelectorAll(".plot-window").forEach((el) => el.remove());
  plotOverlay.querySelectorAll(".plot-window").forEach((el) => el.remove());
  nodeElements.forEach((el) => el.remove());
  nodeElements.clear();
  portElements.clear();
  portIndex.clear();
  plots.forEach((plot) => plot.el.remove());
  plots.clear();
  updateOverlayState();
  selectedNodeIds = new Set();
  selectedConnectionId = null;
  connectionIdCounter = 1;
  nodeIdCounter = 1;
  updateConnections();
  renderProperties();
  scheduleAutosave();
}

canvasContainer.addEventListener("dragover", (event) => {
  event.preventDefault();
});

canvasContainer.addEventListener("drop", (event) => {
  event.preventDefault();
  const type = event.dataTransfer.getData("text/plain");
  if (!type || !NODE_DEFS[type]) return;

  const point = toScenePoint(event.clientX, event.clientY);
  const x = point.x - 60;
  const y = point.y - 40;
  createNode(type, x, y);
});

canvasContainer.addEventListener("pointerdown", (event) => {
  if (event.pointerType === "touch") {
    handleTouchPointerDown(event);
    return;
  }
  if (event.button !== 0 && event.button !== 1 && event.button !== 2) {
    return;
  }
  if (event.target.closest(".node") || event.target.closest(".plot-window") || event.target.closest("#toolbar")) {
    return;
  }

  if (isSpacePressed || event.button === 1 || event.button === 2) {
    startPan(event);
    return;
  }

  selectedConnectionId = null;
  renderProperties();
  startSelection(event);
});

canvasContainer.addEventListener("pointermove", (event) => {
  if (event.pointerType === "touch") {
    handleTouchPointerMove(event);
  }
});

canvasContainer.addEventListener("pointerup", (event) => {
  if (event.pointerType === "touch") {
    handleTouchPointerUp(event);
  }
});

canvasContainer.addEventListener("pointercancel", (event) => {
  if (event.pointerType === "touch") {
    handleTouchPointerUp(event);
  }
});

canvasContainer.addEventListener("contextmenu", (event) => {
  if (event.target.closest("#canvas-container")) {
    event.preventDefault();
  }
});

const clearConnectionsBtn = document.getElementById("clear-connections");
clearConnectionsBtn.addEventListener("click", () => {
  connections = [];
  selectedConnectionId = null;
  updateConnections();
  recomputeAndRedraw();
});

const biasToggleBtn = document.getElementById("bias-toggle");
biasToggleBtn.addEventListener("click", () => {
  biasDisplayMode = biasDisplayMode === "pi" ? "rad" : "pi";
  updateBiasToggleLabel();
  nodes.forEach((node) => renderNodeBody(node));
  renderProperties();
  plots.forEach((plot) => {
    plot.lastParamValues = null;
  });
  recomputeAndRedraw();
});

const noiseToggleBtn = document.getElementById("noise-toggle");
noiseToggleBtn.addEventListener("click", () => {
  noiseEnabled = !noiseEnabled;
  updateNoiseToggleLabel();
  plots.forEach((plot) => {
    if (plot.noiseSelect) {
      plot.noiseSelect.disabled = plot.kind !== "rf" || !noiseEnabled;
    }
  });
  recomputeAndRedraw();
});

const saveBtn = document.getElementById("save-diagram");
const saveAsBtn = document.getElementById("save-as-diagram");
const loadBtn = document.getElementById("load-diagram");
const loadInput = document.getElementById("load-input");

function saveDiagram(filename, updateName) {
  const data = serializeDiagram();
  data.savedBy = "manual";
  data.savedAt = new Date().toISOString();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);

  if (updateName) {
    lastManualSaveName = filename;
  }
  lastManualSaveAt = Date.now();
  showAutosaveIndicator("Saved");
  try {
    localStorage.setItem(
      MANUAL_SAVE_META_KEY,
      JSON.stringify({ lastManualSaveAt, lastManualSaveName })
    );
  } catch (err) {
    console.warn("Failed to store save metadata", err);
  }
}

saveBtn.addEventListener("click", () => {
  saveDiagram(lastManualSaveName, false);
});

saveAsBtn.addEventListener("click", () => {
  const suggested = lastManualSaveName.replace(/\.json$/i, "");
  const name = prompt("Save diagram as:", suggested);
  if (!name) return;
  const filename = name.endsWith(".json") ? name : `${name}.json`;
  saveDiagram(filename, true);
});

loadBtn.addEventListener("click", () => {
  loadInput.value = "";
  loadInput.click();
});

loadInput.addEventListener("change", () => {
  const file = loadInput.files && loadInput.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      loadDiagram(data);
      lastManualSaveName = file.name || lastManualSaveName;
      try {
        localStorage.setItem(
          MANUAL_SAVE_META_KEY,
          JSON.stringify({ lastManualSaveAt, lastManualSaveName })
        );
      } catch (err) {
        console.warn("Failed to store save metadata", err);
      }
    } catch (err) {
      alert("Failed to load diagram: invalid file.");
    }
  };
  reader.readAsText(file);
});

const zoomInBtn = document.getElementById("zoom-in");
const zoomOutBtn = document.getElementById("zoom-out");
const zoomResetBtn = document.getElementById("zoom-reset");
const fitViewBtn = document.getElementById("fit-view");

zoomInBtn.addEventListener("click", () => {
  const anchor = {
    x: canvasContainer.clientWidth / 2,
    y: canvasContainer.clientHeight / 2,
  };
  setZoom(zoom * 1.15, anchor);
});

zoomOutBtn.addEventListener("click", () => {
  const anchor = {
    x: canvasContainer.clientWidth / 2,
    y: canvasContainer.clientHeight / 2,
  };
  setZoom(zoom / 1.15, anchor);
});

zoomResetBtn.addEventListener("click", () => {
  const anchor = {
    x: canvasContainer.clientWidth / 2,
    y: canvasContainer.clientHeight / 2,
  };
  setZoom(1, anchor);
});

if (fitViewBtn) {
  fitViewBtn.addEventListener("click", () => {
    fitViewToDiagram();
  });
}

canvasContainer.addEventListener(
  "wheel",
  (event) => {
    event.preventDefault();
    const anchor = getContainerPoint(event);
    const now = typeof event.timeStamp === "number" ? event.timeStamp : performance.now();

    // Trackpad pinch and browser zoom gestures report wheel+ctrl/meta.
    if (event.ctrlKey || event.metaKey) {
      applyWheelPinch(event, anchor);
      return;
    }

    // Two-finger trackpad scroll pans the canvas.
    if (isLikelyTrackpadWheel(event)) {
      applyWheelPan(event.deltaX, event.deltaY);
      if (wheelPinchState && now - wheelPinchState.lastTs <= WHEEL_PINCH_GESTURE_GAP_MS) {
        // Keep one continuous pan+zoom gesture when browsers interleave pinch and scroll wheel frames.
        wheelPinchState.startZoom = zoom;
        wheelPinchState.startPanX = panX;
        wheelPinchState.startPanY = panY;
        wheelPinchState.startMid = anchor;
        wheelPinchState.cumulativeDeltaY = 0;
        wheelPinchState.lastTs = now;
      } else {
        resetWheelPinchState();
      }
      return;
    }

    resetWheelPinchState();

    // Traditional mouse wheel continues to zoom.
    const factor = event.deltaY < 0 ? 1.12 : 0.9;
    setZoom(zoom * factor, anchor);
  },
  { passive: false }
);

function handleGestureStart(event) {
  if (!isCanvasGestureEvent(event)) {
    return;
  }
  event.preventDefault();
  resetWheelPinchState();
  const startMid = getContainerPoint(event);
  gestureState = {
    startZoom: zoom,
    startPanX: panX,
    startPanY: panY,
    startMid,
  };
}

function handleGestureChange(event) {
  if (!isCanvasGestureEvent(event)) {
    return;
  }
  event.preventDefault();
  const scale = Number.isFinite(event.scale) ? event.scale : 1;
  const currentMid = getContainerPoint(event);
  applyPinchAndPanFromStart(gestureState, currentMid, scale);
}

function handleGestureEnd(event) {
  if (!isCanvasGestureEvent(event)) {
    return;
  }
  event.preventDefault();
  gestureState = null;
}

window.addEventListener("gesturestart", handleGestureStart, { passive: false, capture: true });
window.addEventListener("gesturechange", handleGestureChange, { passive: false, capture: true });
window.addEventListener("gestureend", handleGestureEnd, { passive: false, capture: true });

document.addEventListener("keydown", (event) => {
  const target = document.activeElement;
  if (target && (target.tagName === "INPUT" || target.tagName === "SELECT" || target.isContentEditable)) {
    return;
  }
  if (event.code === "Space") {
    isSpacePressed = true;
  }
  if (event.key === "Delete" || event.key === "Backspace") {
    event.preventDefault();
    if (selectedNodeIds.size > 0) {
      Array.from(selectedNodeIds).forEach((id) => deleteNode(id));
      return;
    }
    if (selectedConnectionId) {
      deleteConnection(selectedConnectionId);
    }
  }
});

document.addEventListener("keyup", (event) => {
  if (event.code === "Space") {
    isSpacePressed = false;
  }
});

const resetBtn = document.getElementById("reset");
resetBtn.addEventListener("click", () => {
  resetCanvas();
});

initPalette();
resetCanvas();
setZoom(1);
updateBiasToggleLabel();
updateNoiseToggleLabel();
runAutosaveCleanup();
let autosaveRestored = false;

try {
  const meta = JSON.parse(localStorage.getItem(MANUAL_SAVE_META_KEY) || "{}");
  if (meta.lastManualSaveAt) {
    lastManualSaveAt = meta.lastManualSaveAt;
  }
  if (meta.lastManualSaveName) {
    lastManualSaveName = meta.lastManualSaveName;
  }
} catch (err) {
  console.warn("Failed to load save metadata", err);
}

try {
  const autosaveRaw = localStorage.getItem(AUTOSAVE_KEY);
  if (autosaveRaw) {
    const autosaveData = JSON.parse(autosaveRaw);
    const autosaveTime = Date.parse(autosaveData.savedAt || "");
    if (!Number.isNaN(autosaveTime) && autosaveTime > lastManualSaveAt) {
      const shouldRestore = confirm("Autosave found. Restore it?");
      if (shouldRestore) {
        loadDiagram(autosaveData);
        autosaveRestored = true;
      }
    }
  }
} catch (err) {
  console.warn("Failed to restore autosave", err);
}

if (!autosaveRestored && nodes.length === 0) {
  // Seed with a minimal example
  createNode("opticalSource", 120, 120);
  createNode("phaseShifter", 360, 140);
  createNode("rfSource", 120, 320);
  createNode("rfSplitter", 320, 320);
  createNode("mzm", 560, 160);

  connectPorts("node-1:optOut", "node-2:optIn");
  connectPorts("node-3:rfOut", "node-4:rfIn");
  connectPorts("node-4:rfOutA", "node-2:rfIn");
  connectPorts("node-2:optOut", "node-5:optIn");
  connectPorts("node-4:rfOutB", "node-5:rfIn");
}

window.addEventListener("resize", () => {
  updateConnections();
  updatePlotsPosition();
});
