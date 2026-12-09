import Dexie, { type EntityTable } from "dexie";

export type WorkDraftPayload = {
  category_l1: string;
  category_l2: string;
  project_name: string;
  action_text: string;
  result_text: string;
  next_step: string;
  work_date: string;
  my_role: string;
  status: string;
  highlight_level: string;
  impact_text: string;
  evidence_url: string;
};

export type DraftRow = {
  key: string;
  payload: WorkDraftPayload;
  updatedAt: number;
};

class DraftDb extends Dexie {
  drafts!: EntityTable<DraftRow, "key">;

  constructor() {
    super("worklog");
    this.version(1).stores({ drafts: "key,updatedAt" });
  }
}

export const draftDb = new DraftDb();

export const DRAFT_KEY_NEW = "new";
export const draftKeyFor = (id: string) => `rec:${id}`;
export const DRAFT_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export async function pruneExpiredDrafts(now = Date.now()) {
  await draftDb.drafts.where("updatedAt").below(now - DRAFT_TTL_MS).delete();
}
