"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// src/constants.cjs
var require_constants = __commonJS({
  "src/constants.cjs"(exports2, module2) {
    "use strict";
    var ENGINE_VERSION = "1.5.0";
    var PROTOCOL_VERSION2 = 1;
    var CONFIG_SCHEMA_VERSION = 3;
    var ANALYSIS_CACHE_VERSION = "automix-profile-v10";
    module2.exports = { ENGINE_VERSION, PROTOCOL_VERSION: PROTOCOL_VERSION2, CONFIG_SCHEMA_VERSION, ANALYSIS_CACHE_VERSION };
  }
});

// src/config/schema.js
var require_schema = __commonJS({
  "src/config/schema.js"(exports2, module2) {
    (function(root, factory) {
      const api = factory();
      if (typeof module2 === "object" && module2.exports) module2.exports = api;
      if (root) root.LumaAutoMixSettings = api;
    })(typeof globalThis !== "undefined" ? globalThis : exports2, function() {
      "use strict";
      const CONFIG_SCHEMA_VERSION = 3;
      const DEFAULT_CONFIG = Object.freeze({
        enabled: true,
        matchWindowSeconds: 20,
        maxRateShiftPercent: 15,
        beatmatchConfidencePercent: 62,
        phraseBlendConfidencePercent: 38,
        maxTempoGapPercent: 32,
        fallbackDurationSeconds: 8,
        vocalProtectionPercent: 100,
        formatMismatchHeadroomPercent: 82,
        analysisCacheLimitMb: 512
      });
      const SETTINGS_SCHEMA = Object.freeze([
        { key: "enabled", group: "basic", type: "boolean", default: true, label: "\u542F\u7528\u667A\u80FD\u8FC7\u6E21", description: "\u5141\u8BB8\u5F15\u64CE\u9884\u5206\u6790\u4E0B\u4E00\u9996\u5E76\u5728\u5408\u9002\u8282\u70B9\u6267\u884C\u667A\u80FD\u8FC7\u6E21\u3002" },
        { key: "matchWindowSeconds", group: "basic", type: "integer", min: 5, max: 60, step: 1, unit: "\u79D2", default: 20, label: "\u667A\u80FD\u8FC7\u6E21\u641C\u7D22\u8303\u56F4", description: "\u5728\u4E0A\u4E00\u9996\u7ED3\u5C3E\u4E0E\u4E0B\u4E00\u9996\u5F00\u5934\u5404\u81EA\u5141\u8BB8\u641C\u7D22\u8282\u70B9\u7684\u8303\u56F4\u3002" },
        { key: "maxRateShiftPercent", group: "basic", type: "integer", min: 5, max: 40, step: 1, unit: "\xB1%", default: 15, label: "\u6700\u5927\u8C03\u901F\u5E45\u5EA6", description: "\u53EA\u5728\u667A\u80FD\u8FC7\u6E21\u671F\u95F4\u751F\u6548\uFF0C\u6B63\u5E38\u64AD\u653E\u59CB\u7EC8\u4FDD\u6301 100%\u3002" },
        { key: "beatmatchConfidencePercent", group: "expert", type: "integer", min: 50, max: 85, step: 1, unit: "%", default: 62, label: "\u667A\u80FD\u9501\u62CD\u53EF\u4FE1\u5EA6", description: "\u8FBE\u5230\u8BE5\u53EF\u4FE1\u5EA6\u540E\u624D\u5141\u8BB8\u901A\u8FC7\u8FC7\u6E21\u671F\u8C03\u901F\u9501\u62CD\u3002" },
        { key: "phraseBlendConfidencePercent", group: "expert", type: "integer", min: 25, max: 60, step: 1, unit: "%", default: 38, label: "\u667A\u80FD\u4E50\u53E5\u53EF\u4FE1\u5EA6", description: "\u8FBE\u5230\u8BE5\u53EF\u4FE1\u5EA6\u540E\u4F7F\u7528\u4E50\u53E5\u8FC7\u6E21\uFF0C\u5FC5\u987B\u4F4E\u4E8E\u667A\u80FD\u9501\u62CD\u9608\u503C\u3002" },
        { key: "maxTempoGapPercent", group: "expert", type: "integer", min: 4, max: 40, step: 1, unit: "%", default: 32, label: "\u6700\u5927\u8282\u594F\u5DEE", description: "\u8282\u594F\u5DEE\u8D85\u8FC7\u8BE5\u8303\u56F4\u65F6\u4E0D\u8FDB\u884C\u9501\u62CD\u8C03\u901F\u3002" },
        { key: "fallbackDurationSeconds", group: "expert", type: "integer", min: 2, max: 20, step: 1, unit: "\u79D2", default: 8, label: "\u666E\u901A\u6DE1\u5165\u6DE1\u51FA\u65F6\u957F", description: "\u65E0\u6CD5\u627E\u5230\u53EF\u9760\u8282\u70B9\u65F6\u4F7F\u7528\u7684\u5B89\u5168\u8FC7\u6E21\u65F6\u957F\uFF0C\u4E0D\u4F1A\u8D85\u8FC7\u641C\u7D22\u8303\u56F4\u3002" },
        { key: "vocalProtectionPercent", group: "expert", type: "integer", min: 0, max: 150, step: 5, unit: "%", default: 100, label: "\u4EBA\u58F0\u91CD\u53E0\u4FDD\u62A4", description: "\u6570\u503C\u8D8A\u9AD8\uFF0C\u53CC\u4EBA\u58F0\u91CD\u53E0\u8D8A\u5BB9\u6613\u9000\u56DE\u66F4\u4FDD\u5B88\u7684\u8FC7\u6E21\u3002" },
        { key: "formatMismatchHeadroomPercent", group: "expert", type: "integer", min: 65, max: 90, step: 1, unit: "%", default: 82, label: "\u683C\u5F0F\u5DEE\u5F02\u4FDD\u62A4\u4F59\u91CF", description: "\u91C7\u6837\u7387\u6216\u4F4D\u6DF1\u4E0D\u540C\u65F6\u9650\u5236\u91CD\u53E0\u80FD\u91CF\uFF0C\u6570\u503C\u8D8A\u4F4E\u4FDD\u62A4\u8D8A\u5F3A\u3002" },
        { key: "analysisCacheLimitMb", group: "storage", type: "integer", min: 64, max: 4096, step: 64, unit: " MB", default: 512, label: "\u5206\u6790\u7F13\u5B58\u4E0A\u9650", description: "\u8FBE\u5230\u4E0A\u9650\u540E\u81EA\u52A8\u6E05\u7406\u6700\u4E45\u672A\u4F7F\u7528\u7684\u5206\u6790\u7F13\u5B58\uFF0C\u4E0D\u4F1A\u5220\u9664\u97F3\u4E50\u6587\u4EF6\u3002" }
      ]);
      const byKey = new Map(SETTINGS_SCHEMA.map((item) => [item.key, item]));
      const OBSOLETE_CONFIG_KEYS = /* @__PURE__ */ new Set(["transitionLoudnessPercent"]);
      function migrateConfig(input = {}) {
        if (!input || typeof input !== "object" || Array.isArray(input)) return input;
        const migrated = { ...input };
        for (const key of OBSOLETE_CONFIG_KEYS) delete migrated[key];
        return migrated;
      }
      function configError(message, key) {
        const error = new Error(message);
        error.code = "INVALID_CONFIG";
        error.key = key || "";
        return error;
      }
      function validateValue(definition, value) {
        if (definition.type === "boolean") {
          if (typeof value !== "boolean") throw configError(`${definition.key} \u5FC5\u987B\u662F\u5E03\u5C14\u503C`, definition.key);
          return value;
        }
        const number = Number(value);
        if (!Number.isFinite(number)) throw configError(`${definition.key} \u5FC5\u987B\u662F\u6570\u5B57`, definition.key);
        if (definition.type === "integer" && !Number.isInteger(number)) throw configError(`${definition.key} \u5FC5\u987B\u662F\u6574\u6570`, definition.key);
        if (number < definition.min || number > definition.max) throw configError(`${definition.key} \u5FC5\u987B\u5728 ${definition.min}\u2013${definition.max} \u4E4B\u95F4`, definition.key);
        return number;
      }
      function validateConfig(input = {}, options = {}) {
        if (!input || typeof input !== "object" || Array.isArray(input)) throw configError("\u914D\u7F6E\u5FC5\u987B\u662F\u5BF9\u8C61");
        const partial = !!options.partial, base = { ...DEFAULT_CONFIG, ...migrateConfig(options.base || {}) }, result = partial ? {} : base;
        for (const [key, value] of Object.entries(migrateConfig(input))) {
          const definition = byKey.get(key);
          if (!definition) throw configError(`\u672A\u77E5\u8BBE\u7F6E\uFF1A${key}`, key);
          result[key] = validateValue(definition, value);
        }
        const merged = { ...base, ...result };
        if (merged.phraseBlendConfidencePercent >= merged.beatmatchConfidencePercent) throw configError("\u667A\u80FD\u4E50\u53E5\u53EF\u4FE1\u5EA6\u5FC5\u987B\u4F4E\u4E8E\u667A\u80FD\u9501\u62CD\u53EF\u4FE1\u5EA6", "phraseBlendConfidencePercent");
        if (merged.fallbackDurationSeconds > merged.matchWindowSeconds) throw configError("\u666E\u901A\u6DE1\u5165\u6DE1\u51FA\u65F6\u957F\u4E0D\u80FD\u8D85\u8FC7\u641C\u7D22\u8303\u56F4", "fallbackDurationSeconds");
        return partial ? result : merged;
      }
      function toPlannerOptions(config) {
        const value = validateConfig(config);
        return {
          matchWindowSeconds: value.matchWindowSeconds,
          fallbackDurationSeconds: value.fallbackDurationSeconds,
          minSmartDurationSeconds: Math.min(8, Math.max(4, value.matchWindowSeconds * 0.45)),
          maxSmartDurationSeconds: value.matchWindowSeconds,
          maxTempoGap: value.maxTempoGapPercent / 100,
          maxPlaybackRateShift: value.maxRateShiftPercent / 100,
          beatmatchConfidence: value.beatmatchConfidencePercent / 100,
          phraseBlendConfidence: value.phraseBlendConfidencePercent / 100,
          vocalProtection: value.vocalProtectionPercent / 100
        };
      }
      function getSettingsSchema() {
        return SETTINGS_SCHEMA.map((item) => ({ ...item, dependsOn: item.key === "enabled" ? null : { key: "enabled", equals: true } }));
      }
      return { CONFIG_SCHEMA_VERSION, DEFAULT_CONFIG, SETTINGS_SCHEMA, getSettingsSchema, migrateConfig, validateConfig, toPlannerOptions };
    });
  }
});

// src/config/session.cjs
var require_session = __commonJS({
  "src/config/session.cjs"(exports2, module2) {
    "use strict";
    var crypto = require("crypto");
    var { ENGINE_VERSION, CONFIG_SCHEMA_VERSION } = require_constants();
    var { DEFAULT_CONFIG, validateConfig, getSettingsSchema } = require_schema();
    function safeClientId(value) {
      const source = String(value || "").trim();
      if (!source) throw Object.assign(new Error("clientId \u4E0D\u80FD\u4E3A\u7A7A"), { code: "INVALID_CLIENT_ID" });
      const readable = source.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
      return readable || `client-${crypto.createHash("sha1").update(source).digest("hex").slice(0, 12)}`;
    }
    function createConfigSession(options = {}) {
      const clientId = safeClientId(options.clientId), onChange = typeof options.onChange === "function" ? options.onChange : null;
      let record = { schemaVersion: CONFIG_SCHEMA_VERSION, engineVersion: ENGINE_VERSION, revision: Math.max(0, Number(options.revision) || 0), values: validateConfig(options.initialConfig || {}) };
      function snapshot() {
        return { clientId, schemaVersion: CONFIG_SCHEMA_VERSION, engineVersion: ENGINE_VERSION, revision: record.revision, values: { ...record.values }, schema: getSettingsSchema(), persistence: "host" };
      }
      async function notify(reason) {
        const value = snapshot();
        if (onChange) await onChange(value, reason);
        return value;
      }
      async function load() {
        return snapshot();
      }
      function get() {
        return snapshot();
      }
      async function update(patch) {
        const candidate = { ...patch || {} };
        if (Object.hasOwn(candidate, "matchWindowSeconds") && !Object.hasOwn(candidate, "fallbackDurationSeconds") && record.values.fallbackDurationSeconds > Number(candidate.matchWindowSeconds)) candidate.fallbackDurationSeconds = Number(candidate.matchWindowSeconds);
        const safe = validateConfig(candidate, { partial: true, base: record.values });
        record = { ...record, revision: record.revision + 1, values: validateConfig({ ...record.values, ...safe }) };
        return notify("update");
      }
      async function replace(values, revision = record.revision) {
        record = { schemaVersion: CONFIG_SCHEMA_VERSION, engineVersion: ENGINE_VERSION, revision: Math.max(0, Number(revision) || 0), values: validateConfig(values || {}) };
        return notify("replace");
      }
      async function reset() {
        record = { schemaVersion: CONFIG_SCHEMA_VERSION, engineVersion: ENGINE_VERSION, revision: record.revision + 1, values: { ...DEFAULT_CONFIG } };
        return notify("reset");
      }
      async function exportPreset() {
        return { type: "luma-automix-preset", schemaVersion: CONFIG_SCHEMA_VERSION, engineVersion: ENGINE_VERSION, values: { ...record.values } };
      }
      async function importPreset(preset) {
        const value = typeof preset === "string" ? JSON.parse(preset) : preset;
        if (!value || value.type !== "luma-automix-preset") throw Object.assign(new Error("\u4E0D\u662F\u6709\u6548\u7684 Luma AutoMix \u9884\u8BBE"), { code: "INVALID_PRESET" });
        record = { schemaVersion: CONFIG_SCHEMA_VERSION, engineVersion: ENGINE_VERSION, revision: record.revision + 1, values: validateConfig(value.values || {}) };
        return notify("import");
      }
      return { clientId, load, get, update, replace, reset, exportPreset, importPreset };
    }
    module2.exports = { createConfigSession, safeClientId };
  }
});

