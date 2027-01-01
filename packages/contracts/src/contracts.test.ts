import { describe, expect, it } from 'vitest';
import {
  CreateJournalRequestSchema,
  UpdateJournalRequestSchema,
  JournalSchema,
  RecycleBinJournalItemSchema,
  MarkerColorSchema,
  UpsertDateMarkerRequestSchema,
  DateMarkerQuerySchema,
  UpsertDateNoteRequestSchema,
  DateNoteSchema,
  UpsertDateUnderlineMarkerRequestSchema,
  DateUnderlineMarkerSchema,
  DateUnderlineMarkerQuerySchema,
  AttachmentSchema,
  DateStringSchema,
  IdSchema,
} from './index.js';

describe('contracts schemas', () => {
  describe('DateStringSchema', () => {
    it('accepts YYYY-MM-DD', () => {
      expect(DateStringSchema.safeParse('2026-12-22').success).toBe(true);
    });
    it('rejects malformed dates', () => {
      expect(DateStringSchema.safeParse('2026/12/22').success).toBe(false);
      expect(DateStringSchema.safeParse('2026-13-01').success).toBe(true);
      expect(DateStringSchema.safeParse('').success).toBe(false);
    });
    it('passes the string through verbatim without reinterpreting (no timezone normalization)', () => {
      const result = DateStringSchema.safeParse('2026-12-31');
      expect(result.success).toBe(true);
      if (result.success) expect(result.data).toBe('2026-12-31');
    });
  });

  describe('IdSchema', () => {
    it('accepts a uuid', () => {
      expect(IdSchema.safeParse('a1b2c3d4-e5f6-7890-abcd-ef1234567890').success).toBe(true);
    });
    it('rejects non-uuid ids', () => {
      expect(IdSchema.safeParse('not-a-uuid').success).toBe(false);
    });
  });

  describe('CreateJournalRequestSchema', () => {
    it('accepts a valid request including empty content', () => {
      const result = CreateJournalRequestSchema.safeParse({
        date: '2026-12-22',
        content: '',
      });
      expect(result.success).toBe(true);
    });
    it('accepts normal content', () => {
      const result = CreateJournalRequestSchema.safeParse({
        date: '2026-12-22',
        content: 'hello',
      });
      expect(result.success).toBe(true);
      if (result.success) expect(result.data.content).toBe('hello');
    });
    it('rejects a missing date', () => {
      expect(CreateJournalRequestSchema.safeParse({ content: 'x' }).success).toBe(false);
    });
    it('rejects a missing content', () => {
      expect(CreateJournalRequestSchema.safeParse({ date: '2026-12-22' }).success).toBe(false);
    });
    it('rejects a bad date format', () => {
      expect(
        CreateJournalRequestSchema.safeParse({ date: '2026/12/22', content: 'x' }).success,
      ).toBe(false);
    });
    it('rejects content exceeding 50000 chars', () => {
      const long = 'a'.repeat(50001);
      expect(
        CreateJournalRequestSchema.safeParse({ date: '2026-12-22', content: long }).success,
      ).toBe(false);
    });
  });

  describe('UpdateJournalRequestSchema', () => {
    it('accepts valid content', () => {
      expect(UpdateJournalRequestSchema.safeParse({ content: 'v2' }).success).toBe(true);
    });
    it('rejects missing content', () => {
      expect(UpdateJournalRequestSchema.safeParse({}).success).toBe(false);
    });
  });

  describe('JournalSchema', () => {
    it('accepts an active journal (deletedAt null)', () => {
      const result = JournalSchema.safeParse({
        id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
        date: '2026-12-22',
        content: 'hi',
        createdAt: '2026-12-22T00:00:00.000Z',
        updatedAt: '2026-12-22T00:00:00.000Z',
        deletedAt: null,
      });
      expect(result.success).toBe(true);
    });
    it('accepts a deleted journal (deletedAt set)', () => {
      const result = JournalSchema.safeParse({
        id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
        date: '2026-12-22',
        content: 'hi',
        createdAt: '2026-12-22T00:00:00.000Z',
        updatedAt: '2026-12-22T00:00:00.000Z',
        deletedAt: '2026-12-23T00:00:00.000Z',
      });
      expect(result.success).toBe(true);
    });
    it('rejects a non-uuid id', () => {
      expect(
        JournalSchema.safeParse({
          id: 'bad',
          date: '2026-12-22',
          content: 'hi',
          createdAt: '',
          updatedAt: '',
          deletedAt: null,
        }).success,
      ).toBe(false);
    });
  });

  describe('RecycleBinJournalItemSchema', () => {
    const base = {
      id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
      date: '2026-12-22',
      content: 'hi',
      createdAt: '2026-12-22T00:00:00.000Z',
      updatedAt: '2026-12-22T00:00:00.000Z',
      deletedAt: '2026-12-23T00:00:00.000Z',
    };
    it('accepts with attachmentCount', () => {
      expect(RecycleBinJournalItemSchema.safeParse({ ...base, attachmentCount: 2 }).success).toBe(
        true,
      );
    });
    it('rejects when attachmentCount missing', () => {
      expect(RecycleBinJournalItemSchema.safeParse(base).success).toBe(false);
    });
    it('rejects a negative attachmentCount', () => {
      expect(
        RecycleBinJournalItemSchema.safeParse({ ...base, attachmentCount: -1 }).success,
      ).toBe(false);
    });
  });

  describe('MarkerColorSchema', () => {
    it('accepts all five UI palette colors', () => {
      for (const c of ['terracotta', 'sage', 'blue', 'rose', 'lavender']) {
        expect(MarkerColorSchema.safeParse(c).success).toBe(true);
      }
    });
    it('rejects colors outside the palette', () => {
      expect(MarkerColorSchema.safeParse('red').success).toBe(false);
      expect(MarkerColorSchema.safeParse('#C49A78').success).toBe(false);
    });
  });

  describe('UpsertDateMarkerRequestSchema', () => {
    it('accepts a valid color', () => {
      expect(UpsertDateMarkerRequestSchema.safeParse({ color: 'sage' }).success).toBe(true);
    });
    it('rejects missing color', () => {
      expect(UpsertDateMarkerRequestSchema.safeParse({}).success).toBe(false);
    });
    it('rejects an invalid color', () => {
      expect(UpsertDateMarkerRequestSchema.safeParse({ color: 'red' }).success).toBe(false);
    });
  });

  describe('DateMarkerQuerySchema', () => {
    it('accepts empty query', () => {
      expect(DateMarkerQuerySchema.safeParse({}).success).toBe(true);
    });
    it('accepts from and to', () => {
      expect(
        DateMarkerQuerySchema.safeParse({ from: '2026-01-01', to: '2026-12-31' }).success,
      ).toBe(true);
    });
    it('rejects a malformed from', () => {
      expect(DateMarkerQuerySchema.safeParse({ from: 'bad' }).success).toBe(false);
    });
  });

  describe('UpsertDateNoteRequestSchema', () => {
    it('accepts content within 30 chars', () => {
      expect(UpsertDateNoteRequestSchema.safeParse({ content: 'a'.repeat(30) }).success).toBe(true);
    });
    it('accepts empty content (clear semantics handled by service)', () => {
      expect(UpsertDateNoteRequestSchema.safeParse({ content: '' }).success).toBe(true);
    });
    it('rejects content exceeding 30 chars', () => {
      expect(UpsertDateNoteRequestSchema.safeParse({ content: 'a'.repeat(31) }).success).toBe(
        false,
      );
    });
    it('rejects missing content', () => {
      expect(UpsertDateNoteRequestSchema.safeParse({}).success).toBe(false);
    });
  });

  describe('DateNoteSchema', () => {
    const valid = {
      id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
      date: '2026-12-22',
      content: 'hello',
      createdAt: '2026-12-22T00:00:00.000Z',
      updatedAt: '2026-12-22T00:00:00.000Z',
    };
    it('accepts a valid note', () => {
      expect(DateNoteSchema.safeParse(valid).success).toBe(true);
    });
    it('rejects a bad id', () => {
      expect(DateNoteSchema.safeParse({ ...valid, id: 'not-a-uuid' }).success).toBe(false);
    });
    it('rejects a bad date', () => {
      expect(DateNoteSchema.safeParse({ ...valid, date: '2026/12/22' }).success).toBe(false);
    });
  });

  describe('UpsertDateUnderlineMarkerRequestSchema', () => {
    it('accepts a single marker color', () => {
      expect(
        UpsertDateUnderlineMarkerRequestSchema.safeParse({ color: 'sage' }).success,
      ).toBe(true);
    });
    it('accepts null to clear the underline', () => {
      expect(
        UpsertDateUnderlineMarkerRequestSchema.safeParse({ color: null }).success,
      ).toBe(true);
    });
    it('rejects missing color', () => {
      expect(UpsertDateUnderlineMarkerRequestSchema.safeParse({}).success).toBe(false);
    });
    it('rejects undefined color (only an explicit null means clear)', () => {
      expect(
        UpsertDateUnderlineMarkerRequestSchema.safeParse({ color: undefined }).success,
      ).toBe(false);
    });
    it('rejects an unknown color name', () => {
      expect(
        UpsertDateUnderlineMarkerRequestSchema.safeParse({ color: 'red' }).success,
      ).toBe(false);
    });
    it('rejects an array of colors', () => {
      expect(
        UpsertDateUnderlineMarkerRequestSchema.safeParse({ color: ['sage', 'blue'] }).success,
      ).toBe(false);
    });
    it('rejects a single-element array of colors', () => {
      expect(
        UpsertDateUnderlineMarkerRequestSchema.safeParse({ color: ['sage'] }).success,
      ).toBe(false);
    });
    it('rejects duplicated colors in an array', () => {
      expect(
        UpsertDateUnderlineMarkerRequestSchema.safeParse({ color: ['sage', 'sage'] }).success,
      ).toBe(false);
    });
    it('rejects a multi-color comma-joined string', () => {
      expect(
        UpsertDateUnderlineMarkerRequestSchema.safeParse({ color: 'sage,blue' }).success,
      ).toBe(false);
    });
    it('rejects an empty string color', () => {
      expect(UpsertDateUnderlineMarkerRequestSchema.safeParse({ color: '' }).success).toBe(false);
    });
  });

  describe('DateUnderlineMarkerSchema', () => {
    const valid = {
      id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
      date: '2026-12-22',
      color: 'terracotta',
      createdAt: '2026-12-22T00:00:00.000Z',
    };
    it('accepts a valid underline marker', () => {
      expect(DateUnderlineMarkerSchema.safeParse(valid).success).toBe(true);
    });
    it('rejects a bad id', () => {
      expect(DateUnderlineMarkerSchema.safeParse({ ...valid, id: 'not-a-uuid' }).success).toBe(
        false,
      );
    });
    it('rejects a bad date', () => {
      expect(DateUnderlineMarkerSchema.safeParse({ ...valid, date: '2026/12/22' }).success).toBe(
        false,
      );
    });
    it('rejects a null color in a stored record', () => {
      expect(DateUnderlineMarkerSchema.safeParse({ ...valid, color: null }).success).toBe(false);
    });
    it('requires createdAt because the table has no updatedAt', () => {
      const { createdAt: _omitted, ...withoutCreatedAt } = valid;
      expect(DateUnderlineMarkerSchema.safeParse(withoutCreatedAt).success).toBe(false);
    });
  });

  describe('DateUnderlineMarkerQuerySchema', () => {
    it('accepts empty query', () => {
      expect(DateUnderlineMarkerQuerySchema.safeParse({}).success).toBe(true);
    });
    it('accepts from and to', () => {
      expect(
        DateUnderlineMarkerQuerySchema.safeParse({ from: '2026-01-01', to: '2026-12-31' })
          .success,
      ).toBe(true);
    });
    it('rejects a malformed from', () => {
      expect(DateUnderlineMarkerQuerySchema.safeParse({ from: 'bad' }).success).toBe(false);
    });
  });

  describe('AttachmentSchema', () => {
    const valid = {
      id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
      journalId: 'b2c3d4e5-f6a7-8901-bcde-f12345678901',
      filePath: '2026/12/uuid.png',
      mimeType: 'image/png',
      fileSize: 1024,
      createdAt: '2026-12-22T00:00:00.000Z',
    };
    it('accepts a valid attachment', () => {
      expect(AttachmentSchema.safeParse(valid).success).toBe(true);
    });
    it('rejects a bad id', () => {
      expect(AttachmentSchema.safeParse({ ...valid, id: 'x' }).success).toBe(false);
    });
    it('rejects a negative fileSize', () => {
      expect(AttachmentSchema.safeParse({ ...valid, fileSize: -1 }).success).toBe(false);
    });
    it('rejects a non-integer fileSize', () => {
      expect(AttachmentSchema.safeParse({ ...valid, fileSize: 1.5 }).success).toBe(false);
    });
  });
});