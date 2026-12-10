"use strict";
var LumaAutoMixWebBundle = (() => {
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __commonJS = (cb, mod) => function __require() {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  };

  // src/core/executor-contract.cjs
  var require_executor_contract = __commonJS({
    "src/core/executor-contract.cjs"(exports, module) {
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
      module.exports = {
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

  // src/web/web-audio-executor.js
  var require_web_audio_executor = __commonJS({
    "src/web/web-audio-executor.js"(exports, module) {
      (function(root, factory) {
        const api = factory();
        if (typeof module === "object" && module.exports) module.exports = api;
        if (root) root.LumaAutoMixWeb = api;
      })(typeof globalThis !== "undefined" ? globalThis : exports, function() {
        "use strict";
        const { RATE_LIMITS, DEFAULT_LIMITER, rateAt } = require_executor_contract();
        const clamp = (value, min, max) => Math.max(min, Math.min(max, Number(value) || 0));
        const pitchProperties = ["preservesPitch", "webkitPreservesPitch", "mozPreservesPitch"];
        function setPitchPreservation(media, enabled = true) {
          if (!media) return false;
          let supported = false;
          for (const property of pitchProperties) {
            try {
              if (property in media) {
                media[property] = !!enabled;
                supported = media[property] === !!enabled || supported;
              }
            } catch {
            }
          }
          return supported;
        }
        function setPlaybackRate(media, value) {
          if (!media) return 1;
          const safe = clamp(value, RATE_LIMITS.minimum, RATE_LIMITS.maximum) || 1;
          try {
            setPitchPreservation(media, true);
            media.playbackRate = safe;
            setPitchPreservation(media, true);
          } catch {
          }
          return Number(media.playbackRate) || safe;
        }
        function resetPlaybackRate(media) {
          if (!media) return;
          try {
            media.defaultPlaybackRate = 1;
            setPlaybackRate(media, 1);
          } catch {
          }
        }
        class WebAudioTransitionExecutor {
          constructor(options = {}) {
            if (typeof options.getAudioContext !== "function" || typeof options.ensureAudioGraph !== "function") throw new Error("WebAudioTransitionExecutor requires getAudioContext and ensureAudioGraph.");
            this.options = options;
            this.prepared = null;
            this.active = false;
            this.timer = 0;
            this.incomingTimer = 0;
            this.clockTimer = 0;
            this.clockNode = null;
            this.clockGain = null;
            this.clockModuleReady = false;
            this.clockModulePromise = null;
            this.rateClockAt = 0;
            this.rateExpectedAt = 0;
            this.rateCommand = 1;
            this.rateUpdatedAt = 0;
            this.rateWriteCount = 0;
            this.serial = 0;
          }
          get context() {
            return this.options.getAudioContext();
          }
          emit(type, detail = {}) {
            try {
              this.options.onEvent?.({ type, ...detail });
            } catch {
            }
          }
          async ensureClockModule() {
            const context = this.context, url = this.options.workletUrl;
            if (!context?.audioWorklet || !url) return false;
            if (this.clockModuleReady) return true;
            if (!this.clockModulePromise) this.clockModulePromise = context.audioWorklet.addModule(url).then(() => this.clockModuleReady = true).catch(() => false).finally(() => this.clockModulePromise = null);
            return !!await this.clockModulePromise;
          }
          smoothGain(graph, target, seconds = 0.16) {
            const context = this.context;
            if (!graph?.gain || !context) return;
            const param = graph.gain.gain, now = context.currentTime;
            try {
              if (typeof param.cancelAndHoldAtTime === "function") param.cancelAndHoldAtTime(now);
              else {
                param.cancelScheduledValues(now);
                param.setValueAtTime(param.value, now);
              }
              param.linearRampToValueAtTime(target, now + seconds);
            } catch {
              param.value = target;
            }
          }
          setProtection(enabled, recipe = this.prepared?.recipe, fast = false) {
            const context = this.context, limiter = this.options.getMasterLimiter?.();
            if (!context || !limiter) return;
            const config = recipe?.limiter || {}, now = context.currentTime, end = now + (enabled ? fast ? 0.035 : 0.16 : 0.45), values = enabled ? [[limiter.threshold, Number(config.thresholdDb ?? DEFAULT_LIMITER.thresholdDb)], [limiter.ratio, Number(config.ratio ?? DEFAULT_LIMITER.ratio)], [limiter.knee, Number(config.kneeDb ?? DEFAULT_LIMITER.kneeDb)], [limiter.attack, Number(config.attackSeconds ?? DEFAULT_LIMITER.attackSeconds)], [limiter.release, Number(config.releaseSeconds ?? DEFAULT_LIMITER.releaseSeconds)]] : [[limiter.threshold, 0], [limiter.ratio, 1], [limiter.knee, 0], [limiter.attack, 2e-3], [limiter.release, 0.12]];
            for (const [param, target] of values) {
              if (!param) continue;
              param.cancelScheduledValues(now);
              param.setValueAtTime(param.value, now);
              param.linearRampToValueAtTime(target, end);
            }
          }
          async prime(media, graph, offset) {
            const context = this.context, target = Math.min(Math.max(0, Number(offset) || 0), Math.max(0, (media.duration || 0) - 0.2)), muted = media.muted, primeMilliseconds = clamp(this.options.primeMilliseconds ?? 70, 0, 500);
            try {
              graph.gain.gain.cancelScheduledValues(context.currentTime);
              graph.gain.gain.setValueAtTime(0, context.currentTime);
              media.muted = true;
              media.currentTime = target;
              await media.play();
              if (primeMilliseconds) await new Promise((resolve) => setTimeout(resolve, primeMilliseconds));
              media.pause();
              media.currentTime = target;
              return true;
            } catch {
              return false;
            } finally {
              media.muted = muted;
              resetPlaybackRate(media);
            }
          }
          async prepare({ outgoing, incoming, recipe }) {
            if (!outgoing || !incoming || !recipe) throw new Error("prepare requires outgoing, incoming and recipe.");
            this.cancel("replace");
            const serial = ++this.serial;
            resetPlaybackRate(outgoing);
            resetPlaybackRate(incoming);
            if (recipe.kind === "beatmatch" && (!setPitchPreservation(outgoing, true) || !setPitchPreservation(incoming, true))) throw new Error("Both decks require pitch preservation for beat matching.");
            this.emit("preparing", { recipe });
            const [outGraph, inGraph] = await Promise.all([this.options.ensureAudioGraph(outgoing), this.options.ensureAudioGraph(incoming)]);
            if (serial !== this.serial) return null;
            if (!outGraph || !inGraph) throw new Error("\u97F3\u9891\u6DF7\u5408\u5668\u4E0D\u53EF\u7528");
            const [clockPreloaded, decoderPrimed] = await Promise.all([this.ensureClockModule(), this.prime(incoming, inGraph, recipe.introOffset || 0)]);
            if (serial !== this.serial) return null;
            this.prepared = { outgoing, incoming, outGraph, inGraph, recipe, clockPreloaded, decoderPrimed, incomingStarted: false, startedAt: 0 };
            this.emit("prepared", { recipe, clockPreloaded, decoderPrimed });
            return this.prepared;
          }
          armProtection() {
            if (!this.prepared || this.active) return false;
            this.setProtection(true, this.prepared.recipe, false);
            this.prepared.protectionArmed = true;
            return true;
          }
          applyCurves(prepared) {
            const context = this.context, { outGraph, inGraph, recipe } = prepared, now = context.currentTime, duration = Math.max(0.1, Number(recipe.duration) || 0.1), fadeOut = Float32Array.from(recipe.curves?.fadeOut || [1, 0]), fadeIn = Float32Array.from(recipe.curves?.fadeIn || [0, 1]), outParam = outGraph.gain.gain, inParam = inGraph.gain.gain, base = Math.max(0, Number(outParam.value) || 0), safeOut = base > 0.999 && base < 1.001 ? fadeOut : Float32Array.from(fadeOut, (value) => value * base);
            if (typeof outParam.cancelAndHoldAtTime === "function") outParam.cancelAndHoldAtTime(now);
            else outParam.cancelScheduledValues(now);
            outParam.setValueAtTime(base, now);
            outParam.setValueCurveAtTime(safeOut, now, duration);
            inParam.cancelScheduledValues(now);
            inParam.setValueAtTime(0, now);
            inParam.setValueCurveAtTime(fadeIn, now, duration);
          }
          async startIncoming() {
            const prepared = this.prepared;
            if (!this.active || !prepared) return false;
            await prepared.incoming.play();
            if (!this.active || prepared !== this.prepared) {
              prepared.incoming.pause();
              return false;
            }
            prepared.incomingStarted = true;
            this.rateClockAt = this.context.currentTime;
            this.rateExpectedAt = prepared.incoming.currentTime;
            this.rateCommand = Number(prepared.incoming.playbackRate) || 1;
            this.rateUpdatedAt = 0;
            return true;
          }
          async start() {
            const prepared = this.prepared;
            if (!prepared || this.active) return false;
            const context = this.context;
            if (!context) throw new Error("AudioContext \u4E0D\u53EF\u7528");
            this.active = true;
            this.rateWriteCount = 0;
            prepared.startedAt = context.currentTime;
            if (!prepared.protectionArmed) this.setProtection(true, prepared.recipe, true);
            prepared.incoming.currentTime = Math.min(Math.max(0, prepared.recipe.introOffset || 0), Math.max(0, (prepared.incoming.duration || 0) - 0.2));
            resetPlaybackRate(prepared.outgoing);
            resetPlaybackRate(prepared.incoming);
            this.applyCurves(prepared);
            const delay = Math.max(0, Number(prepared.recipe.incomingDelay) || 0);
            if (delay <= 0.025) {
              if (!await this.startIncoming()) return false;
            } else this.incomingTimer = setTimeout(() => {
              this.incomingTimer = 0;
              void this.startIncoming().catch((error) => this.cancel(error.message || "incoming-start-failed"));
            }, delay * 1e3);
            await this.startClock();
            if (!this.active) return false;
            this.timer = setTimeout(() => this.finish(), Math.max(600, Number(prepared.recipe.duration) * 1e3 + 350));
            this.emit("transition-start", { recipe: prepared.recipe });
            return true;
          }
          async startClock() {
            this.stopClock();
            if (!this.active) return false;
            const context = this.context;
            if (context?.audioWorklet && this.clockModuleReady && typeof AudioWorkletNode !== "undefined") {
              try {
                const node = new AudioWorkletNode(context, "luma-transition-clock"), gain = context.createGain();
                gain.gain.value = 0;
                node.connect(gain);
                gain.connect(context.destination);
                node.port.onmessage = (event) => this.tick(Number(event.data?.audioTime) || context.currentTime);
                this.clockNode = node;
                this.clockGain = gain;
                return true;
              } catch {
              }
            }
            this.clockTimer = setInterval(() => this.tick(context.currentTime), 20);
            return true;
          }
          stopClock() {
            if (this.clockTimer) clearInterval(this.clockTimer);
            this.clockTimer = 0;
            try {
              this.clockNode?.disconnect();
              this.clockGain?.disconnect();
            } catch {
            }
            this.clockNode = this.clockGain = null;
          }
          tick(audioTime = this.context?.currentTime || 0) {
            const prepared = this.prepared;
            if (!this.active || !prepared) return;
            const elapsed = Math.max(0, audioTime - prepared.startedAt), recipe = prepared.recipe, progress = clamp(elapsed / Math.max(0.1, recipe.duration), 0, 1);
            for (const deck of ["outgoing", "incoming"]) {
              if (deck === "incoming" && !prepared.incomingStarted) continue;
              const media = prepared[deck], target = rateAt(recipe, elapsed, deck);
              if (Math.abs(target - (Number(media.playbackRate) || 1)) > 1e-5) {
                setPlaybackRate(media, target);
                this.rateWriteCount++;
              }
            }
            this.emit("transition-progress", { recipe, progress });
            if (progress >= 1) this.finish();
          }
          finish() {
            const prepared = this.prepared;
            if (!this.active || !prepared) return false;
            clearTimeout(this.timer);
            clearTimeout(this.incomingTimer);
            this.timer = this.incomingTimer = 0;
            this.stopClock();
            this.active = false;
            this.setProtection(false, prepared.recipe);
            resetPlaybackRate(prepared.outgoing);
            resetPlaybackRate(prepared.incoming);
            this.smoothGain(prepared.inGraph, 1, 0.12);
            try {
              prepared.outgoing.pause();
            } catch {
            }
            this.prepared = null;
            this.emit("handoff", { recipe: prepared.recipe, outgoing: prepared.outgoing, incoming: prepared.incoming });
            try {
              this.options.onHandoff?.(prepared);
            } catch (error) {
              this.emit("error", { error });
            }
            return true;
          }
          cancel(reason = "cancelled") {
            const prepared = this.prepared;
            this.serial++;
            clearTimeout(this.timer);
            clearTimeout(this.incomingTimer);
            this.timer = this.incomingTimer = 0;
            this.stopClock();
            this.active = false;
            if (prepared) {
              resetPlaybackRate(prepared.outgoing);
              resetPlaybackRate(prepared.incoming);
              this.smoothGain(prepared.outGraph, 1, 0.18);
              try {
                prepared.incoming.pause();
              } catch {
              }
              try {
                this.options.disposeIncoming?.(prepared.incoming, prepared);
              } catch {
              }
              this.setProtection(false, prepared.recipe);
              this.emit("cancelled", { reason, recipe: prepared.recipe });
            }
            this.prepared = null;
            return reason;
          }
          dispose() {
            this.cancel("dispose");
            this.clockModulePromise = null;
          }
          get status() {
            return { prepared: !!this.prepared, active: this.active, recipe: this.prepared?.recipe || null, rateWriteCount: this.rateWriteCount, pitchPreserved: !!this.prepared && pitchProperties.some((property) => property in this.prepared.incoming && this.prepared.incoming[property] === true) && pitchProperties.some((property) => property in this.prepared.outgoing && this.prepared.outgoing[property] === true) };
          }
        }
        return { VERSION: "1.5.0", WebAudioTransitionExecutor, resetPlaybackRate, setPlaybackRate, setPitchPreservation };
      });
    }
  });

  // src/browser/web-entry.js
  var require_web_entry = __commonJS({
    "src/browser/web-entry.js"(exports, module) {
      var api = require_web_audio_executor();
      globalThis.LumaAutoMixWeb = api;
      module.exports = api;
    }
  });
  return require_web_entry();
})();