// src/analysis/rhythm/beat-analyzer.cjs
var require_beat_analyzer = __commonJS({
  "src/analysis/rhythm/beat-analyzer.cjs"(exports2, module2) {
    var DEFAULT_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
    var FULL_STREAM_QUALITY_LIMIT_SEC = 7200;
    function clamp01(v) {
      return Math.max(0, Math.min(1, Number(v) || 0));
    }
    function clampRange(v, min, max) {
      v = Number(v) || 0;
      return Math.max(min, Math.min(max, v));
    }
    function percentile(arr, p, maxSamples) {
      const len = arr ? arr.length : 0;
      if (!len) return 1e-3;
      maxSamples = maxSamples || 16e3;
      let sample;
      if (len <= maxSamples) {
        sample = Array.prototype.slice.call(arr);
      } else {
        sample = new Array(maxSamples);
        const step = (len - 1) / (maxSamples - 1);
        for (let i = 0; i < maxSamples; i++) sample[i] = arr[Math.min(len - 1, Math.floor(i * step))] || 0;
      }
      sample.sort((a, b) => a - b);
      return sample[Math.max(0, Math.min(sample.length - 1, Math.floor(sample.length * p)))] || 1e-3;
    }
    function median(vals) {
      vals = vals.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
      return vals.length ? vals[Math.floor(vals.length * 0.5)] : 0;
    }
    function makeBiquad(type, freq, q, sr) {
      freq = Math.max(8, Math.min(freq, sr * 0.45));
      const w0 = 2 * Math.PI * freq / sr;
      const cos = Math.cos(w0);
      const sin = Math.sin(w0);
      const alpha = sin / (2 * (q || 0.707));
      let b0, b1, b2;
      if (type === "highpass") {
        b0 = (1 + cos) * 0.5;
        b1 = -(1 + cos);
        b2 = (1 + cos) * 0.5;
      } else {
        b0 = (1 - cos) * 0.5;
        b1 = 1 - cos;
        b2 = (1 - cos) * 0.5;
      }
      const a0 = 1 + alpha;
      const a1 = -2 * cos;
      const a2 = 1 - alpha;
      const inv = 1 / a0;
      return { b0: b0 * inv, b1: b1 * inv, b2: b2 * inv, a1: a1 * inv, a2: a2 * inv, x1: 0, x2: 0, y1: 0, y2: 0 };
    }
    function runBiquad(st, x) {
      const y = st.b0 * x + st.b1 * st.x1 + st.b2 * st.x2 - st.a1 * st.y1 - st.a2 * st.y2;
      st.x2 = st.x1;
      st.x1 = x;
      st.y2 = st.y1;
      st.y1 = y;
      return y;
    }
    function buildBeatMapFromLowEnergy(lowEnergy, hitEnergy, hopSec, durationSec) {
      const nFrames = Math.min(lowEnergy.length, hitEnergy.length);
      if (nFrames < 20) {
        return {
          kicks: [],
          beats: [],
          pulseBeats: [],
          cameraBeats: [],
          duration: durationSec || 0,
          visualBeatCount: 0,
          tempoSource: "podcast-dj-server-empty",
          analyzedAt: Date.now()
        };
      }
      function bandAt(arr, idx) {
        idx = Math.max(0, Math.min(nFrames - 1, idx | 0));
        const a = arr[Math.max(0, idx - 1)] || 0;
        const b = arr[idx] || 0;
        const c = arr[Math.min(nFrames - 1, idx + 1)] || 0;
        return (a + b * 2 + c) * 0.25;
      }
      const lowFloor = Math.max(4e-4, percentile(lowEnergy, 0.22));
      const lowMid = Math.max(lowFloor + 2e-4, percentile(lowEnergy, 0.58));
      const lowRef = Math.max(lowMid + 2e-4, percentile(lowEnergy, 0.86));
      const lowCeil = Math.max(lowRef + 4e-4, percentile(lowEnergy, 0.96));
      const hitRef = Math.max(4e-4, percentile(hitEnergy, 0.86));
      const onset = new Float32Array(nFrames);
      for (let i = 4; i < nFrames; i++) {
        const prev = lowEnergy[i - 1] * 0.62 + lowEnergy[i - 2] * 0.28 + lowEnergy[i - 3] * 0.1;
        const lowRise = Math.max(0, lowEnergy[i] - prev);
        const wideRise = Math.max(0, (lowEnergy[i] + lowEnergy[i - 1]) * 0.5 - (lowEnergy[i - 3] + lowEnergy[i - 4]) * 0.5);
        const peakRise = Math.max(0, hitEnergy[i] - hitEnergy[i - 2] * 0.84);
        onset[i] = lowRise * 1.72 + wideRise * 0.86 + peakRise * 0.1;
      }
      const winN = Math.max(52, Math.round(0.82 / hopSec));
      const minFrameGap = Math.max(18, Math.round(0.215 / hopSec));
      const candidates = [];
      let sumO = 0;
      let sqO = 0;
      for (let i = 0; i < winN; i++) {
        const o = onset[i] || 0;
        sumO += o;
        sqO += o * o;
      }
      for (let f = winN + 4; f < nFrames - 4; f++) {
        const mean = sumO / winN;
        const std = Math.sqrt(Math.max(0, sqO / winN - mean * mean));
        const th = mean + std * 1.66 + lowRef * 38e-4;
        const o = onset[f];
        if (o > th && o >= onset[f - 1] && o > onset[f + 1]) {
          let peakF = f;
          let peakScore = o + lowEnergy[f] * 0.1;
          for (let pf = f - 2; pf <= f + 3; pf++) {
            const ps = (onset[pf] || 0) + (lowEnergy[pf] || 0) * 0.1;
            if (ps > peakScore) {
              peakScore = ps;
              peakF = pf;
            }
          }
          const lowTone = Math.min(2.6, bandAt(lowEnergy, peakF) / lowRef);
          const hitTone = Math.min(2.6, bandAt(hitEnergy, peakF) / hitRef);
          const lowRel = clamp01((bandAt(lowEnergy, peakF) - lowFloor) / Math.max(1e-4, lowCeil - lowFloor));
          const score = (o - th) / Math.max(6e-4, std + mean * 0.38 + lowRef * 0.012);
          if (score > 0.16 && (lowTone > 0.32 || lowRel > 0.22 || hitTone > 0.52)) {
            const cand = {
              frame: peakF,
              time: peakF * hopSec,
              score,
              lowTone,
              hitTone,
              lowRel,
              raw: o
            };
            cand.power = cand.score * 0.56 + Math.pow(clamp01((cand.lowTone - 0.22) / 1.42), 0.82) * 0.34 + Math.min(1.5, cand.hitTone) * 0.08 + cand.lowRel * 0.1;
            const last = candidates[candidates.length - 1];
            if (last && cand.frame - last.frame < minFrameGap) {
              if (cand.power > last.power) candidates[candidates.length - 1] = cand;
            } else {
              candidates.push(cand);
            }
          }
        }
        const old = onset[f - winN] || 0;
        const next = onset[f] || 0;
        sumO += next - old;
        sqO += next * next - old * old;
      }
      if (!candidates.length) {
        return {
          kicks: [],
          beats: [],
          pulseBeats: [],
          cameraBeats: [],
          duration: durationSec || nFrames * hopSec,
          visualBeatCount: 0,
          tempoSource: "podcast-dj-server-empty",
          analyzedAt: Date.now()
        };
      }
      const powers = candidates.map((c) => c.power);
      const p30 = percentile(powers, 0.3);
      const p50 = percentile(powers, 0.5);
      const p90 = Math.max(p50 + 1e-3, percentile(powers, 0.9));
      const p96 = Math.max(p90 + 1e-3, percentile(powers, 0.965));
      let strong = candidates.filter((c) => c.power >= p50 && c.lowTone > 0.34);
      if (strong.length < 16) strong = candidates.slice();
      function estimateStep(list) {
        if (!list || list.length < 3) return 0;
        const bin = 6e-3;
        const hist = {};
        const medGaps = [];
        for (let ai = 0; ai < list.length; ai++) {
          for (let bi = ai + 1; bi < list.length && bi < ai + 10; bi++) {
            const rawGap = list[bi].time - list[ai].time;
            if (rawGap < 0.24) continue;
            if (rawGap > 2.55) break;
            for (let div = 1; div <= 6; div++) {
              const g = rawGap / div;
              if (g < 0.31) break;
              if (g > 0.86) continue;
              const weight = Math.sqrt(Math.max(1e-3, list[ai].power * list[bi].power)) / Math.sqrt((bi - ai) * div);
              const key = Math.round(g / bin);
              hist[key] = (hist[key] || 0) + weight;
              medGaps.push(g);
            }
          }
        }
        let bestKey = null;
        let bestScore = 0;
        Object.keys(hist).forEach((k) => {
          const key = parseInt(k, 10);
          const score = (hist[key] || 0) + (hist[key - 1] || 0) * 0.72 + (hist[key + 1] || 0) * 0.72;
          if (score > bestScore) {
            bestScore = score;
            bestKey = key;
          }
        });
        if (bestKey != null) return bestKey * bin;
        return median(medGaps);
      }
      let globalStep = estimateStep(strong) || estimateStep(candidates) || 0.5;
      globalStep = clampRange(globalStep, 0.32, 0.86);
      function nearestCandidate(center, windowSec, startIdx) {
        let best = null;
        let bestScore = -Infinity;
        let j = startIdx || 0;
        while (j < candidates.length && candidates[j].time < center - windowSec) j++;
        for (let ni = j; ni < candidates.length && candidates[ni].time <= center + windowSec; ni++) {
          const dist = Math.abs(candidates[ni].time - center);
          const score = candidates[ni].power * (1 - dist / Math.max(1e-3, windowSec) * 0.42);
          if (score > bestScore) {
            best = candidates[ni];
            bestScore = score;
          }
        }
        return best;
      }
      function scorePhase(anchorTime, step) {
        let start = anchorTime;
        while (start - step > 0.05) start -= step;
        const end = Math.min(durationSec || nFrames * hopSec, 180);
        const win = Math.max(0.055, Math.min(0.125, step * 0.18));
        let score = 0;
        let count = 0;
        let cursor = 0;
        for (let gt = start; gt < end; gt += step) {
          while (cursor < candidates.length && candidates[cursor].time < gt - win) cursor++;
          let bestScore = 0;
          for (let pi = cursor; pi < candidates.length && candidates[pi].time <= gt + win; pi++) {
            const dist = Math.abs(candidates[pi].time - gt);
            const s = candidates[pi].power * (1 - dist / win * 0.44);
            if (s > bestScore) bestScore = s;
          }
          score += bestScore ? bestScore : -p30 * 0.08;
          count++;
        }
        return count ? score / count : -Infinity;
      }
      let phaseSource = strong.filter((c) => c.time < Math.min(durationSec || nFrames * hopSec, 180)).slice(0, 72);
      if (!phaseSource.length) phaseSource = strong.slice(0, 1);
      let bestAnchor = phaseSource[0] ? phaseSource[0].time : 0;
      let bestAnchorScore = -Infinity;
      for (let i = 0; i < phaseSource.length; i++) {
        const score = scorePhase(phaseSource[i].time, globalStep);
        if (score > bestAnchorScore) {
          bestAnchorScore = score;
          bestAnchor = phaseSource[i].time;
        }
      }
      const halfStep = globalStep * 0.5;
      if (halfStep >= 0.31) {
        const halfScore = scorePhase(bestAnchor, halfStep);
        if (halfScore > bestAnchorScore * 1.04) globalStep = halfStep;
      }
      let anchor = bestAnchor;
      while (anchor - globalStep > 0.05) anchor -= globalStep;
      const duration = durationSec || nFrames * hopSec;
      function estimateBarPhase(gridAnchor, step) {
        const sampleEnd = Math.min(duration, 180);
        const windowSec = Math.max(0.055, Math.min(0.13, step * 0.18));
        const scores = [];
        for (let offset2 = 0; offset2 < 4; offset2++) {
          let score = 0;
          let count = 0;
          for (let gridT = gridAnchor + offset2 * step; gridT < sampleEnd; gridT += step * 4) {
            const gridFrame = Math.max(0, Math.min(nFrames - 1, Math.round(gridT / hopSec)));
            const lowRel = clamp01((bandAt(lowEnergy, gridFrame) - lowFloor) / Math.max(1e-4, lowCeil - lowFloor));
            const hitRel = clamp01((bandAt(hitEnergy, gridFrame) - hitRef * 0.42) / Math.max(1e-4, hitRef * 0.58));
            const candidate = nearestCandidate(gridT, windowSec, 0);
            score += lowRel * 1.15 + hitRel * 0.28 + (candidate ? clampRange(candidate.power, 0, 4) * 0.04 : 0);
            count++;
          }
          scores.push(count ? score / count : 0);
        }
        let offset = 0;
        let best = -Infinity;
        let second = -Infinity;
        for (let index = 0; index < scores.length; index++) {
          if (scores[index] > best) {
            second = best;
            best = scores[index];
            offset = index;
          } else if (scores[index] > second) {
            second = scores[index];
          }
        }
        const confidence = Number.isFinite(best) && best > 0 ? clamp01((best - Math.max(0, second)) / Math.max(0.08, best)) : 0;
        return { offset, confidence: Number(confidence.toFixed(3)), scores: scores.map((value) => Number(value.toFixed(5))) };
      }
      const barPhase = estimateBarPhase(anchor, globalStep);
      const sectionLen = duration > 3600 ? 96 : 72;
      const sectionCount = Math.max(1, Math.ceil(duration / sectionLen));
      const sectionSteps = [];
      for (let si = 0; si < sectionCount; si++) {
        const t0 = si * sectionLen;
        const t1 = Math.min(duration, t0 + sectionLen);
        const seg = strong.filter((c) => c.time >= t0 && c.time < t1);
        const prevStep = sectionSteps.length ? sectionSteps[sectionSteps.length - 1] : globalStep;
        let localStep = estimateStep(seg) || prevStep || globalStep;
        if (prevStep) localStep = clampRange(localStep, prevStep * 0.94, prevStep * 1.06);
        if (globalStep) localStep = clampRange(localStep, globalStep * 0.86, globalStep * 1.14);
        sectionSteps.push(prevStep ? localStep * 0.3 + prevStep * 0.7 : localStep);
      }
      function stepAt(time) {
        const idx = Math.max(0, Math.min(sectionSteps.length - 1, Math.floor(time / sectionLen)));
        return sectionSteps[idx] || globalStep || 0.5;
      }
      const beats = [];
      let gridIndex = 0;
      let cursorIdx = 0;
      for (let gridT = anchor; gridT < duration - 0.04; ) {
        const localStep = stepAt(gridT) || globalStep || 0.5;
        const winSec = Math.max(0.06, Math.min(0.135, localStep * 0.2));
        while (cursorIdx < candidates.length && candidates[cursorIdx].time < gridT - winSec) cursorIdx++;
        const bestCand = nearestCandidate(gridT, winSec, cursorIdx);
        const gf = Math.max(0, Math.min(nFrames - 1, Math.round(gridT / hopSec)));
        const gridLow = bandAt(lowEnergy, gf);
        const gridHit = bandAt(hitEnergy, gf);
        const gridLowTone = Math.min(2.6, gridLow / lowRef);
        const gridHitTone = Math.min(2.6, gridHit / hitRef);
        const lowTone = bestCand ? Math.max(gridLowTone * 0.62, bestCand.lowTone) : gridLowTone;
        const hitTone = bestCand ? Math.max(gridHitTone * 0.62, bestCand.hitTone) : gridHitTone;
        const distPenalty = bestCand ? 1 - Math.min(1, Math.abs(bestCand.time - gridT) / winSec) * 0.26 : 0.54;
        const basePower = bestCand ? bestCand.power * distPenalty : gridLowTone * 0.25 + gridHitTone * 0.06;
        const powerRel = clamp01((basePower - p30 * 0.78) / Math.max(1e-3, p96 - p30 * 0.78));
        const lowRel = clamp01((gridLow - lowFloor) / Math.max(1e-4, lowCeil - lowFloor));
        const kickRel = clamp01(powerRel * 0.74 + lowRel * 0.22 + clamp01((hitTone - 0.26) / 1.7) * 0.04);
        const softGrid = !bestCand && lowRel < 0.2 || kickRel < 0.16;
        const slot = ((gridIndex - barPhase.offset) % 4 + 4) % 4;
        let combo = slot === 0 ? "downbeat" : slot === 1 ? "push" : slot === 2 ? "drop" : "rebound";
        if (kickRel > 0.84 && combo !== "downbeat") combo = "accent";
        const visualRel = kickRel > 0.76 ? 0.76 + (kickRel - 0.76) * 0.52 : kickRel;
        const downLift = combo === "downbeat" ? visualRel > 0.18 ? 0.016 + visualRel * 0.036 : visualRel * 0.028 : 0;
        const sectionGate = clamp01((kickRel - 0.1) / 0.58);
        let impact = Math.max(0.02, Math.min(0.88, 0.022 + Math.pow(visualRel, 1.62) * 0.86 + downLift));
        let strength = Math.max(0.12, Math.min(0.93, 0.13 + Math.pow(visualRel, 1.12) * 0.68 + downLift * 0.7));
        if (softGrid) {
          const softMul = combo === "downbeat" ? 0.48 : 0.3;
          impact *= softMul;
          strength *= 0.58 + sectionGate * 0.22;
        }
        const timingPull = bestCand ? 0.24 + clamp01((kickRel - 0.25) / 0.65) * 0.46 : 0;
        const sourceTime = bestCand ? gridT * (1 - timingPull) + bestCand.time * timingPull : gridT;
        const cameraActive = impact >= 0.13 || combo === "downbeat" && kickRel >= 0.14 || bestCand && kickRel >= 0.18;
        const lowMix = Math.max(0.42, Math.min(0.9, 0.52 + visualRel * 0.32 + lowTone * 0.035 - (combo === "accent" ? 0.1 : 0)));
        const bodyMix = Math.max(0.035, Math.min(0.54, 0.06 + visualRel * 0.12 + (combo === "push" ? 0.18 : 0) + (combo === "drop" ? 0.24 : 0)));
        const snapMix = Math.max(0.015, Math.min(0.62, 0.026 + (combo === "accent" ? 0.4 : 0) + (combo === "rebound" ? 0.08 : 0) + visualRel * 0.038));
        beats.push({
          time: sourceTime,
          strength,
          confidence: Math.max(0.44, Math.min(0.99, 0.46 + kickRel * 0.43 + (bestCand ? 0.08 : -0.03))),
          impact,
          primary: cameraActive,
          camera: cameraActive,
          pulse: impact > 0.16 || combo === "downbeat" && kickRel >= 0.18,
          tone: "podcast-dj-server-low-grid",
          low: lowMix,
          body: bodyMix,
          snap: snapMix,
          mass: Math.max(0.36, Math.min(0.94, lowMix * 0.72 + Math.pow(visualRel, 1.22) * 0.24)),
          sharpness: Math.max(0.03, Math.min(0.28, snapMix * 1.18)),
          combo,
          step: localStep,
          index: beats.length,
          dj: true,
          grid: true,
          kickOnly: true,
          server: true
        });
        gridIndex++;
        gridT += localStep;
      }
      const cameraBeats = beats.filter((b) => b.camera !== false);
      const pulseBeats = beats.filter((b) => b.pulse !== false && (b.impact >= 0.16 || b.combo === "downbeat")).map((b) => ({ time: b.time, strength: b.strength, impact: b.impact, combo: b.combo, low: b.low, body: b.body, snap: b.snap, dj: true }));
      return {
        kicks: beats.map((b) => b.time),
        beats,
        pulseBeats,
        cameraBeats,
        gridStep: globalStep,
        barPhase,
        sectionSteps,
        tempoSource: "podcast-dj-server-low-offline",
        duration,
        visualBeatCount: cameraBeats.length,
        analyzedAt: Date.now(),
        debug: {
          candidates: candidates.length,
          hopSec,
          lowRef,
          step: globalStep
        }
      };
    }
    async function decodePodcastDjEnergyRange(audioUrl, opts) {
      opts = opts || {};
      const { MPEGDecoder } = await import("mpg123-decoder");
      const decoder = new MPEGDecoder({ enableGapless: false });
      await decoder.ready;
      const durationHint = Math.max(0, Number(opts.durationSec) || 0);
      const hopSec = durationHint > 4200 ? 0.0125 : 0.01;
      const lowEnergy = [];
      const hitEnergy = [];
      let hp = null;
      let lp = null;
      let effectiveSr = 0;
      let sampleStep = 1;
      let hopSize = 0;
      let frameSum = 0;
      let framePeak = 0;
      let frameCount = 0;
      let effectiveSamples = 0;
      let chunks = 0;
      let decodedSamples = 0;
      const limitSec = Math.max(0, Number(opts.limitSec) || 0);
      function initFilters(sampleRate) {
        if (effectiveSr) return;
        sampleStep = sampleRate >= 44100 ? 4 : sampleRate >= 32e3 ? 3 : 2;
        effectiveSr = sampleRate / sampleStep;
        hopSize = Math.max(80, Math.floor(effectiveSr * hopSec));
        hp = makeBiquad("highpass", 32, 0.72, effectiveSr);
        lp = makeBiquad("lowpass", 178, 0.82, effectiveSr);
      }
      function pushFrame() {
        const count = Math.max(1, frameCount);
        lowEnergy.push(Math.sqrt(frameSum / count));
        hitEnergy.push(framePeak);
        frameSum = 0;
        framePeak = 0;
        frameCount = 0;
      }
      function processDecoded(result) {
        if (!result || !result.samplesDecoded || !result.channelData || !result.channelData.length) return;
        const sr = result.sampleRate || 44100;
        initFilters(sr);
        const left = result.channelData[0];
        const right = result.channelData[1];
        const n = Math.min(result.samplesDecoded, left ? left.length : 0, right ? right.length : left ? left.length : 0);
        decodedSamples += n;
        for (let i = 0; i < n; i += sampleStep) {
          const x = right ? ((left[i] || 0) + (right[i] || 0)) * 0.5 : left[i] || 0;
          const y = runBiquad(lp, runBiquad(hp, x));
          const ay = Math.abs(y);
          frameSum += y * y;
          if (ay > framePeak) framePeak = ay;
          frameCount++;
          effectiveSamples++;
          if (frameCount >= hopSize) pushFrame();
        }
      }
      try {
        const headers = {
          "User-Agent": opts.userAgent || DEFAULT_UA,
          "Referer": "https://music.163.com/"
        };
        if (opts.range) headers.Range = opts.range;
        const resp = await fetch(audioUrl, { headers });
        if (!resp.ok && resp.status !== 206) throw new Error("Audio fetch failed: " + resp.status);
        if (!resp.body) throw new Error("Audio response has no body");
        const reader = resp.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value || !value.length) continue;
          chunks++;
          processDecoded(decoder.decode(value instanceof Uint8Array ? value : new Uint8Array(value)));
          if (limitSec && effectiveSr && effectiveSamples / effectiveSr >= limitSec) {
            try {
              await reader.cancel();
            } catch (e) {
            }
            break;
          }
          if (chunks % 12 === 0) await new Promise((resolve) => setImmediate(resolve));
        }
        processDecoded(decoder.decode(new Uint8Array(0)));
        if (frameCount > 0) pushFrame();
      } finally {
        decoder.free();
      }
      return {
        lowEnergy,
        hitEnergy,
        hopSec,
        duration: effectiveSr ? effectiveSamples / effectiveSr : 0,
        decode: {
          chunks,
          decodedSamples,
          sampleRate: effectiveSr ? effectiveSr * sampleStep : 0,
          effectiveSampleRate: effectiveSr,
          frames: lowEnergy.length
        }
      };
    }
    async function analyzePodcastDjIntro(audioUrl, opts) {
      opts = opts || {};
      if (!audioUrl || !/^https?:\/\//i.test(audioUrl)) throw new Error("Invalid audio url");
      const requestedDuration = Math.max(0, Number(opts.durationSec) || 0);
      const introSec = clampRange(Number(opts.introSec) || 180, 90, 240);
      const decoded = await decodePodcastDjEnergyRange(audioUrl, {
        durationSec: introSec,
        userAgent: opts.userAgent,
        limitSec: introSec + 8
      });
      const frameLimit = Math.max(1, Math.min(decoded.lowEnergy.length, Math.ceil((introSec + 2) / Math.max(1e-3, decoded.hopSec || 0.01))));
      const lowEnergy = decoded.lowEnergy.slice(0, frameLimit);
      const hitEnergy = decoded.hitEnergy.slice(0, frameLimit);
      const mapDuration = Math.min(introSec, lowEnergy.length * decoded.hopSec);
      const map = buildBeatMapFromLowEnergy(lowEnergy, hitEnergy, decoded.hopSec, mapDuration);
      map.partial = true;
      map.partialUntilSec = mapDuration;
      map.fullDuration = requestedDuration || 0;
      map.tempoSource = "podcast-dj-server-intro-offline";
      map.decode = Object.assign({}, decoded.decode || {}, {
        intro: true,
        requestedDurationSec: requestedDuration,
        effectiveDurationSec: decoded.duration,
        partialUntilSec: mapDuration
      });
      map.debug = Object.assign({}, map.debug || {}, {
        intro: true,
        partialUntilSec: mapDuration
      });
      return map;
    }
    async function analyzePodcastDjRangeSamples(audioUrl, opts) {
      opts = opts || {};
      const duration = Math.max(0, Number(opts.durationSec) || 0);
      if (!duration) throw new Error("Long podcast analysis needs duration");
      let contentLength = 0;
      try {
        const head = await fetch(audioUrl, {
          method: "HEAD",
          headers: {
            "User-Agent": opts.userAgent || DEFAULT_UA,
            "Referer": "https://music.163.com/"
          }
        });
        contentLength = Number(head.headers.get("content-length") || 0) || 0;
      } catch (err) {
        contentLength = 0;
      }
      if (!contentLength) {
        return analyzePodcastDjStreamFull(audioUrl, opts);
      }
      const sampleCount = duration > 14400 ? 12 : duration > 9e3 ? 10 : 8;
      const sampleStarts = [];
      for (let i = 0; i < sampleCount; i++) {
        const pos = sampleCount === 1 ? 0 : i / (sampleCount - 1);
        const shaped = i === 0 ? 0 : i === sampleCount - 1 ? 0.88 : 0.08 + pos * 0.8;
        sampleStarts.push(duration * shaped);
      }
      const sampleWindow = duration > 14400 ? 82 : duration > 9e3 ? 88 : 96;
      const sampleMaps = [];
      let totalChunks = 0;
      let totalDecoded = 0;
      for (let i = 0; i < sampleStarts.length; i++) {
        const targetTime = Math.max(0, Math.min(duration - sampleWindow, sampleStarts[i]));
        const bytePerSec = contentLength / Math.max(1, duration);
        const prerollBytes = i === 0 ? 0 : Math.min(384 * 1024, Math.floor(bytePerSec * 4));
        const startByte = Math.max(0, Math.floor(targetTime * bytePerSec) - prerollBytes);
        const windowBytes = Math.max(768 * 1024, Math.floor(sampleWindow * bytePerSec) + prerollBytes + 128 * 1024);
        const endByte = Math.min(contentLength - 1, startByte + windowBytes);
        const approxOffset = startByte / contentLength * duration;
        const decoded = await decodePodcastDjEnergyRange(audioUrl, {
          durationSec: sampleWindow,
          userAgent: opts.userAgent,
          range: "bytes=" + startByte + "-" + endByte
        });
        totalChunks += decoded.decode.chunks || 0;
        totalDecoded += decoded.decode.decodedSamples || 0;
        const map = buildBeatMapFromLowEnergy(decoded.lowEnergy, decoded.hitEnergy, decoded.hopSec, decoded.duration || sampleWindow);
        if (map && map.visualBeatCount >= 8 && map.gridStep) {
          sampleMaps.push({ offset: approxOffset, map });
        }
      }
      if (!sampleMaps.length) {
        return {
          kicks: [],
          beats: [],
          pulseBeats: [],
          cameraBeats: [],
          duration,
          visualBeatCount: 0,
          tempoSource: "podcast-dj-server-range-empty",
          analyzedAt: Date.now()
        };
      }
      function phaseFromMap(map, baseStep) {
        const step = clampRange(baseStep || map.gridStep || 0.5, 0.32, 0.86);
        const beats2 = (map.cameraBeats && map.cameraBeats.length ? map.cameraBeats : map.beats || []).filter((b) => b && Number.isFinite(b.time) && b.time > 0.35);
        if (!beats2.length) return { phase: 0, step };
        let sx = 0;
        let sy = 0;
        let total = 0;
        for (let i = 0; i < beats2.length; i++) {
          const b = beats2[i];
          const impact = b.impact == null ? b.strength || 0.3 : b.impact;
          const w = 0.2 + Math.pow(Math.max(0, impact), 1.45);
          const phase = (b.time % step + step) % step;
          const angle2 = phase / step * Math.PI * 2;
          sx += Math.cos(angle2) * w;
          sy += Math.sin(angle2) * w;
          total += w;
        }
        if (total <= 0) return { phase: (beats2[0].time % step + step) % step, step };
        let angle = Math.atan2(sy / total, sx / total);
        if (angle < 0) angle += Math.PI * 2;
        return { phase: angle / (Math.PI * 2) * step, step };
      }
      const stepVotes = [];
      sampleMaps.forEach((s) => {
        const w = Math.max(1, Math.min(16, Math.round((s.map.visualBeatCount || 0) / 16)));
        for (let i = 0; i < w; i++) stepVotes.push(s.map.gridStep);
      });
      let globalStep = clampRange(median(stepVotes) || sampleMaps[0].map.gridStep || 0.5, 0.32, 0.86);
      const firstMap = sampleMaps[0].map;
      const firstBeat = (firstMap.cameraBeats || firstMap.beats || [])[0];
      let anchor = firstBeat && firstBeat.time ? firstBeat.time : 0;
      while (anchor - globalStep > 0.05) anchor -= globalStep;
      const profiles = sampleMaps.map((s) => {
        const beats2 = s.map.cameraBeats || s.map.beats || [];
        const impacts = beats2.map((b) => b.impact == null ? b.strength : b.impact).filter((v) => Number.isFinite(v));
        const activeImpacts = impacts.filter((v) => v >= 0.1);
        const avgImpact = activeImpacts.length ? activeImpacts.reduce((a, b) => a + b, 0) / activeImpacts.length : 0.16;
        const hiImpact = impacts.length ? percentile(impacts, 0.9, 4e3) : Math.max(0.55, avgImpact);
        const activity = beats2.length / Math.max(20, s.map.duration || 20);
        const phaseInfo = phaseFromMap(s.map, globalStep);
        return {
          time: s.offset,
          avg: clampRange(avgImpact * clampRange(activity / 1.65, 0.38, 1.05), 0.08, 0.72),
          hi: clampRange(hiImpact, 0.18, 0.96),
          activity: clampRange(activity / 1.65, 0.18, 1.12),
          step: globalStep,
          anchor: s.offset + (phaseInfo.phase || 0)
        };
      }).sort((a, b) => a.time - b.time);
      function profileAt(time) {
        if (profiles.length === 1) return profiles[0];
        let prev = profiles[0];
        let next = profiles[profiles.length - 1];
        for (let i = 0; i < profiles.length; i++) {
          if (profiles[i].time <= time) prev = profiles[i];
          if (profiles[i].time >= time) {
            next = profiles[i];
            break;
          }
        }
        if (prev === next) return prev;
        const mix = clamp01((time - prev.time) / Math.max(1, next.time - prev.time));
        return {
          time,
          avg: prev.avg + (next.avg - prev.avg) * mix,
          hi: prev.hi + (next.hi - prev.hi) * mix,
          activity: prev.activity + (next.activity - prev.activity) * mix,
          step: prev.step + (next.step - prev.step) * mix
        };
      }
      const beats = [];
      let gridIndex = 0;
      function pushRangeBeat(t, stepOverride) {
        const p = profileAt(t);
        const slot = gridIndex % 4;
        let combo = slot === 0 ? "downbeat" : slot === 1 ? "push" : slot === 2 ? "drop" : "rebound";
        const sectionEnergy = clamp01((p.avg - 0.055) / 0.54) * clampRange(p.activity || 0.5, 0.3, 1.1);
        const motion = (Math.sin(gridIndex * 1.618 + p.avg * 9.7) * 0.5 + Math.sin(gridIndex * 0.317) * 0.28) * (0.08 + sectionEnergy * 0.17);
        const rel = clamp01(0.12 + sectionEnergy * 0.7 + motion + (combo === "downbeat" ? 0.06 : 0));
        if (rel > 0.82 && combo !== "downbeat") combo = "accent";
        const visualRel = rel > 0.78 ? 0.78 + (rel - 0.78) * 0.5 : rel;
        const comboLift = combo === "downbeat" ? 0.1 * sectionEnergy : combo === "drop" ? 0.05 * sectionEnergy : combo === "accent" ? 0.075 * sectionEnergy : 0;
        const impact = clampRange(0.026 + Math.pow(visualRel, 1.48) * (0.42 + p.hi * 0.34) + comboLift, 0.02, 0.9);
        const strength = clampRange(0.15 + Math.pow(visualRel, 1.02) * 0.66 + comboLift * 0.68, 0.12, 0.93);
        const cameraActive = impact >= 0.105 || combo === "downbeat" && sectionEnergy >= 0.16;
        const low = clampRange(0.5 + visualRel * 0.32 + (combo === "downbeat" ? 0.05 * sectionEnergy : 0) - (combo === "accent" ? 0.12 : 0), 0.42, 0.9);
        const body = clampRange(0.06 + visualRel * 0.15 + (combo === "push" ? 0.22 * sectionEnergy : 0) + (combo === "drop" ? 0.3 * sectionEnergy : 0), 0.045, 0.56);
        const snap = clampRange(0.025 + visualRel * 0.035 + (combo === "accent" ? 0.4 * sectionEnergy : 0) + (combo === "rebound" ? 0.12 * sectionEnergy : 0), 0.02, 0.62);
        beats.push({
          time: t,
          strength,
          confidence: 0.68 + visualRel * 0.22,
          impact,
          primary: cameraActive,
          camera: cameraActive,
          pulse: impact > 0.16 || combo === "downbeat" && sectionEnergy >= 0.24,
          tone: "podcast-dj-server-range-grid",
          low,
          body,
          snap,
          mass: clampRange(low * 0.72 + Math.pow(visualRel, 1.22) * 0.24, 0.36, 0.94),
          sharpness: combo === "accent" ? 0.2 : 0.08,
          combo,
          step: stepOverride || p.step || globalStep,
          index: beats.length,
          dj: true,
          grid: true,
          kickOnly: true,
          server: true,
          sampled: true
        });
        gridIndex++;
      }
      for (let si = 0; si < profiles.length; si++) {
        const p = profiles[si];
        const start = si === 0 ? 0 : (profiles[si - 1].time + p.time) * 0.5;
        const end = si === profiles.length - 1 ? duration : (p.time + profiles[si + 1].time) * 0.5;
        const localStep = globalStep;
        let t = Number.isFinite(p.anchor) ? p.anchor : anchor;
        while (t - localStep > start) t -= localStep;
        while (t < start) t += localStep;
        for (; t < end - 0.04; t += localStep) pushRangeBeat(t, localStep);
      }
      const cameraBeats = beats.filter((b) => b.camera !== false);
      const pulseBeats = beats.filter((b) => b.pulse !== false && (b.impact >= 0.16 || b.combo === "downbeat")).map((b) => ({ time: b.time, strength: b.strength, impact: b.impact, combo: b.combo, low: b.low, body: b.body, snap: b.snap, dj: true }));
      return {
        kicks: beats.map((b) => b.time),
        beats,
        pulseBeats,
        cameraBeats,
        gridStep: globalStep,
        sectionSteps: profiles.map((p) => p.step),
        tempoSource: "podcast-dj-server-range-offline",
        duration,
        visualBeatCount: cameraBeats.length,
        analyzedAt: Date.now(),
        debug: {
          rangeSampled: true,
          samples: sampleMaps.length,
          profiles,
          contentLength,
          decode: { chunks: totalChunks, decodedSamples: totalDecoded }
        }
      };
    }
    async function analyzePodcastDjStream(audioUrl, opts) {
      opts = opts || {};
      if (!audioUrl || !/^https?:\/\//i.test(audioUrl)) throw new Error("Invalid audio url");
      const durationSec = Math.max(0, Number(opts.durationSec) || 0);
      if (durationSec > 3300 && durationSec <= FULL_STREAM_QUALITY_LIMIT_SEC) {
        try {
          const map = await analyzePodcastDjStreamFull(audioUrl, Object.assign({}, opts, { preferQualityFullStream: true }));
          map.debug = Object.assign({}, map.debug || {}, { fullStreamQuality: true, requestedDurationSec: durationSec });
          return map;
        } catch (err) {
          console.warn("[PodcastDjBeatmap] full-stream quality path failed, falling back to range:", err && err.message ? err.message : err);
          return analyzePodcastDjRangeSamples(audioUrl, opts);
        }
      }
      if (durationSec > FULL_STREAM_QUALITY_LIMIT_SEC) {
        return analyzePodcastDjRangeSamples(audioUrl, opts);
      }
      return analyzePodcastDjStreamFull(audioUrl, opts);
    }
    async function analyzePodcastDjStreamFull(audioUrl, opts) {
      opts = opts || {};
      const { MPEGDecoder } = await import("mpg123-decoder");
      const decoder = new MPEGDecoder({ enableGapless: false });
      await decoder.ready;
      const durationHint = Math.max(0, Number(opts.durationSec) || 0);
      const hopSec = durationHint > 9e3 ? 0.0125 : 0.01;
      const lowEnergy = [];
      const hitEnergy = [];
      let hp = null;
      let lp = null;
      let effectiveSr = 0;
      let sampleStep = 1;
      let hopSize = 0;
      let frameSum = 0;
      let framePeak = 0;
      let frameCount = 0;
      let effectiveSamples = 0;
      let chunks = 0;
      let decodedSamples = 0;
      function initFilters(sampleRate) {
        if (effectiveSr) return;
        sampleStep = sampleRate >= 44100 ? 4 : sampleRate >= 32e3 ? 3 : 2;
        effectiveSr = sampleRate / sampleStep;
        hopSize = Math.max(80, Math.floor(effectiveSr * hopSec));
        hp = makeBiquad("highpass", 32, 0.72, effectiveSr);
        lp = makeBiquad("lowpass", 178, 0.82, effectiveSr);
      }
      function pushFrame() {
        const count = Math.max(1, frameCount);
        lowEnergy.push(Math.sqrt(frameSum / count));
        hitEnergy.push(framePeak);
        frameSum = 0;
        framePeak = 0;
        frameCount = 0;
      }
      function processDecoded(result) {
        if (!result || !result.samplesDecoded || !result.channelData || !result.channelData.length) return;
        const sr = result.sampleRate || 44100;
        initFilters(sr);
        const left = result.channelData[0];
        const right = result.channelData[1];
        const n = Math.min(result.samplesDecoded, left ? left.length : 0, right ? right.length : left ? left.length : 0);
        decodedSamples += n;
        for (let i = 0; i < n; i += sampleStep) {
          const x = right ? ((left[i] || 0) + (right[i] || 0)) * 0.5 : left[i] || 0;
          const y = runBiquad(lp, runBiquad(hp, x));
          const ay = Math.abs(y);
          frameSum += y * y;
          if (ay > framePeak) framePeak = ay;
          frameCount++;
          effectiveSamples++;
          if (frameCount >= hopSize) pushFrame();
        }
      }
      try {
        const resp = await fetch(audioUrl, {
          headers: {
            "User-Agent": opts.userAgent || DEFAULT_UA,
            "Referer": "https://music.163.com/"
          }
        });
        if (!resp.ok || !resp.body) throw new Error("Audio fetch failed: " + resp.status);
        const reader = resp.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value || !value.length) continue;
          chunks++;
          processDecoded(decoder.decode(value instanceof Uint8Array ? value : new Uint8Array(value)));
          if (chunks % 12 === 0) await new Promise((resolve) => setImmediate(resolve));
        }
        const tail = decoder.decode(new Uint8Array(0));
        processDecoded(tail);
        if (frameCount > 0) pushFrame();
      } finally {
        decoder.free();
      }
      const effectiveDuration = effectiveSr ? effectiveSamples / effectiveSr : 0;
      const duration = effectiveDuration || durationHint;
      const map = buildBeatMapFromLowEnergy(lowEnergy, hitEnergy, hopSec, duration);
      map.decode = {
        chunks,
        decodedSamples,
        sampleRate: effectiveSr ? effectiveSr * sampleStep : 0,
        effectiveSampleRate: effectiveSr,
        frames: lowEnergy.length,
        requestedDurationSec: durationHint,
        effectiveDurationSec: effectiveDuration,
        fullStreamQuality: !!opts.preferQualityFullStream
      };
      return map;
    }
    module2.exports = {
      analyzePodcastDjStream,
      analyzePodcastDjIntro,
      buildBeatMapFromLowEnergy
    };
  }
});

