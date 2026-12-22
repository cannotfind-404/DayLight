import type { DateMarker as ContractDateMarker, MarkerColor } from '@daylight/contracts';
import { NotFoundError } from '../../shared/errors.js';
import type { DateMarkerRepository } from './date-marker.repository.js';
import type { DateMarker as DomainDateMarker } from './types.js';

const DEFAULT_FROM = '0000-01-01';
const DEFAULT_TO = '9999-12-31';

function toContract(m: DomainDateMarker): ContractDateMarker {
  return {
    id: m.id,
    date: m.date,
    color: m.color as MarkerColor,
    createdAt: m.createdAt,
    updatedAt: m.updatedAt,
  };
}

export class DateMarkerService {
  constructor(private readonly repo: DateMarkerRepository) {}

  async findByRange(from?: string, to?: string): Promise<ContractDateMarker[]> {
    const start = from ?? DEFAULT_FROM;
    const end = to ?? DEFAULT_TO;
    const markers = await this.repo.findByRange(start, end);
    return markers.map(toContract);
  }

  async upsert(date: string, color: string): Promise<ContractDateMarker> {
    const marker = await this.repo.upsert({ date, color });
    return toContract(marker);
  }

  async deleteByDate(date: string): Promise<void> {
    const deleted = await this.repo.deleteByDate(date);
    if (!deleted) {
      throw new NotFoundError('date marker not found');
    }
  }
}