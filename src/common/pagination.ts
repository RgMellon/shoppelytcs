export interface PageRequest {
  page: number;
  pageSize: number;
}

export interface Page<T> extends PageRequest {
  items: T[];
  total: number;
}

export function offsetOf({ page, pageSize }: PageRequest) {
  return (page - 1) * pageSize;
}