// src/analysis/profile-builder.cjs
var require_profile_builder = __commonJS({
  "src/analysis/profile-builder.cjs"(exports2, module2) {
    "use strict";
    var clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, Number(value) || 0));
    var db = (value) => 20 * Math.log10(Math.max(1e-9, Number(value) || 0));
    function median(values) {
      if (!values.length) return 0;
      const sorted = values.slice().sort((a, b) => a - b);
      return sorted[Math.floor(sorted.length / 2)];
    }
    function percentile(values, p) {
      if (!values.length) return 0;
      const sorted = values.slice().sort((a, b) => a - b);
      return sorted[Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * p)))];
    }
    function normalizeTempo(bpm) {
      bpm = Number(bpm) || 0;
      if (!bpm) return 0;
      while (bpm < 72) bpm *= 2;
      while (bpm > 144) bpm /= 2;
      return bpm;
    }
    function eventTime(event) {
      return typeof event === "number" ? event : Number(event?.time);
    }
    function tempoProfile(map, start, end) {
      const beats = (map?.beats?.length ? map.beats : map?.pulseBeats) || [], gaps = [], confidences = [];
      let previous = 0;
      for (const beat of beats) {
        const time = eventTime(beat);
        if (!Number.isFinite(time) || time < start || time > end) continue;
        if (previous) {
          let gap = time - previous;
          while (gap < 0.34) gap *= 2;
          while (gap > 1.1) gap *= 0.5;
          if (gap >= 0.34 && gap <= 1.1) gaps.push(gap);
        }
        if (Number.isFinite(Number(beat?.confidence))) confidences.push(Number(beat.confidence));
        previous = time;
      }
      if (gaps.length < 3) {
        const step2 = Number(map?.gridStep) || 0;
        return { bpm: normalizeTempo(step2 ? 60 / step2 : 0), step: step2, confidence: gaps.length ? 0.35 : 0.18, beatCount: gaps.length + 1, variation: 1 };
      }
      const step = median(gaps), deviations = gaps.map((gap) => Math.abs(gap - step)), variation = median(deviations) / Math.max(1e-3, step);
      return { bpm: normalizeTempo(60 / step), step, confidence: clamp((1 - variation * 8) * 0.72 + clamp(gaps.length / 24) * 0.18 + (median(confidences) || 0.5) * 0.1), beatCount: gaps.length + 1, variation };
    }
    function tempoFromEnergy(decoded, start, end, fallback) {
      const hop = Number(decoded.hopSec) || 0.01, source = decoded.hitEnergy || decoded.lowEnergy || [], from = Math.max(1, Math.floor(start / hop)), to = Math.min(source.length - 1, Math.ceil(end / hop));
      if (to - from < 300) return fallback;
      const novelty = [];
      let slow = 0;
      for (let index = from; index <= to; index++) {
        const value = Number(source[index]) || 0;
        slow = slow * 0.94 + value * 0.06;
        novelty.push(Math.max(0, value - slow * 0.82));
      }
      const minLag = Math.round(0.34 / hop), maxLag = Math.round(0.84 / hop), scores = [];
      let best = { lag: 0, score: 0 };
      for (let lag = minLag; lag <= maxLag; lag++) {
        let sum = 0, left = 0, right = 0;
        for (let index = lag; index < novelty.length; index++) {
          const a = novelty[index], b = novelty[index - lag];
          sum += a * b;
          left += a * a;
          right += b * b;
        }
        const score = sum / Math.sqrt(Math.max(1e-12, left * right));
        scores.push(score);
        if (score > best.score) best = { lag, score };
      }
      const baseline = median(scores), contrast = best.score > 0 ? clamp((best.score - baseline) / Math.max(0.02, best.score), 0, 1) : 0, confidence = clamp(best.score * 0.6 + contrast * 0.4, 0, 1);
      if (!best.lag || confidence < Math.max(0.32, (Number(fallback?.confidence) || 0) * 0.72)) return fallback;
      const step = best.lag * hop, bpm = normalizeTempo(60 / step);
      return { bpm, step: 60 / bpm, confidence: Number(Math.max(confidence, fallback?.confidence * 0.55 || 0).toFixed(3)), beatCount: Math.round((end - start) / (60 / bpm)), variation: Number((1 - confidence).toFixed(3)), source: "edge-energy" };
    }
    function aggregateEnergy(decoded, integratedLufs) {
      const { fullEnergy = [], lowEnergy = [], vocalEnergy = [], hopSec = 0.01 } = decoded, group = Math.max(1, Math.round(0.25 / hopSec)), points = [];
      const globalRms = Math.sqrt(fullEnergy.reduce((sum, value) => sum + value * value, 0) / Math.max(1, fullEnergy.length));
      const fallbackLufs = db(globalRms) - 0.7, referenceLufs = Number.isFinite(integratedLufs) ? integratedLufs : fallbackLufs, calibration = referenceLufs - db(globalRms);
      for (let offset = 0; offset < fullEnergy.length; offset += group) {
        const end = Math.min(fullEnergy.length, offset + group);
        let fullSq = 0, lowSq = 0, vocalSq = 0, peak = 0;
        for (let index = offset; index < end; index++) {
          const full2 = fullEnergy[index] || 0, low2 = lowEnergy[index] || 0, vocal2 = vocalEnergy[index] || 0;
          fullSq += full2 * full2;
          lowSq += low2 * low2;
          vocalSq += vocal2 * vocal2;
          peak = Math.max(peak, decoded.framePeaks?.[index] || 0);
        }
        const count = Math.max(1, end - offset), full = Math.sqrt(fullSq / count), low = Math.sqrt(lowSq / count), vocal = Math.sqrt(vocalSq / count);
        const loudness = db(full) + calibration, activity = clamp((loudness - (referenceLufs - 34)) / 28), vocalRatio = vocal / Math.max(1e-7, vocal + low * 0.8);
        points.push({ time: (offset + (end - offset) / 2) * hopSec, loudness: Number(loudness.toFixed(2)), activity: Number(activity.toFixed(3)), vocal: Number((clamp((vocalRatio - 0.28) * 1.75) * activity).toFixed(3)), low: Number(clamp(low / Math.max(1e-7, full)).toFixed(3)), peak: Number(peak.toFixed(5)) });
      }
      return { points, referenceLufs, globalRms };
    }
    function silenceSegments(points, referenceLufs, duration) {
      const threshold = Math.max(-62, referenceLufs - 30), segments = [];
      let start = null;
      for (let index = 0; index <= points.length; index++) {
        const point = points[index], silent = point && point.loudness < threshold;
        if (silent && start === null) start = Math.max(0, point.time - 0.125);
        if (!silent && start !== null) {
          const end = point ? point.time - 0.125 : duration;
          if (end - start >= 0.35) segments.push({ start: Number(start.toFixed(3)), end: Number(end.toFixed(3)), duration: Number((end - start).toFixed(3)) });
          start = null;
        }
      }
      return segments;
    }
    function pointAt(points, time) {
      if (!points.length) return { loudness: -60, activity: 0, vocal: 0, low: 0, peak: 0 };
      const index = Math.max(0, Math.min(points.length - 1, Math.round(time / 0.25 - 0.5)));
      return points[index];
    }
    function windowMean(points, start, end, key, fallback = 0) {
      let sum = 0, count = 0;
      for (const point of points) {
        if (point.time < start || point.time > end) continue;
        sum += Number(point[key]) || 0;
        count++;
      }
      return count ? sum / count : fallback;
    }
    function regionStats(points, start, end) {
      const selected = points.filter((point) => point.time >= start && point.time <= end), active = selected.filter((point) => point.activity > 0.08);
      const source = active.length ? active : selected;
      return { lufs: Number((median(source.map((point) => point.loudness)) || -60).toFixed(2)), vocal: Number((source.reduce((sum, point) => sum + point.vocal, 0) / Math.max(1, source.length)).toFixed(3)), activity: Number((source.reduce((sum, point) => sum + point.activity, 0) / Math.max(1, source.length)).toFixed(3)), peak: Number(Math.max(0, ...source.map((point) => point.peak)).toFixed(5)) };
    }
    function findStructure(points, referenceLufs, duration, silences) {
      const activeThreshold = referenceLufs - 10;
      let introEnd = Math.min(12, duration * 0.08), outroStart = Math.max(introEnd, duration - Math.min(12, duration * 0.08));
      for (let index = 0; index < points.length - 4; index++) {
        const window = points.slice(index, index + 4);
        if (window.every((point) => point.loudness > activeThreshold && point.activity > 0.32)) {
          introEnd = Math.max(1, window[0].time);
          break;
        }
      }
      for (let index = points.length - 4; index >= 0; index--) {
        const window = points.slice(index, index + 4);
        if (window.every((point) => point.loudness > activeThreshold && point.activity > 0.32)) {
          outroStart = Math.min(duration - 1, window.at(-1).time);
          break;
        }
      }
      if (outroStart < introEnd) outroStart = Math.max(introEnd, duration - 4);
      const sections = [{ type: "intro", start: 0, end: Number(introEnd.toFixed(2)) }];
      silences.filter((segment) => segment.start > introEnd + 3 && segment.end < outroStart - 3 && segment.duration >= 0.75).slice(0, 6).forEach((segment) => sections.push({ type: "break", start: segment.start, end: segment.end }));
      sections.push({ type: "body", start: Number(introEnd.toFixed(2)), end: Number(outroStart.toFixed(2)) }, { type: "outro", start: Number(outroStart.toFixed(2)), end: Number(duration.toFixed(2)) });
      return sections.sort((a, b) => a.start - b.start);
    }
    function transitionCandidates(map, points, start, end, limit = 96) {
      const beats = (map?.beats?.length ? map.beats : map?.pulseBeats) || [];
      return beats.map((beat, index) => ({ beat, time: eventTime(beat), index })).filter((item) => Number.isFinite(item.time) && item.time >= start && item.time <= end).map((item) => {
        const point = pointAt(points, item.time), beforeStart = Math.max(start, item.time - 2.5), afterEnd = Math.min(end, item.time + 3.5), vocalBefore = windowMean(points, beforeStart, item.time, "vocal", point.vocal), vocalAfter = windowMean(points, item.time, afterEnd, "vocal", point.vocal), activityBefore = windowMean(points, beforeStart, item.time, "activity", point.activity), activityAfter = windowMean(points, item.time, afterEnd, "activity", point.activity), activityTrend = clamp(activityAfter - activityBefore, -1, 1), vocalTrend = clamp(vocalAfter - vocalBefore, -1, 1), boundaryStrength = clamp(Math.abs(activityTrend) * 0.65 + Math.abs(vocalTrend) * 0.35), accent = !!(item.beat?.combo === "downbeat" || item.beat?.combo === "drop" || item.beat?.primary);
        return { time: Number(item.time.toFixed(4)), strength: Number(clamp(Math.max(Number(item.beat?.strength) || 0, Number(item.beat?.impact) || 0) + (accent ? 0.12 : 0), 0, 1.2).toFixed(3)), accent, vocal: point.vocal, loudness: point.loudness, activity: point.activity, vocalBefore: Number(vocalBefore.toFixed(3)), vocalAfter: Number(vocalAfter.toFixed(3)), activityBefore: Number(activityBefore.toFixed(3)), activityAfter: Number(activityAfter.toFixed(3)), activityTrend: Number(activityTrend.toFixed(3)), vocalTrend: Number(vocalTrend.toFixed(3)), boundaryStrength: Number(boundaryStrength.toFixed(3)) };
      }).sort((a, b) => b.accent - a.accent || b.strength - a.strength).slice(0, limit).sort((a, b) => a.time - b.time);
    }
    function createTransitionProfile(decoded, map, loudness = {}) {
      const duration = Math.max(0, Number(decoded.duration) || Number(map?.duration) || 0), edge = Math.min(60, duration);
      const integratedLufs = Number(loudness.integratedLufs), truePeakDb = Number(loudness.truePeakDb), loudnessRange = Number(loudness.loudnessRange);
      const aggregate = aggregateEnergy(decoded, Number.isFinite(integratedLufs) ? integratedLufs : void 0), points = aggregate.points;
      const silences = silenceSegments(points, aggregate.referenceLufs, duration), intro = regionStats(points, 0, edge), outro = regionStats(points, Math.max(0, duration - edge), duration);
      const introTempo = tempoFromEnergy(decoded, 0, edge, tempoProfile(map, 0, edge)), outroTempo = tempoFromEnergy(decoded, Math.max(0, duration - edge), duration, tempoProfile(map, Math.max(0, duration - edge), duration)), mapConfidence = clamp(Number(map?.confidence) || 0.5);
      const profileConfidence = clamp(mapConfidence * 0.45 + introTempo.confidence * 0.25 + outroTempo.confidence * 0.3);
      return {
        version: 2,
        duration: Number(duration.toFixed(3)),
        confidence: Number(profileConfidence.toFixed(3)),
        loudness: { integratedLufs: Number((Number.isFinite(integratedLufs) ? integratedLufs : aggregate.referenceLufs).toFixed(2)), truePeakDb: Number((Number.isFinite(truePeakDb) ? truePeakDb : db(Math.max(1e-7, decoded.samplePeak || 0))).toFixed(2)), range: Number((Number.isFinite(loudnessRange) ? loudnessRange : percentile(points.map((point) => point.loudness), 0.9) - percentile(points.map((point) => point.loudness), 0.1)).toFixed(2)), intro, outro },
        tempo: { intro: introTempo, outro: outroTempo },
        silences,
        sections: findStructure(points, aggregate.referenceLufs, duration, silences),
        candidates: { intro: transitionCandidates(map, points, 0, edge), outro: transitionCandidates(map, points, Math.max(0, duration - edge), duration) },
        edgeSeconds: edge
      };
    }
    module2.exports = { createTransitionProfile, helpers: { aggregateEnergy, tempoProfile, tempoFromEnergy, regionStats, normalizeTempo, db, clamp } };
  }
});

