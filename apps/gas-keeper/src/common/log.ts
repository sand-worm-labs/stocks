export function log(message: string): void {
  const time = new Date().toISOString().slice(11, 19);
  console.log(`${time} ${message}`);
}

export function errorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.slice(0, 300);
}

export function sleep(milliseconds: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}
