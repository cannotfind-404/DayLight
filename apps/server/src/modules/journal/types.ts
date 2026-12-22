export interface Journal {
  id: string;
  date: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface CreateJournalInput {
  id?: string;
  date: string;
  content: string;
}

export interface UpdateJournalInput {
  content: string;
}