// src/analysis/analysis-service.cjs
var require_analysis_service = __commonJS({
  "src/analysis/analysis-service.cjs"(exports2, module2) {
    "use strict";
    var fs = require("fs");
    var path2 = require("path");
    var crypto = require("crypto");
    var { spawn } = require("child_process");
    var { buildBeatMapFromLowEnergy } = require_beat_analyzer();
    var { createTransitionProfile } = require_profile_builder();
    var { ANALYSIS_CACHE_VERSION } = require_constants();
    var CACHE_VERSION = ANALYSIS_CACHE_VERSION;
    var DEFAULT_CACHE_LIMIT_BYTES = 512 * 1024 * 1024;
    function createAutomixAnalysisService({ ffmpegPath, isAllowed, isDsdFile, cacheDir, maxCacheBytes = () => DEFAULT_CACHE_LIMIT_BYTES, spawnProcess = spawn }) {
      const jobs = /* @__PURE__ */ new Map();
      let anonymousSerial = 0, pruneChain = Promise.resolve();
      async function writeJsonAtomic(file, value) {
        const temporary = `${file}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`;
        try {
          await fs.promises.writeFile(temporary, value, "utf8");
          await fs.promises.rename(temporary, file);
        } finally {
          await fs.promises.unlink(temporary).catch(() => {
          });
        }
      }
      function cacheLimit() {
        const value = Number(typeof maxCacheBytes === "function" ? maxCacheBytes() : maxCacheBytes);
        return Number.isFinite(value) && value >= 0 ? Math.floor(value) : DEFAULT_CACHE_LIMIT_BYTES;
      }
      async function inspectCache() {
        const directory = path2.resolve(cacheDir()), files = [];
        let sizeBytes = 0;
        try {
          const entries = await fs.promises.readdir(directory, { withFileTypes: true });
          for (const entry of entries) {
            if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
            const file = path2.join(directory, entry.name);
            try {
              const stat = await fs.promises.stat(file);
              files.push({ file, size: stat.size, mtime: stat.mtimeMs });
              sizeBytes += stat.size;
            } catch {
            }
          }
        } catch (error) {
          if (error?.code !== "ENOENT") throw error;
        }
        return { directory, maxBytes: cacheLimit(), sizeBytes, fileCount: files.length, files };
      }
      async function cacheInfo() {
        const info = await inspectCache();
        return { directory: info.directory, maxBytes: info.maxBytes, sizeBytes: info.sizeBytes, fileCount: info.fileCount };
      }
      async function pruneCache(protectedFiles = []) {
        const protectedSet = new Set(protectedFiles.map((file) => path2.resolve(file))), info = await inspectCache();
        let sizeBytes = info.sizeBytes, deletedFiles = 0, deletedBytes = 0;
        info.files.sort((a, b) => a.mtime - b.mtime);
        for (const item of info.files) {
          if (sizeBytes <= info.maxBytes) break;
          if (protectedSet.has(path2.resolve(item.file))) continue;
          try {
            await fs.promises.unlink(item.file);
            sizeBytes -= item.size;
            deletedBytes += item.size;
            deletedFiles++;
          } catch {
          }
        }
        return { directory: info.directory, maxBytes: info.maxBytes, sizeBytes, fileCount: Math.max(0, info.fileCount - deletedFiles), deletedFiles, deletedBytes };
      }
      function schedulePrune(protectedFiles = []) {
        pruneChain = pruneChain.catch(() => {
        }).then(() => pruneCache(protectedFiles));
        return pruneChain;
      }
      function makeBiquad(type, freq, q, sampleRate) {
        freq = Math.max(8, Math.min(freq, sampleRate * 0.45));
        const w0 = 2 * Math.PI * freq / sampleRate, cos = Math.cos(w0), sin = Math.sin(w0), alpha = sin / (2 * (q || 0.707));
        let b0, b1, b2;
        if (type === "highpass") {
          b0 = (1 + cos) * 0.5;
          b1 = -(1 + cos);
          b2 = (1 + cos) * 0.5;
        } else {
          b0 = (1 - cos) * 0.5;
          b1 = 1 - cos;
          b2 = (1 - cos) * 0.5;
        }
        const a0 = 1 + alpha, inv = 1 / a0;
        return { b0: b0 * inv, b1: b1 * inv, b2: b2 * inv, a1: -2 * cos * inv, a2: (1 - alpha) * inv, x1: 0, x2: 0, y1: 0, y2: 0 };
      }
      function runBiquad(state, input) {
        const output = state.b0 * input + state.b1 * state.x1 + state.b2 * state.x2 - state.a1 * state.y1 - state.a2 * state.y2;
        state.x2 = state.x1;
        state.x1 = input;
        state.y2 = state.y1;
        state.y1 = output;
        return output;
      }
      function parseLoudness(log, samplePeak, fullEnergy) {
        const integrated = [...log.matchAll(/I:\s*(-?[\d.]+)\s*LUFS/g)].at(-1), range = [...log.matchAll(/LRA:\s*([\d.]+)\s*LU/g)].at(-1), peak = [...log.matchAll(/Peak:\s*(-?[\d.]+)\s*dBFS/g)].at(-1);
        const rms = Math.sqrt(fullEnergy.reduce((sum, value) => sum + value * value, 0) / Math.max(1, fullEnergy.length));
        return { integratedLufs: integrated ? Number(integrated[1]) : 20 * Math.log10(Math.max(1e-9, rms)) - 0.7, loudnessRange: range ? Number(range[1]) : 0, truePeakDb: peak ? Number(peak[1]) : 20 * Math.log10(Math.max(1e-9, samplePeak)) };
      }
      function decodeAudioProfile(input, durationSec, record, start = 0, length = durationSec) {
        return new Promise((resolve, reject) => {
          const sampleRate = durationSec > 900 ? 4e3 : 8e3, hopSec = 0.01, hopSize = Math.round(sampleRate * hopSec), limit = Math.min(7200, Math.max(0, Number(length) || 0));
          const args = ["-hide_banner", "-nostats", "-loglevel", "info"];
          if (start > 0) args.push("-ss", start.toFixed(3));
          args.push("-i", input);
          if (limit > 0) args.push("-t", limit.toFixed(3));
          args.push("-filter:a", "ebur128=peak=true:framelog=quiet", "-map", "0:a:0", "-vn", "-ac", "1", "-ar", String(sampleRate), "-f", "f32le", "pipe:1");
          const child = spawnProcess(ffmpegPath(), args, { windowsHide: true });
          record.child = child;
          const lowEnergy = [], hitEnergy = [], vocalEnergy = [], fullEnergy = [], framePeaks = [];
          const lowHp = makeBiquad("highpass", 32, 0.72, sampleRate), lowLp = makeBiquad("lowpass", 180, 0.82, sampleRate), vocalHp = makeBiquad("highpass", 180, 0.72, sampleRate), vocalLp = makeBiquad("lowpass", 3400, 0.72, sampleRate);
          let carry = Buffer.alloc(0), lowSq = 0, vocalSq = 0, fullSq = 0, framePeak = 0, lowPeak = 0, frameCount = 0, samples = 0, samplePeak = 0, log = "", settled = false;
          const settle = (error, value) => {
            if (settled) return;
            settled = true;
            record.child = null;
            error ? reject(error) : resolve(value);
          };
          const pushFrame = () => {
            const count = Math.max(1, frameCount);
            lowEnergy.push(Math.sqrt(lowSq / count));
            vocalEnergy.push(Math.sqrt(vocalSq / count));
            fullEnergy.push(Math.sqrt(fullSq / count));
            hitEnergy.push(lowPeak);
            framePeaks.push(framePeak);
            lowSq = vocalSq = fullSq = framePeak = lowPeak = frameCount = 0;
          };
          child.stdout.on("data", (chunk) => {
            const data = carry.length ? Buffer.concat([carry, chunk]) : chunk, bytes = data.length - data.length % 4;
            for (let offset = 0; offset < bytes; offset += 4) {
              const inputSample = data.readFloatLE(offset), absolute = Math.abs(inputSample), low = runBiquad(lowLp, runBiquad(lowHp, inputSample)), vocal = runBiquad(vocalLp, runBiquad(vocalHp, inputSample));
              lowSq += low * low;
              vocalSq += vocal * vocal;
              fullSq += inputSample * inputSample;
              framePeak = Math.max(framePeak, absolute);
              lowPeak = Math.max(lowPeak, Math.abs(low));
              samplePeak = Math.max(samplePeak, absolute);
              frameCount++;
              samples++;
              if (frameCount >= hopSize) pushFrame();
            }
            carry = bytes < data.length ? data.subarray(bytes) : Buffer.alloc(0);
          });
          child.stderr.on("data", (chunk) => {
            if (log.length < 2e6) log += chunk.toString();
          });
          child.on("error", (error) => settle(error));
          child.on("close", (code) => {
            if (record.cancelled) return settle(Object.assign(new Error("AutoMix analysis cancelled"), { name: "AbortError" }));
            if (code !== 0) return settle(new Error(log || `AutoMix FFmpeg ${code}`));
            if (frameCount) pushFrame();
            const decoded = { lowEnergy, hitEnergy, vocalEnergy, fullEnergy, framePeaks, hopSec, duration: samples / sampleRate, samplePeak, offset: start };
            decoded.loudness = parseLoudness(log, samplePeak, fullEnergy);
            settle(null, decoded);
          });
        });
      }
      function decorateMap(map, duration, source) {
        map.version = 4;
        map.duration = duration || map.duration || 0;
        map.tempo = map.gridStep ? 60 / map.gridStep : 0;
        map.confidence = Math.min(1, Math.max(0.18, (map.visualBeatCount || 0) / Math.max(16, (map.duration || 1) * 0.8)));
        map.tempoSource = source;
        map.component = "automix/rhythm/beat-analyzer";
        return map;
      }
      function buildFullPayload(decoded, duration) {
        const map = decorateMap(buildBeatMapFromLowEnergy(decoded.lowEnergy, decoded.hitEnergy, decoded.hopSec, decoded.duration || duration), decoded.duration || duration, "luma-offline-full");
        if (!map?.beats?.length) throw new Error("\u8282\u62CD\u5206\u6790\u5668\u672A\u68C0\u6D4B\u5230\u7A33\u5B9A\u8282\u62CD");
        return { map, profile: createTransitionProfile(decoded, map, decoded.loudness) };
      }
      function shiftEvent(event, offset) {
        return typeof event === "number" ? event + offset : { ...event, time: Number(event.time) + offset };
      }
      function shiftMap(map, offset, duration) {
        const shifted = { ...map, duration };
        for (const key of ["beats", "pulseBeats", "cameraBeats"]) shifted[key] = (map[key] || []).map((event) => shiftEvent(event, offset));
        shifted.kicks = (map.kicks || []).map((time) => Number(time) + offset);
        return shifted;
      }
      function edgeIntegratedLufs(first, second) {
        const a = 10 ** ((Number(first) || -60) / 10), b = 10 ** ((Number(second) || -60) / 10);
        return 10 * Math.log10(Math.max(1e-9, (a + b) / 2));
      }
      async function buildTransitionPayload(filePath, duration, record) {
        if (!duration || duration <= 74) return buildFullPayload(await decodeAudioProfile(filePath, duration, record), duration);
        const edge = Math.min(62, duration / 2), outroOffset = Math.max(0, duration - edge), introDecoded = await decodeAudioProfile(filePath, duration, record, 0, edge), outroDecoded = await decodeAudioProfile(filePath, duration, record, outroOffset, edge);
        const introMap = decorateMap(buildBeatMapFromLowEnergy(introDecoded.lowEnergy, introDecoded.hitEnergy, introDecoded.hopSec, introDecoded.duration), introDecoded.duration, "luma-edge-intro"), outroLocalMap = decorateMap(buildBeatMapFromLowEnergy(outroDecoded.lowEnergy, outroDecoded.hitEnergy, outroDecoded.hopSec, outroDecoded.duration), outroDecoded.duration, "luma-edge-outro"), outroMap = shiftMap(outroLocalMap, outroOffset, duration);
        if (!introMap.beats?.length || !outroMap.beats?.length) throw new Error("\u9996\u5C3E\u8FC7\u6E21\u533A\u672A\u68C0\u6D4B\u5230\u7A33\u5B9A\u8282\u62CD");
        const merge = (key) => [...introMap[key] || [], ...outroMap[key] || []].sort((a, b) => (typeof a === "number" ? a : a.time) - (typeof b === "number" ? b : b.time)), steps = [introMap.gridStep, outroLocalMap.gridStep].map(Number).filter((value) => value > 0), gridStep = steps.reduce((sum, value) => sum + value, 0) / Math.max(1, steps.length), map = decorateMap({ gridStep, beats: merge("beats"), pulseBeats: merge("pulseBeats"), cameraBeats: merge("cameraBeats"), kicks: merge("kicks"), visualBeatCount: (introMap.visualBeatCount || 0) + (outroMap.visualBeatCount || 0), edgeOnly: true }, duration, "luma-transition-edges");
        map.confidence = Math.sqrt(introMap.confidence * outroLocalMap.confidence);
        const introProfile = createTransitionProfile(introDecoded, introMap, introDecoded.loudness), outroProfile = createTransitionProfile(outroDecoded, outroLocalMap, outroDecoded.loudness), shiftCandidate = (candidate) => ({ ...candidate, time: candidate.time + outroOffset }), shiftSegment = (segment) => ({ ...segment, start: segment.start + outroOffset, end: segment.end + outroOffset }), introEnd = Math.min(edge, introProfile.sections.find((section) => section.type === "intro")?.end || Math.min(8, edge)), outroStart = outroOffset + (outroProfile.sections.find((section) => section.type === "outro")?.start || Math.max(0, edge - 8)), integratedLufs = edgeIntegratedLufs(introProfile.loudness.integratedLufs, outroProfile.loudness.integratedLufs);
        const profile = { version: 2, duration, confidence: Number(Math.sqrt(introProfile.confidence * outroProfile.confidence).toFixed(3)), loudness: { integratedLufs: Number(integratedLufs.toFixed(2)), truePeakDb: Math.max(introProfile.loudness.truePeakDb, outroProfile.loudness.truePeakDb), range: Math.max(introProfile.loudness.range, outroProfile.loudness.range), intro: introProfile.loudness.intro, outro: outroProfile.loudness.outro }, tempo: { intro: introProfile.tempo.intro, outro: outroProfile.tempo.outro }, silences: [...introProfile.silences.filter((segment) => segment.start < edge), ...outroProfile.silences.map(shiftSegment)], sections: [{ type: "intro", start: 0, end: introEnd }, { type: "body", start: introEnd, end: outroStart }, { type: "outro", start: outroStart, end: duration }], candidates: { intro: introProfile.candidates.intro, outro: outroProfile.candidates.outro.map(shiftCandidate) }, edgeSeconds: edge, analysisMode: "transition-edges" };
        return { map, profile };
      }
      async function analyze(filePath, declaredDuration = 0, requestId = "", options = {}) {
        if (!isAllowed(filePath)) return { ok: false, error: "\u6587\u4EF6\u4E0D\u5728\u5DF2\u6DFB\u52A0\u7684\u97F3\u4E50\u76EE\u5F55\u4E2D" };
        const dsd = isDsdFile(filePath);
        if (dsd && !options.allowDsd) return { ok: false, unsupported: "dsd-exclusive" };
        const consumer = requestId || `anonymous-${++anonymousSerial}`, stat = await fs.promises.stat(filePath), duration = Math.max(0, Number(declaredDuration) || 0), purpose = options.purpose === "visual" ? "visual" : "transition";
        const key = crypto.createHash("sha1").update(`${filePath}|${stat.size}|${stat.mtimeMs}|${CACHE_VERSION}|${purpose}`).digest("hex");
        fs.mkdirSync(cacheDir(), { recursive: true });
        const cacheFile = path2.join(cacheDir(), key + ".json");
        try {
          const cached = JSON.parse(await fs.promises.readFile(cacheFile, "utf8"));
          if (cached?.profile?.version === 2) {
            const now = /* @__PURE__ */ new Date();
            await fs.promises.utimes(cacheFile, now, now).catch(() => {
            });
            return { ok: true, ...cached, cached: true };
          }
        } catch {
        }
        if (jobs.has(key)) {
          const existing = jobs.get(key);
          existing.consumers.add(consumer);
          return existing.promise;
        }
        const record = { key, cacheFile, child: null, cancelled: false, consumers: /* @__PURE__ */ new Set([consumer]), promise: null };
        record.promise = (async () => {
          let payload;
          if (purpose === "transition" && !dsd) payload = await buildTransitionPayload(filePath, duration, record);
          else {
            payload = buildFullPayload(await decodeAudioProfile(filePath, duration, record), duration);
            if (dsd) payload.profile.analysisMode = "dsd-sequential-full";
          }
          await writeJsonAtomic(cacheFile, JSON.stringify(payload));
          await schedulePrune([cacheFile, ...[...jobs.values()].map((job) => job.cacheFile).filter(Boolean)]);
          return { ok: true, ...payload, purpose, cached: false };
        })().catch((error) => ({ ok: false, cancelled: error?.name === "AbortError", error: error.message })).finally(() => jobs.delete(key));
        jobs.set(key, record);
        return record.promise;
      }
      function cancel(requestId) {
        let cancelled = 0;
        for (const record of jobs.values()) {
          if (!record.consumers.delete(requestId)) continue;
          cancelled++;
          if (!record.consumers.size) {
            record.cancelled = true;
            try {
              record.child?.kill();
            } catch {
            }
          }
        }
        return { ok: true, cancelled };
      }
      function cancelAll() {
        let cancelled = 0;
        for (const record of jobs.values()) {
          cancelled += record.consumers.size;
          record.consumers.clear();
          record.cancelled = true;
          try {
            record.child?.kill();
          } catch {
          }
        }
        return { ok: true, cancelled };
      }
      function status() {
        return { activeJobs: jobs.size, consumers: [...jobs.values()].reduce((sum, job) => sum + job.consumers.size, 0), cacheVersion: CACHE_VERSION };
      }
      return { analyze, cancel, cancelAll, status, cacheInfo, pruneCache, schedulePrune };
    }
    module2.exports = { createAutomixAnalysisService, CACHE_VERSION, DEFAULT_CACHE_LIMIT_BYTES };
  }
});

