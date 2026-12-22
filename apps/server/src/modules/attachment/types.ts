export interface JournalAttachment {
  id: string;
  journalId: string;
  filePath: string;
  mimeType: string;
  fileSize: number;
  createdAt: string;
}

export interface CreateAttachmentInput {
  id?: string;
  journalId: string;
  filePath: string;
  mimeType: string;
  fileSize: number;
}