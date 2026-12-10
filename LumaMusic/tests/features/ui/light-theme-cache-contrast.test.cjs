'use strict';

const assert = require('assert');
const path = require('path');
const { app, BrowserWindow } = require('electron');

function finish(code, error) {
  if (error) console.error(error.stack || error);
  app.exit(code);
}

app.whenReady().then(async () => {
  const window = new BrowserWindow({ show: false });

  try {
    await window.loadFile(path.join(__dirname, '../../../src/index.html'));
    const result = await window.webContents.executeJavaScript(`(() => {
      document.body.dataset.theme = 'light';
      const value = document.getElementById('automix-cache-usage');
      const row = value.closest('.automix-cache-status');
      const parse = input => {
        const parts = input.match(/[\\d.]+/g).map(Number);
        return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 };
      };
      const composite = (foreground, background) => ({
        r: foreground.r * foreground.a + background.r * (1 - foreground.a),
        g: foreground.g * foreground.a + background.g * (1 - foreground.a),
        b: foreground.b * foreground.a + background.b * (1 - foreground.a)
      });
      const luminance = color => {
        const channels = [color.r, color.g, color.b].map(channel => {
          const value = channel / 255;
          return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
        });
        return .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2];
      };
      const foreground = parse(getComputedStyle(value).color);
      const background = parse(getComputedStyle(row).backgroundColor);
      const visibleForeground = composite(foreground, background);
      const lighter = Math.max(luminance(visibleForeground), luminance(background));
      const darker = Math.min(luminance(visibleForeground), luminance(background));
      return {
        contrast: (lighter + .05) / (darker + .05),
        foreground: getComputedStyle(value).color,
        background: getComputedStyle(row).backgroundColor
      };
    })()`);

    assert.ok(
      result.contrast >= 4.5,
      `浅色主题的识别缓存当前占用值对比度应至少为 4.5，实际为 ${result.contrast.toFixed(2)}（${result.foreground} / ${result.background}）`
    );
    console.log('light theme cache contrast test passed');
    finish(0);
  } catch (error) {
    finish(1, error);
  }
}).catch(error => finish(1, error));