// src/node/source-preparer.cjs
var require_source_preparer = __commonJS({
  "src/node/source-preparer.cjs"(exports2, module2) {
    "use strict";
    var fs = require("fs");
    var path2 = require("path");
    var crypto = require("crypto");
    var { spawn } = require("child_process");
    var DSD_EXTENSIONS = /* @__PURE__ */ new Set([".dsf", ".dff"]);
    var TRANSCODE_EXTENSIONS = /* @__PURE__ */ new Set([".wma", ".aiff", ".aif", ".ape", ".wv"]);
    function resolveBinary(value) {
      return typeof value === "function" ? value() : value;
    }
    function createSourcePreparer({ ffmpegPath, cacheDir, isAllowed = () => true, spawnProcess = spawn }) {
      const jobs = /* @__PURE__ */ new Map();
      function convert(input, output, isDsd) {
        return new Promise((resolve, reject) => {
          const binary = resolveBinary(ffmpegPath);
          if (!binary) return reject(Object.assign(new Error("FFmpeg \u4E0D\u53EF\u7528"), { code: "FFMPEG_UNAVAILABLE" }));
          const args = ["-y", "-hide_banner", "-loglevel", "error", "-i", input, "-map", "0:a:0", "-vn", "-c:a", "flac", "-sample_fmt", "s32", "-compression_level", "5"];
          if (isDsd) args.push("-ar", "176400");
          args.push(output);
          const child = spawnProcess(binary, args, { windowsHide: true });
          let error = "";
          child.stderr?.on("data", (data) => error += data.toString());
          child.on("error", reject);
          child.on("close", (code) => code === 0 ? resolve() : reject(Object.assign(new Error(error || `FFmpeg ${code}`), { code: "TRANSCODE_FAILED" })));
        });
      }
      async function prepare(track, options = {}) {
        const requested = String(track?.filePath || "").trim();
        if (!requested) throw Object.assign(new Error("\u6B4C\u66F2\u7F3A\u5C11 filePath"), { code: "INVALID_TRACK" });
        const filePath = path2.resolve(requested);
        if (!isAllowed(filePath)) throw Object.assign(new Error("\u6587\u4EF6\u4E0D\u5728\u5141\u8BB8\u8BBF\u95EE\u7684\u97F3\u4E50\u76EE\u5F55\u4E2D"), { code: "FILE_NOT_ALLOWED" });
        let stat;
        try {
          stat = await fs.promises.stat(filePath);
        } catch (error) {
          if (error?.code === "ENOENT") throw Object.assign(new Error("\u97F3\u9891\u6587\u4EF6\u4E0D\u5B58\u5728"), { code: "FILE_NOT_FOUND" });
          throw error;
        }
        if (!stat.isFile()) throw Object.assign(new Error("\u97F3\u9891\u8DEF\u5F84\u4E0D\u662F\u6587\u4EF6"), { code: "INVALID_TRACK" });
        const ext = path2.extname(filePath).toLowerCase(), isDsd = !!track?.isDsd || DSD_EXTENSIONS.has(ext), force = !!options.forceTranscode || !!track?.needsTranscode || TRANSCODE_EXTENSIONS.has(ext) || isDsd;
        if (isDsd && options.dsdMode !== "shared") throw Object.assign(new Error("DSD \u4F4D\u6D41\u72EC\u5360\u6A21\u5F0F\u4E0D\u652F\u6301\u667A\u80FD\u8FC7\u6E21"), { code: "UNSUPPORTED_DSD_EXCLUSIVE" });
        if (!force) return { ok: true, filePath, converted: false, playbackQuality: null, format: { sampleRate: Number(track?.sampleRate) || 0, bitsPerSample: Number(track?.bitsPerSample) || 0, isDsd: false } };
        const directory = path2.resolve(typeof cacheDir === "function" ? cacheDir() : cacheDir);
        await fs.promises.mkdir(directory, { recursive: true });
        const key = crypto.createHash("sha1").update(`${filePath}|${stat.size}|${stat.mtimeMs}|${isDsd ? "dsd-pcm-v2" : "compat-v1"}`).digest("hex"), output = path2.join(directory, `${key}.flac`);
        const hasOutput = async () => {
          try {
            return (await fs.promises.stat(output)).size > 0;
          } catch (error) {
            if (error?.code === "ENOENT") return false;
            throw error;
          }
        };
        if (!await hasOutput()) {
          if (!jobs.has(key)) jobs.set(key, (async () => {
            const temp = path2.join(directory, `.${key}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.partial.flac`);
            try {
              await convert(filePath, temp, isDsd);
              try {
                await fs.promises.rename(temp, output);
              } catch (error) {
                if (!await hasOutput()) throw error;
              }
            } finally {
              await fs.promises.unlink(temp).catch(() => {
              });
              jobs.delete(key);
            }
          })());
          await jobs.get(key);
        }
        return { ok: true, filePath: output, converted: true, playbackQuality: isDsd ? "PCM \xB7 24-bit / 176.4 kHz" : "FLAC \xB7 24-bit", format: { sampleRate: isDsd ? 176400 : Number(track?.sampleRate) || 0, bitsPerSample: 24, isDsd: false } };
      }
      return { prepare, status: () => ({ activeJobs: jobs.size }) };
    }
    module2.exports = { createSourcePreparer, DSD_EXTENSIONS, TRANSCODE_EXTENSIONS };
  }
});

