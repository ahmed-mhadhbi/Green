import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { createRequire } from "node:module";
import { TOOLS_CATALOG } from "../src/data/toolsCatalog.js";
import { TOOL_SECTIONS, getToolSections } from "../src/data/toolSections.js";
import { GBM_NAVIGATION_SECTIONS, getToolStepGroups } from "../src/data/toolNavigation.js";
import { GBM_PAGES, buildQs, cardFields, stageFields, ecoCards } from "../src/data/gbmQuestions.js";
import { TOOL_TEXT_FR, translateToolText } from "../src/utils/toolTranslations.js";

const require = createRequire(import.meta.url);
const { parse } = require("@babel/parser");
const t = (value) => translateToolText(value, "fr");
function covered(value) {
  if (!value || !/[a-z]{2}/i.test(value)) return;
  assert.ok(Object.hasOwn(TOOL_TEXT_FR, value) || t(value) !== value, `Missing French: ${value}`);
  assert.equal(translateToolText(value, "en"), value);
}
function walk(node, fn) {
  if (!node || typeof node !== "object") return;
  fn(node);
  for (const [key, value] of Object.entries(node)) {
    if (key === "loc") continue;
    if (Array.isArray(value)) value.forEach(item => walk(item, fn));
    else if (value && typeof value === "object") walk(value, fn);
  }
}

test("every catalog question, description, option and section has complete translations", () => {
  for (const tool of TOOLS_CATALOG) {
    covered(tool.title); covered(tool.description);
    for (const question of tool.questions) {
      covered(question.label); covered(question.description);
      (question.options || []).forEach(covered);
    }
    for (const section of getToolSections(tool)) { covered(section.title); covered(section.description); }
    for (const group of getToolStepGroups(tool)) { covered(group.title); covered(group.label); }
  }
  GBM_NAVIGATION_SECTIONS.forEach(section => covered(section.title));
});

test("all 28 GBM pages, instructions and repeated fields have translations", () => {
  assert.equal(GBM_PAGES.length, 28);
  for (const page of GBM_PAGES) {
    (page.copy || []).forEach(covered);
    (page.domains || []).forEach(domain => covered(domain.t));
    (page.star || []).forEach(([label]) => covered(label));
    buildQs(page, 12, 12, 12, 12).forEach(question => covered(question.label));
  }
  [...cardFields, ...stageFields, ...ecoCards].forEach(([, label]) => covered(label));
});

test("static UI translations are present and option values stay canonical", () => {
  for (const file of ["pages/ToolQuestionnairePage.jsx", "pages/ToolsPage.jsx", "components/Layout.jsx"]) {
    const source = fs.readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
    walk(parse(source, { sourceType: "module", plugins: ["jsx"] }), node => {
      if (node.type === "CallExpression" && node.callee.name === "t" && node.arguments[0]?.type === "StringLiteral") covered(node.arguments[0].value);
      if (node.type === "JSXAttribute" && ["value", "key", "id", "htmlFor"].includes(node.name.name)) {
        assert.notEqual(node.value?.expression?.callee?.name, "t", `Translated stored value or identity in ${file}`);
      }
    });
  }
});

test("all questionnaire sections render in EN and FR with unchanged field IDs and option values", async () => {
  const { build } = require("esbuild");
  const React = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  const { StaticRouter } = require("react-router-dom/server");
  const { Routes, Route } = require("react-router-dom");
  const result = await build({
    entryPoints: [new URL("../src/pages/ToolQuestionnairePage.jsx", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1")],
    bundle: true, write: false, platform: "node", format: "cjs", jsx: "automatic", packages: "external",
    plugins: [{ name: "questionnaire-test-context", setup(build) {
      build.onResolve({ filter: /context\/(AuthContext|LanguageContext)$|api\/client$/ }, args => ({ path: args.path, namespace: "test-context" }));
      build.onLoad({ filter: /.*/, namespace: "test-context" }, args => ({ contents:
        args.path.endsWith("AuthContext") ? 'exports.useAuth = () => ({ profile: { role: "entrepreneur" } });' :
        args.path.endsWith("LanguageContext") ? 'exports.useLanguage = () => globalThis.__toolLanguageContext;' :
        'exports.apiRequest = async () => ({});'
      }));
    }}]
  });
  const compiled = { exports: {} };
  new Function("require", "module", "exports", result.outputFiles[0].text)(require, compiled, compiled.exports);
  const Page = compiled.exports.default;
  const render = (tool, section, language) => {
    globalThis.__toolLanguageContext = { language, t: text => translateToolText(text, language) };
    return renderToStaticMarkup(React.createElement(StaticRouter, { location: `/app/tools/${tool.key}?section=${section}` },
      React.createElement(Routes, null, React.createElement(Route, { path: "/app/tools/:toolKey", element: React.createElement(Page) }))));
  };
  const escape = text => renderToStaticMarkup(React.createElement("span", null, text)).slice(6, -7);
  for (const tool of TOOLS_CATALOG) {
    const sections = tool.key === "green-business-model" ? GBM_PAGES : TOOL_SECTIONS[tool.key];
    for (let index = 0; index < sections.length; index++) {
      const en = render(tool, index, "en");
      const fr = render(tool, index, "fr");
      assert.ok(fr.includes(escape(t(tool.title))), `${tool.key}/${index}: French title missing`);
      assert.deepEqual([...fr.matchAll(/(?:id|value)="([^"]*)"/g)].map(m => m[0]), [...en.matchAll(/(?:id|value)="([^"]*)"/g)].map(m => m[0]));
      const questions = tool.key === "green-business-model"
        ? ([8,9,10,14,15,16].includes(index+1) ? [] : buildQs(sections[index],1,1,1,1))
        : sections[index].questionIds.map(id => tool.questions.find(q => q.id === id));
      for (const question of questions) {
        assert.ok(fr.includes(escape(t(question.label))), `${tool.key}/${index}: question ${question.id} not translated in rendered form`);
        assert.ok(en.includes(escape(question.label)), `${tool.key}/${index}: English question missing`);
      }
      if (tool.key === "green-business-model") {
        const customLabels = {
          8: ["Stakeholder on business:", "Business on stakeholder:"],
          9: ["Segment", "Who?", "Pains", "Gains", "Functions/jobs to cover"],
          10: ["Value proposition", "Customer segment", ...buildQs(sections[index],1,1,1,1).filter(q => !q.id.startsWith("vp_row_")).map(q => q.label)],
          14: ["Order stage", "Customer segment", "Stage", "Emotions", "Needs & thoughts", "Touch points & channels", "How to provide a unique experience?", "What do we need to provide?", "PRE", "DURING", "POST"],
          15: buildQs(sections[index],1,1,1,1).map(q => q.label),
          16: [...ecoCards.map(([,label]) => label), "Ecodesign result", "Product-Service", "Service Only"]
        };
        const frForm = fr.match(/<fieldset\b[\s\S]*?<\/fieldset>/)[0];
        const enForm = en.match(/<fieldset\b[\s\S]*?<\/fieldset>/)[0];
        for (const label of customLabels[index+1] || []) {
          assert.ok(frForm.includes(escape(t(label))), `Custom page ${index+1}: French field missing: ${label}`);
          assert.ok(enForm.includes(escape(label)), `Custom page ${index+1}: English field missing: ${label}`);
        }
      }
      assert.ok(!fr.includes("value=\"Produit\""));
    }
  }
  delete globalThis.__toolLanguageContext;
});
