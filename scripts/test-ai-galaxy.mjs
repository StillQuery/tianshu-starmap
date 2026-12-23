import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

const modPath = process.argv[2];
assert.ok(modPath, "usage: node scripts/test-ai-galaxy.mjs <bundled-ai-galaxy.js>");
const { runAiGalaxyPipeline } = await import(pathToFileURL(modPath).href);

const savedBatches = [];
const stagesSeen = [];
const stage3ReceivedCrossIds = [];

// Domain-agnostic test corpus (product/finance/legal/operations mix) to prove zero hardcoded domain assumptions!
const mockLlm = {
  async *stream(opts) {
    let jsonBody = "{}";
    if (opts.system.includes("阶段 1")) {
      jsonBody = JSON.stringify({
        cards: [
          {
            id: "f_1",
            displayTitle: "年度采购合同范本",
            subjectDomain: "法务与合同",
            artifactType: "规范文档",
            summary: "标准供应商采购合同条款与违约责任",
            entities: ["采购合同", "供应商评估", "违约条款"],
            maturity: "final",
          },
          {
            id: "f_2",
            displayTitle: "旧版采购合同草稿",
            subjectDomain: "法务与合同",
            artifactType: "过程草稿",
            summary: "已被年度范本取代的早期采购条款草稿",
            entities: ["采购合同", "违约条款"],
            maturity: "draft_or_old",
          },
          {
            id: "f_3",
            displayTitle: "供应商履约评分表",
            subjectDomain: "供应链财务",
            artifactType: "数据分析",
            summary: "季度供应商成本与履约评分汇总",
            entities: ["供应商评估", "季度预算"],
            maturity: "final",
          },
          {
            id: "f_4",
            displayTitle: "季度预算审批制度",
            subjectDomain: "供应链财务",
            artifactType: "规范文档",
            summary: "部门预算审批流与报销红线",
            entities: ["季度预算", "报销流程"],
            maturity: "final",
          },
          {
            id: "f_5",
            displayTitle: "员工培训考核手册",
            subjectDomain: "人力资源培训",
            artifactType: "操作手册",
            summary: "新员工入职培训课程与转正考核标准",
            entities: ["入职培训", "转正考核"],
            maturity: "final",
          },
        ],
      });
    } else if (opts.system.includes("阶段 2A")) {
      // Deliberately induce only 2 initial galaxies (omitting HR) to verify Stage 2B NEW + Stage 2C Verify!
      const req = JSON.parse(opts.messages[0].content[0].text);
      assert.ok(Array.isArray(req.domainDistribution) && req.domainDistribution.length >= 3, "domainDistribution must be aggregated locally");
      jsonBody = JSON.stringify({
        overviewSummary: "企业运营、法务合同与人力制度知识库",
        galaxies: [
          {
            id: "gal_1",
            title: "法务合同规范",
            roleLabel: "核心主线",
            summary: "各类合同范本与合规条款",
            inclusionCriteria: "法务合同、条款审批与合规文件",
            exclusionCriteria: "财务预算报表、人力资源培训手册不得归入",
          },
          {
            id: "gal_2",
            title: "财务与采购评估",
            roleLabel: "数据分析",
            summary: "预算制度与供应商评估数据",
            inclusionCriteria: "预算、报销、成本与供应商评估数据",
            exclusionCriteria: "纯法务条款或员工培训制度不得归入",
          },
        ],
      });
    } else if (opts.system.includes("阶段 2B")) {
      // Simulate: f_5 gets wrongly put into gal_1 by Stage 2B, AND verify Stage 2C catches & splits it!
      jsonBody = JSON.stringify({
        assignments: [
          { id: "f_1", galaxyId: "gal_1" },
          { id: "f_2", galaxyId: "gal_1" },
          { id: "f_3", galaxyId: "gal_2" },
          { id: "f_4", galaxyId: "gal_2" },
          { id: "f_5", galaxyId: "gal_1" }, // Intentional misclassification to test Verify Gate!
        ],
      });
    } else if (opts.system.includes("阶段 2C")) {
      // Verify Gate catches outlier f_5 inside gal_1 and splits it into its own pure galaxy!
      jsonBody = JSON.stringify({
        moves: [],
        newGalaxies: [
          {
            id: "gal_hr",
            title: "人力资源与培训",
            roleLabel: "知识体系",
            summary: "员工入职培训与转正考核手册",
            memberIds: ["f_5"],
          },
        ],
        merges: [],
        renames: [],
      });
    } else if (opts.system.includes("阶段 3")) {
      const payload = JSON.parse(opts.messages[0].content[0].text);
      for (const c of payload.crossGalaxyCandidates ?? []) {
        stage3ReceivedCrossIds.push({ gal: payload.galaxyTitle, id: c.id, shared: c.sharedEntities });
      }
      if (payload.galaxyTitle === "法务合同规范") {
        jsonBody = JSON.stringify({
          nodeUpdates: [
            { id: "f_1", starRole: "core", roleReason: "现行标准采购合同主范本" },
            { id: "f_2", starRole: "waste", roleReason: "已被现行范本取代的历史草稿" },
          ],
          edges: [
            { sourceId: "f_2", targetId: "f_1", kind: "evolution", label: "演进至", reason: "旧合同草稿演进为年度范本", confidence: 0.94 },
            { sourceId: "f_3", targetId: "f_1", kind: "input_for", label: "支撑", reason: "共享实体「供应商评估」，评分表支撑合同条款", confidence: 0.89 },
          ],
        });
      } else {
        jsonBody = JSON.stringify({
          nodeUpdates: [{ id: payload.members[0].id, starRole: "core", roleReason: "本主题核心文档" }],
          edges: [],
        });
      }
    }

    yield { type: "block-start", index: 0, blockType: "text" };
    yield { type: "text-delta", index: 0, text: jsonBody };
    yield { type: "block-end", index: 0, block: { type: "text", text: jsonBody } };
    yield { type: "finish", reason: { kind: "stop" } };
  },
};

