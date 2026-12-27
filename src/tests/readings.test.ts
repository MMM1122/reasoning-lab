import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { chapterURL, readings, topics, checked } from "@/data/readings";
import { selectReadings, TopicPapers, ScopeNote } from "@/components/learning/ReadingDesk";
import { moduleById } from "@/data/modules";
import alignment from "@/data/course-alignment.json";

describe("AI 322 scope and paper guide", () => {
  it("keeps current topics separate from historical material and optional papers", () => {
    const course = selectReadings("official", "all", "");
    expect(course.map((g) => g.id).sort()).toEqual([
      "bayesian",
      "decision",
      "logic",
      "mdp",
      "multi-agent",
      "planning",
      "reinforcement",
      "search",
    ]);
    expect(selectReadings("past", "all", "").map((g) => g.id)).toEqual(["agents", "constraints"]);
    expect([...course, ...selectReadings("past", "all", "")].flatMap((g) => g.papers)).toEqual([]);
    expect(alignment.readingGuide.reviewed).toBe(checked);
    expect(alignment.readingGuide.confirmedExamTopics).toBeNull();
  });
  it("provides an actual chapter, a scope note and papers in all eleven labs", () => {
    expect(topics).toHaveLength(11);
    for (const topic of topics) {
      expect(moduleById(topic)?.href).toBe("/" + topic);
      const page = readFileSync("src/app/" + topic + "/page.tsx", "utf8");
      const name = page.match(/@\/labs\/[^/]+\/(\w+Page)/)?.[1];
      const src = readFileSync("src/labs/" + topic + "/" + name + ".tsx", "utf8");
      expect(src).toContain('<ScopeNote topic="' + topic + '"');
      expect(src).toContain('<TopicPapers topic="' + topic + '"');
      expect(renderToStaticMarkup(createElement(ScopeNote, { topic }))).toContain(chapterURL(topic));
      expect(renderToStaticMarkup(createElement(TopicPapers, { topic }))).toContain("data-reading=");
    }
  });
  it("records unique links and bilingual explanations", () => {
    expect(new Set(readings.map((r) => r.id)).size).toBe(readings.length);
    expect(new Set(readings.map((r) => r.url)).size).toBe(readings.length);
    for (const r of readings) {
      expect(new URL(r.url).protocol).toBe("https:");
      for (const pair of [r.result, r.boundary, r.prompt]) {
        expect(pair[0]).toMatch(/[A-Za-z]/);
        expect(pair[1]).toMatch(/[一-龥]/);
      }
    }
  });
  it("keeps the preprint out of the published and current-year filters", () => {
    const pub = selectReadings("published", "all", "").flatMap((g) => g.papers);
    const recent = selectReadings("recent", "all", "").flatMap((g) => g.papers);
    expect(pub.every((r) => r.status === "published")).toBe(true);
    expect(recent.every((r) => r.year === 2026 && pub.includes(r))).toBe(true);
    expect(selectReadings("preprint", "agents", "").flatMap((g) => g.papers.map((r) => r.id))).toContain("toolbench");
    expect(selectReadings("published", "agents", "ToolBench-X")).toHaveLength(0);
    expect(selectReadings("all", "logic", "辅助构造")[0].papers[0].id).toBe("geometry");
    expect(selectReadings("all", "planning", "PlanBench")).toHaveLength(1);
    expect(selectReadings("all", "all", "snell")[0].id).toBe("meta-reasoning");
  });
});
