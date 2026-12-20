import type {
  KnowledgeEntry,
  ProfileInfo,
  SuggestedChip,
  UnworkedTopics,
} from "../../domain/model/KnowledgeEntry";

export interface KnowledgePort {
  getProfile(): ProfileInfo;
  getAllEntries(): KnowledgeEntry[];
  getEntryById(id: string): KnowledgeEntry | null;
  getChips(): SuggestedChip[];
  getUnworkedTopics(): UnworkedTopics;
}
