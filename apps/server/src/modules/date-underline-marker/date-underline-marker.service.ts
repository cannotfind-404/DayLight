import type {
  DateUnderlineMarker as ContractDateUnderlineMarker,
  MarkerColor,
} from '@daylight/contracts';
import type { DateUnderlineMarkerRepository } from './date-underline-marker.repository.js';
import type { DateUnderlineMarker as DomainDateUnderlineMarker } from './types.js';

// 范围查询的全量边界兜底（与 date-marker / date-note 保持一致）。
const DEFAULT_FROM = '0000-01-01';
const DEFAULT_TO = '9999-12-31';

// 领域对象 → 契约对象：字段一致，做显式边界映射（与 date-marker 的 toContract 模式对齐）。
function toContract(marker: DomainDateUnderlineMarker): ContractDateUnderlineMarker {
  return {
    id: marker.id,
    date: marker.date,
    color: marker.color as MarkerColor,
    createdAt: marker.createdAt,
  };
}

// 日期横线应用服务：把「按日期设置 / 清空」语义收敛到一处，隔离仓储实现。
// 日期格式与颜色取值由路由层用契约 Schema 校验（与 date-marker / date-note 一致），此处不再重复校验。
export class DateUnderlineMarkerService {
  constructor(private readonly repo: DateUnderlineMarkerRepository) {}

  // 按日期范围查询横线；未传端点时使用全量边界（与 GET /api/v1/date-markers 约定一致）。
  async findByRange(from?: string, to?: string): Promise<ContractDateUnderlineMarker[]> {
    const start = from ?? DEFAULT_FROM;
    const end = to ?? DEFAULT_TO;
    const markers = await this.repo.findByRange(start, end);
    return markers.map(toContract);
  }

  // 按日期设置横线：color 为 null 表示清空（删除该行并返回 null）。
  async setByDate(
    date: string,
    color: MarkerColor | null,
  ): Promise<ContractDateUnderlineMarker | null> {
    const marker = await this.repo.setByDate({ date, color });
    return marker ? toContract(marker) : null;
  }

  // 按日期清空横线：与 setByDate(date, null) 完全等价，因此同样幂等（无横线时不报错）。
  async clearByDate(date: string): Promise<void> {
    await this.repo.setByDate({ date, color: null });
  }
}