const plan = {
  workspaceId: "arc_test_v2",
  branchId: "root",
  branchName: "enterprise_kb",
  branchRelPath: ".",
  tier: "green",
  tierMessage: "ok",
  totalFiles: 5,
  readableFiles: 5,
  cachedFiles: 0,
  needAnalyzeFiles: 5,
  binaryFiles: 0,
  largeDocFiles: 0,
  estimatedBatches: 1,
  cachedCards: {},
  itemsToAnalyze: [
    { id: "f_1", contentHash: "h1", name: "contract_v2.docx", relPath: "legal/contract_v2.docx", ext: ".docx", sizeKb: 24, daysAgo: 2, digest: "年度采购合同范本 供应商评估 违约条款" },
    { id: "f_2", contentHash: "h2", name: "contract_v1_draft.docx", relPath: "legal/contract_v1_draft.docx", ext: ".docx", sizeKb: 18, daysAgo: 90, digest: "早期采购合同草稿" },
    { id: "f_3", contentHash: "h3", name: "vendor_score.xlsx", relPath: "finance/vendor_score.xlsx", ext: ".xlsx", sizeKb: 30, daysAgo: 5, digest: "供应商评估与季度预算表" },
    { id: "f_4", contentHash: "h4", name: "budget_policy.pdf", relPath: "finance/budget_policy.pdf", ext: ".pdf", sizeKb: 42, daysAgo: 10, digest: "季度预算审批流程" },
    { id: "f_5", contentHash: "h5", name: "onboarding.md", relPath: "hr/onboarding.md", ext: ".md", sizeKb: 8, daysAgo: 3, digest: "新员工入职培训手册" },
  ],
  allFileStubs: [
    { id: "f_1", contentHash: "h1", name: "contract_v2.docx", relPath: "legal/contract_v2.docx", ext: ".docx", sizeKb: 24, daysAgo: 2, localHint: "core", gravity: 0.9 },
    { id: "f_2", contentHash: "h2", name: "contract_v1_draft.docx", relPath: "legal/contract_v1_draft.docx", ext: ".docx", sizeKb: 18, daysAgo: 90, localHint: "waste", gravity: 0.2 },
    { id: "f_3", contentHash: "h3", name: "vendor_score.xlsx", relPath: "finance/vendor_score.xlsx", ext: ".xlsx", sizeKb: 30, daysAgo: 5, localHint: "normal", gravity: 0.7 },
    { id: "f_4", contentHash: "h4", name: "budget_policy.pdf", relPath: "finance/budget_policy.pdf", ext: ".pdf", sizeKb: 42, daysAgo: 10, localHint: "normal", gravity: 0.6 },
    { id: "f_5", contentHash: "h5", name: "onboarding.md", relPath: "hr/onboarding.md", ext: ".md", sizeKb: 8, daysAgo: 3, localHint: "normal", gravity: 0.5 },
  ],
};

const result = await runAiGalaxyPipeline({
  llm: mockLlm,
  plan,
  preferredRoute: { provider: "mock", model: "test-model" },
  strictRoute: true,
  onProgress: (p) => stagesSeen.push(p.stage),
  onSaveCardsBatch: async (cards) => savedBatches.push(cards),
});

// 1. Verify all 4 macro stages executed in order
for (const s of ["map", "induct", "assign", "verify", "relations", "commit"]) {
  assert.ok(stagesSeen.includes(s), `missing stage: ${s}`);
}

// 2. Verify Stage 1 saved faceted v2 cards with subjectDomain & entities
assert.equal(savedBatches.length, 1);
assert.equal(savedBatches[0][0].subjectDomain, "法务与合同");
assert.ok(savedBatches[0][0].entities.includes("供应商评估"));

// 3. Verify Stage 2C Verify Gate caught misclassified f_5 and split it into its own galaxy!
assert.equal(result.galaxies.length, 3, `expected 3 galaxies after verify split, got ${result.galaxies.length}`);
const hrGal = result.galaxies.find((g) => g.title === "人力资源与培训");
assert.ok(hrGal && hrGal.memberIds.includes("f_5"), "Verify gate must move outlier f_5 into 人力资源与培训");
const legalGal = result.galaxies.find((g) => g.title === "法务合同规范");
assert.ok(legalGal && !legalGal.memberIds.includes("f_5"), "Outlier f_5 must be removed from 法务合同规范");

// 4. Verify Entity-Driven Cross-Galaxy Recall matched f_3 to 法务合同规范 via shared entity "供应商评估"!
const recalledVendor = stage3ReceivedCrossIds.find((x) => x.gal === "法务合同规范" && x.id === "f_3");
assert.ok(recalledVendor && recalledVendor.shared.includes("供应商评估"), "Entity-driven recall must surface f_3 via shared entity 供应商评估");

// 5. Verify cross-galaxy edge survived commit payload
assert.ok(result.edges.some((e) => e.sourceId === "f_3" && e.targetId === "f_1"), "Cross-galaxy relation f_3 -> f_1 must be preserved");

console.log("[test-ai-galaxy] PASS: v2 faceted cards, Taxonomy Induction, Assign+Verify outlier split & Entity-driven cross-galaxy recall verified!");
