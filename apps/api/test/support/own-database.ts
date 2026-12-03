import { DataSource } from "typeorm";

// A database of its own beside the test one, made if it isn't there: test files run side by side, and one emptying the tables would empty
// them under another
export async function ownDatabase(url: string, name: string) {
  const server = await new DataSource({ type: "postgres", url }).initialize();
  const runner = server.createQueryRunner();
  await runner.createDatabase(name, true);
  await runner.release();
  await server.destroy();

  const own = new URL(url);
  own.pathname = `/${name}`;
  return own.toString();
}
