import type {
  KnowledgeEntry,
  ProfileInfo,
  SuggestedChip,
  UnworkedTopics,
} from "../../domain/model/KnowledgeEntry";

export interface KnowledgePort {
  getProfile(): Promise<ProfileInfo>;
  getAllEntries(): Promise<KnowledgeEntry[]>;
  getEntryById(id: string): Promise<KnowledgeEntry | null>;
  getChips(): Promise<SuggestedChip[]>;
  getUnworkedTopics(): Promise<UnworkedTopics>;
  getKbVersion(): Promise<number>;
}
