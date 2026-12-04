export const CONNECTION_STATE = Symbol('CONNECTION_STATE');

export interface ConnectionState {
  issue(userId: string): Promise<string>;
  /** True only for an unexpired state issued to this user. */
  belongsTo(state: string, userId: string): Promise<boolean>;
}
