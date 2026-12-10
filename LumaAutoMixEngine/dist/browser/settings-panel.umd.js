var LumaAutoMixSettingsPanelBundle = (() => {
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __commonJS = (cb, mod) => function __require() {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  };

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

  // src/ui/settings-panel.js
  var require_settings_panel = __commonJS({
    "src/ui/settings-panel.js"(exports, module) {
      (function(root, factory) {
        const api = factory(typeof module === "object" && module.exports ? require_schema() : root.LumaAutoMixSettings);
        if (typeof module === "object" && module.exports) module.exports = api;
        if (root) root.LumaAutoMixSettingsUI = api;
      })(typeof globalThis !== "undefined" ? globalThis : exports, function(settings) {
        "use strict";
        const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
        const clone = (value) => JSON.parse(JSON.stringify(value));
        function createLocalStorageAdapter(storage, key = "luma.automix.config") {
          if (!storage || typeof storage.getItem !== "function" || typeof storage.setItem !== "function") throw new Error("\u9700\u8981\u53EF\u7528\u7684 localStorage \u5B9E\u4F8B\u3002");
          return { key, load() {
            const raw = storage.getItem(key);
            return raw ? JSON.parse(raw) : null;
          }, save(record) {
            storage.setItem(key, JSON.stringify(record));
          }, quarantine(_error) {
            const raw = storage.getItem(key);
            if (raw) storage.setItem(`${key}.corrupt.${Date.now()}`, raw);
            storage.removeItem?.(key);
          } };
        }
        function createHostSettingsClient(storage, options = {}) {
          if (!storage) throw new Error("\u5BBF\u4E3B\u64AD\u653E\u5668\u5FC5\u987B\u63D0\u4F9B\u914D\u7F6E\u5B58\u50A8\u9002\u914D\u5668\u3002");
          const schema = options.schema || settings?.getSettingsSchema?.() || [], defaults = options.defaults || settings?.DEFAULT_CONFIG || {}, schemaVersion = Number(settings?.CONFIG_SCHEMA_VERSION) || 1, engineVersion = String(options.engineVersion || "");
          let record = null, loaded = false, applyHandler = typeof options.onApply === "function" ? options.onApply : null;
          async function read() {
            if (typeof storage.load === "function") return storage.load();
            if (typeof storage.getItem === "function") {
              const raw = storage.getItem(options.storageKey || "luma.automix.config");
              return raw ? JSON.parse(raw) : null;
            }
            throw new Error("\u914D\u7F6E\u5B58\u50A8\u9002\u914D\u5668\u7F3A\u5C11 load() \u6216 getItem()\u3002");
          }
          async function write(value) {
            if (typeof storage.save === "function") return storage.save(clone(value));
            if (typeof storage.setItem === "function") return storage.setItem(options.storageKey || "luma.automix.config", JSON.stringify(value));
            throw new Error("\u914D\u7F6E\u5B58\u50A8\u9002\u914D\u5668\u7F3A\u5C11 save() \u6216 setItem()\u3002");
          }
          function snapshot() {
            return { schemaVersion, engineVersion, revision: record?.revision || 0, values: { ...record?.values || defaults }, schema: schema.map((item) => ({ ...item })), persistence: "host" };
          }
          async function commit(values, revision, reason, apply = true) {
            record = { type: "luma-automix-host-config", schemaVersion, engineVersion, revision: Math.max(0, Number(revision) || 0), values: settings.validateConfig(values || {}) };
            await write(record);
            const value = snapshot();
            if (apply && applyHandler) await applyHandler(value, reason);
            return value;
          }
          async function load() {
            if (loaded) return snapshot();
            loaded = true;
            let stored = null;
            try {
              stored = await read();
              const values = stored?.values || stored || defaults;
              await commit(values, stored?.revision || 0, "load", false);
            } catch (error) {
              try {
                await storage.quarantine?.(error);
              } catch {
              }
              options.onError?.(error);
              await commit(defaults, 0, "recover", false);
            }
            return snapshot();
          }
          async function getConfig() {
            return load();
          }
          async function updateConfig(patch) {
            await load();
            const candidate = { ...patch || {} };
            if (Object.hasOwn(candidate, "matchWindowSeconds") && !Object.hasOwn(candidate, "fallbackDurationSeconds") && record.values.fallbackDurationSeconds > Number(candidate.matchWindowSeconds)) candidate.fallbackDurationSeconds = Number(candidate.matchWindowSeconds);
            const safe = settings.validateConfig(candidate, { partial: true, base: record.values });
            return commit({ ...record.values, ...safe }, record.revision + 1, "update");
          }
          async function replaceConfig(values, revision = record?.revision || 0) {
            await load();
            return commit(values, revision, "replace");
          }
          async function resetConfig() {
            await load();
            return commit(defaults, record.revision + 1, "reset");
          }
          async function exportPreset() {
            await load();
            return { type: "luma-automix-preset", schemaVersion, engineVersion, values: { ...record.values } };
          }
          async function importPreset(preset) {
            await load();
            const value = typeof preset === "string" ? JSON.parse(preset) : preset;
            if (!value || value.type !== "luma-automix-preset") throw Object.assign(new Error("\u4E0D\u662F\u6709\u6548\u7684 Luma AutoMix \u9884\u8BBE"), { code: "INVALID_PRESET" });
            return commit(value.values || {}, record.revision + 1, "import");
          }
          function setApplyHandler(handler) {
            applyHandler = typeof handler === "function" ? handler : null;
            return api;
          }
          const api = { getConfig, updateConfig, replaceConfig, resetConfig, exportPreset, importPreset, setApplyHandler };
          return api;
        }
        class SettingsPanel {
          constructor(container, client, options = {}) {
            if (!container || !client) throw new Error("SettingsPanel \u9700\u8981\u5BB9\u5668\u548C\u5BBF\u4E3B\u914D\u7F6E\u5BA2\u6237\u7AEF\u3002");
            this.container = container;
            this.client = client;
            this.options = options;
            this.schema = options.schema || settings?.getSettingsSchema?.() || [];
            this.config = null;
            this.onInput = this.onInput.bind(this);
            this.onChange = this.onChange.bind(this);
            this.onClick = this.onClick.bind(this);
          }
          async mount() {
            this.config = await this.client.getConfig();
            this.render();
            this.container.addEventListener("input", this.onInput);
            this.container.addEventListener("change", this.onChange);
            this.container.addEventListener("click", this.onClick);
            return this;
          }
          destroy() {
            this.container.removeEventListener("input", this.onInput);
            this.container.removeEventListener("change", this.onChange);
            this.container.removeEventListener("click", this.onClick);
            this.container.innerHTML = "";
          }
          field(definition, value, enabled) {
            const disabled = !enabled && definition.key !== "enabled" ? "disabled" : "";
            if (definition.type === "boolean") return `<label class="luma-automix-toggle"><input data-setting="${esc(definition.key)}" type="checkbox" ${value ? "checked" : ""}><span>${esc(definition.label)}</span></label><p>${esc(definition.description)}</p>`;
            return `<label for="luma-automix-${esc(definition.key)}">${esc(definition.label)}</label><p>${esc(definition.description)}</p><div class="luma-automix-range"><input id="luma-automix-${esc(definition.key)}" data-setting="${esc(definition.key)}" type="range" min="${definition.min}" max="${definition.max}" step="${definition.step}" value="${esc(value)}" ${disabled}><output>${esc(value)}${esc(definition.unit || "")}</output></div>`;
          }
          render() {
            const values = this.config?.values || {}, enabled = values.enabled !== false, fields = (group) => this.schema.filter((item) => item.group === group).map((item) => this.field(item, values[item.key], enabled)).join(""), basic = fields("basic"), expert = fields("expert"), storage = fields("storage"), title = this.options.title === false ? "" : `<header><strong>${esc(this.options.title || "Luma AutoMix")}</strong><small>\u8BBE\u7F6E\u4FDD\u5B58\u5728\u5F53\u524D\u64AD\u653E\u5668</small></header>`;
            this.container.classList.add("luma-automix-settings");
            this.container.innerHTML = `<style>.luma-automix-settings{--am-accent:var(--accent,#72e6cf);--am-line:rgba(127,127,127,.2);display:grid;gap:14px;color:inherit}.luma-automix-settings header{display:flex;align-items:end;justify-content:space-between;padding-bottom:11px;border-bottom:1px solid var(--am-line)}.luma-automix-settings header strong{font:650 15px/1.2 system-ui}.luma-automix-settings header small{opacity:.48;font:10px system-ui}.luma-automix-settings label{font:600 12px/1.4 system-ui}.luma-automix-settings p{margin:4px 0 9px;opacity:.56;font:11px/1.55 system-ui}.luma-automix-range{display:flex;align-items:center;gap:10px}.luma-automix-range input{flex:1;accent-color:var(--am-accent)}.luma-automix-range input:disabled{opacity:.35}.luma-automix-range output{min-width:58px;text-align:right;font:11px system-ui}.luma-automix-toggle{display:flex;gap:9px;align-items:center}.luma-automix-settings details,.luma-automix-storage{padding-top:12px;border-top:1px solid var(--am-line)}.luma-automix-settings summary{cursor:pointer;font:600 12px system-ui}.luma-automix-settings section{display:grid;gap:5px;margin-top:10px}.luma-automix-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:7px}.luma-automix-actions button{border:1px solid var(--am-line);border-radius:9px;padding:7px 10px;background:transparent;color:inherit;cursor:pointer}.luma-automix-actions [data-action="reset"]{border-color:color-mix(in srgb,var(--am-accent) 45%,transparent);background:color-mix(in srgb,var(--am-accent) 12%,transparent)}</style>${title}<section>${basic}</section>${storage ? `<section class="luma-automix-storage">${storage}</section>` : ""}<details><summary>\u4E13\u5BB6\u8BBE\u7F6E</summary><section>${expert}</section></details><div class="luma-automix-actions"><input data-preset-file type="file" accept="application/json,.json" hidden><button type="button" data-action="import">\u5BFC\u5165\u9884\u8BBE</button><button type="button" data-action="export">\u5BFC\u51FA\u9884\u8BBE</button><button type="button" data-action="reset">\u4E00\u952E\u6062\u590D\u9ED8\u8BA4</button></div>`;
            const file = this.container.querySelector("[data-preset-file]");
            file?.addEventListener("change", async () => {
              const selected = file.files?.[0];
              if (!selected) return;
              try {
                this.config = await this.client.importPreset(JSON.parse(await selected.text()));
                this.render();
                this.emitChange("import");
              } catch (error) {
                this.options.onError?.(error);
              }
            });
          }
          emitChange(reason) {
            this.container.dispatchEvent(new CustomEvent("automix-settings-change", { bubbles: true, detail: { ...this.config, reason } }));
          }
          onInput(event) {
            const input = event.target.closest?.("[data-setting]");
            if (!input || input.type === "checkbox") return;
            const definition = this.schema.find((item) => item.key === input.dataset.setting), output = input.parentElement?.querySelector("output");
            if (output) output.textContent = `${input.value}${definition?.unit || ""}`;
          }
          async onChange(event) {
            const input = event.target.closest?.("[data-setting]");
            if (!input) return;
            const key = input.dataset.setting, definition = this.schema.find((item) => item.key === key), value = definition?.type === "boolean" ? input.checked : Number(input.value);
            try {
              this.config = await this.client.updateConfig({ [key]: value });
              this.render();
              this.emitChange("update");
            } catch (error) {
              this.options.onError?.(error);
              this.render();
            }
          }
          async onClick(event) {
            const action = event.target.closest?.("[data-action]")?.dataset.action;
            if (!action) return;
            try {
              if (action === "reset") {
                this.config = await this.client.resetConfig();
                this.render();
                this.emitChange("reset");
              } else if (action === "import") this.container.querySelector("[data-preset-file]")?.click();
              else if (action === "export") {
                const preset = await this.client.exportPreset(), blob = new Blob([JSON.stringify(preset, null, 2)], { type: "application/json" }), url = URL.createObjectURL(blob), link = document.createElement("a");
                link.href = url;
                link.download = "luma-automix-preset.json";
                link.click();
                setTimeout(() => URL.revokeObjectURL(url), 0);
              }
            } catch (error) {
              this.options.onError?.(error);
            }
          }
        }
        function mountSettingsPanel(container, client, options) {
          return new SettingsPanel(container, client, options).mount();
        }
        return { SettingsPanel, mountSettingsPanel, createHostSettingsClient, createLocalStorageAdapter };
      });
    }
  });
  return require_settings_panel();
})();
