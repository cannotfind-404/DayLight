import type { DateNote as ContractDateNote } from '@daylight/contracts';
import { NotFoundError } from '../../shared/errors.js';
import type { DateNoteRepository } from './date-note.repository.js';
import type { DateNote as DomainDateNote } from './types.js';

// 范围查询的全量边界兜底（与 date-marker 保持一致）。
const DEFAULT_FROM = '0000-01-01';
const DEFAULT_TO = '9999-12-31';

// 领域对象 → 契约对象：字段一致，做显式边界映射（与 date-marker 的 toContract 模式对齐）。
function toContract(note: DomainDateNote): ContractDateNote {
  return {
    id: note.id,
    date: note.date,
    content: note.content,
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
  };
}

// 日期笔记应用服务：封装「空内容即清空」等业务语义，隔离仓储实现。
export class DateNoteService {
  constructor(private readonly repo: DateNoteRepository) {}

  // 按日期查询笔记，无则返回 null。
  async getByDate(date: string): Promise<ContractDateNote | null> {
    const note = await this.repo.findByDate(date);
    return note ? toContract(note) : null;
  }

  // 按日期范围查询笔记列表；未传端点时使用全量边界（与 date-marker 一致）。
  async findByRange(from?: string, to?: string): Promise<ContractDateNote[]> {
    const start = from ?? DEFAULT_FROM;
    const end = to ?? DEFAULT_TO;
    const notes = await this.repo.findByRange(start, end);
    return notes.map(toContract);
  }

  // 按日期写入：内容 trim 后为空则视为清空（删除并返回 null）；否则 upsert 并保留原始内容。
  async upsert(date: string, content: string): Promise<ContractDateNote | null> {
    if (content.trim() === '') {
      await this.repo.deleteByDate(date);
      return null;
    }
    const note = await this.repo.upsert({ date, content });
    return toContract(note);
  }

  // 按日期删除笔记；不存在则抛 NotFoundError（与 date-marker 行为一致）。
  async deleteByDate(date: string): Promise<void> {
    const deleted = await this.repo.deleteByDate(date);
    if (!deleted) {
      throw new NotFoundError('date note not found');
    }
  }
}