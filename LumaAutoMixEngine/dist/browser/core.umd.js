"use strict";
var LumaAutoMixBundle = (() => {
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __commonJS = (cb, mod) => function __require() {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  };

  // src/core/planner.js
  var require_planner = __commonJS({
    "src/core/planner.js"(exports, module) {
      (function(root, factory) {
        const api = factory();
        if (typeof module === "object" && module.exports) module.exports = api;
        if (root) root.LumaAutomix = api;
      })(typeof globalThis !== "undefined" ? globalThis : exports, function() {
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

  // src/core/policy.js
  var require_policy = __commonJS({
    "src/core/policy.js"(exports, module) {
      (function(root, factory) {
        const api = factory();
        if (typeof module === "object" && module.exports) module.exports = api;
        if (root) root.LumaAutomixPolicy = api;
      })(typeof globalThis !== "undefined" ? globalThis : exports, function() {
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

  // src/config/schema.js
  var require_schema = __commonJS({
    "src/config/schema.js"(exports, module) {
      (function(root, factory) {
        const api = factory();
        if (typeof module === "object" && module.exports) module.exports = api;
        if (root) root.LumaAutoMixSettings = api;
      })(typeof globalThis !== "undefined" ? globalThis : exports, function() {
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

  // src/constants.cjs
  var require_constants = __commonJS({
    "src/constants.cjs"(exports, module) {
      "use strict";
      var ENGINE_VERSION = "1.5.0";
      var PROTOCOL_VERSION = 1;
      var CONFIG_SCHEMA_VERSION = 3;
      var ANALYSIS_CACHE_VERSION = "automix-profile-v10";
      module.exports = { ENGINE_VERSION, PROTOCOL_VERSION, CONFIG_SCHEMA_VERSION, ANALYSIS_CACHE_VERSION };
    }
  });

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

  // src/core/recipe.cjs
  var require_recipe = __commonJS({
    "src/core/recipe.cjs"(exports, module) {
      "use strict";
      var { AutomixEngine, VERSION: ALGORITHM_VERSION } = require_planner();
      var { ENGINE_VERSION, PROTOCOL_VERSION, CONFIG_SCHEMA_VERSION } = require_constants();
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
        const recipe = { recipeVersion: TRANSITION_RECIPE_VERSION, executorContractVersion: TRANSITION_EXECUTOR_CONTRACT_VERSION, engineVersion: ENGINE_VERSION, algorithmVersion: ALGORITHM_VERSION, protocolVersion: PROTOCOL_VERSION, configSchemaVersion: CONFIG_SCHEMA_VERSION, configRevision: Number(input.configRevision) || 0, outgoingId: String(input.outgoingTrack?.id || ""), incomingId: String(input.incomingTrack?.id || ""), kind: plan.kind, label, description, confidence: Number(plan.confidence) || 0, confidenceBreakdown: plan.confidenceBreakdown || null, decision: plan.decisionTrace || null, startAt: plan.startAt, duration: plan.duration, outgoingDuration: plan.outgoingDuration, incomingDuration: plan.incomingDuration, incomingSourceDuration: plan.incomingSourceDuration, outgoingDelay: plan.outgoingDelay, incomingDelay: plan.incomingDelay, cueOut: plan.cueOut, cueIn: plan.cueIn, introOffset: plan.introOffset || 0, playbackRate: plan.playbackRate || 1, outgoingPlaybackRate: plan.outgoingPlaybackRate || 1, maxPlaybackRateShift: plan.maxPlaybackRateShift, rateEnvelope: { ...plan.rateEnvelope }, pitchPreservation: { enabled: true, required: plan.kind === "beatmatch", mode: "time-stretch" }, smartTrim: plan.smartTrim || { enabled: false }, loudness: plan.loudness || null, transitionHeadroom: plan.transitionHeadroom, formatTransition, limiter: limiterRecipe(formatTransition.mismatch), curves, plan };
        return assertTransitionRecipe(recipe);
      }
      module.exports = { createTransitionRecipe, renderCurves, detectFormatMismatch, trackFormat, limiterRecipe, rateCurve };
    }
  });

  // src/web/realtime-beat-engine.js
  var require_realtime_beat_engine = __commonJS({
    "src/web/realtime-beat-engine.js"(exports, module) {
      (function(root, factory) {
        const api = factory();
        if (typeof module === "object" && module.exports) module.exports = api;
        if (root) root.TheAudioBeatEngine = api;
      })(typeof globalThis !== "undefined" ? globalThis : exports, function() {
        "use strict";
        const clamp01 = (value) => Math.max(0, Math.min(1, Number(value) || 0));
        function bandRms(data, sampleRate, fftSize, hz0, hz1) {
          const binHz = sampleRate / fftSize, a = Math.max(1, Math.floor(hz0 / binHz)), b = Math.min(data.length - 1, Math.ceil(hz1 / binHz));
          let sum = 0, count = 0;
          for (let i = a; i <= b; i++) {
            const value = data[i] / 255;
            sum += value * value;
            count++;
          }
          return count ? Math.sqrt(sum / count) : 0;
        }
        function follow(current, next, dt, upTau, downTau) {
          const tau = next > current ? upTau : downTau;
          return current + (next - current) * (1 - Math.exp(-dt / Math.max(1e-3, tau)));
        }
        class BeatEngine {
          constructor() {
            this.reset(0);
          }
          reset(time = 0) {
            this.rt = { subFast: 0, subSlow: 0, lowFast: 0, lowSlow: 0, bodyFast: 0, bodySlow: 0, vocalFast: 0, vocalSlow: 0, snapFast: 0, snapSlow: 0, prevSub: 0, prevLow: 0, prevBody: 0, prevVocal: 0, prevSnap: 0, prevRms: 0, onsetAvg: 0.012, onsetPeak: 0.06, subPeak: 0.14, lowPeak: 0.18, bodyPeak: 0.16, vocalPeak: 0.16, snapPeak: 0.14, lastHitAt: -10, tempoGap: 0, tempoConfidence: 0, beatCount: 0, primedFrames: 0, warmupUntil: time + 1.15, pulse: 0, score: 0 };
            this.smoothBass = this.smoothMid = this.smoothTreble = this.smoothEnergy = this.prevEnergy = 0;
            this.bassPeak = 0.12;
            this.midPeak = 0.1;
            this.treblePeak = 0.08;
            this.energyPeak = 0.1;
            this.beatPulse = 0;
          }
          realtime(frame) {
            const { frequencyData, timeData, sampleRate, fftSize, time } = frame, dt = Math.max(1e-3, Math.min(0.08, frame.dt || 0.016)), rt = this.rt;
            const sub = bandRms(frequencyData, sampleRate, fftSize, 38, 74), kick = bandRms(frequencyData, sampleRate, fftSize, 52, 165), body = bandRms(frequencyData, sampleRate, fftSize, 165, 420), vocal = bandRms(frequencyData, sampleRate, fftSize, 420, 2600), snap = bandRms(frequencyData, sampleRate, fftSize, 1800, 9200), low = Math.min(1, kick * 0.86 + sub * 0.42);
            let rms = 0;
            for (let i = 0; i < timeData.length; i++) {
              const value = (timeData[i] - 128) / 128;
              rms += value * value;
            }
            rms = Math.sqrt(rms / Math.max(1, timeData.length));
            rt.subFast = follow(rt.subFast, sub, dt, 0.018, 0.064);
            rt.subSlow = follow(rt.subSlow, sub, dt, 0.32, 0.52);
            rt.lowFast = follow(rt.lowFast, low, dt, 0.016, 0.07);
            rt.lowSlow = follow(rt.lowSlow, low, dt, 0.3, 0.54);
            rt.bodyFast = follow(rt.bodyFast, body, dt, 0.02, 0.082);
            rt.bodySlow = follow(rt.bodySlow, body, dt, 0.36, 0.6);
            rt.vocalFast = follow(rt.vocalFast, vocal, dt, 0.026, 0.09);
            rt.vocalSlow = follow(rt.vocalSlow, vocal, dt, 0.34, 0.58);
            rt.snapFast = follow(rt.snapFast, snap, dt, 0.012, 0.06);
            rt.snapSlow = follow(rt.snapSlow, snap, dt, 0.3, 0.52);
            rt.subPeak = Math.max(rt.subPeak * Math.pow(0.99, dt * 60), sub, 0.045);
            rt.lowPeak = Math.max(rt.lowPeak * Math.pow(0.989, dt * 60), low, 0.06);
            rt.bodyPeak = Math.max(rt.bodyPeak * Math.pow(0.99, dt * 60), body, 0.04);
            rt.vocalPeak = Math.max(rt.vocalPeak * Math.pow(0.99, dt * 60), vocal, 0.04);
            rt.snapPeak = Math.max(rt.snapPeak * Math.pow(0.99, dt * 60), snap, 0.035);
            const subFlux = Math.max(0, sub - rt.prevSub), lowFlux = Math.max(0, low - rt.prevLow), bodyFlux = Math.max(0, body - rt.prevBody), vocalFlux = Math.max(0, vocal - rt.prevVocal), snapFlux = Math.max(0, snap - rt.prevSnap), rmsFlux = Math.max(0, rms - rt.prevRms), subRise = Math.max(0, rt.subFast - rt.subSlow), lowRise = Math.max(0, rt.lowFast - rt.lowSlow), bodyRise = Math.max(0, rt.bodyFast - rt.bodySlow), vocalRise = Math.max(0, rt.vocalFast - rt.vocalSlow), snapRise = Math.max(0, rt.snapFast - rt.snapSlow);
            const drumOnset = subRise * 0.88 + subFlux * 0.66 + lowRise * 1.62 + lowFlux * 1.34, musicalOnset = bodyRise * 0.34 + bodyFlux * 0.24 + vocalRise * 0.52 + vocalFlux * 0.36 + snapRise * 0.08 + snapFlux * 0.06 + rmsFlux * 0.2, onset = drumOnset + musicalOnset * 0.16;
            rt.onsetAvg = follow(rt.onsetAvg, onset, dt, 1.1, 1.1);
            rt.onsetPeak = Math.max(rt.onsetPeak * Math.pow(0.988, dt * 60), onset, 0.032);
            const floor = rt.onsetAvg * 0.84, score = clamp01((onset - floor) / Math.max(0.014, rt.onsetPeak - floor)), subNorm = clamp01(sub / Math.max(0.045, rt.subPeak * 0.7)), lowNorm = clamp01(low / Math.max(0.06, rt.lowPeak * 0.72)), bodyNorm = clamp01(body / Math.max(0.045, rt.bodyPeak * 0.72)), vocalNorm = clamp01(vocal / Math.max(0.045, rt.vocalPeak * 0.72)), snapNorm = clamp01(snap / Math.max(0.04, rt.snapPeak * 0.72));
            rt.primedFrames++;
            const gapFromLast = time - rt.lastHitAt, expectedGap = rt.tempoGap > 0 ? rt.tempoGap : 0, phaseWindow = expectedGap ? Math.max(0.055, Math.min(0.105, expectedGap * 0.16)) : 0, tempoDue = expectedGap > 0 && gapFromLast > expectedGap - phaseWindow && gapFromLast < expectedGap + phaseWindow, lowPresence = Math.max(lowNorm, subNorm * 0.74), lowAttack = lowRise + lowFlux * 0.72 + subRise * 0.58 + subFlux * 0.4, lowDominance = low / Math.max(1e-3, vocal * 0.84 + body * 0.36 + snap * 0.1), lowFluxDominance = (lowFlux + subFlux * 0.58) / Math.max(1e-3, vocalFlux * 0.72 + bodyFlux * 0.42 + snapFlux * 0.16), voiceMask = vocalNorm > 0.58 && lowDominance < 0.86 && lowFluxDominance < 1.1;
            let drumGate = lowPresence > 0.38 && lowAttack > Math.max(0.014, rt.onsetAvg * 0.34) && !voiceMask;
            drumGate = drumGate && (lowDominance > 0.72 || lowFluxDominance > 1.02 || subNorm > 0.56);
            const strongTransient = drumGate && score > 0.54 && drumOnset > rt.onsetAvg * 0.84, kickTransient = drumGate && score > 0.4 && lowAttack > Math.max(0.018, rt.onsetAvg * 0.46), tempoAssist = tempoDue && rt.tempoConfidence > 0.42 && drumGate && score > 0.22 && lowAttack > Math.max(0.016, rt.onsetAvg * 0.34), hasTempoLock = expectedGap >= 0.42 && expectedGap <= 0.88 && rt.tempoConfidence > 0.38, lockedWindow = hasTempoLock ? Math.max(0.07, Math.min(0.11, expectedGap * 0.16)) : 0, gapRaw = time - rt.lastHitAt;
            let candidateHit = strongTransient || kickTransient || tempoAssist, rhythmAccept = false;
            if (time < rt.warmupUntil || rt.primedFrames < 18) candidateHit = false;
            if (candidateHit) {
              if (rt.lastHitAt < 0) rhythmAccept = strongTransient && score > 0.62 && lowPresence > 0.48;
              else if (hasTempoLock) {
                const one = Math.abs(gapRaw - expectedGap), two = Math.abs(gapRaw - expectedGap * 2);
                rhythmAccept = one <= lockedWindow && (kickTransient || strongTransient) || two <= lockedWindow * 1.35 && strongTransient && score > 0.58 || gapRaw > expectedGap * 1.55 && strongTransient && lowPresence > 0.44;
              } else rhythmAccept = gapRaw >= 0.46 && strongTransient && score > 0.58 && lowPresence > 0.44;
            }
            let hit = candidateHit && rhythmAccept, minGap = hasTempoLock ? Math.max(0.4, Math.min(0.54, expectedGap * 0.72)) : 0.46;
            if (hit && gapRaw < minGap) hit = false;
            rt.prevSub = sub;
            rt.prevLow = low;
            rt.prevBody = body;
            rt.prevVocal = vocal;
            rt.prevSnap = snap;
            rt.prevRms = rms;
            rt.score = score;
            rt.pulse *= Math.pow(0.18, dt);
            rt.tempoConfidence *= Math.pow(0.996, dt * 60);
            if (!hit) return { hit: false, score, low: lowNorm, body: bodyNorm, vocal: vocalNorm, snap: snapNorm, rms };
            if (rt.lastHitAt > 0) {
              let gap = time - rt.lastHitAt;
              while (gap > 0.88) gap *= 0.5;
              while (gap < 0.42) gap *= 2;
              if (gap >= 0.42 && gap <= 0.88) {
                rt.tempoGap = rt.tempoGap ? rt.tempoGap * 0.78 + gap * 0.22 : gap;
                rt.tempoConfidence = Math.min(1, rt.tempoConfidence + (tempoAssist ? 0.04 : 0.18));
              }
            }
            rt.lastHitAt = time;
            rt.beatCount++;
            const strength = clamp01(0.24 + score * 0.36 + lowPresence * 0.34 + Math.min(1.25, lowDominance) * 0.07 + rmsFlux * 0.95);
            rt.pulse = Math.max(rt.pulse, strength);
            return { hit: true, time, strength, confidence: clamp01(score * 0.62 + lowPresence * 0.26 + rt.tempoConfidence * 0.12), low: Math.max(0.05, lowPresence), body: Math.max(0.02, bodyNorm * 0.62), snap: Math.max(0.02, snapNorm), tempoGap: rt.tempoGap, score, rms };
          }
          process(frame) {
            const dt = Math.max(1e-3, Math.min(0.08, frame.dt || 0.016)), frequencyData = frame.frequencyData, timeData = frame.timeData, mainFrequencyData = frame.mainFrequencyData || frequencyData, mainTimeData = frame.mainTimeData || timeData, sampleRate = frame.sampleRate || 44100, fftSize = frame.fftSize || 2048;
            let bKick = bandRms(mainFrequencyData, sampleRate, fftSize, 38, 165), mid = bandRms(mainFrequencyData, sampleRate, fftSize, 3e3, 6e3), treble = bandRms(mainFrequencyData, sampleRate, fftSize, 6e3, Math.min(18e3, sampleRate * 0.46)), rms = 0;
            for (let i = 0; i < mainTimeData.length; i++) {
              const value = (mainTimeData[i] - 128) / 128;
              rms += value * value;
            }
            rms = Math.sqrt(rms / Math.max(1, mainTimeData.length));
            this.bassPeak = Math.max(this.bassPeak * 0.994, bKick, 0.03);
            this.midPeak = Math.max(this.midPeak * 0.993, mid, 0.026);
            this.treblePeak = Math.max(this.treblePeak * 0.992, treble, 0.018);
            this.energyPeak = Math.max(this.energyPeak * 0.995, rms, 0.03);
            const rb = Math.min(1, Math.pow(bKick / Math.max(0.038, this.bassPeak * 0.66), 0.78)), rm = Math.min(1, Math.pow(mid / Math.max(0.025, this.midPeak * 0.7), 0.86)), rt = Math.min(1, Math.pow(treble / Math.max(0.02, this.treblePeak * 0.74), 0.92)), re = Math.min(1, Math.pow(rms / Math.max(0.034, this.energyPeak * 0.68), 0.82)), live = this.realtime(frame);
            this.beatPulse *= Math.pow(0.36, dt);
            let onset = false;
            if (live.hit) {
              this.beatPulse = Math.max(this.beatPulse, Math.min(0.62, live.strength * 0.68));
              onset = true;
            }
            const scheduled = frame.scheduledBeat;
            if (scheduled) {
              const strength = typeof scheduled === "number" ? scheduled : Math.max(Number(scheduled.strength) || 0, Number(scheduled.impact) || 0);
              this.beatPulse = Math.max(this.beatPulse, Math.min(0.78, 0.14 + strength * 0.64));
              onset = true;
            }
            const env = (previous, next, attack, release) => previous + (next - previous) * (next > previous ? attack : release);
            this.smoothBass = env(this.smoothBass, Math.min(0.82, rb * 0.78 + re * 0.025), 0.28, 0.075);
            this.smoothMid = env(this.smoothMid, Math.min(0.68, rm * 0.64 + re * 0.025), 0.18, 0.06);
            this.smoothTreble = env(this.smoothTreble, Math.min(0.56, rt * 0.54), 0.18, 0.055);
            this.smoothEnergy = env(this.smoothEnergy, Math.min(0.72, re), 0.16, 0.055);
            this.prevEnergy = this.prevEnergy * 0.88 + re * 0.12;
            return { bass: Math.min(0.9, this.smoothBass * 1.05 + this.beatPulse * 0.18), mid: Math.min(0.72, this.smoothMid * 1.12), treble: Math.min(0.62, this.smoothTreble * 1.2), energy: Math.max(this.smoothEnergy, this.beatPulse * 0.3), beat: this.beatPulse, onset, realtimeHit: live.hit, tempoGap: this.rt.tempoGap, tempoConfidence: this.rt.tempoConfidence };
          }
        }
        return { VERSION: "the-audio-player-rt-v1", BeatEngine, bandRms };
      });
    }
  });

  // src/browser/core-entry.js
  var require_core_entry = __commonJS({
    "src/browser/core-entry.js"(exports, module) {
      var planner = require_planner();
      var policy = require_policy();
      var settings = require_schema();
      var recipe = require_recipe();
      var executorContract = require_executor_contract();
      var realtime = require_realtime_beat_engine();
      var constants = require_constants();
      var api = { ...constants, ...planner, policy, settings, ...recipe, ...executorContract, realtime };
      globalThis.LumaAutoMixEngine = api;
      globalThis.LumaAutomix = planner;
      globalThis.LumaAutomixPolicy = policy;
      globalThis.LumaAutoMixSettings = settings;
      globalThis.TheAudioBeatEngine = realtime;
      module.exports = api;
    }
  });
  return require_core_entry();
})();
