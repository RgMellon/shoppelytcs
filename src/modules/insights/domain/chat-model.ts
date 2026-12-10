export const CHAT_MODEL = Symbol('CHAT_MODEL');

export interface ToolDeclaration {
  name: string;
  description: string;
  parameters: object;
}

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export type Turn =
  | { type: 'user'; text: string }
  | { type: 'answer'; text: string }
  | { type: 'model'; steps: unknown[] }
  | { type: 'tool_result'; call: ToolCall; result: object };

export interface ModelReply {
  steps: unknown[];
  calls: ToolCall[];
  text: string;
}

export interface ChatModel {
  reply(request: {
    instructions: string;
    tools: ToolDeclaration[];
    turns: Turn[];
  }): Promise<ModelReply>;
}
