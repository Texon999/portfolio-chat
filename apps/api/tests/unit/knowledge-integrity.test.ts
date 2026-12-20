import { describe, expect, it } from "vitest";
import chipsRaw from "../../../../knowledge/chips.json";
import entriesRaw from "../../../../knowledge/entries.json";
import profileRaw from "../../../../knowledge/profile.json";
import unworkedTopicsRaw from "../../../../knowledge/unworked-topics.json";
import { JsonKnowledgeAdapter } from "../../src/adapters/out/json-knowledge/JsonKnowledgeAdapter";

describe("knowledge/ integridad de la fuente de la verdad", () => {
  it("valida profile, entries, chips y unworked-topics con Zod y cruza entryIds", () => {
    const adapter = new JsonKnowledgeAdapter({
      profile: profileRaw,
      entries: entriesRaw,
      chips: chipsRaw,
      unworkedTopics: unworkedTopicsRaw,
    });

    expect(adapter.getAllEntries().length).toBeGreaterThanOrEqual(3);
    for (const chip of adapter.getChips()) {
      expect(adapter.getEntryById(chip.entryId)).not.toBeNull();
    }
  });
});
