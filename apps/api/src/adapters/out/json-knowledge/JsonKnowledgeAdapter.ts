import type { KnowledgePort } from "../../../application/ports/KnowledgePort";
import type {
  KnowledgeEntry,
  ProfileInfo,
  SuggestedChip,
  UnworkedTopics,
} from "../../../domain/model/KnowledgeEntry";
import {
  ChipsArraySchema,
  EntriesArraySchema,
  ProfileInfoSchema,
  UnworkedTopicsSchema,
} from "./knowledgeSchemas";

export interface RawKnowledgeBundle {
  profile: unknown;
  entries: unknown;
  chips: unknown;
  unworkedTopics: unknown;
}

export class JsonKnowledgeAdapter implements KnowledgePort {
  private readonly profile: ProfileInfo;
  private readonly entries: KnowledgeEntry[];
  private readonly entryMap: Map<string, KnowledgeEntry>;
  private readonly chips: SuggestedChip[];
  private readonly unworkedTopics: UnworkedTopics;

  constructor(bundle: RawKnowledgeBundle) {
    this.profile = ProfileInfoSchema.parse(bundle.profile);
    this.entries = EntriesArraySchema.parse(bundle.entries);
    this.chips = ChipsArraySchema.parse(bundle.chips);
    this.unworkedTopics = UnworkedTopicsSchema.parse(bundle.unworkedTopics);

    this.entryMap = new Map();
    for (const entry of this.entries) {
      if (this.entryMap.has(entry.id)) {
        throw new Error(`Duplicate knowledge entry id: ${entry.id}`);
      }
      this.entryMap.set(entry.id, entry);
    }

    for (const chip of this.chips) {
      if (!this.entryMap.has(chip.entryId)) {
        throw new Error(`Chip references unknown entryId: ${chip.entryId}`);
      }
    }
  }

  getProfile(): ProfileInfo {
    return this.profile;
  }

  getAllEntries(): KnowledgeEntry[] {
    return [...this.entries];
  }

  getEntryById(id: string): KnowledgeEntry | null {
    return this.entryMap.get(id) ?? null;
  }

  getChips(): SuggestedChip[] {
    return [...this.chips];
  }

  getUnworkedTopics(): UnworkedTopics {
    return this.unworkedTopics;
  }
}
