import { SelectQueryBuilder } from 'typeorm';
import { ApiFilter } from './api';

export function applyTypeOrmFilters<T>(
  queryBuilder: SelectQueryBuilder<T>,
  entityAlias: string,
  filters?: ApiFilter[],
): SelectQueryBuilder<T> {
  if (filters && filters.length > 0) {
    filters.forEach((filter, index) => {
      const fieldPath = `${entityAlias}.${filter.field}`;
      const parameterName = `${filter.field.replace(/\./g, '_')}_${index}`;
      let condition: string;
      let parameterValue: any = filter.value;

      switch (filter.operator) {
        case 'eq':
          condition = `${fieldPath} = :${parameterName}`;
          break;
        case 'neq':
          condition = `${fieldPath} != :${parameterName}`;
          break;
        case 'gt':
          condition = `${fieldPath} > :${parameterName}`;
          break;
        case 'gte':
          condition = `${fieldPath} >= :${parameterName}`;
          break;
        case 'lt':
          condition = `${fieldPath} < :${parameterName}`;
          break;
        case 'lte':
          condition = `${fieldPath} <= :${parameterName}`;
          break;
        case 'like':
          condition = `${fieldPath} LIKE :${parameterName}`;
          parameterValue = `%${filter.value}%`;
          break;
        case 'ilike':
          condition = `${fieldPath} ILIKE :${parameterName}`;
          parameterValue = `%${filter.value}%`;
          break;
        default:
          console.warn(`Unsupported filter operator: ${filter.operator}`);
          return;
      }
      queryBuilder
        .andWhere(condition)
        .setParameter(parameterName, parameterValue);
    });
  }
  return queryBuilder;
}
