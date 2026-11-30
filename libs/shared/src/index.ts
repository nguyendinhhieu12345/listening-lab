export type Id=string&{readonly __brand:'Id'};
export type ISODateString=string&{readonly __brand:'ISODateString'};
export interface PaginationQuery{page?:number;limit?:number}
export interface PaginatedResult<T>{items:T[];total:number;page:number;limit:number}