// src/core/planner.js
var require_planner = __commonJS({
  "src/core/planner.js"(exports2, module2) {
    (function(root, factory) {
      const api = factory();
      if (typeof module2 === "object" && module2.exports) module2.exports = api;
      if (root) root.LumaAutomix = api;
    })(typeof globalThis !== "undefined" ? globalThis : exports2, function() {
      "use strict";
      const clamp = (value, min, max) => Math.max(min, Math.min(max, Number(value) || 0));
      const smooth = (value) => {
        value = clamp(value, 0, 1);
        return value * value * (3 - 2 * value);
      };
      const eventTime = (event) => typeof event === "number" ? event : event && Number.isFinite(event.time) ? Number(event.time) : Infinity;
      function eventStrength(event) {
        if (typeof event === "number") return 0.45;
        if (!event) return 0;
        let score = Math.max(Number(event.strength) || 0, Number(event.impact) || 0);
        if (event.primary) score += 0.16;
        if (event.combo === "downbeat" || event.combo === "drop" || event.accent) score += 0.2;
        return clamp(score, 0, 1.35);
      }
      function mapEvents(map, candidates) {
        if (candidates?.length) return candidates.map((event, index) => {
          const vocal = clamp(event.vocal || 0, 0, 1), activity = clamp(event.activity || 0, 0, 1);
          return { time: Number(event.time), strength: eventStrength(event), source: event, index, accent: !!event.accent, vocal, loudness: Number(event.loudness), activity, vocalBefore: Number.isFinite(Number(event.vocalBefore)) ? clamp(event.vocalBefore, 0, 1) : vocal, vocalAfter: Number.isFinite(Number(event.vocalAfter)) ? clamp(event.vocalAfter, 0, 1) : vocal, activityBefore: Number.isFinite(Number(event.activityBefore)) ? clamp(event.activityBefore, 0, 1) : activity, activityAfter: Number.isFinite(Number(event.activityAfter)) ? clamp(event.activityAfter, 0, 1) : activity, activityTrend: clamp(event.activityTrend || 0, -1, 1), vocalTrend: clamp(event.vocalTrend || 0, -1, 1), boundaryStrength: clamp(event.boundaryStrength || 0, 0, 1) };
        }).filter((event) => Number.isFinite(event.time)).sort((a, b) => a.time - b.time);
        const list = (map?.beats?.length ? map.beats : map?.pulseBeats?.length ? map.pulseBeats : map?.cameraBeats) || [];
        return list.map((event, index) => ({ time: eventTime(event), strength: eventStrength(event), source: event, index, accent: !!(event && typeof event !== "number" && (event.combo === "downbeat" || event.combo === "drop" || event.primary)), vocal: 0, loudness: NaN, activity: 0.5, vocalBefore: 0, vocalAfter: 0, activityBefore: 0.5, activityAfter: 0.5, activityTrend: 0, vocalTrend: 0, boundaryStrength: 0 })).filter((event) => Number.isFinite(event.time) && event.time >= 0).sort((a, b) => a.time - b.time);
      }
      function median(values) {
        if (!values.length) return 0;
        const sorted = values.slice().sort((a, b) => a - b);
        return sorted[Math.floor(sorted.length / 2)];
      }
      function beatStep(map, events, profileTempo) {
        const local = Number(profileTempo?.step || 0);
        if (local >= 0.27 && local <= 1.35) return local;
        const declared = Number(map?.gridStep || 0);
        if (declared >= 0.27 && declared <= 1.35) return declared;
        const gaps = [];
        for (let index = 1; index < events.length && gaps.length < 240; index++) {
          const gap = events[index].time - events[index - 1].time;
          if (gap >= 0.27 && gap <= 1.35) gaps.push(gap);
        }
        return median(gaps);
      }
      function normalizedTempo(step) {
        if (!step) return 0;
        let bpm = 60 / step;
        while (bpm < 72) bpm *= 2;
        while (bpm > 144) bpm /= 2;
        return bpm;
      }
      function chooseBeatPair(outroEvents, introEvents, musicalEnd, currentStep, nextStep, windowSeconds, minDuration) {
        const outgoing = outroEvents.filter((event) => {
          const remaining = musicalEnd - event.time;
          return remaining >= minDuration - currentStep && remaining <= windowSeconds + currentStep;
        });
        if (!outgoing.length || !introEvents.length) return null;
        const eligibleIncoming = introEvents.filter((event) => event.time >= Math.max(0, minDuration - nextStep) && event.time <= windowSeconds + nextStep), incomingAccents = eligibleIncoming.filter((event) => event.accent), incoming = incomingAccents.length >= 2 ? incomingAccents : eligibleIncoming;
        if (!incoming.length) return null;
        const candidates = [];
        for (const outEvent of outgoing) {
          const outgoingDuration = musicalEnd - outEvent.time, outgoingBeats = outgoingDuration / Math.max(0.1, currentStep), outgoingPhrase = Math.max(8, Math.round(outgoingBeats / 8) * 8), outgoingPhraseError = Math.min(1, Math.abs(outgoingBeats - outgoingPhrase) / 2.5);
          for (const inEvent of incoming) {
            const incomingDuration = inEvent.time, incomingBeats = incomingDuration / Math.max(0.1, nextStep), incomingPhrase = Math.max(8, Math.round(incomingBeats / 8) * 8), incomingPhraseError = Math.min(1, Math.abs(incomingBeats - incomingPhrase) / 2.5), phraseError = (outgoingPhraseError + incomingPhraseError) / 2, matchedAccent = outEvent.accent && inEvent.accent, targetDuration = Math.min(16, Math.max(minDuration, windowSeconds * 0.68)), outgoingDurationScore = 1 - Math.min(1, Math.abs(outgoingDuration - targetDuration) / Math.max(4, windowSeconds * 0.35)), incomingDurationScore = 1 - Math.min(1, Math.abs(incomingDuration - targetDuration) / Math.max(4, windowSeconds * 0.35)), durationScore = (outgoingDurationScore + incomingDurationScore) / 2, asymmetry = Math.abs(outgoingDuration - incomingDuration) / Math.max(outgoingDuration, incomingDuration, 1), edgePenalty = Math.max(0, (Math.max(outgoingDuration, incomingDuration) - windowSeconds) / Math.max(1, nextStep)) * 0.08;
            const strength = clamp((outEvent.strength + inEvent.strength) / 2, 0, 1), vocalRisk = clamp(outEvent.vocalAfter * 0.58 + inEvent.vocalAfter * 0.72 + Math.max(0, inEvent.vocalTrend) * 0.16, 0, 1), cleanEntry = clamp(1 - inEvent.vocalAfter, 0, 1), exitQuality = clamp(0.5 - outEvent.activityTrend * 0.62 - outEvent.vocalTrend * 0.48 + (1 - outEvent.vocalAfter) * 0.12, 0, 1), entryQuality = clamp(0.5 + inEvent.activityTrend * 0.68 - inEvent.vocalAfter * 0.48 - Math.max(0, inEvent.vocalTrend) * 0.18, 0, 1), boundaryQuality = clamp((outEvent.boundaryStrength + inEvent.boundaryStrength) / 2, 0, 1);
            const score = durationScore * 0.16 + (1 - phraseError) * 0.23 + (matchedAccent ? 1 : 0.42) * 0.17 + strength * 0.12 + cleanEntry * 0.1 + exitQuality * 0.1 + entryQuality * 0.12 + boundaryQuality * 0.07 - vocalRisk * 0.29 - edgePenalty - asymmetry * 0.025;
            candidates.push({ outgoing: outEvent, incoming: inEvent, duration: Math.max(outgoingDuration, incomingDuration), outgoingDuration, incomingDuration, score, matchedAccent, phraseError, outgoingPhraseError, incomingPhraseError, vocalRisk, exitQuality, entryQuality, boundaryQuality, asymmetry });
          }
        }
        candidates.sort((a, b) => b.score - a.score);
        const best = candidates[0];
        if (best) best.alternatives = candidates.slice(1, 5).map((pair) => ({ cueOut: pair.outgoing.time, cueIn: pair.incoming.time, outgoingDuration: pair.outgoingDuration, incomingDuration: pair.incomingDuration, score: pair.score, vocalRisk: pair.vocalRisk }));
        return best || null;
      }
      function loudnessPlan(currentProfile, nextProfile) {
        const outgoing = Number(currentProfile?.loudness?.outro?.lufs), incoming = Number(nextProfile?.loudness?.intro?.lufs), outRegionPeak = Number(currentProfile?.loudness?.outro?.peak), inRegionPeak = Number(nextProfile?.loudness?.intro?.peak), outPeak = outRegionPeak > 0 ? 20 * Math.log10(outRegionPeak) : Number(currentProfile?.loudness?.truePeakDb), inPeak = inRegionPeak > 0 ? 20 * Math.log10(inRegionPeak) : Number(nextProfile?.loudness?.truePeakDb);
        const desiredMatchDb = Number.isFinite(outgoing) && Number.isFinite(incoming) ? clamp(outgoing - incoming, -18, 6) : 0, peakLimitedBoost = Number.isFinite(inPeak) ? Math.max(0, -1 - inPeak) : 6, matchDb = desiredMatchDb > 0 ? Math.min(desiredMatchDb, peakLimitedBoost) : desiredMatchDb, incomingMatchGain = Math.pow(10, matchDb / 20), incomingRelativeAmplitude = Number.isFinite(outgoing) && Number.isFinite(incoming) ? Math.pow(10, (incoming - outgoing) / 20) : 1, incomingTransitionGain = 1, postTransitionReleaseSeconds = 0, targetDeltaDb = Number.isFinite(outgoing) && Number.isFinite(incoming) ? incoming - outgoing : 0;
        let headroom = 0.88;
        if (Number.isFinite(outPeak) && Number.isFinite(inPeak)) {
          const combined = Math.pow(10, outPeak / 20) * 0.5 + Math.pow(10, (inPeak + matchDb) / 20) * 0.5, safe = Math.pow(10, -1 / 20);
          if (combined > safe) headroom = clamp(safe / combined, 0.82, 0.88);
        }
        return { outgoingLufs: outgoing, incomingLufs: incoming, desiredMatchDb, matchDb, unresolvedDb: desiredMatchDb - matchDb, incomingMatchGain, incomingRelativeAmplitude, incomingTransitionGain, postTransitionReleaseSeconds, targetDeltaDb, linearTarget: true, truePeak: { outgoing: outPeak, incoming: inPeak, trackOutgoing: Number(currentProfile?.loudness?.truePeakDb), trackIncoming: Number(nextProfile?.loudness?.truePeakDb) }, headroom };
      }
      function smartTrimPair(pair, currentStep, nextStep, kind, options, outgoingDuration, incomingSourceDuration) {
        const sourceOutgoing = outgoingDuration, sourceIncoming = incomingSourceDuration, allowance = clamp(Math.max(currentStep, nextStep) * 8, 3, 6), outLimit = sourceIncoming + allowance, inLimit = sourceOutgoing + allowance, trimmedOutgoing = Math.min(sourceOutgoing, outLimit), trimmedIncoming = Math.min(sourceIncoming, inLimit), outExcess = Math.max(0, sourceOutgoing - trimmedOutgoing), inExcess = Math.max(0, sourceIncoming - trimmedIncoming), enabled = kind !== "crossfade" && (outExcess > 1.5 || inExcess > 1.5);
        if (!enabled) return { outgoingDuration, incomingSourceDuration, introOffset: 0, smartTrim: { enabled: false, sourceOutgoingDuration: sourceOutgoing, sourceIncomingDuration: sourceIncoming, audibleOutgoingDuration: outgoingDuration, audibleIncomingDuration: incomingSourceDuration, skippedIncomingLeadIn: 0, preservedOutgoingBeforeMix: 0, allowanceSeconds: allowance } };
        outgoingDuration = trimmedOutgoing;
        incomingSourceDuration = trimmedIncoming;
        const introOffset = inExcess > 0 ? Math.max(0, Number(pair?.incoming?.time) - incomingSourceDuration) : 0;
        return { outgoingDuration, incomingSourceDuration, introOffset, smartTrim: { enabled: true, beats: 8, sourceOutgoingDuration: sourceOutgoing, sourceIncomingDuration: sourceIncoming, audibleOutgoingDuration: outgoingDuration, audibleIncomingDuration: incomingSourceDuration, skippedIncomingLeadIn: introOffset, preservedOutgoingBeforeMix: outExcess, allowanceSeconds: allowance } };
      }
      function AutomixEngine(options = {}) {
        this.options = { matchWindowSeconds: clamp(options.matchWindowSeconds || 20, 5, 60), fallbackDurationSeconds: clamp(options.fallbackDurationSeconds || 8, 2, 20), minSmartDurationSeconds: clamp(options.minSmartDurationSeconds || 8, 4, 20), maxSmartDurationSeconds: clamp(options.maxSmartDurationSeconds || 20, 5, 60), maxTempoGap: clamp(options.maxTempoGap || 0.32, 0.04, 0.4), maxPlaybackRateShift: clamp(options.maxPlaybackRateShift || 0.15, 0.01, 0.4), beatmatchConfidence: clamp(options.beatmatchConfidence || 0.62, 0.5, 0.85), phraseBlendConfidence: clamp(options.phraseBlendConfidence || 0.38, 0.25, 0.6), vocalProtection: clamp(options.vocalProtection ?? 1, 0, 1.5) };
        if (this.options.phraseBlendConfidence >= this.options.beatmatchConfidence) this.options.phraseBlendConfidence = Math.max(0.25, this.options.beatmatchConfidence - 0.01);
      }
      AutomixEngine.prototype.plan = function(input = {}) {
        const currentMap = input.currentMap || null, nextMap = input.nextMap || null, currentProfile = input.currentProfile || null, nextProfile = input.nextProfile || null, duration = Math.max(0, Number(input.currentDuration) || Number(currentProfile?.duration) || 0), windowSeconds = this.options.matchWindowSeconds, fallbackDuration = Math.min(this.options.fallbackDurationSeconds, Math.max(1.8, duration - 0.25));
        const currentEvents = mapEvents(currentMap, currentProfile?.candidates?.outro), nextEvents = mapEvents(nextMap, nextProfile?.candidates?.intro), currentStep = beatStep(currentMap, currentEvents, currentProfile?.tempo?.outro), nextStep = beatStep(nextMap, nextEvents, nextProfile?.tempo?.intro), currentTempo = normalizedTempo(currentStep), nextTempo = normalizedTempo(nextStep), tempoGap = currentTempo && nextTempo ? Math.abs(currentTempo - nextTempo) / Math.max(currentTempo, nextTempo) : 1, edgeStart = Math.max(0, duration - windowSeconds), outroEvents = currentEvents.filter((event) => event.time >= edgeStart && event.time <= duration), introEvents = nextEvents.filter((event) => event.time <= windowSeconds), loudness = loudnessPlan(currentProfile, nextProfile);
        const endingSilence = currentProfile?.silences?.filter((segment) => segment.end >= duration - 0.35).sort((a, b) => b.start - a.start)[0], lastBeat = outroEvents.at(-1);
        let musicalEnd = endingSilence ? endingSilence.start : duration;
        if (!endingSilence && lastBeat && currentStep) {
          const candidateEnd = lastBeat.time + currentStep, trailingSilence = duration - candidateEnd;
          if (trailingSilence > 0.25 && trailingSilence <= windowSeconds) musicalEnd = candidateEnd;
        }
        const plan = { mode: "\u67D4\u548C\u7EED\u64AD", kind: "crossfade", style: "linear-safe", duration: fallbackDuration, outgoingDuration: fallbackDuration, incomingDuration: fallbackDuration, incomingSourceDuration: fallbackDuration, outgoingDelay: 0, incomingDelay: 0, startAt: Math.max(0.2, musicalEnd - fallbackDuration), introOffset: 0, outgoingPlaybackRate: 1, playbackRate: 1, maxPlaybackRateShift: this.options.maxPlaybackRateShift, currentTempo, nextTempo, tempoGap, confidence: 0, matchWindowSeconds: windowSeconds, outgoingMatchWindow: [edgeStart, duration], incomingMatchWindow: [0, windowSeconds], reason: "missing-beat-grid", rateEnvelope: { enter: 0.14, settle: 0.72, correction: 0.014 }, transitionHeadroom: loudness.headroom, loudness };
        const firstIntro = introEvents.length && introEvents[0].time <= 4 ? introEvents[0] : null;
        if (firstIntro) plan.introOffset = Math.max(0, firstIntro.time - 0.04);
        if (!currentStep || !nextStep || outroEvents.length < 4 || introEvents.length < 4) return plan;
        const pair = chooseBeatPair(outroEvents, introEvents, musicalEnd, currentStep, nextStep, windowSeconds, this.options.minSmartDurationSeconds);
        if (!pair) {
          plan.reason = "no-edge-pair";
          return plan;
        }
        const analyzerConfidence = Math.sqrt(clamp(currentProfile?.confidence ?? currentMap?.confidence ?? 0.68, 0, 1) * clamp(nextProfile?.confidence ?? nextMap?.confidence ?? 0.68, 0, 1)), tempoConfidence = clamp(1 - tempoGap / Math.max(0.01, this.options.maxTempoGap), 0, 1), densityConfidence = clamp(Math.min(outroEvents.length, introEvents.length) / 18, 0, 1);
        const protectedVocalRisk = clamp(pair.vocalRisk * this.options.vocalProtection, 0, 1), vocalSuppression = 0.48 * smooth((protectedVocalRisk - 0.55) / 0.4), confidenceBeforeSuppression = tempoConfidence * 0.28 + densityConfidence * 0.12 + clamp(pair.score, 0, 1) * 0.25 + analyzerConfidence * 0.23 + (pair.matchedAccent ? 0.12 : 0) - protectedVocalRisk * 0.18;
        let confidence = clamp(confidenceBeforeSuppression, 0, 1) * (1 - vocalSuppression);
        if (!pair.matchedAccent) confidence = Math.min(0.78, confidence);
        let outgoingDuration = clamp(pair.outgoingDuration, this.options.minSmartDurationSeconds, this.options.maxSmartDurationSeconds), incomingSourceDuration = clamp(pair.incomingDuration, this.options.minSmartDurationSeconds, this.options.maxSmartDurationSeconds);
        if (outgoingDuration > musicalEnd - 0.2) outgoingDuration = Math.max(1.8, musicalEnd - 0.2);
        const requestedRate = currentTempo / nextTempo, maxShift = this.options.maxPlaybackRateShift, sharedShift = (requestedRate - 1) / (requestedRate + 1), rateFits = Math.abs(sharedShift) <= maxShift && tempoGap <= this.options.maxTempoGap, rateAuthority = rateFits ? 1 : 0, playbackRate = 1 + sharedShift * rateAuthority;
        plan.kind = confidence >= this.options.beatmatchConfidence && Math.abs(playbackRate - 1) >= 3e-3 ? "beatmatch" : confidence >= this.options.phraseBlendConfidence ? "phrase-blend" : "crossfade";
        plan.mode = plan.kind === "beatmatch" ? "\u667A\u80FD\u9501\u62CD" : plan.kind === "phrase-blend" ? "\u667A\u80FD\u4E50\u53E5" : "\u67D4\u548C\u7EED\u64AD";
        plan.style = plan.kind === "beatmatch" ? "beat-swap" : plan.kind === "phrase-blend" ? "phrase-blend" : "linear-safe";
        plan.playbackRate = plan.kind === "beatmatch" ? playbackRate : 1;
        plan.outgoingPlaybackRate = plan.kind === "beatmatch" ? 2 - playbackRate : 1;
        if (plan.kind === "crossfade") {
          outgoingDuration = incomingSourceDuration = Math.min(fallbackDuration, outgoingDuration, incomingSourceDuration);
        }
        const edit = smartTrimPair(pair, currentStep, nextStep, plan.kind, this.options, outgoingDuration, incomingSourceDuration);
        outgoingDuration = edit.outgoingDuration;
        incomingSourceDuration = edit.incomingSourceDuration;
        const rateArea = (1 + plan.rateEnvelope.settle - plan.rateEnvelope.enter) / 2, incomingDuration = incomingSourceDuration / (1 + (plan.playbackRate - 1) * rateArea), outgoingAdjustment = (plan.outgoingPlaybackRate - 1) * incomingDuration * rateArea, actualDuration = Math.max(outgoingDuration - outgoingAdjustment, incomingDuration);
        plan.duration = actualDuration;
        plan.outgoingDuration = Math.min(outgoingDuration - outgoingAdjustment, actualDuration);
        plan.incomingDuration = Math.min(incomingDuration, actualDuration);
        plan.incomingSourceDuration = incomingSourceDuration;
        plan.outgoingDelay = Math.max(0, actualDuration - plan.outgoingDuration);
        plan.incomingDelay = Math.max(0, actualDuration - plan.incomingDuration);
        plan.startAt = Math.max(0.2, musicalEnd - actualDuration - outgoingAdjustment);
        plan.introOffset = edit.introOffset;
        plan.smartTrim = edit.smartTrim;
        plan.confidence = confidence;
        plan.confidenceBreakdown = { tempo: Number(tempoConfidence.toFixed(4)), density: Number(densityConfidence.toFixed(4)), pairing: Number(clamp(pair.score, 0, 1).toFixed(4)), analyzer: Number(analyzerConfidence.toFixed(4)), accent: pair.matchedAccent ? 0.12 : 0, vocalRiskPenalty: Number((protectedVocalRisk * 0.18).toFixed(4)), vocalSuppression: Number(vocalSuppression.toFixed(4)), beforeSuppression: Number(clamp(confidenceBeforeSuppression, 0, 1).toFixed(4)), cap: pair.matchedAccent ? null : 0.78 };
        plan.reason = plan.kind === "beatmatch" ? "confidence-tempo-phrase-boundary-and-vocal" : plan.kind === "phrase-blend" ? "confidence-phrase-boundary-vocal-safe" : "low-confidence-safe-fallback";
        plan.cueOut = pair.outgoing.time;
        plan.cueIn = pair.incoming.time;
        plan.pairingScore = pair.score;
        plan.phraseError = pair.phraseError;
        plan.outgoingPhraseError = pair.outgoingPhraseError;
        plan.incomingPhraseError = pair.incomingPhraseError;
        plan.vocalOverlapRisk = pair.vocalRisk;
        plan.vocalProtection = this.options.vocalProtection;
        plan.boundaryQuality = { exit: pair.exitQuality, entry: pair.entryQuality, combined: pair.boundaryQuality };
        plan.alternatives = pair.alternatives;
        plan.rateAuthority = rateAuthority;
        plan.decisionTrace = { kind: plan.kind, reason: plan.reason, tempoGap: Number(tempoGap.toFixed(4)), requestedRate: Number(requestedRate.toFixed(5)), appliedRate: Number(plan.playbackRate.toFixed(5)), outgoingAppliedRate: Number(plan.outgoingPlaybackRate.toFixed(5)), rateAuthority: Number(rateAuthority.toFixed(4)), phraseError: Number(pair.phraseError.toFixed(4)), vocalOverlapRisk: Number(pair.vocalRisk.toFixed(4)), protectedVocalRisk: Number(protectedVocalRisk.toFixed(4)), boundaryQuality: { exit: Number(pair.exitQuality.toFixed(4)), entry: Number(pair.entryQuality.toFixed(4)), combined: Number(pair.boundaryQuality.toFixed(4)) }, alternatives: (pair.alternatives || []).map((item) => ({ cueOut: item.cueOut, cueIn: item.cueIn, score: Number(item.score.toFixed(4)) })) };
        return plan;
      };
      AutomixEngine.prototype.createLinearCurves = function(points = 128, headroom = 0.88, incomingMatchGain = 1, vocalRisk = 0, timing = null) {
        points = Math.max(16, Number(points) || 128);
        headroom = clamp(headroom, 0.65, 1);
        incomingMatchGain = clamp(incomingMatchGain, 0.125, 2);
        const duration = Math.max(1.8, Number(timing?.duration) || 1), outgoingDuration = clamp(timing?.outgoingDuration || duration, 0.05, duration), incomingDuration = clamp(timing?.incomingDuration || duration, 0.05, duration), outgoingDelay = clamp(timing?.outgoingDelay ?? duration - outgoingDuration, 0, duration - outgoingDuration), incomingDelay = clamp(timing?.incomingDelay ?? duration - incomingDuration, 0, duration - incomingDuration), asymmetry = clamp((outgoingDuration - incomingDuration) / duration, 0, 1), linearTarget = timing?.loudness?.linearTarget === true, incomingTransitionGain = clamp(timing?.loudness?.incomingTransitionGain ?? Math.min(1, incomingMatchGain), 0.125, 1), incomingRelativeAmplitude = clamp(timing?.loudness?.incomingRelativeAmplitude ?? 1 / incomingMatchGain, 0.125, 8), fadeOut = new Float32Array(points), fadeIn = new Float32Array(points);
        for (let index = 0; index < points; index++) {
          const progress = index / (points - 1), elapsed = progress * duration, outProgress = clamp((elapsed - outgoingDelay) / outgoingDuration, 0, 1), inProgress = clamp((elapsed - incomingDelay) / incomingDuration, 0, 1), softIncoming = inProgress < 0.14 ? smooth(inProgress / 0.14) * 0.14 : inProgress, outgoingSupport = (1 - inProgress) * (1 - 0.1 * asymmetry * smooth(outProgress)), rawOut = Math.max(1 - outProgress, outgoingSupport), rawIn = softIncoming * (linearTarget ? 1 : incomingMatchGain), rawTotal = Math.max(1e-6, rawOut + rawIn), perceivedIn = rawIn * incomingRelativeAmplitude;
          let normalizer;
          if (linearTarget) {
            const perceivedNorm = Math.max(1e-6, Math.sqrt(rawOut * rawOut + perceivedIn * perceivedIn)), target = Math.pow(incomingRelativeAmplitude, progress);
            normalizer = target / perceivedNorm;
          } else {
            const amplitudeShare = clamp(rawIn / rawTotal, 0, 1), amplitudeOverlap = Math.sin(amplitudeShare * Math.PI), perceivedPower = Math.max(1e-6, Math.sqrt(rawOut * rawOut + perceivedIn * perceivedIn)), perceivedShare = clamp(perceivedIn / (rawOut + perceivedIn + 1e-6), 0, 1), perceivedOverlap = Math.sin(perceivedShare * Math.PI), vocalDuck = 1 - clamp(vocalRisk, 0, 1) * 0.12 * perceivedOverlap, endPerceived = Math.min(1, incomingRelativeAmplitude * incomingTransitionGain), endLevel = 1 - (1 - endPerceived) * smooth(perceivedShare), perceivedEnvelope = (1 - (1 - headroom) * perceivedOverlap) * vocalDuck * endLevel, amplitudeEnvelope = (1 - (1 - headroom) * amplitudeOverlap) * vocalDuck;
            normalizer = Math.min(perceivedEnvelope / perceivedPower, amplitudeEnvelope / rawTotal);
          }
          fadeOut[index] = rawOut * normalizer;
          fadeIn[index] = rawIn * normalizer;
        }
        fadeOut[0] = 1;
        fadeIn[0] = 0;
        fadeOut[points - 1] = 0;
        fadeIn[points - 1] = linearTarget ? 1 : incomingTransitionGain;
        return { fadeOut, fadeIn };
      };
      AutomixEngine.prototype.createEqualPowerCurves = function(points = 128, headroom = 0.84) {
        points = Math.max(16, Number(points) || 128);
        headroom = clamp(headroom, 0.65, 1);
        const fadeOut = new Float32Array(points), fadeIn = new Float32Array(points);
        for (let index = 0; index < points; index++) {
          const t = index / (points - 1), phase = t * Math.PI * 0.5, duck = 1 - (1 - headroom) * Math.sin(t * Math.PI);
          fadeOut[index] = Math.cos(phase) * duck;
          fadeIn[index] = Math.sin(phase) * duck;
        }
        return { fadeOut, fadeIn };
      };
      AutomixEngine.prototype.createGainCurves = function(plan, points = 128) {
        const vocalProtection = Number.isFinite(Number(plan?.vocalProtection)) ? Number(plan.vocalProtection) : this.options.vocalProtection;
        return this.createLinearCurves(points, plan?.transitionHeadroom || 0.88, plan?.loudness?.incomingMatchGain || 1, (plan?.vocalOverlapRisk || 0) * vocalProtection, plan);
      };
      AutomixEngine.prototype.applyGainCurves = function(context, outgoingGain, incomingGain, plan) {
        if (!context || !incomingGain || !plan) throw new Error("AutoMix gain scheduling requires an AudioContext, incoming gain and plan.");
        const now = context.currentTime, curves = this.createGainCurves(plan, 256);
        if (outgoingGain) {
          const base = Math.max(0, Number(outgoingGain.gain.value) || 0), fadeOut = base > 0.999 && base < 1.001 ? curves.fadeOut : Float32Array.from(curves.fadeOut, (value) => value * base);
          if (typeof outgoingGain.gain.cancelAndHoldAtTime === "function") outgoingGain.gain.cancelAndHoldAtTime(now);
          else outgoingGain.gain.cancelScheduledValues(now);
          outgoingGain.gain.setValueAtTime(base, now);
          outgoingGain.gain.setValueCurveAtTime(fadeOut, now, plan.duration);
        }
        incomingGain.gain.cancelScheduledValues(now);
        incomingGain.gain.setValueAtTime(0, now);
        incomingGain.gain.setValueCurveAtTime(curves.fadeIn, now, plan.duration);
        return { startedAt: now, endsAt: now + plan.duration };
      };
      AutomixEngine.prototype.describe = function(plan) {
        if (!plan) return "\u667A\u80FD\u8FC7\u6E21";
        const label = plan.kind === "crossfade" ? "\u6DE1\u5165\u6DE1\u51FA" : "\u667A\u80FD\u8FC7\u6E21", confidence = Number.isFinite(plan.confidence) ? ` \xB7 \u53EF\u4FE1\u5EA6 ${Math.round(plan.confidence * 100)}%` : "", timing = Math.abs((plan.outgoingDuration || plan.duration) - (plan.incomingDuration || plan.duration)) > 0.35 ? ` \xB7 \u9000\u51FA ${(plan.outgoingDuration || 0).toFixed(1)} / \u8FDB\u5165 ${(plan.incomingDuration || 0).toFixed(1)} \u79D2` : ` \xB7 ${plan.duration.toFixed(1)} \u79D2`;
        return `${label}${confidence}${timing}`;
      };
      return { VERSION: "3.8.0", AutomixEngine, helpers: { mapEvents, beatStep, normalizedTempo, chooseBeatPair, loudnessPlan, smartTrimPair } };
    });
  }
});

