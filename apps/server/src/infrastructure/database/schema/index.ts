import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const journal = sqliteTable(
  'journal',
  {
    id: text('id').primaryKey(),
    date: text('date').notNull(),
    content: text('content').notNull().default(''),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
    deletedAt: text('deleted_at'),
  },
  (table) => ({
    activeDateUnique: uniqueIndex('journal_active_date_unique')
      .on(table.date)
      .where(sql`${table.deletedAt} is null`),
  }),
);

export const journalAttachment = sqliteTable(
  'journal_attachment',
  {
    id: text('id').primaryKey(),
    journalId: text('journal_id').notNull(),
    filePath: text('file_path').notNull(),
    mimeType: text('mime_type').notNull(),
    fileSize: integer('file_size').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => ({
    journalIdx: index('journal_attachment_journal_idx').on(table.journalId),
  }),
);

export const dateMarker = sqliteTable('date_marker', {
  id: text('id').primaryKey(),
  date: text('date').notNull(),
  color: text('color').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (table) => ({
  dateUnique: uniqueIndex('date_marker_date_unique').on(table.date),
}));

// 日期笔记：一个日期仅一条（date 唯一），content 非空，无软删除（与 date_marker 约束模式一致）。
export const dateNote = sqliteTable('date_note', {
  id: text('id').primaryKey(),
  date: text('date').notNull(),
  content: text('content').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (table) => ({
  dateUnique: uniqueIndex('date_note_date_unique').on(table.date),
}));

export const schema = {
  journal,
  journalAttachment,
  dateMarker,
  dateNote,
};

export type Schema = typeof schema;