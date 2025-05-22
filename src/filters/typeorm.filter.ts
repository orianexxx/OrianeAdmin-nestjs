import { SelectQueryBuilder } from 'typeorm';
import { ApiFilter } from '../utils/api';

export function applyTypeOrmFilters<T>(
  queryBuilder: SelectQueryBuilder<T>,
  entityAlias: string,
  filters?: ApiFilter[],
): SelectQueryBuilder<T> {
  if (filters && filters.length > 0) {
    filters.forEach((filter, index) => {
      const parameterName = `${filter.field.replace('.', '_')}_${index}`;
      let condition: string;

      switch (filter.operator) {
        case 'eq':
          condition = `${entityAlias}.${filter.field} = :${parameterName}`;
          break;
        case 'neq':
          condition = `${entityAlias}.${filter.field} != :${parameterName}`;
          break;
        case 'gt':
          condition = `${entityAlias}.${filter.field} > :${parameterName}`;
          break;
        case 'gte':
          condition = `${entityAlias}.${filter.field} >= :${parameterName}`;
          break;
        case 'lt':
          condition = `${entityAlias}.${filter.field} < :${parameterName}`;
          break;
        case 'lte':
          condition = `${entityAlias}.${filter.field} <= :${parameterName}`;
          break;
        case 'like':
          condition = `${entityAlias}.${filter.field} LIKE :${parameterName}`;
          queryBuilder.setParameter(parameterName, `%${filter.value}%`);
          queryBuilder.andWhere(condition);
          return;
        case 'ilike':
          condition = `${entityAlias}.${filter.field} ILIKE :${parameterName}`;
          queryBuilder.setParameter(parameterName, `%${filter.value}%`);
          queryBuilder.andWhere(condition);
          return;
        default:
          console.warn(`Unsupported filter operator: ${filter.operator}`);
          return;
      }
      queryBuilder
        .andWhere(condition)
        .setParameter(parameterName, filter.value);
    });
  }
  return queryBuilder;
}