// src/core/executor-contract.cjs
var require_executor_contract = __commonJS({
  "src/core/executor-contract.cjs"(exports2, module2) {
    "use strict";
    var TRANSITION_RECIPE_VERSION = 1;
    var TRANSITION_EXECUTOR_CONTRACT_VERSION = 2;
    var RATE_LIMITS = { minimum: 0.5, maximum: 1.5, defaultMaxPlaybackRateShift: 0.15 };
    var TRANSITION_KINDS = /* @__PURE__ */ new Set(["beatmatch", "phrase-blend", "crossfade"]);
    var DEFAULT_RATE_ENVELOPE = { enter: 0.14, settle: 0.72, correction: 0.014 };
    var DEFAULT_LIMITER = { thresholdDb: -0.45, ratio: 3, kneeDb: 1, attackSeconds: 8e-3, releaseSeconds: 0.16 };
    function finite(value) {
      return typeof value === "number" && Number.isFinite(value);
    }
    function clamp(value, minimum, maximum) {
      return Math.max(minimum, Math.min(maximum, Number(value) || 0));
    }
    function curveValue(values, progress, fallback = 1) {
      if (!Array.isArray(values) || values.length === 0) return fallback;
      if (values.length === 1) return Number(values[0]) || fallback;
      const scaled = clamp(progress, 0, 1) * (values.length - 1), first = Math.floor(scaled), second = Math.min(values.length - 1, first + 1), fraction = scaled - first;
      return Number(values[first]) + (Number(values[second]) - Number(values[first])) * fraction;
    }
    function rateAt(recipe, elapsedSeconds, deck = "incoming") {
      if (!recipe || recipe.kind !== "beatmatch") return 1;
      const duration = Math.max(0.1, Number(recipe.duration) || 1), incomingDelay = clamp(Number(recipe.incomingDelay) || 0, 0, Math.max(0, duration - 0.1)), incomingWindow = Math.max(0.1, duration - incomingDelay), incomingDuration = clamp(Number(recipe.incomingDuration) || incomingWindow, 0.1, incomingWindow), progress = clamp((Math.max(0, Number(elapsedSeconds) || 0) - incomingDelay) / incomingDuration, 0, 1), envelope = recipe.rateEnvelope || DEFAULT_RATE_ENVELOPE, enter = Math.max(0.01, Number(envelope.enter) || DEFAULT_RATE_ENVELOPE.enter), settle = Math.max(enter + 0.01, Number(envelope.settle) || DEFAULT_RATE_ENVELOPE.settle);
      let blend = progress < enter ? progress / enter : progress > settle ? 1 - (progress - settle) / Math.max(0.01, 1 - settle) : 1;
      blend = clamp(blend, 0, 1);
      const requested = Number(deck === "outgoing" ? recipe.outgoingPlaybackRate ?? 1 : recipe.playbackRate), matched = finite(requested) && requested > 0 ? requested : 1, maxShift = clamp(recipe.maxPlaybackRateShift || RATE_LIMITS.defaultMaxPlaybackRateShift, 0.01, 0.4);
      return clamp(1 + (matched - 1) * blend, 1 - maxShift, 1 + maxShift);
    }
    function validateTransitionRecipe(recipe) {
      const errors = [];
      const requiredNumbers = ["startAt", "duration", "outgoingDuration", "incomingDuration", "incomingDelay", "introOffset", "playbackRate", "outgoingPlaybackRate", "maxPlaybackRateShift"];
      if (!recipe || typeof recipe !== "object") return { ok: false, errors: ["recipe must be an object"] };
      if (recipe.recipeVersion !== TRANSITION_RECIPE_VERSION) errors.push(`recipeVersion must be ${TRANSITION_RECIPE_VERSION}`);
      if (recipe.executorContractVersion !== TRANSITION_EXECUTOR_CONTRACT_VERSION) errors.push(`executorContractVersion must be ${TRANSITION_EXECUTOR_CONTRACT_VERSION}`);
      if (!TRANSITION_KINDS.has(recipe.kind)) errors.push("kind must be beatmatch, phrase-blend or crossfade");
      for (const key of requiredNumbers) if (!finite(Number(recipe[key]))) errors.push(`${key} must be a finite number`);
      if (Number(recipe.startAt) < 0) errors.push("startAt must be non-negative");
      if (Number(recipe.duration) <= 0) errors.push("duration must be positive");
      if (Number(recipe.incomingDelay) < 0 || Number(recipe.incomingDelay) > Math.max(0, Number(recipe.duration) - 0.1)) errors.push("incomingDelay is outside the transition window");
      if (Number(recipe.incomingDuration) < 0.1 || Number(recipe.incomingDuration) > Math.max(0.1, Number(recipe.duration) - Math.max(0, Number(recipe.incomingDelay)))) errors.push("incomingDuration is outside the incoming window");
      if (Number(recipe.playbackRate) < RATE_LIMITS.minimum || Number(recipe.playbackRate) > RATE_LIMITS.maximum) errors.push("playbackRate is outside the executor range");
      if (recipe.outgoingPlaybackRate !== void 0 && (!finite(recipe.outgoingPlaybackRate) || recipe.outgoingPlaybackRate < RATE_LIMITS.minimum || recipe.outgoingPlaybackRate > RATE_LIMITS.maximum)) errors.push("outgoingPlaybackRate is outside the executor range");
      if (Number(recipe.maxPlaybackRateShift) < 0.01 || Number(recipe.maxPlaybackRateShift) > 0.4) errors.push("maxPlaybackRateShift is outside the supported range");
      const envelope = recipe.rateEnvelope || {};
      if (!finite(Number(envelope.enter)) || Number(envelope.enter) <= 0 || Number(envelope.enter) >= 1) errors.push("rateEnvelope.enter must be between 0 and 1");
      if (!finite(Number(envelope.settle)) || Number(envelope.settle) <= Number(envelope.enter) || Number(envelope.settle) >= 1) errors.push("rateEnvelope.settle must be after enter and below 1");
      if (!finite(Number(envelope.correction)) || Number(envelope.correction) < 0 || Number(envelope.correction) > 1) errors.push("rateEnvelope.correction must be between 0 and 1");
      const curves = recipe.curves || {}, curveNames = ["fadeOut", "fadeIn", "playbackRate", "outgoingPlaybackRate"], curveLengths = /* @__PURE__ */ new Set();
      for (const name of curveNames) {
        const values = curves[name];
        if (!Array.isArray(values) || values.length < 2) {
          errors.push(`curves.${name} must contain at least two points`);
          continue;
        }
        curveLengths.add(values.length);
        if (values.some((value) => !finite(Number(value)))) errors.push(`curves.${name} contains a non-finite value`);
      }
      if (curveLengths.size > 1) errors.push("transition curves must use the same point count");
      const pitch = recipe.pitchPreservation || {};
      if (pitch.mode !== "time-stretch") errors.push("pitchPreservation.mode must be time-stretch");
      if (typeof pitch.enabled !== "boolean" || typeof pitch.required !== "boolean") errors.push("pitchPreservation enabled and required must be booleans");
      if (pitch.required === true && pitch.enabled !== true) errors.push("required pitch preservation cannot be disabled");
      if (recipe.kind === "beatmatch" && (pitch.enabled !== true || pitch.required !== true)) errors.push("beatmatch requires pitch preservation on both decks");
      const limiter = recipe.limiter || {};
      if (!finite(Number(limiter.thresholdDb)) || Number(limiter.thresholdDb) < -60 || Number(limiter.thresholdDb) > 0) errors.push("limiter.thresholdDb must be between -60 and 0");
      if (!finite(Number(limiter.ratio)) || Number(limiter.ratio) < 1 || Number(limiter.ratio) > 20) errors.push("limiter.ratio must be between 1 and 20");
      if (!finite(Number(limiter.kneeDb)) || Number(limiter.kneeDb) < 0 || Number(limiter.kneeDb) > 12) errors.push("limiter.kneeDb must be between 0 and 12");
      if (!finite(Number(limiter.attackSeconds)) || Number(limiter.attackSeconds) < 1e-3 || Number(limiter.attackSeconds) > 0.1) errors.push("limiter.attackSeconds must be between 0.001 and 0.1");
      if (!finite(Number(limiter.releaseSeconds)) || Number(limiter.releaseSeconds) < 0.02 || Number(limiter.releaseSeconds) > 1) errors.push("limiter.releaseSeconds must be between 0.02 and 1");
      return { ok: errors.length === 0, errors };
    }
    function assertTransitionRecipe(recipe) {
      const result = validateTransitionRecipe(recipe);
      if (!result.ok) throw Object.assign(new Error(`Invalid transition recipe: ${result.errors.join("; ")}`), { code: "INVALID_TRANSITION_RECIPE", details: result.errors });
      return recipe;
    }
    function executorCapabilities() {
      return {
        webAudioExecutor: true,
        nativePcmExecutor: false,
        hostNativeExecutor: true,
        transitionRecipeVersion: TRANSITION_RECIPE_VERSION,
        transitionExecutorContractVersion: TRANSITION_EXECUTOR_CONTRACT_VERSION
      };
    }
    function describeExecutorContract() {
      return {
        contractVersion: TRANSITION_EXECUTOR_CONTRACT_VERSION,
        recipeVersion: TRANSITION_RECIPE_VERSION,
        rateTimeline: "wall-clock",
        rateLimits: { ...RATE_LIMITS },
        defaults: { rateEnvelope: { ...DEFAULT_RATE_ENVELOPE }, limiter: { ...DEFAULT_LIMITER } },
        executors: {
          webAudio: { available: true, pitchPreservation: "media-element" },
          nativePcm: { available: false, hostManaged: true, pitchPreservation: "host-time-stretch" }
        }
      };
    }
    module2.exports = {
      TRANSITION_RECIPE_VERSION,
      TRANSITION_EXECUTOR_CONTRACT_VERSION,
      RATE_LIMITS,
      DEFAULT_RATE_ENVELOPE,
      DEFAULT_LIMITER,
      curveValue,
      rateAt,
      validateTransitionRecipe,
      assertTransitionRecipe,
      executorCapabilities,
      describeExecutorContract
    };
  }
});

