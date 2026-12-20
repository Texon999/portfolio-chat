import { describe, expect, it } from "vitest";
import devBundle from "../../seeds/development/knowledge.json";
import { JsonKnowledgeAdapter } from "../../src/adapters/out/json-knowledge/JsonKnowledgeAdapter";

describe("knowledge/ integridad de la fuente de la verdad", () => {
  it("valida profile, entries, chips y unworked-topics con Zod y cruza entryIds", async () => {
    const adapter = new JsonKnowledgeAdapter({
      profile: devBundle.profile,
      entries: devBundle.entries,
      chips: devBundle.chips,
      unworkedTopics: devBundle.unworkedTopics,
    });

    expect((await adapter.getAllEntries()).length).toBeGreaterThanOrEqual(3);
    for (const chip of await adapter.getChips()) {
      expect(await adapter.getEntryById(chip.entryId)).not.toBeNull();
    }
  });
});
