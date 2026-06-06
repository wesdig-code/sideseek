// src/main/llm/types.ts  (Task 2 creates the ToolDef part; Task 3 extends this file)
export interface ToolDef {
  name: string;
  description: string;
  inputSchema: object; // JSON Schema
}