// src/core/recipe.cjs
var require_recipe = __commonJS({
  "src/core/recipe.cjs"(exports2, module2) {
    "use strict";
    var { AutomixEngine, VERSION: ALGORITHM_VERSION } = require_planner();
    var { ENGINE_VERSION, PROTOCOL_VERSION: PROTOCOL_VERSION2, CONFIG_SCHEMA_VERSION } = require_constants();
    var { validateConfig, toPlannerOptions } = require_schema();
    var { TRANSITION_RECIPE_VERSION, TRANSITION_EXECUTOR_CONTRACT_VERSION, rateAt, assertTransitionRecipe } = require_executor_contract();
    function trackFormat(track) {
      const format = track?.format || {}, quality = String(track?.quality || ""), rate = quality.match(/([\d.]+)\s*kHz/i), bits = quality.match(/(\d+)\s*-?bit/i);
      return { codec: String(format.codec || track?.codec || ""), sampleRate: Number(format.sampleRate || track?.sampleRate) || (rate ? Math.round(Number(rate[1]) * 1e3) : 0), bitsPerSample: Number(format.bitsPerSample || track?.bitsPerSample) || (bits ? Number(bits[1]) : 0), isDsd: !!(format.isDsd ?? track?.isDsd) };
    }
    function detectFormatMismatch(outgoingTrack, incomingTrack) {
      const outgoing = trackFormat(outgoingTrack), incoming = trackFormat(incomingTrack), sampleRate = !!(outgoing.sampleRate && incoming.sampleRate && outgoing.sampleRate !== incoming.sampleRate), bitDepth = !!(outgoing.bitsPerSample && incoming.bitsPerSample && outgoing.bitsPerSample !== incoming.bitsPerSample);
      return { mismatch: sampleRate || bitDepth, sampleRate, bitDepth, outgoing, incoming };
    }
    function limiterRecipe(mismatch) {
      return mismatch ? { thresholdDb: -0.9, ratio: 4, kneeDb: 1, attackSeconds: 8e-3, releaseSeconds: 0.16 } : { thresholdDb: -0.45, ratio: 3, kneeDb: 1, attackSeconds: 8e-3, releaseSeconds: 0.16 };
    }
    function rateCurve(plan, points = 256, deck = "incoming") {
      points = Math.max(16, Math.min(4096, Math.round(points) || 256));
      const duration = Math.max(0.1, Number(plan?.duration) || 1), values = [];
      for (let index = 0; index < points; index++) values.push(rateAt(plan, index / (points - 1) * duration, deck));
      values[0] = 1;
      values[values.length - 1] = 1;
      return values;
    }
    function renderCurves(plan, points = 256) {
      const planner = new AutomixEngine(), curves = planner.createGainCurves(plan, points);
      return { points: curves.fadeOut.length, fadeOut: Array.from(curves.fadeOut), fadeIn: Array.from(curves.fadeIn), playbackRate: rateCurve(plan, curves.fadeOut.length), outgoingPlaybackRate: rateCurve(plan, curves.fadeOut.length, "outgoing") };
    }
    function createTransitionRecipe(input = {}) {
      const config = validateConfig(input.config || {}), planner = new AutomixEngine(toPlannerOptions(config)), formatTransition = detectFormatMismatch(input.outgoingTrack, input.incomingTrack), plan = planner.plan({ currentMap: input.outgoingAnalysis?.map, nextMap: input.incomingAnalysis?.map, currentProfile: input.outgoingAnalysis?.profile, nextProfile: input.incomingAnalysis?.profile, currentDuration: Number(input.outgoingTrack?.duration) || Number(input.outgoingAnalysis?.profile?.duration) || 0 });
      plan.transitionHeadroom = Math.min(plan.transitionHeadroom || 0.9, formatTransition.mismatch ? config.formatMismatchHeadroomPercent / 100 : 0.9);
      plan.formatTransition = formatTransition;
      plan.vocalProtection = config.vocalProtectionPercent / 100;
      const curves = renderCurves(plan, input.points || 256), label = plan.kind === "crossfade" ? "\u6DE1\u5165\u6DE1\u51FA" : "\u667A\u80FD\u8FC7\u6E21", description = planner.describe(plan);
      const recipe = { recipeVersion: TRANSITION_RECIPE_VERSION, executorContractVersion: TRANSITION_EXECUTOR_CONTRACT_VERSION, engineVersion: ENGINE_VERSION, algorithmVersion: ALGORITHM_VERSION, protocolVersion: PROTOCOL_VERSION2, configSchemaVersion: CONFIG_SCHEMA_VERSION, configRevision: Number(input.configRevision) || 0, outgoingId: String(input.outgoingTrack?.id || ""), incomingId: String(input.incomingTrack?.id || ""), kind: plan.kind, label, description, confidence: Number(plan.confidence) || 0, confidenceBreakdown: plan.confidenceBreakdown || null, decision: plan.decisionTrace || null, startAt: plan.startAt, duration: plan.duration, outgoingDuration: plan.outgoingDuration, incomingDuration: plan.incomingDuration, incomingSourceDuration: plan.incomingSourceDuration, outgoingDelay: plan.outgoingDelay, incomingDelay: plan.incomingDelay, cueOut: plan.cueOut, cueIn: plan.cueIn, introOffset: plan.introOffset || 0, playbackRate: plan.playbackRate || 1, outgoingPlaybackRate: plan.outgoingPlaybackRate || 1, maxPlaybackRateShift: plan.maxPlaybackRateShift, rateEnvelope: { ...plan.rateEnvelope }, pitchPreservation: { enabled: true, required: plan.kind === "beatmatch", mode: "time-stretch" }, smartTrim: plan.smartTrim || { enabled: false }, loudness: plan.loudness || null, transitionHeadroom: plan.transitionHeadroom, formatTransition, limiter: limiterRecipe(formatTransition.mismatch), curves, plan };
      return assertTransitionRecipe(recipe);
    }
    module2.exports = { createTransitionRecipe, renderCurves, detectFormatMismatch, trackFormat, limiterRecipe, rateCurve };
  }
});

// src/core/policy.js
var require_policy = __commonJS({
  "src/core/policy.js"(exports2, module2) {
    (function(root, factory) {
      const api = factory();
      if (typeof module2 === "object" && module2.exports) module2.exports = api;
      if (root) root.LumaAutomixPolicy = api;
    })(typeof globalThis !== "undefined" ? globalThis : exports2, function() {
      "use strict";
      function supportsTrack(track, dsdMode) {
        return !!track && (!track.isDsd || dsdMode === "shared");
      }
      function canPrepare({ current, next, dsdMode, dsdActive, dsdShared }) {
        if (!current || !next || dsdActive) return false;
        if (!supportsTrack(current, dsdMode) || !supportsTrack(next, dsdMode)) return false;
        if (current.isDsd && !dsdShared) return false;
        return true;
      }
      function analysisOptions(track, dsdMode) {
        return { allowDsd: !!(track?.isDsd && dsdMode === "shared"), transport: track?.isDsd ? "shared-pcm" : "native-file" };
      }
      return { supportsTrack, canPrepare, analysisOptions };
    });
  }
});

// src/node/engine-service.cjs
var require_engine_service = __commonJS({
  "src/node/engine-service.cjs"(exports2, module2) {
    "use strict";
    var path2 = require("path");
    var os = require("os");
    var { createConfigSession } = require_session();
    var { createAutomixAnalysisService } = require_analysis_service();
    var { createSourcePreparer, DSD_EXTENSIONS } = require_source_preparer();
    var { createTransitionRecipe, renderCurves } = require_recipe();
    var { executorCapabilities, describeExecutorContract } = require_executor_contract();
    var policy = require_policy();
    var { ENGINE_VERSION, PROTOCOL_VERSION: PROTOCOL_VERSION2, CONFIG_SCHEMA_VERSION, ANALYSIS_CACHE_VERSION } = require_constants();
    var { VERSION: ALGORITHM_VERSION } = require_planner();
    function normalizePath(value) {
      const raw = String(value || "").trim();
      if (!raw) return "";
      const resolved = path2.resolve(raw);
      return process.platform === "win32" ? resolved.toLowerCase() : resolved;
    }
    function createPathPolicy(initialRoots = []) {
      let roots = [];
      function setRoots(values) {
        roots = [...new Set((values || []).map(normalizePath).filter(Boolean))];
        return getRoots();
      }
      function getRoots() {
        return roots.slice();
      }
      function isAllowed(filePath) {
        const value = normalizePath(filePath);
        return roots.some((root) => value === root || value.startsWith(root.endsWith(path2.sep) ? root : root + path2.sep));
      }
      setRoots(initialRoots);
      return { setRoots, getRoots, isAllowed };
    }
    function normalizeTrack(track) {
      if (!track || typeof track !== "object") throw Object.assign(new Error("\u6B4C\u66F2\u63CF\u8FF0\u4E0D\u80FD\u4E3A\u7A7A"), { code: "INVALID_TRACK" });
      const requested = String(track.filePath || "").trim();
      if (!requested) throw Object.assign(new Error("\u6B4C\u66F2\u7F3A\u5C11 filePath"), { code: "INVALID_TRACK" });
      const filePath = path2.resolve(requested), format = track.format || {};
      return { ...track, id: String(track.id || filePath), filePath, duration: Math.max(0, Number(track.duration) || 0), sampleRate: Number(format.sampleRate || track.sampleRate) || 0, bitsPerSample: Number(format.bitsPerSample || track.bitsPerSample) || 0, codec: String(format.codec || track.codec || ""), isDsd: !!(format.isDsd ?? track.isDsd) };
    }
    function createEngineService2(options = {}) {
      const cacheRoot = path2.resolve(options.cacheDir || path2.join(process.env.LOCALAPPDATA || path2.join(os.homedir(), ".cache"), "LumaAutoMixEngine", "cache")), pathPolicy = createPathPolicy(options.allowedRoots || []), configSession = createConfigSession({ clientId: options.clientId, initialConfig: options.initialConfig, revision: options.configRevision, onChange: options.onConfigChange }), ffmpegPath = options.ffmpegPath;
      const analysis = createAutomixAnalysisService({ ffmpegPath, isAllowed: pathPolicy.isAllowed, isDsdFile: (filePath) => DSD_EXTENSIONS.has(path2.extname(filePath).toLowerCase()), cacheDir: () => path2.join(cacheRoot, "analysis"), maxCacheBytes: () => Number(configSession.get().values.analysisCacheLimitMb) * 1024 * 1024 });
      const sourcePreparer = createSourcePreparer({ ffmpegPath, isAllowed: pathPolicy.isAllowed, cacheDir: () => path2.join(cacheRoot, "audio") });
      let initialized = false;
      async function initialize() {
        if (!initialized) {
          await configSession.load();
          initialized = true;
          await analysis.pruneCache();
        }
        return hello();
      }
      function hello() {
        return { engineVersion: ENGINE_VERSION, algorithmVersion: ALGORITHM_VERSION, protocolVersion: PROTOCOL_VERSION2, configSchemaVersion: CONFIG_SCHEMA_VERSION, analysisCacheVersion: ANALYSIS_CACHE_VERSION, clientId: configSession.clientId, configPersistence: "host", allowedRoots: pathPolicy.getRoots(), capabilities: { analysis: true, planning: true, sourcePreparation: true, dsdShared: true, dsdExclusiveMixing: false, settingsSchema: true, hostManagedConfig: true, ...executorCapabilities() }, executorContract: describeExecutorContract() };
      }
      async function getConfig() {
        await initialize();
        return configSession.get();
      }
      async function updateConfig(patch) {
        await initialize();
        const record = await configSession.update(patch || {});
        if (Object.hasOwn(patch || {}, "analysisCacheLimitMb")) await analysis.pruneCache();
        return record;
      }
      async function replaceConfig(values, revision) {
        await initialize();
        const record = await configSession.replace(values, revision);
        await analysis.pruneCache();
        return record;
      }
      async function resetConfig() {
        await initialize();
        const record = await configSession.reset();
        await analysis.pruneCache();
        return record;
      }
      async function exportPreset() {
        await initialize();
        return configSession.exportPreset();
      }
      async function importPreset(preset) {
        await initialize();
        const record = await configSession.importPreset(preset);
        await analysis.pruneCache();
        return record;
      }
      async function analysisStatus() {
        await initialize();
        return { ...analysis.status(), cache: await analysis.cacheInfo() };
      }
      async function analyzeTrack(track, requestId = "", purpose = "transition", dsdMode = "exclusive") {
        await initialize();
        const value = normalizeTrack(track);
        if (!pathPolicy.isAllowed(value.filePath)) return { ok: false, error: "\u6587\u4EF6\u4E0D\u5728\u5141\u8BB8\u8BBF\u95EE\u7684\u97F3\u4E50\u76EE\u5F55\u4E2D", code: "FILE_NOT_ALLOWED" };
        return analysis.analyze(value.filePath, value.duration, requestId, { allowDsd: value.isDsd && dsdMode === "shared", transport: value.isDsd ? "shared-pcm" : "native-file", purpose });
      }
      async function prepareSource(track, prepareOptions = {}) {
        await initialize();
        return sourcePreparer.prepare(normalizeTrack(track), prepareOptions);
      }
      async function prepareTransition(params = {}) {
        await initialize();
        const outgoing = normalizeTrack(params.outgoing), incoming = normalizeTrack(params.incoming), dsdMode = params.dsdMode === "shared" ? "shared" : "exclusive", configRecord = configSession.get(), config = configRecord.values;
        if (!config.enabled) return { ok: false, unsupported: "disabled", code: "AUTOMIX_DISABLED" };
        const dsdActive = !!params.dsdActive, dsdShared = !!params.dsdShared || outgoing.isDsd && dsdMode === "shared";
        if (!policy.canPrepare({ current: outgoing, next: incoming, dsdMode, dsdActive, dsdShared })) return { ok: false, unsupported: outgoing.isDsd || incoming.isDsd ? "dsd-exclusive" : "unsupported-transition", code: outgoing.isDsd || incoming.isDsd ? "UNSUPPORTED_DSD_EXCLUSIVE" : "UNSUPPORTED_TRANSITION" };
        const requestId = String(params.requestId || `transition-${Date.now()}`), outRequest = `${requestId}:outgoing`, inRequest = `${requestId}:incoming`;
        const [preparedSource, outgoingAnalysis, incomingAnalysis] = await Promise.all([sourcePreparer.prepare(incoming, { dsdMode, forceTranscode: !!incoming.needsTranscode || incoming.isDsd }), analysis.analyze(outgoing.filePath, outgoing.duration, outRequest, { allowDsd: outgoing.isDsd && dsdMode === "shared", transport: outgoing.isDsd ? "shared-pcm" : "native-file", purpose: "transition" }), analysis.analyze(incoming.filePath, incoming.duration, inRequest, { allowDsd: incoming.isDsd && dsdMode === "shared", transport: incoming.isDsd ? "shared-pcm" : "native-file", purpose: "transition" })]);
        if (!outgoingAnalysis?.ok || !incomingAnalysis?.ok) return { ok: false, code: "ANALYSIS_FAILED", error: outgoingAnalysis?.error || incomingAnalysis?.error || "\u667A\u80FD\u8FC7\u6E21\u5206\u6790\u5931\u8D25", analyses: { outgoing: outgoingAnalysis, incoming: incomingAnalysis } };
        const recipe = createTransitionRecipe({ outgoingTrack: outgoing, incomingTrack: incoming, outgoingAnalysis, incomingAnalysis, config, configRevision: configRecord.revision });
        return { ok: true, recipe, preparedSource, profiles: { outgoing: outgoingAnalysis.profile, incoming: incomingAnalysis.profile }, maps: { outgoing: outgoingAnalysis.map, incoming: incomingAnalysis.map }, cache: { outgoing: !!outgoingAnalysis.cached, incoming: !!incomingAnalysis.cached } };
      }
      function cancel(requestId) {
        const id = String(requestId || "");
        const results = [analysis.cancel(id), analysis.cancel(`${id}:outgoing`), analysis.cancel(`${id}:incoming`)];
        return { ok: true, cancelled: results.reduce((sum, item) => sum + (Number(item.cancelled) || 0), 0) };
      }
      async function shutdown() {
        analysis.cancelAll();
        return { ok: true };
      }
      return { initialize, hello, getConfig, updateConfig, replaceConfig, resetConfig, exportPreset, importPreset, analyzeTrack, prepareSource, prepareTransition, renderCurves, cancel, analysisStatus, setAllowedRoots: pathPolicy.setRoots, getAllowedRoots: pathPolicy.getRoots, shutdown, paths: { cacheRoot } };
    }
    module2.exports = { createEngineService: createEngineService2, createPathPolicy, normalizeTrack };
  }
});

// src/sidecar/server.cjs
var readline = require("readline");
var path = require("path");
var { createEngineService } = require_engine_service();
var { PROTOCOL_VERSION } = require_constants();
var service = null;
var closing = false;
var write = (value) => process.stdout.write(`${JSON.stringify(value)}
`);
function rpcError(id, code, message, engineCode = "", data = {}) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message, data: { ...data, engineCode } } };
}
function defaultFfmpeg() {
  if (process.env.LUMA_AUTOMIX_FFMPEG) return process.env.LUMA_AUTOMIX_FFMPEG;
  try {
    return require("ffmpeg-static");
  } catch {
    return path.join(path.dirname(process.execPath), "ffmpeg.exe");
  }
}
async function dispatch(method, params = {}) {
  if (method === "engine.hello") {
    if (Number(params.protocolVersion) !== PROTOCOL_VERSION) throw Object.assign(new Error(`\u4E0D\u652F\u6301\u7684\u534F\u8BAE\u7248\u672C\uFF1A${params.protocolVersion}`), { code: "PROTOCOL_MISMATCH", rpcCode: -32010, data: { supported: PROTOCOL_VERSION } });
    if (service) await service.shutdown();
    service = createEngineService({ clientId: params.clientId, allowedRoots: params.allowedRoots || [], initialConfig: params.config || params.initialConfig, configRevision: params.configRevision, cacheDir: params.cacheDir, ffmpegPath: defaultFfmpeg() });
    await service.initialize();
    return service.hello();
  }
  if (!service) throw Object.assign(new Error("\u5FC5\u987B\u5148\u8C03\u7528 engine.hello"), { code: "NOT_INITIALIZED", rpcCode: -32011 });
  switch (method) {
    case "config.get":
      return service.getConfig();
    case "config.update":
      return service.updateConfig(params.patch || {});
    case "config.reset":
      return service.resetConfig();
    case "preset.export":
      return service.exportPreset();
    case "preset.import":
      return service.importPreset(params.preset);
    case "track.analyze":
      return service.analyzeTrack(params.track, params.requestId, params.purpose, params.dsdMode);
    case "analysis.cancel":
      return service.cancel(params.requestId);
    case "analysis.status":
      return service.analysisStatus();
    case "source.prepare":
      return service.prepareSource(params.track, { dsdMode: params.dsdMode, forceTranscode: params.forceTranscode });
    case "transition.prepare":
      return service.prepareTransition(params);
    case "transition.renderCurves":
      return service.renderCurves(params.plan, params.points);
    case "engine.shutdown":
      closing = true;
      await service.shutdown();
      return { ok: true };
    default:
      throw Object.assign(new Error(`\u672A\u77E5\u65B9\u6CD5\uFF1A${method}`), { code: "METHOD_NOT_FOUND", rpcCode: -32601 });
  }
}
async function handle(line) {
  let request;
  try {
    request = JSON.parse(line);
  } catch {
    write(rpcError(null, -32700, "JSON \u89E3\u6790\u5931\u8D25", "PARSE_ERROR"));
    return;
  }
  if (request?.jsonrpc !== "2.0" || typeof request.method !== "string") {
    write(rpcError(request?.id, -32600, "\u65E0\u6548\u7684 JSON-RPC \u8BF7\u6C42", "INVALID_REQUEST"));
    return;
  }
  try {
    const result = await dispatch(request.method, request.params || {});
    if (request.id !== void 0) write({ jsonrpc: "2.0", id: request.id, result });
    if (closing) setImmediate(() => process.exit(0));
  } catch (error) {
    if (request.id !== void 0) write(rpcError(request.id, Number(error.rpcCode) || -32e3, error.message || "\u5F15\u64CE\u9519\u8BEF", error.code || "ENGINE_ERROR", error.data || {}));
  }
}
var commandChain = Promise.resolve();
readline.createInterface({ input: process.stdin, crlfDelay: Infinity, terminal: false }).on("line", (line) => {
  if (line.trim()) commandChain = commandChain.then(() => handle(line));
}).on("close", () => {
  commandChain = commandChain.then(async () => {
    try {
      await service?.shutdown();
    } catch {
    }
    if (!closing) process.exit(0);
  });
});
process.on("uncaughtException", (error) => process.stderr.write(`[LumaAutoMix] ${error.stack || error}
`));
process.on("unhandledRejection", (error) => process.stderr.write(`[LumaAutoMix] ${error?.stack || error}
`));
