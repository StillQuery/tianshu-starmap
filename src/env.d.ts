declare module "*.css" {
  const content: string;
  export default content;
}

declare module "@deepseek-ai/dsh-home-paths" {
  export function dshHomePath(...segments: string[]): string;
}

declare module "@deepseek-ai/dsh-tools" {
  export function defineTool<T = unknown>(spec: T): T;
}
