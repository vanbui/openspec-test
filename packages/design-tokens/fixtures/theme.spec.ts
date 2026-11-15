import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const origin = "http://127.0.0.1:3419";
const allowedRequests = ["/themes.html", "/bproton.css", "/edbright.css"].map(path => origin + path);
const systemStack = 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const fontInputs = [
  "jakarta-latin-ext", "jakarta-vietnamese", "jakarta",
  "instrument-latin-ext", "instrument", "plex-mono-latin-ext", "plex-mono-vietnamese", "plex-mono",
];
const themes = ["bproton", "edbright"] as const;
const viewports = [{ width: 375, height: 812 }, { width: 1440, height: 900 }];
const sources = Object.fromEntries(themes.map(theme => [theme, readFileSync(new URL(`../${theme}.css`, import.meta.url), "utf8")]));
const tokenNames = [...new Set([...sources.bproton!.matchAll(/(--[\w-]+)\s*:/g)].map(match => match[1]!))];
// Both themes must pass every measured pair with no contrast exceptions.
const knownConflicts = {
  bproton: [],
  edbright: [],
};

for (const theme of themes) {
  for (const viewport of viewports) {
    test(`${theme} ${viewport.width}x${viewport.height}`, async ({ page, context }, testInfo) => {
      await page.setViewportSize(viewport);
      const forbiddenRequests: string[] = [];
      const failedRequests: string[] = [];
      const requested = new Set<string>();
      page.on("request", request => {
        requested.add(request.url());
        if (!allowedRequests.includes(request.url()) || request.resourceType() === "font") {
          forbiddenRequests.push(request.url());
        }
      });
      page.on("requestfailed", request => failedRequests.push(request.url()));
      page.on("response", response => {
        if (response.status() !== 200) failedRequests.push(`${response.status()} ${response.url()}`);
      });
      await context.route("**/*", route => {
        const request = route.request();
        return allowedRequests.includes(request.url()) && request.resourceType() !== "font"
          ? route.continue() : route.abort();
      });
      await page.goto("/themes.html");
      await page.evaluate(async selected => {
        document.documentElement.dataset.theme = selected;
        await document.fonts.ready;
      }, theme);

      const computed = await page.evaluate(({ tokenNames, fontInputs }) => {
        const root = getComputedStyle(document.documentElement);
        const style = (selector: string) => {
          const element = document.querySelector(selector);
          if (!element) throw new Error(`Missing sample ${selector}`);
          return getComputedStyle(element);
        };
        return {
          tokens: Object.fromEntries(tokenNames.map(name => [name, root.getPropertyValue(name).trim()])),
          fonts: Object.fromEntries(fontInputs.map(name => [name, root.getPropertyValue(`--font-${name}`).trim()])),
          bodyFont: style("body").fontFamily,
          // The browser's own serialisation of the documented stack (Chromium reports BlinkMacSystemFont as "system-ui").
          expectedBodyFont: (() => {
            const probe = document.createElement("span");
            probe.style.fontFamily = 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
            document.body.append(probe);
            const value = getComputedStyle(probe).fontFamily;
            probe.remove();
            return value;
          })(),
          headingSize: style("h1").fontSize,
          headingLine: style("h1").lineHeight,
          buttonSize: style("button").fontSize,
          buttonLine: style("button").lineHeight,
          buttonHeight: style("button").minHeight,
          radius: style("section").borderRadius,
          overflow: document.documentElement.scrollWidth > innerWidth,
        };
      }, { tokenNames, fontInputs });
      for (const [name, value] of Object.entries(computed.tokens)) expect(value, name).not.toBe("");
      expect(computed.headingSize).toBe("28px");
      expect(computed.headingLine).toBe("32px");
      expect(computed.buttonSize).toBe("14px");
      expect(computed.buttonLine).toBe("20px");
      expect(computed.buttonHeight).toBe("48px");
      expect(computed.radius).toBe(theme === "bproton" ? "8px" : "10.4px");
      expect(computed.overflow).toBe(false);
      if (theme === "edbright") {
        expect(computed.bodyFont).toBe(computed.expectedBodyFont);
        for (const [name, value] of Object.entries(computed.fonts)) {
          expect(value, name).toBe(name.startsWith("plex")
            ? "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" : systemStack);
        }
      } else {
        // No next/font loader exists here; rendered brand families belong to CSRM.
        expect(Object.values(computed.fonts)).toEqual(fontInputs.map(() => ""));
      }

      await page.keyboard.press("Tab");
      await expect(page.getByRole("button", { name: "Focus sample" })).toBeFocused();
      expect(await page.locator("#focus").evaluate(element => element.matches(":focus-visible"))).toBe(true);
      expect(await page.locator("#focus").evaluate(element => getComputedStyle(element).outlineWidth)).toBe("2px");
      const contrast = await page.evaluate(() => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 1;
        const context = canvas.getContext("2d", { colorSpace: "srgb", willReadFrequently: true });
        if (!context) throw new Error("sRGB canvas unavailable");
        const luminance = (color: string) => {
          if (!CSS.supports("color", color)) throw new Error(`Unsupported color ${color}`);
          context.clearRect(0, 0, 1, 1);
          context.fillStyle = color;
          context.fillRect(0, 0, 1, 1);
          const rgba = context.getImageData(0, 0, 1, 1).data;
          if (rgba[3] !== 255) throw new Error("Contrast sample must be opaque");
          const linear = [rgba[0]!, rgba[1]!, rgba[2]!].map(channel => {
            const value = channel / 255;
            return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
          });
          return linear[0]! * 0.2126 + linear[1]! * 0.7152 + linear[2]! * 0.0722;
        };
        return ["foreground", "primary", "info", "success", "warning", "destructive", "focus"].map(id => {
          const element = document.getElementById(id);
          if (!element) throw new Error(`Missing pair ${id}`);
          const style = getComputedStyle(element);
          const foreground = id === "focus" ? style.outlineColor : style.color;
          const background = style.backgroundColor;
          const a = luminance(foreground), b = luminance(background);
          return { id, foreground, background, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), minimum: id === "focus" ? 3 : 4.5 };
        });
      });
      const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      await testInfo.attach("theme-evidence", {
        body: JSON.stringify({ theme, viewport, browserVersion: page.context().browser()?.version(), computed, contrast,
          knownConflicts: knownConflicts[theme], forbiddenRequests, failedRequests,
          cssSha256: Object.fromEntries(themes.map(name => [name, createHash("sha256").update(sources[name]!).digest("hex")])), axe }, null, 2),
        contentType: "application/json",
      });
      expect(contrast.filter(pair => pair.ratio < pair.minimum).map(pair => pair.id).sort()).toEqual(knownConflicts[theme]);
      expect(axe.violations).toEqual([]);
      expect(forbiddenRequests).toEqual([]);
      expect(failedRequests).toEqual([]);
      expect([...requested].sort()).toEqual([...allowedRequests].sort());
    });
  }
}
