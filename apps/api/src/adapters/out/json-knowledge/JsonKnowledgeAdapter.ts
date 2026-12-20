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
  async getKbVersion(): Promise<number> {
    return 1;
  }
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

  async getProfile(): Promise<ProfileInfo> {
    return this.profile;
  }

  async getAllEntries(): Promise<KnowledgeEntry[]> {
    return [...this.entries];
  }

  async getEntryById(id: string): Promise<KnowledgeEntry | null> {
    return this.entryMap.get(id) ?? null;
  }

  async getChips(): Promise<SuggestedChip[]> {
    return [...this.chips];
  }

  async getUnworkedTopics(): Promise<UnworkedTopics> {
    return this.unworkedTopics;
  }
}
