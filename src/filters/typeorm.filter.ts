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
          // For 'like', the value in the parameter object needs the wildcards
          condition = `${entityAlias}.${filter.field} LIKE :${parameterName}`;
          queryBuilder.setParameter(parameterName, `%${filter.value}%`); // Set parameter directly here
          // We return early for LIKE/ILIKE to avoid setting parameter again below
          queryBuilder.andWhere(condition);
          return; // Continue to next filter
        case 'ilike':
          condition = `${entityAlias}.${filter.field} ILIKE :${parameterName}`;
          queryBuilder.setParameter(parameterName, `%${filter.value}%`); // Set parameter directly here
          queryBuilder.andWhere(condition);
          return; // Continue to next filter
        default:
          // Optional: throw an error for unsupported operators or log a warning
          console.warn(`Unsupported filter operator: ${filter.operator}`);
          return; // Skip this filter
      }
      // For operators other than like/ilike, set parameter and add condition
      queryBuilder
        .andWhere(condition)
        .setParameter(parameterName, filter.value);
    });
  }
  return queryBuilder;
}
